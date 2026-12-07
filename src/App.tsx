import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  ClipboardList,
  Crop,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  GitCompare,
  Grid2X2,
  Hash,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  Lock,
  Minimize2,
  Moon,
  Pencil,
  PenTool,
  Presentation,
  RotateCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stamp,
  Sun,
  Unlock,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import heroBgImg from './assets/hero-bg.jpg'
import heroToolkitImg from './assets/hero-toolkit.jpg'
import privacyLocalImg from './assets/privacy-local.jpg'
import { ConnectFooter } from './components/ConnectFooter'
import { ToolCardArtwork } from './components/ToolCardArtwork'
import { ToolVisualBanner } from './components/ToolVisualBanner'
import { BatchStudioTool } from './components/tools/BatchStudioTool'
import { ComparePdfTool } from './components/tools/ComparePdfTool'
import { CompressTool } from './components/tools/CompressTool'
import { CropTool } from './components/tools/CropTool'
import { DocToPdfTool } from './components/tools/DocToPdfTool'
import { EditPdfTool } from './components/tools/EditPdfTool'
import { ExcelStudioTool } from './components/tools/ExcelStudioTool'
import { FlattenTool } from './components/tools/FlattenTool'
import { HandoutTool } from './components/tools/HandoutTool'
import { ImageToPdfTool } from './components/tools/ImageToPdfTool'
import { LockFilesTool } from './components/tools/LockFilesTool'
import { MergeTool } from './components/tools/MergeTool'
import { MetadataTool } from './components/tools/MetadataTool'
import { OrganizeTool } from './components/tools/OrganizeTool'
import { PageNumbersTool } from './components/tools/PageNumbersTool'
import { PdfFormsTool } from './components/tools/PdfFormsTool'
import { PdfToImageTool } from './components/tools/PdfToImageTool'
import { PdfToTextTool } from './components/tools/PdfToTextTool'
import { PptxToPdfTool } from './components/tools/PptxToPdfTool'
import { RedactTool } from './components/tools/RedactTool'
import { RepairPdfTool } from './components/tools/RepairPdfTool'
import { RotateTool } from './components/tools/RotateTool'
import { SignTool } from './components/tools/SignTool'
import { SplitTool } from './components/tools/SplitTool'
import { UnlockPdfTool } from './components/tools/UnlockPdfTool'
import { WatermarkTool } from './components/tools/WatermarkTool'
import type { ToolId } from './lib/types'

type CategoryId = 'all' | 'organize' | 'convert' | 'edit' | 'security'

interface ToolMeta {
  id: ToolId
  label: string
  tagline: string
  description: string
  category: Exclude<CategoryId, 'all'>
  accent: string
  icon: ReactNode
}

