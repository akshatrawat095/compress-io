<div align="center">
  
  <img src="https://raw.githubusercontent.com/akshatrawat095/compress-io/main/src-tauri/icons/128x128.png" alt="Compress I/O Logo" width="112" />

  <h1>Compress I/O</h1>
  
  **Minimalist, Local-First Media Compression. Built for Speed, Accuracy & Zero System Lag.**
  
  <p align="center">
    <a href="https://github.com/akshatrawat095/compress-io/releases/latest"><img alt="Latest Release" src="https://img.shields.io/github/v/release/akshatrawat095/compress-io?style=for-the-badge&color=424F3C&labelColor=0E130F" /></a>
    <a href="https://github.com/akshatrawat095/compress-io/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/akshatrawat095/compress-io/total?style=for-the-badge&color=666B54&labelColor=0E130F" /></a>
    <a href="https://github.com/akshatrawat095/compress-io/blob/main/LICENSE"><img alt="License: Proprietary" src="https://img.shields.io/badge/License-Proprietary_(All_Rights_Reserved)-8AA282?style=for-the-badge&labelColor=0E130F" /></a>
    <a href="https://github.com/akshatrawat095/compress-io"><img alt="Platform" src="https://img.shields.io/badge/Platform-Win%20%7C%20Mac%20%7C%20Linux-666B54?style=for-the-badge&labelColor=0E130F" /></a>
    <a href="https://github.com/akshatrawat095/compress-io/security"><img alt="Supply Chain Security" src="https://img.shields.io/badge/Supply_Chain-SLSA_Level_3-424F3C?style=for-the-badge&labelColor=0E130F" /></a>
  </p>

  <p align="center">
    <a href="https://securityscorecards.dev/viewer/?uri=github.com/akshatrawat095/compress-io"><img alt="OpenSSF Scorecard" src="https://api.securityscorecards.dev/projects/github.com/akshatrawat095/compress-io/badge" /></a>
    <a href="https://www.bestpractices.dev/projects/16042"><img alt="OpenSSF Best Practices" src="https://www.bestpractices.dev/projects/16042/badge" /></a>
  </p>

  <p align="center">
    <i>No Cloud. No Clutter. No Foreground Lag.</i>
  </p>
  
</div>

---

<br />

## Overview

**Compress I/O** is an offline desktop compressor for video, images, and audio built with **Tauri v2, Rust, and React**. Drop in individual files or mixed queues — it probes stream metadata and hardware capabilities on device, throttles background FFmpeg processes so the desktop stays responsive, and targets compact HEVC, VP9, WebP, JPG, and Opus/AAC output without uploading anything to external servers.

<br />

## Capabilities (`v0.1.65`)

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <h3>Hybrid GPU + Dual-Engine Batching</h3>
      Probes encoder support on launch and selects across <b>NVIDIA NVENC</b>, <b>Intel QuickSync</b>, <b>AMD VCN</b>, <b>Apple VideoToolbox</b>, <b>Linux VAAPI</b>, or <b>Tuned CPU</b> (<code>libx265</code>). On systems with an NVIDIA dGPU, multi-video queues split across GPU and CPU concurrently; image batches run up to 3 parallel workers.
    </td>
    <td width="50%" valign="top">
      <h3>Adaptive Quality &amp; Rate Capping</h3>
      Inspects resolution, bitrate, and audio presence via FFmpeg before choosing quality presets. High-bitrate and 4K clips preserve detail, while low-bitrate GPU encodes (<code>&lt; 3500 kbps</code>) apply VBR <code>-maxrate</code> bounds so small inputs do not grow in size.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>OS &amp; Disk I/O Pacing</h3>
      Background workers run at <code>BELOW_NORMAL</code> CPU priority with <b>Windows Low Disk I/O priority</b> (and <code>renice</code> / <code>ionice</code> on macOS and Linux), alongside bounded <code>libx265</code> thread pools (<code>no-sao=1</code>, capped <code>frame-threads</code>).
    </td>
    <td width="50%" valign="top">
      <h3>2-Pass Target Size &amp; Live ETA</h3>
      Hit specific file size budgets (<code>KB</code> / <code>MB</code> / <code>GB</code>) via <b>2-pass HEVC / VP9</b> rate control and binary-search image quantization. Telemetry streams every 250ms to estimate remaining time smoothly across passes.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Clear Diagnostics</h3>
      Common FFmpeg and OS failures (missing source paths, unreachable bitrate floors, lossless target-size mismatches, hardware encoder errors) map to readable recovery guidance with raw logs tucked in a toggle.
    </td>
    <td width="50%" valign="top">
      <h3>Offline &amp; Verifiable</h3>
      <b>No telemetry or remote uploads.</b> FFmpeg invokes only local protocols (<code>file,crypto,data,pipe</code>) to prevent SSRF, and official installers publish Sigstore SLSA Level 3 provenance and an SPDX SBOM.
    </td>
  </tr>
