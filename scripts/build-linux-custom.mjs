import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  forwardNonBuildSubcommand,
  hasTauriSigningKey,
  readTauriConfig,
  runCommand,
  signUpdaterArtifact,
  TAURI_CLI_BIN,
} from './tauri-build-helpers.mjs';

const GITHUB_OWNER = 'akshatrawat095';
const GITHUB_REPO = 'compress-io';

const APPIMAGETOOL_1_9_1 = {
  x86_64: {
    url: 'https://github.com/AppImage/appimagetool/releases/download/1.9.1/appimagetool-x86_64.AppImage',
    sha256: 'ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0',
  },
  aarch64: {
    url: 'https://github.com/AppImage/appimagetool/releases/download/1.9.1/appimagetool-aarch64.AppImage',
    sha256: 'f0837e7448a0c1e4e650a93bb3e85802546e60654ef287576f46c71c126a9158',
  },
};

export function parseLinuxRuntimeSpec(targetTriple) {
  const src = readFileSync(resolve('src-tauri/src/ffmpeg_runtime.rs'), 'utf8');
  const specBlockRe =
    /url:\s*"([^"]+)",[\s\S]*?archive_sha256:\s*"([0-9a-f]{64})",[\s\S]*?target_triple:\s*"([^"]+)"/g;
  for (const match of src.matchAll(specBlockRe)) {
    if (match[3] === targetTriple) {
      return { url: match[1], archiveSha256: match[2], targetTriple: match[3] };
    }
  }
  throw new Error(`Could not find pinned FFmpeg runtime spec for '${targetTriple}' in ffmpeg_runtime.rs`);
}

function findFileNamedRecursive(dir, name) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFileNamedRecursive(full, name);
      if (found) return found;
    } else if (entry.name === name) {
      return full;
    }
  }
  return null;
}