const TOOLS: ToolMeta[] = [
  {
    id: 'batch-studio',
    label: 'Bulk Batch Studio',
    tagline: 'One-tap multi-file convert',
    description:
      'Drop many PPTX, Word, or PDF files together and convert all to PDF, Word (.docx), or Images in 1 tap.',
    category: 'convert',
    accent: '#ec4899',
    icon: <FolderArchive size={22} />,
  },
  {
    id: 'merge',
    label: 'Merge PDF',
    tagline: 'Combine files into one',
    description: 'Join multiple PDFs, scans, and photos into a single neat document.',
    category: 'organize',
    accent: '#ef4444',
    icon: <Layers size={22} />,
  },
  {
    id: 'split',
    label: 'Split PDF',
    tagline: 'Extract specific pages',
    description: 'Pick only the pages you need or save every page as its own PDF.',
    category: 'organize',
    accent: '#f97316',
    icon: <Scissors size={22} />,
  },
  {
    id: 'compress',
    label: 'Compress PDF',
    tagline: 'Shrink for email',
    description: 'Make large PDFs and photos smaller so they attach to emails fast.',
    category: 'security',
    accent: '#10b981',
    icon: <Minimize2 size={22} />,
  },
  {
    id: 'sign',
    label: 'Sign PDF',
    tagline: 'Draw or type signature',
    description: 'Sign contracts, forms, and approvals in seconds, with no printing needed.',
    category: 'edit',
    accent: '#8b5cf6',
    icon: <PenTool size={22} />,
  },
  {
    id: 'pdf-to-image',
    label: 'PDF to JPG / PNG',
    tagline: 'Save pages as pictures',
    description: 'Turn PDF pages into crisp images for slides, chats, or reports.',
    category: 'convert',
    accent: '#f59e0b',
    icon: <ImageIcon size={22} />,
  },
  {
    id: 'image-to-pdf',
    label: 'JPG / PNG to PDF',
    tagline: 'Turn photos into PDF',
    description: 'Convert receipts, IDs, and scanned photos into a clean A4/Letter PDF.',
    category: 'convert',
    accent: '#eab308',
    icon: <FileImage size={22} />,
  },
  {
    id: 'pptx-to-pdf',
    label: 'PPTX to PDF',
    tagline: 'PowerPoint slides to PDF',
    description: 'Convert lecture decks and office .pptx presentations into a PDF locally.',
    category: 'convert',
    accent: '#f97316',
    icon: <Presentation size={22} />,
  },
  {
    id: 'doc-to-pdf',
    label: 'Word / Notes to PDF',
    tagline: 'DOCX, TXT & MD to PDF',
    description: 'Turn Word (.docx), Markdown (.md), or text notes into a clean PDF.',
    category: 'convert',
    accent: '#2563eb',
    icon: <FileText size={22} />,
  },
  {
    id: 'excel-studio',
    label: 'Excel ↔ Word & PDF',
    tagline: 'XLSX / CSV ↔ Word & PDF',
    description: 'Convert Excel (.xlsx / .csv) to PDF or Word tables, or Word (.docx) to Excel.',
    category: 'convert',
    accent: '#16a34a',
    icon: <FileSpreadsheet size={22} />,
  },
  {
    id: 'pdf-to-text',
    label: 'Extract PDF Text',
    tagline: 'Copy or save as .TXT/.MD',
    description: 'Pull editable text out of reports, slides, and PDFs to paste anywhere.',
    category: 'convert',
    accent: '#0891b2',
    icon: <FileCode2 size={22} />,
  },
  {
    id: 'handout-pdf',
    label: 'Handout (2/4/6-Up)',
    tagline: 'Multiple pages per sheet',
    description: 'Print 2, 4, or 6 slides per sheet to save paper and ink when studying.',
    category: 'organize',
    accent: '#7c3aed',
    icon: <Grid2X2 size={22} />,
  },
  {
    id: 'flatten-pdf',
    label: 'Flatten Forms & Clean',
    tagline: 'Lock filled PDF forms',
    description: 'Lock filled form fields permanently and rebuild PDFs for smooth printing.',
    category: 'security',
    accent: '#059669',
    icon: <ShieldCheck size={22} />,
  },
  {
    id: 'organize',
    label: 'Organize Pages',
    tagline: 'Reorder, copy & delete',
    description: 'Move pages around, duplicate key sheets, or delete blank pages.',
    category: 'organize',
    accent: '#6366f1',
    icon: <LayoutGrid size={22} />,
  },
  {
    id: 'rotate',
    label: 'Rotate PDF',
    tagline: 'Fix sideways scans',
    description: 'Turn upside-down or sideways pages upright with one click.',
    category: 'organize',
    accent: '#3b82f6',
    icon: <RotateCw size={22} />,
  },
  {
    id: 'watermark',
    label: 'Watermark',
    tagline: 'Stamp Confidential / Draft',
    description: 'Add a clear text stamp like CONFIDENTIAL or DRAFT across every page.',
    category: 'edit',
    accent: '#a855f7',
    icon: <Stamp size={22} />,
  },
  {
    id: 'page-numbers',
    label: 'Page Numbers',
    tagline: 'Number every page',
    description: 'Add clean "Page 1 of 10" numbers to reports, manuals, and handouts.',
    category: 'edit',
    accent: '#0ea5e9',
    icon: <Hash size={22} />,
  },
  {
    id: 'crop',
    label: 'Crop PDF',
    tagline: 'Trim extra margins',
    description: 'Draw a box around what you want to keep and trim away wide borders.',
    category: 'edit',
    accent: '#06b6d4',
    icon: <Crop size={22} />,
  },
  {
    id: 'edit-pdf',
    label: 'Edit PDF',
    tagline: 'Text, highlight & draw',
    description: 'Add text notes, highlight lines, whiteout old text, or draw on any page.',
    category: 'edit',
    accent: '#a855f7',
    icon: <Pencil size={22} />,
  },
  {
    id: 'pdf-forms',
    label: 'PDF Forms',
    tagline: 'Fill & lock forms',
    description: 'Detect fillable form fields, enter details, and save or lock the form.',
    category: 'edit',
    accent: '#7c3aed',
    icon: <ClipboardList size={22} />,
  },
  {
    id: 'compare-pdf',
    label: 'Compare PDF',
    tagline: 'Spot version changes',
    description: 'Compare two PDF versions side by side with visual and text difference checks.',
    category: 'security',
    accent: '#ec4899',
    icon: <GitCompare size={22} />,
  },
  {
    id: 'repair-pdf',
    label: 'Repair PDF',
    tagline: 'Fix damaged PDFs',
    description: 'Rebuild corrupted PDF structures and recover readable pages cleanly.',
    category: 'security',
    accent: '#10b981',
    icon: <Wrench size={22} />,
  },
  {
    id: 'unlock-pdf',
    label: 'Unlock PDF',
    tagline: 'Remove print/open locks',
    description: 'Remove print/copy restrictions or unlock a password-protected PDF you own.',
    category: 'security',
    accent: '#2563eb',
    icon: <Unlock size={22} />,
  },
  {
    id: 'lock-files',
    label: 'Lock PDF & Files',
    tagline: 'Password & AES-256 lock',
    description: 'Password-protect PDFs or encrypt Word, Excel, PPTX & photos with AES-256.',
    category: 'security',
    accent: '#e11d48',
    icon: <Lock size={22} />,
  },
  {
    id: 'metadata',
    label: 'Strip Metadata',
    tagline: 'Remove hidden info',
    description: 'Check and erase hidden author names, GPS locations, and edit history.',
    category: 'security',
    accent: '#14b8a6',
    icon: <Sparkles size={22} />,
  },
  {
    id: 'redact',
    label: 'True Redact',
    tagline: 'Hide sensitive text',
    description: 'Permanently black out salaries, IDs, or addresses so nothing can be copied.',
    category: 'security',
    accent: '#e11d48',
    icon: <ShieldAlert size={22} />,
  },
]

