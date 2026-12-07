import { ArrowDown, ArrowUp, FileText, Image as ImageIcon, Layers, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isImageFile, isPdfFile } from '../../lib/imageEngine'
import { getPdfPageCount, mergeFilesToPdf } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface QueuedFile {
  id: string
  file: File
  kind: 'pdf' | 'image'
  pageCount?: number
}

export function MergeTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [items, setItems] = useState<QueuedFile[]>([])
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const addFiles = async (files: File[]) => {
    setError(null)
    setResult(null)
    const next: QueuedFile[] = []

    for (const file of files) {
      if (isPdfFile(file)) {
        try {
          const bytes = await readFileBytes(file)
          const pageCount = await getPdfPageCount(bytes)
          next.push({
            id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
            file,
            kind: 'pdf',
            pageCount,
          })
        } catch {
          setError(`Could not read "${file.name}". Encrypted or corrupted PDFs are unsupported.`)
        }
      } else if (isImageFile(file)) {
        next.push({
          id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
          file,
          kind: 'image',
          pageCount: 1,
        })
      } else {
        setError(`Unsupported file "${file.name}". Add PDF, PNG, JPEG, or WebP files.`)
      }
    }

    if (next.length > 0) {
      setItems((prev) => [...prev, ...next])
    }
  }

  useEffect(() => {
    if (
      initialFile &&
      loadedInitialRef.current !== initialFile &&
      (isPdfFile(initialFile) || isImageFile(initialFile))
    ) {
      loadedInitialRef.current = initialFile
      void addFiles([initialFile])
    }
  }, [initialFile])

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    setItems((prev) => {
      const copy = [...prev]
      const [moved] = copy.splice(index, 1)
      copy.splice(target, 0, moved)
      return copy
    })
    setResult(null)
  }

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
    setResult(null)
  }

  const handleMerge = async () => {
    setBusy(true)
    setError(null)
    try {
      const artifact = await mergeFilesToPdf(
        items.map((item) => item.file),
        stripMetadata,
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to merge files.')
    } finally {
      setBusy(false)
    }
  }

  const totalPages = items.reduce((sum, item) => sum + (item.pageCount ?? 1), 0)

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Merge PDFs &amp; Images</h2>
          <p>Combine multiple PDFs, PNGs, JPEGs, or WebP images into a single ordered PDF.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        multiple
        title="Drop PDFs or images here to add to merge queue"
        subtitle="Supports mixing PDF documents and images in any order"
        onFilesSelected={addFiles}
      />

      {items.length > 0 && (
        <div className="card">
          <div className="card__header">
            <h3>
              Merge Queue ({items.length} file{items.length === 1 ? '' : 's'} · {totalPages} page
              {totalPages === 1 ? '' : 's'})
            </h3>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setItems([])
                setResult(null)
              }}
            >
              Clear All
            </button>
          </div>

          <ul className="file-list">
            {items.map((item, idx) => (
              <li key={item.id} className="file-list__item">
                <div className="file-list__meta">
                  <span className="file-list__index">{idx + 1}</span>
                  {item.kind === 'pdf' ? (
                    <FileText size={18} className="text-emerald" />
                  ) : (
                    <ImageIcon size={18} className="text-sky" />
                  )}
                  <div>
                    <div className="file-list__name">{item.file.name}</div>
                    <div className="file-list__sub">
                      {formatBytes(item.file.size)} · {item.pageCount ?? 1} page
                      {(item.pageCount ?? 1) === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
                <div className="file-list__actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    title="Move up"
                    aria-label={`Move ${item.file.name} up`}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    title="Move down"
                    aria-label={`Move ${item.file.name} down`}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    onClick={() => removeItem(item.id)}
                    title="Remove"
                    aria-label={`Remove ${item.file.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="toolbar">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={stripMetadata}
                onChange={(e) => setStripMetadata(e.target.checked)}
              />
              <span>Strip hidden Info &amp; XMP metadata from output PDF</span>
            </label>

            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || items.length === 0}
              onClick={handleMerge}
            >
              <Layers size={16} />
              {busy ? 'Merging locally...' : 'Merge into Single PDF'}
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}
      {result && (
        <ResultBanner
          artifact={result}
          currentTool="merge"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
