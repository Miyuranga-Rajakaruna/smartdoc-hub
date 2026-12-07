import { Hash } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { addPageNumbersToPdf, getPdfPageCount } from '../../lib/pdfEngine'
import type { PageNumberFormat, PageNumberPosition, ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

const POSITIONS: { id: PageNumberPosition; label: string }[] = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-center', label: 'Top Center' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
]

export function PageNumbersTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [position, setPosition] = useState<PageNumberPosition>('bottom-center')
  const [format, setFormat] = useState<PageNumberFormat>('page-x-of-y')
  const [startFrom, setStartFrom] = useState(1)
  const [fontSize, setFontSize] = useState(12)
  const [colorHex, setColorHex] = useState('#334155')
  const [marginPt, setMarginPt] = useState(24)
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
    try {
      const bytes = await readFileBytes(picked)
      const count = await getPdfPageCount(bytes)
      setFile(picked)
      setPageCount(count)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF.')
    }
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  const handleApply = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await addPageNumbersToPdf(file, {
        position,
        format,
        startFrom,
        fontSize,
        colorHex,
        marginPt,
        stripMetadata,
      })
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add page numbers.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Add Page Numbers</h2>
          <p>Stamp clean, customizable page numbers onto every page of your PDF.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Choose corner/center placement, format (1, 1/10, Page 1 of 10), and starting number"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {pageCount} page{pageCount === 1 ? '' : 's'}
            </h3>
          </div>

          <div className="field">
            <span>Position</span>
            <div className="pos-grid">
              {POSITIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`btn btn--sm ${position === p.id ? 'btn--primary' : 'btn--ghost'}`}
                  onClick={() => setPosition(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="options-grid">
            <label className="field">
              <span>Format</span>
              <select
                className="input"
                value={format}
                onChange={(e) => setFormat(e.target.value as PageNumberFormat)}
              >
                <option value="number">1, 2, 3…</option>
                <option value="x-of-y">1 / 10, 2 / 10…</option>
                <option value="page-x-of-y">Page 1 of 10…</option>
              </select>
            </label>

            <label className="field">
              <span>Start Number</span>
              <input
                type="number"
                className="input"
                min={1}
                value={startFrom}
                onChange={(e) => setStartFrom(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>

            <label className="field">
              <span>Font Size: {fontSize} pt</span>
              <input
                type="range"
                min={8}
                max={24}
                step={1}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
            </label>

            <label className="field">
              <span>Margin: {marginPt} pt</span>
              <input
                type="range"
                min={12}
                max={60}
                step={4}
                value={marginPt}
                onChange={(e) => setMarginPt(Number(e.target.value))}
              />
            </label>

            <label className="field">
              <span>Text Color</span>
              <input
                type="color"
                className="input input--color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
              />
            </label>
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
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleApply}>
              <Hash size={16} />
              {busy ? 'Numbering Pages…' : 'Add Page Numbers'}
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
          currentTool="page-numbers"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