type SourceKind = 'pdf' | 'pptx' | 'docx' | 'excel' | 'image' | 'bulk'

const SOURCE_OPTIONS: { id: SourceKind; label: string }[] = [
  { id: 'pdf', label: 'PDF' },
  { id: 'pptx', label: 'PowerPoint (.pptx)' },
  { id: 'docx', label: 'Word / Notes' },
  { id: 'excel', label: 'Excel (.xlsx / .csv)' },
  { id: 'image', label: 'Images (JPG/PNG)' },
  { id: 'bulk', label: 'Many Files (Bulk)' },
]

const SOURCE_ACTIONS: Record<SourceKind, { label: string; toolId: ToolId; accent: string }[]> = {
  pdf: [
    { label: 'Word (.docx)', toolId: 'pdf-to-text', accent: '#2563eb' },
    { label: 'Excel (.xlsx)', toolId: 'pdf-to-text', accent: '#16a34a' },
    { label: 'Excel (.csv)', toolId: 'pdf-to-text', accent: '#059669' },
    { label: 'JPG / PNG', toolId: 'pdf-to-image', accent: '#f59e0b' },
    { label: 'Edit / Highlight', toolId: 'edit-pdf', accent: '#a855f7' },
    { label: 'Fill Form', toolId: 'pdf-forms', accent: '#7c3aed' },
    { label: 'Sign PDF', toolId: 'sign', accent: '#8b5cf6' },
    { label: 'Compare 2 PDFs', toolId: 'compare-pdf', accent: '#ec4899' },
    { label: 'Compress', toolId: 'compress', accent: '#10b981' },
    { label: 'Repair', toolId: 'repair-pdf', accent: '#059669' },
    { label: 'Lock with Password', toolId: 'lock-files', accent: '#e11d48' },
    { label: 'Unlock', toolId: 'unlock-pdf', accent: '#2563eb' },
    { label: 'Split / Extract', toolId: 'split', accent: '#f97316' },
    { label: '4-Up Handout', toolId: 'handout-pdf', accent: '#7c3aed' },
    { label: 'Strip Metadata', toolId: 'metadata', accent: '#14b8a6' },
    { label: 'True Redact', toolId: 'redact', accent: '#e11d48' },
  ],
  pptx: [
    { label: 'Convert 1 PPTX → PDF', toolId: 'pptx-to-pdf', accent: '#f97316' },
    { label: 'Convert Many PPTX → PDFs (ZIP)', toolId: 'batch-studio', accent: '#ec4899' },
    { label: 'Combine PPTX Decks → 1 PDF', toolId: 'batch-studio', accent: '#6366f1' },
    { label: 'Lock PPTX with Password', toolId: 'lock-files', accent: '#e11d48' },
  ],
  docx: [
    { label: 'Word / Notes → PDF', toolId: 'doc-to-pdf', accent: '#2563eb' },
    { label: 'Word → Excel (.xlsx / .csv)', toolId: 'excel-studio', accent: '#16a34a' },
    { label: 'Many Docs → PDFs (ZIP)', toolId: 'batch-studio', accent: '#ec4899' },
    { label: 'Lock Word with Password', toolId: 'lock-files', accent: '#e11d48' },
  ],
  excel: [
    { label: 'Excel → PDF Table', toolId: 'excel-studio', accent: '#ef4444' },
    { label: 'Excel → Word (.docx)', toolId: 'excel-studio', accent: '#2563eb' },
    { label: 'Many Excel → PDFs (ZIP)', toolId: 'batch-studio', accent: '#ec4899' },
    { label: 'Lock Excel with Password', toolId: 'lock-files', accent: '#e11d48' },
  ],
  image: [
    { label: 'Images → PDF', toolId: 'image-to-pdf', accent: '#eab308' },
    { label: 'Compress / Resize', toolId: 'compress', accent: '#10b981' },
    { label: 'Merge with PDFs', toolId: 'merge', accent: '#ef4444' },
    { label: 'Strip Photo EXIF', toolId: 'metadata', accent: '#14b8a6' },
    { label: 'Lock Image with Password', toolId: 'lock-files', accent: '#e11d48' },
  ],
  bulk: [
    { label: 'Many Files → PDFs (ZIP)', toolId: 'batch-studio', accent: '#ec4899' },
    { label: 'Combine All → 1 PDF', toolId: 'batch-studio', accent: '#ef4444' },
    { label: 'Many PDFs → Word (.docx)', toolId: 'batch-studio', accent: '#2563eb' },
    { label: 'Many PDFs → Excel (.xlsx)', toolId: 'batch-studio', accent: '#16a34a' },
    { label: 'Many PDFs → Images (ZIP)', toolId: 'batch-studio', accent: '#f59e0b' },
    { label: 'Compress Many PDFs', toolId: 'batch-studio', accent: '#10b981' },
  ],
}

