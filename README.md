# SmartDoc Hub

**A 100% client-side, privacy-first Office Document & PDF Studio.**
Convert, merge, split, compress, sign, edit, compare, repair, lock, strip hidden metadata, and permanently redact PDFs, Word, Excel, PowerPoint, and image files locally in your browser—with **zero server uploads**.

---

## Why SmartDoc Hub?

Most online document websites upload your tax forms, IDs, contracts, assignments, and spreadsheets to remote servers or lock features behind paywalls.

SmartDoc Hub runs **entirely in browser RAM** using open-source web standards:
- **Zero Server Uploads:** No backend API, no file storage, no analytics, no telemetry.
- **Bundled Local Worker:** Mozilla's `pdfjs-dist` worker is bundled directly in the static assets, working offline after page load.
- **Chained No-Reupload Workflow:** Carry the output of one tool (e.g., *Merge → Sign → Page Numbers → Compress → Lock*) directly into the next tool in memory.
- **One-Tap Bulk Batch Studio:** Convert or compress dozens of PDFs, `.pptx` decks, `.docx` files, `.xlsx` sheets, or images at once into a single `.zip` archive.
- **True Pixel-Burn Redaction & AES-256 Encryption:** Permanently rasterizes redacted PDF pages so hidden text cannot be copied, and locks files locally with password-protected PDF encryption or AES-256-GCM vaults.

---

## Included Tools (26 Total)

- **Bulk & Convert:** Bulk Batch Studio (One-Tap Multi-File), PPTX to PDF, Word / Notes (`.docx`/`.txt`/`.md`) to PDF, Excel (`.xlsx`/`.csv`) ↔ Word & PDF, PDF to Word (`.docx` Editable Tables or Exact Visual Look) / Excel (`.xlsx`/`.csv`) / Text, PDF to JPG / PNG, JPG / PNG to PDF.
- **Organize & Print:** Merge PDF, Split PDF, Organize Pages (reorder/copy/delete), Rotate PDF, Handout Maker (2 / 4 / 6 slides per sheet).
- **Edit & Sign:** Sign PDF (draw or type), Edit PDF (text, highlight, whiteout, draw), PDF Forms Filler, Watermark, Page Numbers, Crop PDF.
- **Optimize & Security:** Compress PDF & Images, Repair PDF, Flatten Forms & Clean, Compare Two PDFs (visual pixel + text diff), Lock PDF & Files (Password PDF / AES-256), Unlock PDF, Strip Metadata (EXIF/XMP audit & scrub), True Pixel-Burn Redact.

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
1. Push this project to your public GitHub repository (`main` branch).
2. In GitHub **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Every push to `main` automatically runs tests, linting, builds `dist/`, and deploys to GitHub Pages for free.

---

## Contributing

Contributions are warmly welcomed! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

[MIT](LICENSE)