</table>

<br />

## Interface & Controls

- **Focused Controls:** Single toggle for `HYBRID ENGINE` (displays your detected GPU or `Tuned CPU`), `Output Dimensions` when images are queued, optional `TARGET SIZE`, and `START COMPRESS`.
- **Light & Dark Themes:** Warm cream palette (`#F2F0EB`, `#666B54`, `#424F3C`) and obsidian dark mode (`#0E130F`, `#8AA282`) paired with readable monospaced progress metrics.
- **Signed Auto-Updater:** Fetches release manifests (`latest.json`) from GitHub Releases with Minisign Ed25519 signature checks and in-app changelog notes.

<br />

## Supported Formats & Encoders

| Category | Formats | Strategy |
| :--- | :--- | :--- |
| **Video (General / 4K)** | `.mp4`, `.mkv`, `.mov`, `.avi`, `.flv`, `.ts`, `.m4v`, `.wmv` | HEVC (`hvc1` · Hardware encoder or 2-Pass / CRF `libx265` + `+faststart`) |
| **Web Video** | `.webm`, `.ogv` | `libvpx-vp9` + `libopus` (`.webm`), `libtheora` + `libvorbis` (`.ogv`) |
| **Animated GIF** | `.gif` | Two-stage Lanczos scaling + diff palette generation (`palettegen` / `paletteuse`) |
| **Images** | `.jpg`, `.jpeg`, `.png`, `.webp`, `.bmp`, `.tiff` | Parallel Lanczos resizing & adaptive or target-size compression |
| **Audio** | `.mp3`, `.wav`, `.flac`, `.aac`, `.m4a`, `.ogg`, `.opus`, `.wma` | `libmp3lame`, `aac`, `libopus` scaled to source bitrate |

<br />

## Supply Chain & Security

Compress I/O releases include **SLSA Level 3** build provenance so installers can be verified against the exact source commit.

```mermaid
flowchart LR
    A["Source Integrity<br/>OpenSSF Scorecard · SHA-Pinned Actions"]
    --> B["CI Hardening<br/>StepSecurity eBPF · Dependency Audits"]
    --> C["Signed Releases<br/>Sigstore SLSA L3 · SPDX SBOM · Minisign"]
    --> D["Local Execution<br/>FFmpeg Protocol Allowlist · Offline"]

    style A fill:#0E130F,stroke:#8AA282,stroke-width:2px,color:#F2F0EB
    style B fill:#0E130F,stroke:#9DB290,stroke-width:2px,color:#F2F0EB
    style C fill:#0E130F,stroke:#666B54,stroke-width:2px,color:#F2F0EB
    style D fill:#0E130F,stroke:#424F3C,stroke-width:2px,color:#F2F0EB
```

> [!TIP]
> ### Verify Binary Authenticity
> Confirm that a downloaded installer matches an official GitHub Actions build:
> ```bash
> gh attestation verify compress-io_0.1.65_x64-setup.exe -R akshatrawat095/compress-io
> ```

### Security Matrix