async function downloadAndVerifySha256(url, destPath, expectedSha256) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status}) for ${url}`);
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  const actualSha = createHash('sha256').update(bytes).digest('hex');
  if (actualSha !== expectedSha256) {
    throw new Error(`SHA-256 mismatch for ${url}: expected ${expectedSha256}, got ${actualSha}`);
  }
  writeFileSync(destPath, bytes);
}

async function stageLinuxFfmpegBinary(targetTriple) {
  const spec = parseLinuxRuntimeSpec(targetTriple);
  const workDir = mkdtempSync(join(tmpdir(), 'compress-io-ffmpeg-'));
  try {
    const archivePath = join(workDir, 'ffmpeg.tar.xz');
    const extractDir = join(workDir, 'extract');
    mkdirSync(extractDir, { recursive: true });

    console.log(`==> Downloading & verifying FFmpeg (${targetTriple})...`);
    await downloadAndVerifySha256(spec.url, archivePath, spec.archiveSha256);

    execFileSync('tar', ['-xf', archivePath, '-C', extractDir], { stdio: 'inherit' });
    const extractedBin = findFileNamedRecursive(extractDir, 'ffmpeg');
    if (!extractedBin) {
      throw new Error('Extracted FFmpeg tarball did not contain bin/ffmpeg');
    }

    const binDir = resolve('src-tauri/binaries');
    mkdirSync(binDir, { recursive: true });
    const stagedBin = join(binDir, `ffmpeg-${targetTriple}`);
    copyFileSync(extractedBin, stagedBin);
    chmodSync(stagedBin, 0o755);
    return stagedBin;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function readEmbeddedUpdateInfo(appImagePath) {
  try {
    const out = execFileSync('readelf', ['-p', '.upd_info', appImagePath], {
      encoding: 'utf8',
    });
    return out.includes('gh-releases-zsync') ? out : '';
  } catch {
    return '';
  }
}

async function resolveAppImageTool(appimageArch, workDir) {
  const cacheDir = join(process.env.HOME || '', '.cache/tauri');
  if (existsSync(cacheDir)) {
    const cached = findFileNamedRecursive(cacheDir, `appimagetool-${appimageArch}.AppImage`);
    if (cached) return cached;
  }
  const toolSpec = APPIMAGETOOL_1_9_1[appimageArch];
  if (!toolSpec) {
    throw new Error(`Unsupported AppImage architecture: ${appimageArch}`);
  }
  const toolPath = join(workDir, `appimagetool-${appimageArch}.AppImage`);
  console.log(`==> Downloading & verifying pinned appimagetool 1.9.1 (${appimageArch})...`);
  await downloadAndVerifySha256(toolSpec.url, toolPath, toolSpec.sha256);
  chmodSync(toolPath, 0o755);
  return toolPath;
}

function findFirstMatch(dir, predicate) {
  if (!existsSync(dir)) return null;
  const entry = readdirSync(dir, { withFileTypes: true }).find(predicate);
  return entry ? join(dir, entry.name) : null;
}

async function ensureAppImageUpdateAndZsync({ appimageDir, appimageArch, version, hasSigningKey }) {
  const appImagePath = findFirstMatch(
    appimageDir,
    (e) => e.isFile() && e.name.endsWith('.AppImage') && !e.name.startsWith('appimagetool'),
  );
  if (!appImagePath) {
    throw new Error(`No .AppImage artifact found inside ${appimageDir}`);
  }

  const fileName = basename(appImagePath);
  const zsyncPattern = `compress-io_*_${appimageArch}.AppImage.zsync`;
  const updateInfo = `gh-releases-zsync|${GITHUB_OWNER}|${GITHUB_REPO}|latest|${zsyncPattern}`;
  const expectedZsyncPath = `${appImagePath}.zsync`;

  const cwdZsyncPath = resolve(`${fileName}.zsync`);
  if (existsSync(cwdZsyncPath) && !existsSync(expectedZsyncPath)) {
    renameSync(cwdZsyncPath, expectedZsyncPath);
  }

  let repacked = false;
  if (!readEmbeddedUpdateInfo(appImagePath)) {
    const appDirPath = findFirstMatch(appimageDir, (e) => e.isDirectory() && e.name.endsWith('.AppDir'));
    if (!appDirPath) {
      throw new Error(`AppImage update info missing and .AppDir not found in ${appimageDir}`);
    }
    const toolWorkDir = mkdtempSync(join(tmpdir(), 'compress-io-appimagetool-'));
    try {
      const appimagetool = await resolveAppImageTool(appimageArch, toolWorkDir);
      console.log(`==> Embedding gh-releases-zsync metadata into ${fileName}...`);
      runCommand(
        appimagetool,
        ['--appimage-extract-and-run', '-u', updateInfo, appDirPath, appImagePath],
        {
          ...process.env,
          ARCH: appimageArch,
          APPIMAGE_EXTRACT_AND_RUN: '1',
        },
      );
      repacked = true;
    } finally {
      rmSync(toolWorkDir, { recursive: true, force: true });
    }
  }

  if (existsSync(cwdZsyncPath) && !existsSync(expectedZsyncPath)) {
    renameSync(cwdZsyncPath, expectedZsyncPath);
  }

  if (!existsSync(expectedZsyncPath)) {
    console.log(`==> Generating ${fileName}.zsync via zsyncmake...`);
    runCommand('zsyncmake', ['-u', fileName, '-o', expectedZsyncPath, appImagePath]);
  }

  if (!readEmbeddedUpdateInfo(appImagePath)) {
    throw new Error(`Verification failed: ${fileName} has no embedded .upd_info metadata`);
  }

  if (hasSigningKey && (repacked || !existsSync(`${appImagePath}.sig`))) {
    console.log(`==> Signing updated AppImage (.sig) for v${version}...`);
    signUpdaterArtifact(appImagePath, version);
  }
}

async function main() {
  const cliArgs = process.argv.slice(2);
  if (cliArgs.length === 0 || forwardNonBuildSubcommand(cliArgs)) {
    return;
  }

  const forwarded = cliArgs.slice(1);
  const hasSigningKey = hasTauriSigningKey();
  const isArm64 = process.arch === 'arm64';
  const targetTriple = isArm64 ? 'aarch64-unknown-linux-gnu' : 'x86_64-unknown-linux-gnu';
  const appimageArch = isArm64 ? 'aarch64' : 'x86_64';

  const conf = readTauriConfig();
  const version = conf.version;
  const zsyncPattern = `compress-io_*_${appimageArch}.AppImage.zsync`;
  const updateInfo = `gh-releases-zsync|${GITHUB_OWNER}|${GITHUB_REPO}|latest|${zsyncPattern}`;

  console.log('==> [1/4] Building lightweight Linux .deb package...');
  const debArgs = ['build', '-b', 'deb'];
  if (!hasSigningKey) {
    debArgs.push('--config', JSON.stringify({ bundle: { createUpdaterArtifacts: false } }));
  }
  debArgs.push(...forwarded);
  runCommand(process.execPath, [TAURI_CLI_BIN, ...debArgs]);

  let stagedFfmpeg = null;
  try {
    console.log('==> [2/4] Staging verified static FFmpeg sidecar for self-contained AppImage...');
    stagedFfmpeg = await stageLinuxFfmpegBinary(targetTriple);

    console.log('==> [3/4] Building self-contained Linux .AppImage...');
    const appImageConfig = {
      bundle: {
        externalBin: ['binaries/ffmpeg'],
        ...(hasSigningKey ? {} : { createUpdaterArtifacts: false }),
      },
    };
    const appImageArgs = ['build', '-b', 'appimage', '--config', JSON.stringify(appImageConfig), ...forwarded];
    runCommand(process.execPath, [TAURI_CLI_BIN, ...appImageArgs], {
      ...process.env,
      ARCH: appimageArch,
      APPIMAGE_EXTRACT_AND_RUN: '1',
      LDAI_UPDATE_INFORMATION: updateInfo,
    });
  } finally {
    if (stagedFfmpeg && existsSync(stagedFfmpeg)) {
      unlinkSync(stagedFfmpeg);
    }
  }

  console.log('==> [4/4] Verifying embedded zsync update info & .zsync asset...');
  await ensureAppImageUpdateAndZsync({
    appimageDir: resolve('src-tauri/target/release/bundle/appimage'),
    appimageArch,
    version,
    hasSigningKey,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