const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'all', label: 'All Tools (26)' },
  { id: 'organize', label: 'Organize & Handouts' },
  { id: 'convert', label: 'Convert (PPTX, Word, Excel, JPG)' },
  { id: 'edit', label: 'Edit & Sign' },
  { id: 'security', label: 'Shrink & Protect' },
]

export function App() {
  const [activeTool, setActiveTool] = useState<ToolId | null>(null)
  const [stagedFile, setStagedFile] = useState<File | null>(null)
  const [sourceKind, setSourceKind] = useState<SourceKind>('pdf')
  const [category, setCategory] = useState<CategoryId>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [showPrivacyNote, setShowPrivacyNote] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return TOOLS.filter((tool) => {
      const matchesCat = category === 'all' || tool.category === category
      const matchesSearch =
        !q ||
        tool.label.toLowerCase().includes(q) ||
        tool.tagline.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q)
      return matchesCat && matchesSearch
    })
  }, [category, searchQuery])

  const activeToolMeta = TOOLS.find((t) => t.id === activeTool) ?? null

  const openTool = (toolId: ToolId, fileToCarry: File | null = null) => {
    setStagedFile(fileToCarry)
    setActiveTool(toolId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleContinueWithTool = (nextTool: ToolId, nextFile: File) => {
    setStagedFile(nextFile)
    setActiveTool(nextTool)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__inner">
          <button
            type="button"
            className="brand brand--clickable"
            onClick={() => {
              setActiveTool(null)
              setStagedFile(null)
            }}
            title="Back to All Tools"
          >
            <div className="brand__logo">
              <ShieldCheck size={22} />
            </div>
            <div className="brand__text">
              <div className="brand__name">SmartDoc Hub</div>
              <div className="brand__sub">Smart, Private Office Document Studio</div>
            </div>
          </button>

          <div className="topbar__actions">
            <div className="privacy-pill" title="All operations execute strictly in browser RAM">
              <Lock size={14} />
              <span>100% Private · Runs Offline</span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm topbar__privacy-btn"
              onClick={() => setShowPrivacyNote((v) => !v)}
              aria-expanded={showPrivacyNote}
            >
              <Info size={15} />
              How Privacy Works
            </button>
            <button
              type="button"
              className="btn btn--icon theme-toggle-btn"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>
      </header>

      {showPrivacyNote && (
        <section className="privacy-drawer">
          <div className="privacy-drawer__inner">
            <div className="privacy-grid">
              <div className="privacy-card">
                <WifiOff size={18} className="text-emerald" />
                <div>
                  <strong>Zero Uploads to Any Server</strong>
                  <p>
                    Your files stay on your own computer. Even if you disconnect from Wi-Fi, every
                    tool keeps working normally.
                  </p>
                </div>
              </div>
              <div className="privacy-card">
                <ShieldAlert size={18} className="text-emerald" />
                <div>
                  <strong>Safe for Confidential Office Files</strong>
                  <p>
                    Ideal for HR records, contracts, invoices, and IDs. True Redact permanently
                    flattens hidden text so it cannot be copied.
                  </p>
                </div>
              </div>
              <div className="privacy-card">
                <Sparkles size={18} className="text-emerald" />
                <div>
                  <strong>Chain Tools Without Re-Uploading</strong>
                  <p>
                    Finish one task (like Merge or Sign) and click any next tool to keep editing the
                    same document right away.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTool === null ? (
        <main className="hub">
          <section className="hero">
            <div
              className="hero__bg-image"
              style={{ backgroundImage: `url(${heroBgImg})` }}
              aria-hidden="true"
            />
            <div className="hero__content">
              <div className="hero__eyebrow">
                <Briefcase size={14} />
                <span>Made for Effortless Office Work · 100% Free</span>
              </div>
              <h1 className="hero__title">
                Handle Any PDF Task in Seconds,{' '}
                <span className="hero__highlight">Zero Learning Curve</span>
              </h1>
              <p className="hero__subtitle">
                Pick a tool, drop your file, and download, or chain multiple tools together on the
                same PDF without ever downloading and re-uploading.
              </p>
              <div className="hero__stats">
                <span className="hero__stat">1. Pick a tool</span>
                <span className="hero__stat">2. Drop your file</span>
                <span className="hero__stat">3. Chain or download</span>
              </div>
            </div>

            <div className="hero__visual">
              <div className="blur-backdrop" aria-hidden="true" />
              <img
                src={heroToolkitImg}
                alt="SmartDoc Hub studio illustration with floating documents and security shield"
                className="hero__img"
              />
            </div>
          </section>

          <section className="quick-matcher" aria-label="Quick file converter finder">
            <div className="quick-matcher__side">
              <span className="quick-matcher__label">1. I have a…</span>
              <div className="quick-matcher__pills">
                {SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`matcher-pill ${sourceKind === opt.id ? 'matcher-pill--active' : ''}`}
                    onClick={() => setSourceKind(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="quick-matcher__arrow" aria-hidden="true">
              <ArrowRight size={18} />
            </div>

            <div className="quick-matcher__side quick-matcher__side--actions">
              <span className="quick-matcher__label">2. Choose action / convert to…</span>
              <div className="quick-matcher__pills">
                {SOURCE_ACTIONS[sourceKind].map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    className="action-mini-card"
                    onClick={() => openTool(act.toolId, null)}
                  >
                    <span
                      className="action-mini-card__dot"
                      style={{ backgroundColor: act.accent }}
                    />
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="hub-controls" aria-label="Filter tools">
            <div className="category-tabs">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-pill ${category === cat.id ? 'cat-pill--active' : ''}`}
                  onClick={() => setCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="search-box">
              <Search size={16} className="search-box__icon" />
              <input
                type="search"
                className="search-box__input"
                placeholder="Search tools (e.g. word, excel, pptx, sign)…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search PDF tools"
              />
            </div>
          </section>

          <section className="tool-grid" aria-label="Available PDF tools">
            {filteredTools.map((tool, index) => (
              <button
                key={tool.id}
                type="button"
                className="tool-card"
                style={{ animationDelay: `${Math.min(index * 30, 300)}ms` }}
                onClick={() => openTool(tool.id, null)}
              >
                <ToolCardArtwork toolId={tool.id} />
                <h2 className="tool-card__title">{tool.label}</h2>
                <p className="tool-card__desc">{tool.description}</p>
                <span className="tool-card__cta" style={{ color: tool.accent }}>
                  Start now →
                </span>
              </button>
            ))}
            {filteredTools.length === 0 && (
              <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center' }}>
                <p className="muted-note">No tools matched &ldquo;{searchQuery}&rdquo;.</p>
              </div>
            )}
          </section>

          <section className="trust-banner">
            <div
              className="trust-banner__bg-image"
              style={{ backgroundImage: `url(${heroBgImg})` }}
              aria-hidden="true"
            />
            <div className="trust-banner__visual">
              <div className="blur-backdrop blur-backdrop--sm" aria-hidden="true" />
              <img
                src={privacyLocalImg}
                alt="Local browser processing with padlock, scissors, merge, and signature"
                className="trust-banner__img"
              />
            </div>
            <div className="trust-banner__text">
              <h3>Work Smarter &amp; Safer on Every Document</h3>
              <p>
                Need to merge invoices, sign a contract, add page numbers, and shrink it for
                email? Do every step in one smooth flow. Your files never leave your computer, with
                no sign-ups, no watermarks, and no file size limits.
              </p>
            </div>
          </section>
        </main>
      ) : (
        <main className="focused-workspace">
          <div className="focused-topbar">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setActiveTool(null)
                setStagedFile(null)
              }}
            >
              <ArrowLeft size={15} />
              Back to All Tools
            </button>

            {activeToolMeta && (
              <div className="focused-tool-badge">
                <span
                  className="focused-tool-badge__dot"
                  style={{ backgroundColor: activeToolMeta.accent }}
                />
                <strong>{activeToolMeta.label}</strong>
              </div>
            )}

            {stagedFile && (
              <div className="staged-pill" title="Loaded automatically from your previous step">
                <FileText size={14} />
                <span>Working on: {stagedFile.name}</span>
                <button
                  type="button"
                  className="staged-pill__clear"
                  onClick={() => setStagedFile(null)}
                  aria-label="Clear carried file"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          <ToolVisualBanner toolId={activeTool} />

          <section className="content" aria-live="polite">
            {activeTool === 'batch-studio' && (
              <BatchStudioTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'merge' && (
              <MergeTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'split' && (
              <SplitTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'compress' && (
              <CompressTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'pdf-to-image' && (
              <PdfToImageTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'image-to-pdf' && (
              <ImageToPdfTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'pptx-to-pdf' && (
              <PptxToPdfTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'doc-to-pdf' && (
              <DocToPdfTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'excel-studio' && (
              <ExcelStudioTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'pdf-to-text' && (
              <PdfToTextTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'handout-pdf' && (
              <HandoutTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'flatten-pdf' && (
              <FlattenTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'organize' && (
              <OrganizeTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'rotate' && (
              <RotateTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'sign' && (
              <SignTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'watermark' && (
              <WatermarkTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'page-numbers' && (
              <PageNumbersTool
                initialFile={stagedFile}
                onContinueWithTool={handleContinueWithTool}
              />
            )}
            {activeTool === 'crop' && (
              <CropTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'edit-pdf' && (
              <EditPdfTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'pdf-forms' && (
              <PdfFormsTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'compare-pdf' && (
              <ComparePdfTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'repair-pdf' && (
              <RepairPdfTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'unlock-pdf' && (
              <UnlockPdfTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'lock-files' && (
              <LockFilesTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'metadata' && (
              <MetadataTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
            {activeTool === 'redact' && (
              <RedactTool initialFile={stagedFile} onContinueWithTool={handleContinueWithTool} />
            )}
          </section>
        </main>
      )}

      <ConnectFooter />

      <footer className="footer">
        <div className="footer__inner">
          <span>SmartDoc Hub · Free &amp; Open Source · Runs entirely inside your browser</span>
          <span>No tracking · No accounts · No watermarks · No file limits</span>
        </div>
      </footer>
    </div>
  )
}

export default App
