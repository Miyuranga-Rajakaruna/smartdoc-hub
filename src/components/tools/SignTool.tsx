import { ChevronLeft, ChevronRight, Eraser, PenTool, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { getPdfPageCount, renderPdfPageToCanvas, signPdf } from '../../lib/pdfEngine'
import type { ProcessedArtifact, SignaturePlacement, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function SignTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw')
  const [typedName, setTypedName] = useState('Alex Morgan')
  const [inkColor, setInkColor] = useState('#0f172a')
  const [sigWidthPct, setSigWidthPct] = useState(24)
  const [drawnSignatureDataUrl, setDrawnSignatureDataUrl] = useState<string>('')
  const [placements, setPlacements] = useState<SignaturePlacement[]>([])
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawingRef = useRef(false)
  const loadedInitialRef = useRef<File | null>(null)

  const clearPad = () => {
    const canvas = sigCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    setDrawnSignatureDataUrl('')
  }

  const capturePad = () => {
    const canvas = sigCanvasRef.current
    if (!canvas) return
    setDrawnSignatureDataUrl(canvas.toDataURL('image/png'))
  }

  const typedSignatureDataUrl = useMemo(() => {
    if (sigMode !== 'type') return ''
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 140
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = inkColor
    ctx.font = 'italic 54px "Georgia", "Times New Roman", serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(typedName.trim() || 'Signature', canvas.width / 2, canvas.height / 2)
    return canvas.toDataURL('image/png')
  }, [sigMode, typedName, inkColor])

  const signatureDataUrl = sigMode === 'type' ? typedSignatureDataUrl : drawnSignatureDataUrl

  const handlePadPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height
    drawingRef.current = true
    ctx.strokeStyle = inkColor
    ctx.lineWidth = 3.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
  }

  const handlePadPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const canvas = sigCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const handlePadPointerUp = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    capturePad()
  }

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    setResult(null)
    setPlacements([])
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
    if (!pdfBytes || !pdfCanvasRef.current) return
    let cancelled = false
    renderPdfPageToCanvas(pdfBytes, currentPage, 1.35, pdfCanvasRef.current).catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : 'Preview render failed.')
    })
    return () => {
      cancelled = true
    }
  }, [pdfBytes, currentPage])

  const handlePlaceSignature = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!signatureDataUrl) {
      setError('Draw or type your signature first.')
      return
    }
    setError(null)
    setResult(null)
    const rect = e.currentTarget.getBoundingClientRect()
    const clickX = (e.clientX - rect.left) / rect.width
    const clickY = (e.clientY - rect.top) / rect.height

    const w = sigWidthPct / 100
    const h = w * 0.35
    const x = Math.max(0, Math.min(1 - w, clickX - w / 2))
    const y = Math.max(0, Math.min(1 - h, clickY - h / 2))

    setPlacements((prev) => [
      ...prev,
      {
        pageNumber: currentPage,
        rect: { id: crypto.randomUUID(), x, y, width: w, height: h },
      },
    ])
  }

  const handleSave = async () => {
    if (!file || !signatureDataUrl) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await signPdf(file, signatureDataUrl, placements, stripMetadata)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign PDF.')
    } finally {
      setBusy(false)
    }
  }

  const pagePlacements = placements.filter((p) => p.pageNumber === currentPage)

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Sign PDF</h2>
          <p>Draw or type your signature, then click anywhere on a PDF page to place it.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Create your signature locally and embed it cleanly onto any page"
        onFilesSelected={handleFile}
      />

      <div className="card">
        <div className="card__header">
          <h3>1. Create Your Signature</h3>
          <div className="btn-group">
            <button
              type="button"
              className={`btn btn--sm ${sigMode === 'draw' ? 'btn--primary' : 'btn--ghost'}`}
              onClick={() => setSigMode('draw')}
            >
              Draw
            </button>
            <button
              type="button"
              className={`btn btn--sm ${sigMode === 'type' ? 'btn--primary' : 'btn--ghost'}`}
              onClick={() => setSigMode('type')}
            >
              Type
            </button>
          </div>
        </div>

        <div className="options-grid">
          <label className="field">
            <span>Ink Color</span>
            <input
              type="color"
              className="input input--color"
              value={inkColor}
              onChange={(e) => setInkColor(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Signature Size: {sigWidthPct}% of page width</span>
            <input
              type="range"
              min={12}
              max={45}
              step={2}
              value={sigWidthPct}
              onChange={(e) => setSigWidthPct(Number(e.target.value))}
            />
          </label>
        </div>

        {sigMode === 'draw' ? (
          <div>
            <canvas
              ref={sigCanvasRef}
              width={480}
              height={140}
              className="sig-pad"
              onPointerDown={handlePadPointerDown}
              onPointerMove={handlePadPointerMove}
              onPointerUp={handlePadPointerUp}
              onPointerLeave={handlePadPointerUp}
            />
            <div className="actions-row" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn--ghost btn--sm" onClick={clearPad}>
                <Eraser size={14} /> Clear Pad
              </button>
            </div>
          </div>
        ) : (
          <div className="field">
            <span>Type your full name</span>
            <input
              type="text"
              className="input"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Your signature"
            />
            {signatureDataUrl && (
              <div className="sig-preview-box">
                <img src={signatureDataUrl} alt="Typed signature preview" />
              </div>
            )}
          </div>
        )}
      </div>

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              2. Click Page to Place Signature · Page {currentPage} of {totalPages}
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
              {pagePlacements.length > 0 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() =>
                    setPlacements((prev) => prev.filter((p) => p.pageNumber !== currentPage))
                  }
                >
                  <Trash2 size={14} /> Clear Page
                </button>
              )}
            </div>
          </div>

          <div className="stage-scroll">
            <div className="stage-box" onPointerDown={handlePlaceSignature} style={{ cursor: 'crosshair' }}>
              <canvas ref={pdfCanvasRef} className="stage-canvas" />
              {pagePlacements.map((p) => (
                <img
                  key={p.rect.id}
                  src={signatureDataUrl}
                  alt="Placed signature"
                  className="sig-overlay"
                  style={{
                    left: `${p.rect.x * 100}%`,
                    top: `${p.rect.y * 100}%`,
                    width: `${p.rect.width * 100}%`,
                    height: `${p.rect.height * 100}%`,
                  }}
                />
              ))}
            </div>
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
              disabled={busy || placements.length === 0 || !signatureDataUrl}
              onClick={handleSave}
            >
              <PenTool size={16} />
              {busy ? 'Signing PDF…' : `Save Signed PDF (${placements.length} placement${placements.length === 1 ? '' : 's'})`}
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
          currentTool="sign"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
