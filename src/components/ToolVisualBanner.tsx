import { ArrowRight } from 'lucide-react'
import type { ToolId } from '../lib/types'

type StickerKind =
  | 'pdf'
  | 'pdf-multi'
  | 'pptx'
  | 'docx'
  | 'excel'
  | 'image'
  | 'txt'
  | 'zip'
  | 'sign'
  | 'watermark'
  | 'numbers'
  | 'crop'
  | 'rotate'
  | 'organize'
  | 'handout'
  | 'compress'
  | 'clean'
  | 'redact'
  | 'batch'

interface ToolFlowConfig {
  from: StickerKind
  fromLabel: string
  to: StickerKind
  toLabel: string
  hint: string
}

const TOOL_FLOWS: Record<ToolId, ToolFlowConfig> = {
  'batch-studio': {
    from: 'batch',
    fromLabel: 'Many Files',
    to: 'zip',
    toLabel: 'All Converted',
    hint: 'Drop multiple PPTX, Word, or PDF files at once and convert them all in 1 tap.',
  },
  merge: {
    from: 'pdf-multi',
    fromLabel: 'Multiple Files',
    to: 'pdf',
    toLabel: '1 Merged PDF',
    hint: 'Combine PDFs, scans, and photos into a single ordered PDF file.',
  },
  split: {
    from: 'pdf',
    fromLabel: 'Full PDF',
    to: 'zip',
    toLabel: 'Picked Pages',
    hint: 'Select only the pages you need or split every page into separate PDFs.',
  },
  compress: {
    from: 'pdf',
    fromLabel: 'Large File',
    to: 'compress',
    toLabel: 'Small & Fast',
    hint: 'Shrink PDFs and photos so they attach to emails and upload quickly.',
  },
  'pdf-to-image': {
    from: 'pdf',
    fromLabel: 'PDF Pages',
    to: 'image',
    toLabel: 'JPG / PNG',
    hint: 'Turn PDF pages into crisp images for slides, chats, or reports.',
  },
  'image-to-pdf': {
    from: 'image',
    fromLabel: 'JPG / PNG',
    to: 'pdf',
    toLabel: 'Print PDF',
    hint: 'Convert photos, receipts, and scans into a neat A4 or Letter PDF.',
  },
  'pptx-to-pdf': {
    from: 'pptx',
    fromLabel: 'PPTX Slides',
    to: 'pdf',
    toLabel: 'PDF Deck',
    hint: 'Turn PowerPoint (.pptx) presentations into a shareable PDF locally.',
  },
  'doc-to-pdf': {
    from: 'docx',
    fromLabel: 'Word / Notes',
    to: 'pdf',
    toLabel: 'Clean PDF',
    hint: 'Convert .docx, .txt, or .md notes into a formatted, printable PDF.',
  },
  'excel-studio': {
    from: 'excel',
    fromLabel: 'Excel / Word',
    to: 'pdf',
    toLabel: 'PDF / Word / XLSX',
    hint: 'Convert Excel (.xlsx / .csv) to PDF or Word tables, or turn Word (.docx) into Excel.',
  },
  'pdf-to-text': {
    from: 'pdf',
    fromLabel: 'PDF Document',
    to: 'txt',
    toLabel: 'Editable Text',
    hint: 'Pull text out of any PDF to copy-paste or save as .TXT / .MD.',
  },
  'handout-pdf': {
    from: 'pdf-multi',
    fromLabel: 'Many Slides',
    to: 'handout',
    toLabel: '2 / 4 / 6-Up',
    hint: 'Print 2, 4, or 6 pages on each sheet to save paper and ink.',
  },
  'flatten-pdf': {
    from: 'docx',
    fromLabel: 'Editable Form',
    to: 'clean',
    toLabel: 'Locked PDF',
    hint: 'Lock filled form fields permanently so nothing shifts when printed.',
  },
  organize: {
    from: 'pdf',
    fromLabel: 'Original Order',
    to: 'organize',
    toLabel: 'Reordered PDF',
    hint: 'Move, duplicate, rotate, or remove pages with live thumbnails.',
  },
  rotate: {
    from: 'pdf',
    fromLabel: 'Sideways Page',
    to: 'rotate',
    toLabel: 'Upright PDF',
    hint: 'Rotate individual pages or the whole document 90° left or right.',
  },
  sign: {
    from: 'pdf',
    fromLabel: 'Unsigned PDF',
    to: 'sign',
    toLabel: 'Signed PDF',
    hint: 'Draw or type your signature and click anywhere on the page to place it.',
  },
  watermark: {
    from: 'pdf',
    fromLabel: 'Plain File',
    to: 'watermark',
    toLabel: 'Stamped File',
    hint: 'Add a live-preview CONFIDENTIAL or DRAFT stamp across every page.',
  },
  'page-numbers': {
    from: 'pdf',
    fromLabel: 'Unnumbered',
    to: 'numbers',
    toLabel: 'Page 1 of N',
    hint: 'Stamp clean page numbers in any corner or center of every page.',
  },
  crop: {
    from: 'pdf',
    fromLabel: 'Wide Margins',
    to: 'crop',
    toLabel: 'Trimmed PDF',
    hint: 'Drag a box over the preview to keep only the area you want.',
  },
  'edit-pdf': {
    from: 'pdf',
    fromLabel: 'Original PDF',
    to: 'sign',
    toLabel: 'Edited PDF',
    hint: 'Add text notes, highlights, whiteout boxes, or freehand drawings.',
  },
  'pdf-forms': {
    from: 'docx',
    fromLabel: 'Blank Form',
    to: 'clean',
    toLabel: 'Filled Form',
    hint: 'Fill interactive PDF text fields, checkboxes, and dropdowns cleanly.',
  },
  'compare-pdf': {
    from: 'pdf',
    fromLabel: 'Version A',
    to: 'pdf-multi',
    toLabel: 'Diff Report',
    hint: 'Compare two PDF versions side by side with visual pixel & text diffs.',
  },
  'repair-pdf': {
    from: 'pdf',
    fromLabel: 'Damaged PDF',
    to: 'clean',
    toLabel: 'Repaired PDF',
    hint: 'Rebuild corrupted PDF structures and recover readable pages.',
  },
  'unlock-pdf': {
    from: 'redact',
    fromLabel: 'Locked PDF',
    to: 'clean',
    toLabel: 'Unlocked PDF',
    hint: 'Remove print/copy restrictions or unlock a password-protected PDF.',
  },
  'lock-files': {
    from: 'pdf-multi',
    fromLabel: 'Any File',
    to: 'redact',
    toLabel: 'Password Locked',
    hint: 'Lock PDFs with a password or encrypt Word, Excel, PPTX & photos with AES-256.',
  },
  metadata: {
    from: 'pdf',
    fromLabel: 'Hidden EXIF/XMP',
    to: 'clean',
    toLabel: 'Clean & Verified',
    hint: 'Inspect and erase hidden author names, GPS tags, and edit history.',
  },
  redact: {
    from: 'pdf',
    fromLabel: 'Sensitive Info',
    to: 'redact',
    toLabel: 'Pixel-Burned',
    hint: 'Permanently black out private text so it can never be copied out.',
  },
}

