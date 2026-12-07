import { RotateCcw, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { getPdfPageCount, renderAllPdfThumbnails, rotatePdf } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface ThumbItem {
  pageNumber: number
  dataUrl: string
}

export function RotateTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [thumbs, setThumbs] = useState<ThumbItem[]>([])
  const [loadingThumbs, setLoadingThumbs] = useState(false)
  const [rotations, setRotations] = useState<Record<number, number>>({})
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
    setRotations({})
    setThumbs([])
    setLoadingThumbs(true)

    try {
      const bytes = await readFileBytes(picked)
      const count = await getPdfPageCount(bytes)
      setTotalPages(count)
      const rendered = await renderAllPdfThumbnails(bytes, 80, 0.28)
      setThumbs(rendered.map((t) => ({ pageNumber: t.pageNumber, dataUrl: t.dataUrl })))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load PDF.')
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

  const rotatePage = (pageNumber: number, delta: number) => {
    setResult(null)
    setRotations((prev) => ({
      ...prev,
      [pageNumber]: (((prev[pageNumber] ?? 0) + delta) % 360 + 360) % 360,
    }))
  }

  const rotateAll = (delta: number) => {
    setResult(null)
    setRotations((prev) => {
      const next: Record<number, number> = {}
      for (let p = 1; p <= totalPages; p++) {
        next[p] = (((prev[p] ?? 0) + delta) % 360 + 360) % 360
      }
      return next
    })
  }

  const handleSave = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await rotatePdf(file, rotations, stripMetadata)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rotation failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Rotate PDF Pages</h2>
          <p>Rotate individual pages or the entire document 90° left/right with live previews.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Fix upside-down or sideways scans locally in your browser"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {totalPages} page{totalPages === 1 ? '' : 's'}
            </h3>
            <div className="btn-group">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => rotateAll(-90)}>
                <RotateCcw size={14} /> Rotate All Left
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => rotateAll(90)}>
                <RotateCw size={14} /> Rotate All Right
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRotations({})}>
                Reset
              </button>
            </div>
          </div>

          {loadingThumbs ? (
            <p className="muted">Rendering page previews…</p>
          ) : (
            <div className="thumb-grid">
              {thumbs.map((thumb) => {
                const angle = rotations[thumb.pageNumber] ?? 0
                return (
                  <div key={thumb.pageNumber} className="thumb-card">
                    <div className="thumb-card__img-wrap">
                      <img
                        src={thumb.dataUrl}
                        alt={`Page ${thumb.pageNumber}`}
                        style={{ transform: `rotate(${angle}deg)`, transition: 'transform 0.2s ease' }}
                      />
                    </div>
                    <span className="thumb-card__label">
                      Page {thumb.pageNumber} {angle !== 0 ? `(${angle}°)` : ''}
                    </span>
                    <div className="btn-group" style={{ justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn btn--icon"
                        onClick={() => rotatePage(thumb.pageNumber, -90)}
                        aria-label={`Rotate page ${thumb.pageNumber} left`}
                      >
                        <RotateCcw size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn--icon"
                        onClick={() => rotatePage(thumb.pageNumber, 90)}
                        aria-label={`Rotate page ${thumb.pageNumber} right`}
                      >
                        <RotateCw size={13} />
                      </button>
                    </div>
                  </div>
                )
              })}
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
              <RotateCw size={16} />
              {busy ? 'Saving…' : 'Save Rotated PDF'}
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
          currentTool="rotate"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
