import { Check, Image as ImageIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { getPdfPageCount, pdfToImages, renderAllPdfThumbnails } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface ThumbItem {
  pageNumber: number
  dataUrl: string
}

export function PdfToImageTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [thumbs, setThumbs] = useState<ThumbItem[]>([])
  const [loadingThumbs, setLoadingThumbs] = useState(false)
  const [selectedPages, setSelectedPages] = useState<number[]>([])
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg')
  const [scale, setScale] = useState(2)
  const [quality, setQuality] = useState(0.9)
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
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
    setThumbs([])
    setLoadingThumbs(true)

    try {
      const bytes = await readFileBytes(picked)
      const count = await getPdfPageCount(bytes)
      setTotalPages(count)
      setSelectedPages(Array.from({ length: count }, (_, i) => i + 1))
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

  const togglePage = (pageNumber: number) => {
    setResult(null)
    setSelectedPages((prev) =>
      prev.includes(pageNumber)
        ? prev.filter((p) => p !== pageNumber)
        : [...prev, pageNumber].sort((a, b) => a - b),
    )
  }

  const handleConvert = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress(null)
    try {
      const artifact = await pdfToImages(
        file,
        { format, scale, quality, pages: selectedPages },
        (current, total) => setProgress({ current, total }),
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>PDF to JPG / PNG</h2>
          <p>
            Convert every PDF page (or selected pages) into crisp high-DPI images. Multi-page
            exports download as a clean ZIP archive.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Render pages locally at 108–216 DPI into JPG or PNG"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {totalPages} page{totalPages === 1 ? '' : 's'}
            </h3>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setSelectedPages(Array.from({ length: totalPages }, (_, i) => i + 1))}
              >
                Select All
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setSelectedPages([])}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="options-grid">
            <label className="field">
              <span>Output Format</span>
              <select
                className="input"
                value={format}
                onChange={(e) => setFormat(e.target.value as 'image/jpeg' | 'image/png')}
              >
                <option value="image/jpeg">JPEG (.jpg) · Smaller size</option>
                <option value="image/png">PNG (.png) · Lossless crisp text</option>
              </select>
            </label>

            <label className="field">
              <span>Resolution (DPI)</span>
              <select
                className="input"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              >
                <option value={1.5}>Normal (108 DPI)</option>
                <option value={2}>High Quality (144 DPI)</option>
                <option value={3}>Ultra Sharp (216 DPI)</option>
              </select>
            </label>

            {format === 'image/jpeg' && (
              <label className="field">
                <span>JPEG Quality: {Math.round(quality * 100)}%</span>
                <input
                  type="range"
                  min={0.5}
                  max={1}
                  step={0.05}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </label>
            )}
          </div>

          {loadingThumbs ? (
            <p className="muted">Rendering page previews locally…</p>
          ) : (
            <div className="thumb-grid">
              {thumbs.map((thumb) => {
                const selected = selectedPages.includes(thumb.pageNumber)
                return (
                  <button
                    key={thumb.pageNumber}
                    type="button"
                    className={`thumb-card ${selected ? 'thumb-card--selected' : ''}`}
                    onClick={() => togglePage(thumb.pageNumber)}
                  >
                    <img src={thumb.dataUrl} alt={`Page ${thumb.pageNumber}`} />
                    <span className="thumb-card__label">Page {thumb.pageNumber}</span>
                    {selected && (
                      <span className="thumb-card__check">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || selectedPages.length === 0}
              onClick={handleConvert}
            >
              <ImageIcon size={16} />
              {busy
                ? progress
                  ? `Rendering ${progress.current}/${progress.total}…`
                  : 'Converting…'
                : `Convert ${selectedPages.length} Page${selectedPages.length === 1 ? '' : 's'} to ${
                    format === 'image/png' ? 'PNG' : 'JPG'
                  }`}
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
          currentTool="pdf-to-image"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