const STICKER_PALETTE: Record<
  StickerKind,
  { top: string; bottom: string; fold: string; badgeBg: string; badgeText: string; label: string }
> = {
  pdf: {
    top: '#ff6b6b',
    bottom: '#dc2626',
    fold: '#fca5a5',
    badgeBg: '#ffffff',
    badgeText: '#dc2626',
    label: 'PDF',
  },
  'pdf-multi': {
    top: '#fb7185',
    bottom: '#e11d48',
    fold: '#fda4af',
    badgeBg: '#ffffff',
    badgeText: '#be123c',
    label: 'FILES',
  },
  pptx: {
    top: '#fb923c',
    bottom: '#ea580c',
    fold: '#fed7aa',
    badgeBg: '#ffffff',
    badgeText: '#c2410c',
    label: 'PPTX',
  },
  docx: {
    top: '#60a5fa',
    bottom: '#2563eb',
    fold: '#bfdbfe',
    badgeBg: '#ffffff',
    badgeText: '#1d4ed8',
    label: 'DOCX',
  },
  excel: {
    top: '#4ade80',
    bottom: '#16a34a',
    fold: '#bbf7d0',
    badgeBg: '#ffffff',
    badgeText: '#15803d',
    label: 'XLSX',
  },
  image: {
    top: '#fbbf24',
    bottom: '#d97706',
    fold: '#fde68a',
    badgeBg: '#ffffff',
    badgeText: '#b45309',
    label: 'IMG',
  },
  txt: {
    top: '#22d3ee',
    bottom: '#0891b2',
    fold: '#a5f3fc',
    badgeBg: '#ffffff',
    badgeText: '#0e7490',
    label: 'TXT',
  },
  zip: {
    top: '#a78bfa',
    bottom: '#7c3aed',
    fold: '#ddd6fe',
    badgeBg: '#ffffff',
    badgeText: '#6d28d9',
    label: 'ZIP',
  },
  sign: {
    top: '#a855f7',
    bottom: '#7e22ce',
    fold: '#e9d5ff',
    badgeBg: '#ffffff',
    badgeText: '#7e22ce',
    label: 'SIGN',
  },
  watermark: {
    top: '#c084fc',
    bottom: '#9333ea',
    fold: '#f3e8ff',
    badgeBg: '#ffffff',
    badgeText: '#7e22ce',
    label: 'STAMP',
  },
  numbers: {
    top: '#38bdf8',
    bottom: '#0284c7',
    fold: '#bae6fd',
    badgeBg: '#ffffff',
    badgeText: '#0369a1',
    label: '1-2-3',
  },
  crop: {
    top: '#2dd4bf',
    bottom: '#0d9488',
    fold: '#99f6e4',
    badgeBg: '#ffffff',
    badgeText: '#0f766e',
    label: 'CROP',
  },
  rotate: {
    top: '#60a5fa',
    bottom: '#2563eb',
    fold: '#bfdbfe',
    badgeBg: '#ffffff',
    badgeText: '#1d4ed8',
    label: '90°',
  },
  organize: {
    top: '#818cf8',
    bottom: '#4f46e5',
    fold: '#c7d2fe',
    badgeBg: '#ffffff',
    badgeText: '#4338ca',
    label: 'SORT',
  },
  handout: {
    top: '#a78bfa',
    bottom: '#6d28d9',
    fold: '#ddd6fe',
    badgeBg: '#ffffff',
    badgeText: '#5b21b6',
    label: '4-UP',
  },
  compress: {
    top: '#34d399',
    bottom: '#059669',
    fold: '#a7f3d0',
    badgeBg: '#ffffff',
    badgeText: '#047857',
    label: 'MINI',
  },
  clean: {
    top: '#2dd4bf',
    bottom: '#059669',
    fold: '#a7f3d0',
    badgeBg: '#ffffff',
    badgeText: '#047857',
    label: 'CLEAN',
  },
  redact: {
    top: '#f43f5e',
    bottom: '#be123c',
    fold: '#fecdd3',
    badgeBg: '#0f172a',
    badgeText: '#ffffff',
    label: 'HIDE',
  },
  batch: {
    top: '#f472b6',
    bottom: '#db2777',
    fold: '#fbcfe8',
    badgeBg: '#ffffff',
    badgeText: '#be185d',
    label: 'BULK',
  },
}

