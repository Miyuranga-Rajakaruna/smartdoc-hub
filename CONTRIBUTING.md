# Contributing to ZeroTrace PDF

Thank you for helping make privacy-first document tools free and accessible to everyone!

## Privacy & Security First Rule

ZeroTrace PDF must **never** transmit user files, filenames, metadata, or telemetry over the network. Any PR that adds external analytics, third-party CDN script/worker loads, or remote API calls for document processing will be rejected.

## Development Setup

```bash
npm install
npm run dev
```

Before opening a Pull Request, please run:

```bash
npm test
npm run lint
npm run build
```

## Great Areas for Contributors

- **Internationalization (i18n):** Localize UI strings for non-English speakers worldwide.
- **Accessibility (WCAG):** Keyboard-accessible page reordering and screen-reader announcements.
- **PDF & Image Features:**
  - Rotate / delete individual pages inside Merge & Split
  - Auto-detect sensitive patterns (emails, phone numbers, credit card patterns) on PDF text layers to suggest redaction boxes
  - Dark/light theme toggle
  - PWA / Service Worker manifest for full installable offline desktop/mobile use
- **Automated Tests:** Expand Vitest coverage for edge-case PDFs, WebP metadata chunks, and browser integration tests.

## Pull Request Process

1. Fork the repository and create a feature branch (`git checkout -b feat/my-improvement`).
2. Keep changes focused and add unit tests for new library logic in `src/lib/__tests__/`.
3. Ensure `npm test`, `npm run lint`, and `npm run build` pass cleanly.
4. Open a PR describing what changed and why.
