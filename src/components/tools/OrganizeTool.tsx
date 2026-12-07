import { ArrowLeft, ArrowRight, Copy, LayoutGrid, RotateCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { organizePdf, renderAllPdfThumbnails } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface PageSlot {
  uid: string
  originalPage: number
  dataUrl: string
  rotation: number
}

export function OrganizeTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [slots, setSlots] = useState<PageSlot[]>([])
  const [loadingThumbs, setLoadingThumbs] = useState(false)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    setResult(null)
    setFile(picked)
    setSlots([])
    setLoadingThumbs(true)

    try {
      const bytes = await readFileBytes(picked)
      const rendered = await renderAllPdfThumbnails(bytes, 80, 0.28)
      setSlots(
        rendered.map((t) => ({
          uid: `${t.pageNumber}-${crypto.randomUUID()}`,
          originalPage: t.pageNumber,
          dataUrl: t.dataUrl,
          rotation: 0,
        })),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load PDF pages.')
      setFile(null)
    } finally {
      setLoadingThumbs(false)
    }
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  const moveSlot = (index: number, delta: -1 | 1) => {
    const next = index + delta
    if (next < 0 || next >= slots.length) return
    setResult(null)
    setSlots((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(next, 0, item)
      return copy
    })
  }

  const duplicateSlot = (index: number) => {
    setResult(null)
    setSlots((prev) => {
      const copy = [...prev]
      const target = copy[index]
      copy.splice(index + 1, 0, { ...target, uid: `${target.originalPage}-${crypto.randomUUID()}` })
      return copy
    })
  }

  const rotateSlot = (index: number) => {
    setResult(null)
    setSlots((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, rotation: (s.rotation + 90) % 360 } : s)),
    )
  }

  const removeSlot = (index: number) => {
    if (slots.length <= 1) {
      setError('A PDF must keep at least one page.')
      return
    }
    setError(null)
    setResult(null)
    setSlots((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleSave = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const pageOrder = slots.map((s) => s.originalPage)
      const slotRotations: Record<number, number> = {}
      slots.forEach((s, idx) => {
        if (s.rotation !== 0) slotRotations[idx] = s.rotation
      })
      const artifact = await organizePdf(file, pageOrder, slotRotations, stripMetadata)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save organized PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Organize PDF Pages</h2>
          <p>Reorder, duplicate, rotate, or delete pages with live thumbnail previews.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Rearrange pages in any order, duplicate key pages, or delete unwanted ones"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {slots.length} page{slots.length === 1 ? '' : 's'}
            </h3>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => handleFile([file])}
            >
              Reset Original Order
            </button>
          </div>

          {loadingThumbs ? (
            <p className="muted">Rendering page thumbnails…</p>
          ) : (
            <div className="thumb-grid">
              {slots.map((slot, idx) => (
                <div key={slot.uid} className="thumb-card">
                  <div className="thumb-card__img-wrap">
                    <img
                      src={slot.dataUrl}
                      alt={`Page ${slot.originalPage}`}
                      style={{
                        transform: `rotate(${slot.rotation}deg)`,
                        transition: 'transform 0.2s ease',
                      }}
                    />
                  </div>
                  <span className="thumb-card__label">
                    #{idx + 1} (orig p.{slot.originalPage})
                  </span>
                  <div className="btn-group" style={{ justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="btn btn--icon"
                      disabled={idx === 0}
                      onClick={() => moveSlot(idx, -1)}
                      aria-label="Move left"
                      title="Move left"
                    >
                      <ArrowLeft size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon"
                      disabled={idx === slots.length - 1}
                      onClick={() => moveSlot(idx, 1)}
                      aria-label="Move right"
                      title="Move right"
                    >
                      <ArrowRight size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon"
                      onClick={() => rotateSlot(idx)}
                      aria-label="Rotate 90 degrees"
                      title="Rotate 90°"
                    >
                      <RotateCw size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon"
                      onClick={() => duplicateSlot(idx)}
                      aria-label="Duplicate page"
                      title="Duplicate"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon btn--danger"
                      onClick={() => removeSlot(idx)}
                      aria-label="Delete page"
                      title="Delete"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span>Strip hidden metadata on export</span>
          </label>

          <div className="actions-row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleSave}>
              <LayoutGrid size={16} />
              {busy ? 'Saving…' : `Save Organized PDF (${slots.length} pages)`}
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
          currentTool="organize"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
