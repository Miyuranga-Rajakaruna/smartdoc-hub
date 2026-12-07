import { Grid2X2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { createHandoutPdf } from '../../lib/officeEngine'
import { getPdfPageCount } from '../../lib/pdfEngine'
import type { PageOrientation, ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function HandoutTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [pagesPerSheet, setPagesPerSheet] = useState<2 | 4 | 6>(4)
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4')
  const [orientation, setOrientation] = useState<PageOrientation>('landscape')
  const [drawBorders, setDrawBorders] = useState(true)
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

  const handleCreate = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await createHandoutPdf(file, {
        pagesPerSheet,
        pageSize,
        orientation,
        drawBorders,
        stripMetadata,
      })
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create handout PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Handout Maker (2 / 4 / 6 Slides per Page)</h2>
          <p>
            Save paper &amp; ink by placing 2, 4, or 6 PDF pages onto each printed sheet, ideal for
            student lecture slides and office meeting handouts.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Keeps text & vector graphics sharp while shrinking page count"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {pageCount} page{pageCount === 1 ? '' : 's'} →{' '}
              {Math.ceil(pageCount / pagesPerSheet)} sheet(s)
            </h3>
          </div>

          <div className="options-grid">
            <label className="field">
              <span>Pages Per Sheet</span>
              <select
                className="input"
                value={pagesPerSheet}
                onChange={(e) => setPagesPerSheet(Number(e.target.value) as 2 | 4 | 6)}
              >
                <option value={2}>2 pages per sheet (Saves 50% paper)</option>
                <option value={4}>4 pages per sheet (Saves 75% paper)</option>
                <option value={6}>6 pages per sheet (Compact study sheet)</option>
              </select>
            </label>

            <label className="field">
              <span>Paper Size</span>
              <select
                className="input"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')}
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
            </label>

            <label className="field">
              <span>Orientation</span>
              <select
                className="input"
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as PageOrientation)}
              >
                <option value="landscape">Landscape (Recommended)</option>
                <option value="portrait">Portrait</option>
              </select>
            </label>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={drawBorders}
              onChange={(e) => setDrawBorders(e.target.checked)}
            />
            <span>Draw subtle frame borders around each slide/page</span>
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
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleCreate}>
              <Grid2X2 size={16} />
              {busy ? 'Building Handout…' : `Create ${pagesPerSheet}-Up Handout PDF`}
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
          currentTool="handout-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
