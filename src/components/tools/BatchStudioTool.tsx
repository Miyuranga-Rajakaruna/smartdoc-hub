import { FolderArchive, Play, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { runBatchJob } from '../../lib/batchEngine'
import type { BatchMode, BatchProgress } from '../../lib/batchEngine'
import { formatBytes, getExtension } from '../../lib/format'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface BatchModeInfo {
  id: BatchMode
  title: string
  hint: string
}

const BATCH_MODES: BatchModeInfo[] = [
  {
    id: 'files-to-pdf-zip',
    title: 'Many Files → PDFs (ZIP)',
    hint: 'PPTX, Word, TXT, MD & images → separate PDFs in 1 ZIP',
  },
  {
    id: 'files-to-single-pdf',
    title: 'Many Files → 1 Combined PDF',
    hint: 'Convert PPTX, Word, images & PDFs into one merged PDF',
  },
  {
    id: 'pdfs-to-docx-zip',
    title: 'Many PDFs → Word (.docx)',
    hint: 'Extract text from multiple PDFs into editable Word files',
  },
  {
    id: 'pdfs-to-xlsx-zip',
    title: 'Many PDFs → Excel (.xlsx)',
    hint: 'Extract tables & rows from multiple PDFs into Excel workbooks',
  },
  {
    id: 'pdfs-to-csv-zip',
    title: 'Many PDFs → CSV (.csv)',
    hint: 'Extract rows from multiple PDFs into CSV spreadsheets',
  },
  {
    id: 'pdfs-to-images-zip',
    title: 'Many PDFs → Images (ZIP)',
    hint: 'Render every page of multiple PDFs to JPG or PNG',
  },
  {
    id: 'pdfs-to-txt-zip',
    title: 'Many PDFs → Text (.txt)',
    hint: 'Extract plain text from multiple PDFs into 1 ZIP',
  },
  {
    id: 'pdfs-compress-zip',
    title: 'Compress Many PDFs (ZIP)',
    hint: 'Shrink & strip metadata across all uploaded PDFs at once',
  },
]

export function BatchStudioTool({ onContinueWithTool }: ToolProps) {
  const [files, setFiles] = useState<File[]>([])
  const [mode, setMode] = useState<BatchMode>('files-to-pdf-zip')
  const [imageFormat, setImageFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg')
  const [stripMetadata, setStripMetadata] = useState(true)
  const [progress, setProgress] = useState<BatchProgress | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const handleFilesSelected = (selected: File[]) => {
    setError(null)
    setResult(null)
    setFiles((prev) => [...prev, ...selected])
  }

  const removeFile = (index: number) => {
    setResult(null)
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const handleRun = async () => {
    if (files.length === 0) return
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress(null)
    try {
      const artifact = await runBatchJob(
        files,
        mode,
        { imageFormat, stripMetadata },
        (p) => setProgress(p),
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch processing failed.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Bulk Batch Studio (One-Tap Multi-File Converter)</h2>
          <p>
            Drop dozens of PDFs, PowerPoint decks (.pptx), Word docs (.docx), notes, or images at
            once and convert them all together in a single tap.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,.pptx,.docx,.xlsx,.csv,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
        multiple
        title="Drop multiple files here (PDF, PPTX, DOCX, XLSX, CSV, TXT, MD, Images)"
        subtitle="Select as many files as you need; everything processes locally in 1 tap"
        onFilesSelected={handleFilesSelected}
      />

      <div className="card">
        <div className="card__header">
          <h3>1. Choose Bulk Action</h3>
        </div>
        <div className="mode-grid">
          {BATCH_MODES.map((m) => (
            <label
              key={m.id}
              className={`mode-card ${mode === m.id ? 'mode-card--active' : ''}`}
            >
              <input
                type="radio"
                name="batch-mode"
                checked={mode === m.id}
                onChange={() => {
                  setMode(m.id)
                  setResult(null)
                }}
              />
              <div>
                <strong>{m.title}</strong>
                <span>{m.hint}</span>
              </div>
            </label>
          ))}
        </div>

        {mode === 'pdfs-to-images-zip' && (
          <div className="options-grid">
            <label className="field">
              <span>Output Image Format</span>
              <select
                className="input"
                value={imageFormat}
                onChange={(e) => setImageFormat(e.target.value as 'image/jpeg' | 'image/png')}
              >
                <option value="image/jpeg">JPEG (.jpg)</option>
                <option value="image/png">PNG (.png)</option>
              </select>
            </label>
          </div>
        )}

        {(mode === 'files-to-single-pdf' ||
          mode === 'files-to-pdf-zip' ||
          mode === 'pdfs-compress-zip') && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span>Strip hidden metadata from all output PDFs</span>
          </label>
        )}
      </div>

      {files.length > 0 && (
        <div className="card">
          <div className="card__header">
            <h3>
              2. Queued Files ({files.length}) ·{' '}
              {formatBytes(files.reduce((sum, f) => sum + f.size, 0))}
            </h3>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setFiles([])
                setResult(null)
              }}
            >
              Clear Queue
            </button>
          </div>

          <ul className="file-list">
            {files.map((file, idx) => (
              <li key={`${file.name}-${file.size}-${idx}`} className="file-item">
                <div className="file-item__meta">
                  <span className="pill pill--neutral">{getExtension(file.name).toUpperCase() || 'FILE'}</span>
                  <div>
                    <div className="file-item__name">{file.name}</div>
                    <div className="file-item__size">{formatBytes(file.size)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--icon btn--danger"
                  onClick={() => removeFile(idx)}
                  aria-label={`Remove ${file.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleRun}
            >
              {busy ? <FolderArchive size={16} /> : <Play size={16} />}
              {busy
                ? progress
                  ? `Processing ${progress.current}/${progress.total}: ${progress.fileName}…`
                  : 'Running Batch…'
                : `Convert All ${files.length} File${files.length === 1 ? '' : 's'} in 1 Tap`}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {result && (
        <ResultBanner
          artifact={result}
          currentTool="batch-studio"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
