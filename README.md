# SmartDoc Hub

**A 100% client-side, privacy-first PDF & Image Toolkit.**
Merge, split, compress, watermark, audit & strip hidden metadata, and permanently redact sensitive PDFs and images locally in your browser—**nothing ever gets uploaded to a server**.

---

## Why SmartDoc Hub?

Most "free PDF" websites upload your personal tax forms, IDs, contracts, medical records, and photos to remote servers, put paywalls or watermarks on downloads, or perform fake redactions that leave underlying text copy-pasteable.

SmartDoc Hub runs **entirely in browser RAM** using open-source web standards:
- **Zero Server Uploads:** No backend API, no file storage, no analytics, no telemetry.
- **Bundled Local Worker:** Mozilla's `pdfjs-dist` worker is bundled directly in the static assets—no external CDN calls, works offline after page load.
- **True Pixel-Burn Redaction:** Redacted PDF pages are rasterized to high-DPI canvas pixels with solid fills burned directly into the image buffer before rebuilding the PDF, ensuring hidden text cannot be selected or recovered.
- **Verifiable Metadata Scrubbing:** Audits PDF Info dictionaries, XMP XML streams, `/PieceInfo`, JPEG EXIF/GPS/XMP/IPTC, PNG `tEXt`/`iTXt`/`eXIf`, and WebP chunks—then re-inspects the output file to prove `0` metadata entries remain.

---

## Included Tools

1. **Merge PDFs & Images** — Combine multiple PDFs, PNGs, JPEGs, and WebP images in any order with optional metadata stripping.
2. **Split & Extract Pages** — Preview live page thumbnails, select pages or enter ranges (`1-3, 5`), extract into one PDF, or split into multiple PDFs inside a `.zip`.
3. **Compress PDF & Images** — Strong raster re-encoding (72 / 108 / 144 DPI + JPEG quality) or lossless PDF object-stream compaction; resize & convert images to WebP/JPEG/PNG while stripping EXIF.
4. **Watermark** — Live canvas preview for single centered stamps or tiled diagonal watermarks across all PDF pages or images.
5. **Inspect & Strip Hidden Metadata** — Deep binary & PDF metadata risk audit + one-click scrub + post-scrub verification report.
6. **True Pixel-Burn Redact** — Interactive mouse/touch drawing editor across multi-page PDFs and images with permanent raster flattening.

---

## Local Development

```bash
npm install
npm run dev
```

### Run Tests, Lint & Build

```bash
npm test
npm run lint
npm run build
```

---

## Free Hosting on GitHub Pages (\$0)

This repository includes `.github/workflows/ci-deploy.yml`:
1. Push this project to a public GitHub repository (`main` branch).
2. In GitHub **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Every push to `main` automatically runs tests, linting, builds `dist/`, and deploys to GitHub Pages for free.

---

## Contributing

Contributions are warmly welcomed! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and starter ideas.

## License

[MIT](LICENSE)
