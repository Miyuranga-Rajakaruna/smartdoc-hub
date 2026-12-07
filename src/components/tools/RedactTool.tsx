import { ChevronLeft, ChevronRight, Eraser, ShieldAlert, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isImageFile, isPdfFile, redactImage, renderBlobToCanvas } from '../../lib/imageEngine'
import { getPdfPageCount, redactPdf, renderPdfPageToCanvas } from '../../lib/pdfEngine'
import type { NormalizedRect, ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface DragState {
  startX: number
  startY: number
  currentX: number
  currentY: number
}

export function RedactTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [kind, setKind] = useState<'pdf' | 'image' | null>(null)
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [currentPage, setCurrentPage] = useState(1)

  const [rectsByPage, setRectsByPage] = useState<Record<number, NormalizedRect[]>>({})
  const [fillColorHex, setFillColorHex] = useState('#000000')
  const [flattenAllPages, setFlattenAllPages] = useState(false)
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [canvasReady, setCanvasReady] = useState(0)
  const [drag, setDrag] = useState<DragState | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    setError(null)
    setResult(null)
    setRectsByPage({})
    setDrag(null)

    try {
      if (isPdfFile(picked)) {
        const bytes = await readFileBytes(picked)
        const count = await getPdfPageCount(bytes)
        setFile(picked)
        setKind('pdf')
        setPdfBytes(bytes)
        setTotalPages(count)
        setCurrentPage(1)
      } else if (isImageFile(picked)) {
        setFile(picked)
        setKind('image')
        setPdfBytes(null)
        setTotalPages(1)
        setCurrentPage(1)
        const { canvas } = await renderBlobToCanvas(picked, 1200)
        baseCanvasRef.current = canvas
        setCanvasReady((n) => n + 1)
      } else {
        setError('Unsupported format. Please select a PDF, PNG, JPEG, or WebP file.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load file for redaction.')
    }
  }

  useEffect(() => {
    if (
      initialFile &&
      loadedInitialRef.current !== initialFile &&
      (isPdfFile(initialFile) || isImageFile(initialFile))
    ) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  // Render active PDF page when page or file changes
  useEffect(() => {
    if (kind !== 'pdf' || !pdfBytes) return
    let cancelled = false

    const renderPage = async () => {
      try {
        const rendered = await renderPdfPageToCanvas(pdfBytes, currentPage, 1.5)
        if (cancelled) return
        baseCanvasRef.current = rendered
        setCanvasReady((n) => n + 1)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render PDF page.')
        }
      }
    }

    renderPage()
    return () => {
      cancelled = true
    }
  }, [kind, pdfBytes, currentPage])

  // Draw base image + committed redaction boxes + active drag selection
  useEffect(() => {
    if (canvasReady === 0 || !baseCanvasRef.current || !viewCanvasRef.current) return
    const src = baseCanvasRef.current
    const dest = viewCanvasRef.current
    dest.width = src.width
    dest.height = src.height
    const ctx = dest.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, dest.width, dest.height)
    ctx.drawImage(src, 0, 0)

    const pageRects = rectsByPage[currentPage] ?? []
    ctx.save()
    ctx.fillStyle = fillColorHex
    for (const r of pageRects) {
      ctx.fillRect(r.x * dest.width, r.y * dest.height, r.width * dest.width, r.height * dest.height)
      ctx.strokeStyle = '#ef4444'
      ctx.lineWidth = 2
      ctx.strokeRect(
        r.x * dest.width,
        r.y * dest.height,
        r.width * dest.width,
        r.height * dest.height,
      )
    }

    if (drag) {
      const rx = Math.min(drag.startX, drag.currentX) * dest.width
      const ry = Math.min(drag.startY, drag.currentY) * dest.height
      const rw = Math.abs(drag.currentX - drag.startX) * dest.width
      const rh = Math.abs(drag.currentY - drag.startY) * dest.height
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)'
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeStyle = '#ef4444'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 4])
      ctx.strokeRect(rx, ry, rw, rh)
    }
    ctx.restore()
  }, [canvasReady, currentPage, rectsByPage, drag, fillColorHex])

  const getNormalizedPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = viewCanvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    return { x, y }
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    const pt = getNormalizedPoint(event)
    setDrag({ startX: pt.x, startY: pt.y, currentX: pt.x, currentY: pt.y })
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drag) return
    const pt = getNormalizedPoint(event)
    setDrag((prev) => (prev ? { ...prev, currentX: pt.x, currentY: pt.y } : null))
  }

  const handlePointerUp = () => {
    if (!drag) return
    const x = Math.min(drag.startX, drag.currentX)
    const y = Math.min(drag.startY, drag.currentY)
    const width = Math.abs(drag.currentX - drag.startX)
    const height = Math.abs(drag.currentY - drag.startY)
    setDrag(null)

    if (width < 0.008 || height < 0.008) return

    const newRect: NormalizedRect = {
      id: crypto.randomUUID(),
      x,
      y,
      width,
      height,
    }

    setRectsByPage((prev) => ({
      ...prev,
      [currentPage]: [...(prev[currentPage] ?? []), newRect],
    }))
    setResult(null)
  }

  const undoLastOnPage = () => {
    setRectsByPage((prev) => {
      const list = prev[currentPage] ?? []
      if (list.length === 0) return prev
      return { ...prev, [currentPage]: list.slice(0, -1) }
    })
    setResult(null)
  }

  const clearPage = () => {
    setRectsByPage((prev) => ({ ...prev, [currentPage]: [] }))
    setResult(null)
  }

  const totalRedactions = Object.values(rectsByPage).reduce((sum, list) => sum + list.length, 0)

  const handleExport = async () => {
    if (!file || !kind) return
    if (totalRedactions === 0 && !flattenAllPages) {
      setError('Draw at least one redaction box on the document before exporting.')
      return
    }

    setBusy(true)
    setError(null)
    setProgress(null)
    try {
      const artifact =
        kind === 'pdf'
          ? await redactPdf(
              file,
              rectsByPage,
              {
                fillColorHex,
                flattenAllPages,
                rasterScale: 2,
                stripMetadata: true,
              },
              (current, total) => setProgress({ current, total }),
            )
          : await redactImage(file, rectsByPage[1] ?? [], fillColorHex)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redaction export failed.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>True Pixel-Burn Redaction</h2>
          <p>
            Click and drag over sensitive text, IDs, or faces. Redacted PDF pages are flattened to
            high-DPI pixels so hidden underlying text cannot be copied or recovered.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF or image to redact'}
        subtitle="Permanent raster pixel redaction + automatic metadata stripping"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="redact-bar">
            <div className="btn-group">
              {kind === 'pdf' && totalPages > 1 && (
                <>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={15} />
                    Prev
                  </button>
                  <span className="page-indicator">
                    Page {currentPage} / {totalPages}
                    {(rectsByPage[currentPage]?.length ?? 0) > 0
                      ? ` (${rectsByPage[currentPage].length} marked)`
                      : ''}
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight size={15} />
                  </button>
                </>
              )}
            </div>

            <div className="btn-group">
              <label className="inline-color">
                <span>Fill</span>
                <input
                  type="color"
                  value={fillColorHex}
                  onChange={(e) => setFillColorHex(e.target.value)}
                  aria-label="Redaction fill color"
                />
              </label>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={(rectsByPage[currentPage]?.length ?? 0) === 0}
                onClick={undoLastOnPage}
              >
                <Undo2 size={15} />
                Undo
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={(rectsByPage[currentPage]?.length ?? 0) === 0}
                onClick={clearPage}
              >
                <Eraser size={15} />
                Clear Page
              </button>
            </div>
          </div>

          <div className="canvas-frame canvas-frame--draw">
            <canvas
              ref={viewCanvasRef}
              className="redact-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
          </div>

          <div className="toolbar">
            <div className="stack-sm">
              <span className="muted-note">
                Total redaction boxes: <strong>{totalRedactions}</strong>
              </span>
              {kind === 'pdf' && (
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={flattenAllPages}
                    onChange={(e) => setFlattenAllPages(e.target.checked)}
                  />
                  <span>Flatten ALL pages to pixels (even pages without boxes)</span>
                </label>
              )}
            </div>

            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleExport}
            >
              <ShieldAlert size={16} />
              {busy
                ? progress
                  ? `Flattening page ${progress.current}/${progress.total}...`
                  : 'Applying Redactions...'
                : 'Apply Permanent Redaction'}
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}
      {result && (
        <ResultBanner
          artifact={result}
          currentTool="redact"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
