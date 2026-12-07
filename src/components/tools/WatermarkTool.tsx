import { Stamp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import {
  drawWatermarkOnCanvas,
  isImageFile,
  isPdfFile,
  renderBlobToCanvas,
  watermarkImage,
} from '../../lib/imageEngine'
import { renderPdfPageToCanvas, watermarkPdf } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps, WatermarkOptions } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function WatermarkTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [kind, setKind] = useState<'pdf' | 'image' | null>(null)
  const [options, setOptions] = useState<WatermarkOptions>({
    text: 'CONFIDENTIAL',
    opacity: 0.28,
    fontSize: 42,
    angle: 35,
    colorHex: '#ef4444',
    layout: 'tiled',
  })
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [previewReady, setPreviewReady] = useState(false)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    setError(null)
    setResult(null)
    setPreviewReady(false)

    try {
      if (isPdfFile(picked)) {
        setFile(picked)
        setKind('pdf')
        const bytes = await readFileBytes(picked)
        const base = await renderPdfPageToCanvas(bytes, 1, 1.1)
        baseCanvasRef.current = base
        setPreviewReady(true)
      } else if (isImageFile(picked)) {
        setFile(picked)
        setKind('image')
        const { canvas } = await renderBlobToCanvas(picked, 900)
        baseCanvasRef.current = canvas
        setPreviewReady(true)
      } else {
        setError('Unsupported file. Please choose a PDF, PNG, JPEG, or WebP file.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview file.')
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

  useEffect(() => {
    if (!previewReady || !baseCanvasRef.current || !previewCanvasRef.current) return
    const src = baseCanvasRef.current
    const dest = previewCanvasRef.current
    dest.width = src.width
    dest.height = src.height
    const ctx = dest.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, dest.width, dest.height)
    ctx.drawImage(src, 0, 0)
    drawWatermarkOnCanvas(ctx, dest.width, dest.height, options)
  }, [previewReady, options])

  const handleApply = async () => {
    if (!file || !kind) return
    setBusy(true)
    setError(null)
    try {
      const artifact =
        kind === 'pdf'
          ? await watermarkPdf(file, options, stripMetadata)
          : await watermarkImage(file, options)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply watermark.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Watermark PDF &amp; Images</h2>
          <p>Stamp custom diagonal or centered watermarks with live preview before downloading.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF or image to watermark'}
        subtitle="Applies clean text watermarks across all PDF pages or image pixels"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="split-layout">
          <div className="card">
            <div className="card__header">
              <h3>Watermark Controls</h3>
            </div>

            <div className="stack">
              <label className="field">
                <span>Watermark Text</span>
                <input
                  type="text"
                  value={options.text}
                  onChange={(e) => {
                    setOptions((p) => ({ ...p, text: e.target.value }))
                    setResult(null)
                  }}
                  placeholder="CONFIDENTIAL · DO NOT DISTRIBUTE"
                />
              </label>

              <div className="controls-grid">
                <label className="field">
                  <span>Layout</span>
                  <select
                    value={options.layout}
                    onChange={(e) => {
                      setOptions((p) => ({
                        ...p,
                        layout: e.target.value as WatermarkOptions['layout'],
                      }))
                      setResult(null)
                    }}
                  >
                    <option value="tiled">Tiled Diagonal Grid</option>
                    <option value="single">Single Centered Stamp</option>
                  </select>
                </label>

                <label className="field">
                  <span>Color</span>
                  <input
                    type="color"
                    value={options.colorHex}
                    onChange={(e) => {
                      setOptions((p) => ({ ...p, colorHex: e.target.value }))
                      setResult(null)
                    }}
                  />
                </label>
              </div>

              <label className="field">
                <span>Opacity ({Math.round(options.opacity * 100)}%)</span>
                <input
                  type="range"
                  min={0.08}
                  max={0.9}
                  step={0.02}
                  value={options.opacity}
                  onChange={(e) => {
                    setOptions((p) => ({ ...p, opacity: Number(e.target.value) }))
                    setResult(null)
                  }}
                />
              </label>

              <label className="field">
                <span>Font Size ({options.fontSize}px)</span>
                <input
                  type="range"
                  min={16}
                  max={96}
                  step={2}
                  value={options.fontSize}
                  onChange={(e) => {
                    setOptions((p) => ({ ...p, fontSize: Number(e.target.value) }))
                    setResult(null)
                  }}
                />
              </label>

              <label className="field">
                <span>Rotation Angle ({options.angle}°)</span>
                <input
                  type="range"
                  min={-75}
                  max={75}
                  step={5}
                  value={options.angle}
                  onChange={(e) => {
                    setOptions((p) => ({ ...p, angle: Number(e.target.value) }))
                    setResult(null)
                  }}
                />
              </label>

              {kind === 'pdf' && (
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={stripMetadata}
                    onChange={(e) => setStripMetadata(e.target.checked)}
                  />
                  <span>Strip hidden PDF metadata</span>
                </label>
              )}

              <button
                type="button"
                className="btn btn--primary"
                disabled={busy || !options.text.trim()}
                onClick={handleApply}
              >
                <Stamp size={16} />
                {busy ? 'Applying Watermark...' : 'Apply Watermark & Export'}
              </button>
            </div>
          </div>

          <div className="card">
            <div className="card__header">
              <h3>Live Preview {kind === 'pdf' ? '(Page 1)' : ''}</h3>
            </div>
            <div className="canvas-frame">
              <canvas ref={previewCanvasRef} className="preview-canvas" />
            </div>
          </div>
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}
      {result && (
        <ResultBanner
          artifact={result}
          currentTool="watermark"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
