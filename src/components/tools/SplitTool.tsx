import { Check, Scissors } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, parsePageRanges, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { getPdfPageCount, renderAllPdfThumbnails, splitPdf } from '../../lib/pdfEngine'
import type { SplitMode } from '../../lib/pdfEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface ThumbItem {
  pageNumber: number
  dataUrl: string
}

export function SplitTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [thumbs, setThumbs] = useState<ThumbItem[]>([])
  const [loadingThumbs, setLoadingThumbs] = useState(false)
  const [mode, setMode] = useState<SplitMode>('extract-single')
  const [selectedPages, setSelectedPages] = useState<number[]>([])
  const [rangesText, setRangesText] = useState('1-2, 3-4')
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
    setThumbs([])
    setLoadingThumbs(true)

    try {
      const bytes = await readFileBytes(picked)
      const count = await getPdfPageCount(bytes)
      setTotalPages(count)
      setSelectedPages(count > 0 ? [1] : [])
      setRangesText(count >= 2 ? `1-${Math.ceil(count / 2)}, ${Math.ceil(count / 2) + 1}-${count}` : '1')
      const rendered = await renderAllPdfThumbnails(bytes, 80, 0.3)
      setThumbs(rendered.map((t) => ({ pageNumber: t.pageNumber, dataUrl: t.dataUrl })))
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

  const togglePage = (pageNumber: number) => {
    setResult(null)
    setSelectedPages((prev) =>
      prev.includes(pageNumber)
        ? prev.filter((p) => p !== pageNumber)
        : [...prev, pageNumber].sort((a, b) => a - b),
    )
  }

  const applyRangeSelection = () => {
    setError(null)
    try {
      const parsed = parsePageRanges(rangesText, totalPages)
      setSelectedPages(parsed)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid range.')
    }
  }

  const handleSplit = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await splitPdf(file, mode, selectedPages, rangesText, stripMetadata)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Split failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Split &amp; Extract PDF Pages</h2>
          <p>Click page thumbnails to extract pages or split into separate PDFs inside a ZIP.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Preview page thumbnails locally and extract exact pages or ranges"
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
                Select None
              </button>
            </div>
          </div>

          <div className="mode-grid">
            <label className={`mode-card ${mode === 'extract-single' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="split-mode"
                checked={mode === 'extract-single'}
                onChange={() => setMode('extract-single')}
              />
              <div>
                <strong>Extract Selected → 1 PDF</strong>
                <span>Combine chosen pages into a new PDF</span>
              </div>
            </label>

            <label className={`mode-card ${mode === 'split-all-zip' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="split-mode"
                checked={mode === 'split-all-zip'}
                onChange={() => setMode('split-all-zip')}
              />
              <div>
                <strong>Every Page → ZIP</strong>
                <span>One PDF per page bundled in a ZIP</span>
              </div>
            </label>

            <label className={`mode-card ${mode === 'split-ranges-zip' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="split-mode"
                checked={mode === 'split-ranges-zip'}
                onChange={() => setMode('split-ranges-zip')}
              />
              <div>
                <strong>Split by Ranges → ZIP</strong>
                <span>One PDF per comma-separated range</span>
              </div>
            </label>
          </div>

          {(mode === 'split-ranges-zip' || mode === 'extract-single') && (
            <div className="field-row">
              <label className="field">
                <span>
                  {mode === 'split-ranges-zip'
                    ? 'Comma-separated PDF output ranges (e.g., 1-2, 3-5, 6)'
                    : 'Quick select pages by range (e.g., 1-3, 5)'}
                </span>
                <div className="input-with-btn">
                  <input
                    type="text"
                    value={rangesText}
                    onChange={(e) => setRangesText(e.target.value)}
                    placeholder="1-3, 5"
                  />
                  {mode === 'extract-single' && (
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={applyRangeSelection}
                    >
                      Apply Selection
                    </button>
                  )}
                </div>
              </label>
            </div>
          )}

          {loadingThumbs ? (
            <div className="muted-note">Rendering local page previews...</div>
          ) : (
            mode === 'extract-single' && (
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
                      <div className="thumb-card__footer">
                        <span>Page {thumb.pageNumber}</span>
                        {selected && <Check size={14} />}
                      </div>
                    </button>
                  )
                })}
              </div>
            )
          )}

          {totalPages > 80 && mode === 'extract-single' && (
            <p className="muted-note">
              Showing first 80 thumbnails; use the range input above to select pages 81–{totalPages}.
            </p>
          )}

          <div className="toolbar">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={stripMetadata}
                onChange={(e) => setStripMetadata(e.target.checked)}
              />
              <span>Strip hidden metadata from output</span>
            </label>

            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleSplit}
            >
              <Scissors size={16} />
              {busy ? 'Splitting locally...' : 'Export Split Result'}
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}
      {result && (
        <ResultBanner
          artifact={result}
          currentTool="split"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