function StickerGraphic({ kind, uid }: { kind: StickerKind; uid: string }) {
  const p = STICKER_PALETTE[kind]
  const gradId = `sticker-grad-${uid}-${kind}`
  const isStacked = kind === 'pdf-multi' || kind === 'batch'

  return (
    <svg
      width="74"
      height="74"
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="sticker-svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="16" y1="8" x2="64" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.top} />
          <stop offset="100%" stopColor={p.bottom} />
        </linearGradient>
      </defs>

      {isStacked && (
        <rect
          x="10"
          y="14"
          width="46"
          height="56"
          rx="10"
          fill={p.fold}
          opacity="0.7"
          transform="rotate(-7 33 42)"
        />
      )}

      {/* Main glossy 3D sticker document */}
      <path
        d="M18 10C18 6.68629 20.6863 4 24 4H48L64 20V66C64 69.3137 61.3137 72 58 72H24C20.6863 72 18 69.3137 18 66V10Z"
        fill={`url(#${gradId})`}
      />

      {/* Glossy highlight */}
      <path
        d="M24 6H47L62 21V30C46 25 31 28 19 36V10C19 7.79086 21.7909 6 24 6Z"
        fill="#ffffff"
        opacity="0.18"
      />

      {/* Folded corner */}
      <path d="M48 4L64 20H52C49.7909 20 48 18.2091 48 16V4Z" fill={p.fold} />

      {/* Subtle document lines */}
      <rect x="26" y="25" width="20" height="3.5" rx="1.75" fill="#ffffff" opacity="0.65" />
      <rect x="26" y="32" width="28" height="3.5" rx="1.75" fill="#ffffff" opacity="0.45" />

      {/* Crisp sticker pill badge */}
      <rect x="23" y="45" width="36" height="16" rx="5" fill={p.badgeBg} />
      <text
        x="41"
        y="56"
        textAnchor="middle"
        fill={p.badgeText}
        fontSize="9.5"
        fontWeight="800"
        fontFamily="Inter, -apple-system, sans-serif"
        letterSpacing="0.4"
      >
        {p.label}
      </text>
    </svg>
  )
}

export function ToolVisualBanner({ toolId }: { toolId: ToolId }) {
  const flow = TOOL_FLOWS[toolId]
  return (
    <div className="tool-visual-banner" aria-label="Tool visual guide">
      <div className="tool-visual-banner__flow">
        <div className="sticker-node">
          <StickerGraphic kind={flow.from} uid={`${toolId}-from`} />
          <span className="sticker-node__caption">{flow.fromLabel}</span>
        </div>

        <div className="flow-arrow" aria-hidden="true">
          <span className="flow-arrow__line" />
          <span className="flow-arrow__circle">
            <ArrowRight size={16} />
          </span>
        </div>

        <div className="sticker-node">
          <StickerGraphic kind={flow.to} uid={`${toolId}-to`} />
          <span className="sticker-node__caption">{flow.toLabel}</span>
        </div>
      </div>

      <div className="tool-visual-banner__info">
        <span className="tool-visual-banner__tag">Quick Visual Guide</span>
        <p className="tool-visual-banner__hint">{flow.hint}</p>
      </div>
    </div>
  )
}
