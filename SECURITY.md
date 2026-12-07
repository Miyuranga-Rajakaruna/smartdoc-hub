# Security & Privacy Policy

## Local-Only Processing Guarantee

ZeroTrace PDF processes all PDFs and images strictly in client-side browser memory (`ArrayBuffer`, `Uint8Array`, `<canvas>`, and local Web Workers). No files are ever uploaded to any server.

## Reporting a Vulnerability

If you discover a privacy leak, metadata-stripping bypass, incomplete redaction edge case, or XSS issue:

1. **Do not** open a public issue with sensitive exploit details.
2. Use GitHub's **Private Vulnerability Reporting** (Security Advisories) on the repository, or contact the maintainer directly.
3. Include clear reproduction steps and sample non-sensitive test files if possible.
