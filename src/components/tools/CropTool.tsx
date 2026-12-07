import { ChevronLeft, ChevronRight, Crop } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { cropPdf, getPdfPageCount, renderPdfPageToCanvas } from '../../lib/pdfEngine'
import type { NormalizedRect, ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

const DEFAULT_CROP: NormalizedRect = { id: 'crop', x: 0.08, y: 0.08, width: 0.84, height: 0.84 }

export function CropTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [cropRect, setCropRect] = useState<NormalizedRect>(DEFAULT_CROP)
  const [applyToAll, setApplyToAll] = useState(true)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    setResult(null)
    setCropRect(DEFAULT_CROP)
    try {
      const bytes = await readFileBytes(picked)
      const count = await getPdfPageCount(bytes)
      setFile(picked)
      setPdfBytes(bytes)
      setTotalPages(count)
      setCurrentPage(1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load PDF.')
    }
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  useEffect(() => {
    if (!pdfBytes || !canvasRef.current) return
    let cancelled = false
    renderPdfPageToCanvas(pdfBytes, currentPage, 1.35, canvasRef.current).catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : 'Preview render failed.')
    })
    return () => {
      cancelled = true
    }
  }, [pdfBytes, currentPage])

  const getRel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    }
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    setResult(null)
    const pt = getRel(e)
    dragStartRef.current = pt
    setCropRect({ id: 'crop', x: pt.x, y: pt.y, width: 0.02, height: 0.02 })
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return
    const pt = getRel(e)
    const start = dragStartRef.current
    const x = Math.min(start.x, pt.x)
    const y = Math.min(start.y, pt.y)
    const width = Math.max(0.05, Math.abs(pt.x - start.x))
    const height = Math.max(0.05, Math.abs(pt.y - start.y))
    setCropRect({ id: 'crop', x, y, width: Math.min(1 - x, width), height: Math.min(1 - y, height) })
  }

  const handlePointerUp = () => {
    dragStartRef.current = null
  }

  const handleCrop = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await cropPdf(
        file,
        cropRect,
        applyToAll ? 'all' : [currentPage],
        stripMetadata,
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Crop failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Crop PDF Pages</h2>
          <p>Drag across the page preview to select the area to keep and trim extra margins.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Trim margins or crop a specific region on one page or all pages"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              Page {currentPage} of {totalPages} · Drag to draw crop area
            </h3>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => p - 1)}
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => p + 1)}
              >
                Next <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setCropRect(DEFAULT_CROP)}
              >
                Reset Box
              </button>
            </div>
          </div>

          <div className="stage-scroll">
            <div
              className="stage-box"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ cursor: 'crosshair', touchAction: 'none' }}
            >
              <canvas ref={canvasRef} className="stage-canvas" />
              <div
                className="crop-overlay"
                style={{
                  left: `${cropRect.x * 100}%`,
                  top: `${cropRect.y * 100}%`,
                  width: `${cropRect.width * 100}%`,
                  height: `${cropRect.height * 100}%`,
                }}
              />
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={applyToAll}
              onChange={(e) => setApplyToAll(e.target.checked)}
            />
            <span>Apply this crop area to all {totalPages} pages</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span>Strip hidden metadata on export</span>
          </label>

          <div className="actions-row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleCrop}>
              <Crop size={16} />
              {busy ? 'Cropping…' : applyToAll ? 'Crop All Pages' : `Crop Page ${currentPage}`}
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
          currentTool="crop"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
