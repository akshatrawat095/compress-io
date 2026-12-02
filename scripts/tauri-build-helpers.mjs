import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const TAURI_CLI_BIN = resolve('node_modules/@tauri-apps/cli/tauri.js');

export function runCommand(cmd, args, env = process.env) {
  execFileSync(cmd, args, { stdio: 'inherit', env });
}

export function readTauriConfig() {
  return JSON.parse(readFileSync(resolve('src-tauri/tauri.conf.json'), 'utf8'));
}

export function hasTauriSigningKey() {
  return Boolean(
    process.env.TAURI_SIGNING_PRIVATE_KEY || process.env.TAURI_SIGNING_PRIVATE_KEY_PATH,
  );
}

export function forwardNonBuildSubcommand(cliArgs) {
  if (cliArgs[0] !== 'build') {
    runCommand(process.execPath, [TAURI_CLI_BIN, ...cliArgs]);
    return true;
  }
  return false;
}

export function signUpdaterArtifact(filePath, version) {
  if (!hasTauriSigningKey()) {
    return false;
  }
  runCommand(process.execPath, [TAURI_CLI_BIN, 'signer', 'sign', '--app-version', version, filePath]);
  return true;
}
