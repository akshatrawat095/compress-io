# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Supported |
| < 0.1   | Unsupported |

---

## Security Architecture

Compress I/O runs locally and keeps builds verifiable from source commit to packaged binary:

1. **Local Engine Isolation (`-protocol_whitelist`):**
   - Native media engines (FFmpeg) are restricted via `-protocol_whitelist file,crypto,data,pipe`.
   - Network URLs and nested protocols (such as `http://`, `subfile:`, `concat:`) are rejected at the FFmpeg layer to prevent SSRF or unintended remote access.

2. **Binary Provenance & Attestations (SLSA Level 3):**
   - Official releases are attested with **Sigstore** and verified via GitHub OIDC.
   - Verify any downloaded installer using the GitHub CLI:
     ```bash
     gh attestation verify <installer-binary> -R akshatrawat095/compress-io
     ```

3. **Software Bill of Materials (SBOM):**
   - Every official release publishes an SPDX JSON SBOM (`compress-io-sbom.spdx.json`) listing packaged dependencies.

4. **CI/CD Supply Chain Controls:**
   - **StepSecurity `harden-runner`:** Audits outbound connections from Linux CI runners.
   - **Dependency Audits:** Automated `npm audit` and `cargo audit` checks in CI.
   - **OpenSSF Scorecard:** Weekly automated repository security checks.
   - **Commit SHA Pinning:** GitHub Actions workflows pin actions to full 40-character commit SHAs.

---

## Reporting a Vulnerability

If you discover a security vulnerability in Compress I/O, **please do NOT open a public GitHub issue.**

Report it privately using [**GitHub Security Advisories**](https://github.com/akshatrawat095/compress-io/security/advisories/new).

### What to include

- A clear description of the vulnerability
- Steps to reproduce the issue
- Affected version(s)
- Potential impact

### Response timeline

- **Acknowledgment** within **48 hours**
- **Status update** within **7 days**
- Accepted issues are patched in the next release; declined reports receive an explanation.

---

> **Proprietary Notice:** Compress I/O is proprietary, closed-source software governed by [LICENSE](LICENSE) (`Copyright (c) 2026 Akshat Rawat. All Rights Reserved.`). Reporting a vulnerability does not grant rights to the source code.
