import { ChevronLeft, ChevronRight, Eraser, Highlighter, Pencil, Square, Type, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { applyPdfEdits } from '../../lib/advancedPdfEngine'
import type { PdfAnnotation } from '../../lib/advancedPdfEngine'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { getPdfPageCount, renderPdfPageToCanvas } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

type EditMode = 'text' | 'highlight' | 'whiteout' | 'draw'

export function EditPdfTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)

  const [mode, setMode] = useState<EditMode>('text')
  const [textInput, setTextInput] = useState('Approved')
  const [fontSize, setFontSize] = useState(16)
  const [colorHex, setColorHex] = useState('#0f172a')
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([])
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [renderTick, setRenderTick] = useState(0)
  const activeDrawRef = useRef<{ x: number; y: number }[] | null>(null)
  const rectStartRef = useRef<{ x: number; y: number } | null>(null)
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    setResult(null)
    setAnnotations([])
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
    if (!pdfBytes || !baseCanvasRef.current) return
    let cancelled = false
    renderPdfPageToCanvas(pdfBytes, currentPage, 1.35, baseCanvasRef.current)
      .then(() => {
        if (!cancelled) setRenderTick((t) => t + 1)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Preview render failed.')
      })
    return () => {
      cancelled = true
    }
  }, [pdfBytes, currentPage])

  // Paint base page + current page annotations onto overlayCanvas
  useEffect(() => {
    const base = baseCanvasRef.current
    const view = overlayCanvasRef.current
    if (!base || !view || base.width === 0) return
    view.width = base.width
    view.height = base.height
    const ctx = view.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, view.width, view.height)
    ctx.drawImage(base, 0, 0)

    for (const ann of annotations) {
      if (ann.pageNumber !== currentPage) continue
      ctx.save()
      if (ann.kind === 'text') {
        ctx.fillStyle = ann.colorHex
        ctx.font = `${ann.fontSize * 1.35}px Helvetica, Arial, sans-serif`
        ctx.textBaseline = 'top'
        ctx.fillText(ann.text, ann.x * view.width, ann.y * view.height)
      } else if (ann.kind === 'rect') {
        ctx.globalAlpha = ann.opacity
        ctx.fillStyle = ann.colorHex
        ctx.fillRect(
          ann.x * view.width,
          ann.y * view.height,
          ann.width * view.width,
          ann.height * view.height,
        )
      } else if (ann.kind === 'draw' && ann.points.length >= 2) {
        ctx.strokeStyle = ann.colorHex
        ctx.lineWidth = ann.strokeWidth * 1.35
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(ann.points[0].x * view.width, ann.points[0].y * view.height)
        for (let i = 1; i < ann.points.length; i++) {
          ctx.lineTo(ann.points[i].x * view.width, ann.points[i].y * view.height)
        }
        ctx.stroke()
      }
      ctx.restore()
    }

    if (draftRect) {
      ctx.save()
      ctx.globalAlpha = mode === 'highlight' ? 0.35 : 0.95
      ctx.fillStyle = mode === 'whiteout' ? '#ffffff' : '#fde047'
      ctx.strokeStyle = '#0ea5e9'
      ctx.lineWidth = 2
      ctx.fillRect(
        draftRect.x * view.width,
        draftRect.y * view.height,
        draftRect.w * view.width,
        draftRect.h * view.height,
      )
      ctx.strokeRect(
        draftRect.x * view.width,
        draftRect.y * view.height,
        draftRect.w * view.width,
        draftRect.h * view.height,
      )
      ctx.restore()
    }
  }, [renderTick, annotations, currentPage, draftRect, mode])

  const getRel = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    }
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    setResult(null)
    const pt = getRel(e)
    if (mode === 'text') {
      if (!textInput.trim()) return
      setAnnotations((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          kind: 'text',
          pageNumber: currentPage,
          x: pt.x,
          y: pt.y,
          text: textInput,
          fontSize,
          colorHex,
        },
      ])
    } else if (mode === 'draw') {
      activeDrawRef.current = [pt]
    } else {
      rectStartRef.current = pt
      setDraftRect({ x: pt.x, y: pt.y, w: 0.01, h: 0.01 })
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pt = getRel(e)
    if (mode === 'draw' && activeDrawRef.current) {
      activeDrawRef.current.push(pt)
      const pts = [...activeDrawRef.current]
      setAnnotations((prev) => {
        const last = prev[prev.length - 1]
        if (last && last.id === 'active-stroke') {
          return [...prev.slice(0, -1), { ...last, points: pts }]
        }
        return [
          ...prev,
          {
            id: 'active-stroke',
            kind: 'draw',
            pageNumber: currentPage,
            points: pts,
            colorHex,
            strokeWidth: 2.5,
          },
        ]
      })
    } else if ((mode === 'highlight' || mode === 'whiteout') && rectStartRef.current) {
      const s = rectStartRef.current
      setDraftRect({
        x: Math.min(s.x, pt.x),
        y: Math.min(s.y, pt.y),
        w: Math.abs(pt.x - s.x),
        h: Math.abs(pt.y - s.y),
      })
    }
  }

  const handlePointerUp = () => {
    if (mode === 'draw' && activeDrawRef.current) {
      activeDrawRef.current = null
      setAnnotations((prev) =>
        prev.map((a) => (a.id === 'active-stroke' ? { ...a, id: crypto.randomUUID() } : a)),
      )
    } else if ((mode === 'highlight' || mode === 'whiteout') && draftRect) {
      if (draftRect.w > 0.01 && draftRect.h > 0.01) {
        setAnnotations((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            kind: 'rect',
            pageNumber: currentPage,
            x: draftRect.x,
            y: draftRect.y,
            width: draftRect.w,
            height: draftRect.h,
            colorHex: mode === 'whiteout' ? '#ffffff' : '#fde047',
            opacity: mode === 'whiteout' ? 1 : 0.38,
          },
        ])
      }
      rectStartRef.current = null
      setDraftRect(null)
    }
  }

  const handleSave = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await applyPdfEdits(file, annotations, stripMetadata)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save edited PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Edit PDF (Text, Highlight, Whiteout &amp; Draw)</h2>
          <p>
            Click anywhere to add text, drag to highlight or whiteout old text, or draw freehand
            notes right on your PDF.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Edit PDF pages visually without uploading to any server"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              Page {currentPage} of {totalPages}
            </h3>
            <div className="btn-group">
              <button
                type="button"
                className={`btn btn--sm ${mode === 'text' ? 'btn--primary' : 'btn--ghost'}`}
                onClick={() => setMode('text')}
              >
                <Type size={14} /> Add Text
              </button>
              <button
                type="button"
                className={`btn btn--sm ${mode === 'highlight' ? 'btn--primary' : 'btn--ghost'}`}
                onClick={() => setMode('highlight')}
              >
                <Highlighter size={14} /> Highlight
              </button>
              <button
                type="button"
                className={`btn btn--sm ${mode === 'whiteout' ? 'btn--primary' : 'btn--ghost'}`}
                onClick={() => setMode('whiteout')}
              >
                <Square size={14} /> Whiteout
              </button>
              <button
                type="button"
                className={`btn btn--sm ${mode === 'draw' ? 'btn--primary' : 'btn--ghost'}`}
                onClick={() => setMode('draw')}
              >
                <Pencil size={14} /> Draw
              </button>
            </div>
          </div>

          <div className="options-grid">
            {mode === 'text' && (
              <>
                <label className="field">
                  <span>Text to Place (click page)</span>
                  <input
                    type="text"
                    className="input"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Font Size: {fontSize} pt</span>
                  <input
                    type="range"
                    min={10}
                    max={36}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                  />
                </label>
              </>
            )}

            {(mode === 'text' || mode === 'draw') && (
              <label className="field">
                <span>Color</span>
                <input
                  type="color"
                  className="input input--color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                />
              </label>
            )}
          </div>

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
              disabled={annotations.length === 0}
              onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
            >
              <Undo2 size={14} /> Undo
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={annotations.length === 0}
              onClick={() => setAnnotations([])}
            >
              <Eraser size={14} /> Clear All
            </button>
          </div>

          <canvas ref={baseCanvasRef} style={{ display: 'none' }} />
          <div className="stage-scroll">
            <canvas
              ref={overlayCanvasRef}
              className="stage-canvas"
              style={{ cursor: 'crosshair', touchAction: 'none' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span>Strip hidden metadata on export</span>
          </label>

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || annotations.length === 0}
              onClick={handleSave}
            >
              Save Edited PDF ({annotations.length} edit{annotations.length === 1 ? '' : 's'})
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
          currentTool="edit-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