| Layer | Control | Mechanism | Status |
| :--- | :--- | :--- | :---: |
| **Build Provenance** | Sigstore + GitHub OIDC | Cryptographic attestations linking binaries to git tag/commit | ![SLSA Level 3](https://img.shields.io/badge/SLSA-Level_3-424F3C?style=flat-square) |
| **Software Inventory** | SPDX Standard (`.spdx.json`) | Machine-readable dependency manifest attached to releases | ![SPDX](https://img.shields.io/badge/SPDX-Included-666B54?style=flat-square) |
| **CI Runner Defense** | StepSecurity `harden-runner` | Kernel eBPF runtime egress monitoring on Linux runners | ![eBPF Active](https://img.shields.io/badge/eBPF-Active-424F3C?style=flat-square) |
| **Engine Sandbox** | Protocol Allowlist | FFmpeg locked to `file,crypto,data,pipe` only | ![Hardened](https://img.shields.io/badge/Sandbox-Enforced-666B54?style=flat-square) |
| **Static & CVE Audits** | CodeQL + `npm audit` + `cargo audit` | Continuous scanning across PRs and dependencies | ![Zero CVEs](https://img.shields.io/badge/Security-Audited-424F3C?style=flat-square) |
| **Auto-Updater Crypto** | Minisign Ed25519 | Signed update bundles verified via embedded public key | ![Verified](https://img.shields.io/badge/Crypto-Ed25519-8AA282?style=flat-square) |

<br />

## Installation

<div align="center">
  <a href="https://github.com/akshatrawat095/compress-io/releases/latest">
    <img src="https://img.shields.io/badge/Download_Windows_(x64_%2F_ARM64)-424F3C?style=for-the-badge&logo=windows&logoColor=F2F0EB" />
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/akshatrawat095/compress-io/releases/latest">
    <img src="https://img.shields.io/badge/Download_macOS_(Apple_Silicon)-666B54?style=for-the-badge&logo=apple&logoColor=F2F0EB" />
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/akshatrawat095/compress-io/releases/latest">
    <img src="https://img.shields.io/badge/Download_Linux_(x64_%2F_ARM64)-8AA282?style=for-the-badge&logo=linux&logoColor=0E130F" />
  </a>
</div>

1. Open [**Latest Release**](https://github.com/akshatrawat095/compress-io/releases/latest).
2. Download the package for your platform:
   - **Windows (`x64` / `ARM64`):** `compress-io_<version>_*-setup.exe`
   - **macOS (Apple Silicon `arm64`):** `compress-io_<version>_aarch64.dmg`
   - **Linux (`amd64` / `arm64`):** `.deb` or `.AppImage`
3. Launch and queue files.

> **Note for macOS users:** Public releases are not currently notarized with an Apple Developer ID, so Gatekeeper warns on first launch. Open via **Right-Click -> Open** or run `xattr -cr /Applications/compress-io.app` once after copying to `Applications`.

<br />

## Stack

- **Frontend:** React 19 + Vite 7 + Tailwind CSS v4 + Framer Motion
- **Backend:** Rust + Tauri v2 (`tauri-plugin-shell`, `tauri-plugin-dialog`, `tauri-plugin-updater`, `tauri-plugin-process`, `tauri-plugin-notification`)
- **Media Engine:** Verified FFmpeg binary cached locally with automatic hardware encoder detection

<br />

## FAQ & Troubleshooting

<details>
<summary><b>When should I keep HYBRID ENGINE ON vs toggle it OFF (Tuned CPU)?</b></summary>
<br>
<ul>
  <li><b>HYBRID ENGINE ON (Default):</b> Best for speed, 4K video, and multi-video batches — delegates encoding to hardware media engines while keeping the desktop responsive.</li>
  <li><b>HYBRID ENGINE OFF (<code>Tuned CPU</code>):</b> Best with <b>Target Size</b> when you need strict MB/KB accuracy (2-pass <code>libx265</code>) or maximum compression efficiency for archival storage.</li>
</ul>
</details>

<details>
<summary><b>Why does Windows Task Manager show low "3D" GPU usage during compression?</b></summary>
<br>
Hardware video encoding runs on a dedicated media block rather than the 3D shader core. In <b>Task Manager -> Performance -> GPU</b>, switch one graph dropdown from <code>3D</code> to <b>Video Encode</b> to monitor it directly. On laptops, plugged-in power keeps the discrete GPU active.
</details>

<details>
<summary><b>macOS says "compress-io is damaged and can't be opened."</b></summary>
<br>
Apple Gatekeeper quarantines unsigned downloads. The archive can be verified with GitHub Sigstore attestations; after moving it to <code>/Applications</code>, run:
<br><br>
<code>xattr -cr /Applications/compress-io.app</code>
</details>

<details>
<summary><b>Why did Target Size finish slightly below my target MB/KB?</b></summary>
<br>
If an image hits maximum encoder quality or a video already fits below the bitrate threshold without using the full byte budget, Compress I/O keeps the smaller output instead of padding bytes.
</details>

<br />

## License & Usage Terms

**Compress I/O is proprietary, closed-source software — it is NOT open source.**

- **Copyright:** `Copyright (c) 2026 Akshat Rawat. All Rights Reserved.` See [LICENSE](LICENSE) for full terms.
- **All Versions Covered:** These proprietary terms govern all past, current, and future versions, releases, tags, and commits in this repository (no open-source license was ever granted for earlier releases).
- **Source Code:** Viewing this repository on GitHub does **not** grant permission to copy, clone for use, modify, redistribute, bundle, sell, scrape for AI/ML training, or build derivative works from the codebase or assets without explicit written permission.
- **Official Binaries:** Installers published under [Releases](https://github.com/akshatrawat095/compress-io/releases) are strictly licensed for **personal, non-commercial end-user use only** (redistribution, mirroring, reverse engineering, and commercial deployment are prohibited without prior written authorization).
- **Third-Party Components:** Compress I/O runs separate third-party media binaries at runtime (such as FFmpeg, governed by GPL/LGPL), which remain licensed under their own respective upstream terms.

<br />

## Feedback, Security & Team

Bug reports, feature ideas, and private security reports are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) for guidelines and responsible vulnerability disclosure.

<div align="center">

  <p><b>Akshat Rawat</b> · Author</p>
  <p>
    <a href="https://github.com/akshatrawat095"><img alt="Akshat Rawat on GitHub" src="https://img.shields.io/badge/GitHub-akshatrawat095-424F3C?style=for-the-badge&logo=github&labelColor=0E130F" /></a>
    <a href="https://x.com/AkshatRawat20"><img alt="Akshat Rawat on X" src="https://img.shields.io/badge/-@AkshatRawat20-000000?style=for-the-badge&logo=x&logoColor=white&labelColor=0E130F" /></a>
    <a href="https://instagram.com/error_on_first_tri3"><img alt="Akshat Rawat on Instagram" src="https://img.shields.io/badge/Instagram-@error__on__first__tri3-E4405F?style=for-the-badge&logo=instagram&logoColor=white&labelColor=0E130F" /></a>
  </p>

  <br />

  <p><b>Ishmeet Singh Sodhi</b> · Collaborator</p>
  <p>
    <a href="https://github.com/ISHMEETSINGHSODHI"><img alt="Ishmeet Singh Sodhi on GitHub" src="https://img.shields.io/badge/GitHub-ISHMEETSINGHSODHI-424F3C?style=for-the-badge&logo=github&labelColor=0E130F" /></a>
    <a href="https://x.com/IshmeetSingh_1"><img alt="Ishmeet Singh Sodhi on X" src="https://img.shields.io/badge/-@IshmeetSingh__1-000000?style=for-the-badge&logo=x&logoColor=white&labelColor=0E130F" /></a>
  </p>

</div>

---

<div align="center">
  <p>Built by <b><a href="https://github.com/akshatrawat095">Akshat Rawat</a></b> in collaboration with <b><a href="https://github.com/ISHMEETSINGHSODHI">Ishmeet Singh Sodhi</a></b> · All Rights Reserved</p>
</div>
