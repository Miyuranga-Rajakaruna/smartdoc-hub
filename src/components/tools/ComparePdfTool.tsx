import { ChevronLeft, ChevronRight, GitCompare } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { extractPdfText } from '../../lib/officeEngine'
import { getPdfPageCount, renderPdfPageToCanvas } from '../../lib/pdfEngine'
import type { ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'

export function ComparePdfTool({ initialFile }: ToolProps) {
  const [fileA, setFileA] = useState<File | null>(null)
  const [fileB, setFileB] = useState<File | null>(null)
  const [bytesA, setBytesA] = useState<Uint8Array | null>(null)
  const [bytesB, setBytesB] = useState<Uint8Array | null>(null)
  const [pagesA, setPagesA] = useState(0)
  const [pagesB, setPagesB] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [diffPixels, setDiffPixels] = useState<number | null>(null)
  const [textDiffSummary, setTextDiffSummary] = useState<{ added: string[]; removed: string[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const canvasARef = useRef<HTMLCanvasElement | null>(null)
  const canvasBRef = useRef<HTMLCanvasElement | null>(null)
  const diffCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const loadFile = async (side: 'A' | 'B', files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    try {
      const bytes = await readFileBytes(picked)
      const count = await getPdfPageCount(bytes)
      if (side === 'A') {
        setFileA(picked)
        setBytesA(bytes)
        setPagesA(count)
      } else {
        setFileB(picked)
        setBytesB(bytes)
        setPagesB(count)
      }
      setCurrentPage(1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF.')
    }
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      void loadFile('A', [initialFile])
    }
  }, [initialFile])

  const maxPages = Math.max(pagesA, pagesB)

  useEffect(() => {
    if (!bytesA || !bytesB || !canvasARef.current || !canvasBRef.current || !diffCanvasRef.current) return
    let cancelled = false

    const renderCompare = async () => {
      try {
        const cA = canvasARef.current!
        const cB = canvasBRef.current!
        const cDiff = diffCanvasRef.current!

        if (currentPage <= pagesA) {
          await renderPdfPageToCanvas(bytesA, currentPage, 1.1, cA)
        }
        if (currentPage <= pagesB) {
          await renderPdfPageToCanvas(bytesB, currentPage, 1.1, cB)
        }
        if (cancelled) return

        const w = Math.max(cA.width, cB.width)
        const h = Math.max(cA.height, cB.height)
        cDiff.width = w
        cDiff.height = h
        const ctxDiff = cDiff.getContext('2d')
        const ctxA = cA.getContext('2d')
        const ctxB = cB.getContext('2d')
        if (!ctxDiff || !ctxA || !ctxB) return

        const imgA = ctxA.getImageData(0, 0, Math.min(w, cA.width), Math.min(h, cA.height))
        const imgB = ctxB.getImageData(0, 0, Math.min(w, cB.width), Math.min(h, cB.height))
        const out = ctxDiff.createImageData(w, h)
        let changed = 0

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4
            const inA = x < imgA.width && y < imgA.height
            const inB = x < imgB.width && y < imgB.height
            const idxA = (y * imgA.width + x) * 4
            const idxB = (y * imgB.width + x) * 4

            const rA = inA ? imgA.data[idxA] : 255
            const gA = inA ? imgA.data[idxA + 1] : 255
            const bA = inA ? imgA.data[idxA + 2] : 255
            const rB = inB ? imgB.data[idxB] : 255
            const gB = inB ? imgB.data[idxB + 1] : 255
            const bB = inB ? imgB.data[idxB + 2] : 255

            const diff = Math.abs(rA - rB) + Math.abs(gA - gB) + Math.abs(bA - bB)
            if (diff > 45) {
              changed++
              out.data[idx] = 244
              out.data[idx + 1] = 63
              out.data[idx + 2] = 94
              out.data[idx + 3] = 255
            } else {
              out.data[idx] = Math.round((rA + rB) / 2)
              out.data[idx + 1] = Math.round((gA + gB) / 2)
              out.data[idx + 2] = Math.round((bA + bB) / 2)
              out.data[idx + 3] = 255
            }
          }
        }
        ctxDiff.putImageData(out, 0, 0)
        setDiffPixels(changed)
      } catch {
        // ignore transient render cancellations
      }
    }

    void renderCompare()
    return () => {
      cancelled = true
    }
  }, [bytesA, bytesB, currentPage, pagesA, pagesB])

  useEffect(() => {
    if (!fileA || !fileB) return
    let cancelled = false
    Promise.all([extractPdfText(fileA), extractPdfText(fileB)])
      .then(([resA, resB]) => {
        if (cancelled) return
        const linesA = new Set(resA.fullText.split('\n').map((l) => l.trim()).filter(Boolean))
        const linesB = new Set(resB.fullText.split('\n').map((l) => l.trim()).filter(Boolean))
        const added = Array.from(linesB).filter((l) => !linesA.has(l)).slice(0, 20)
        const removed = Array.from(linesA).filter((l) => !linesB.has(l)).slice(0, 20)
        setTextDiffSummary({ added, removed })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [fileA, fileB])

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Compare Two PDFs</h2>
          <p>
            Spot visual and text differences between two versions of a contract, report, or slide
            deck side by side.
          </p>
        </div>
      </div>

      <div className="options-grid">
        <DropZone
          accept=".pdf,application/pdf"
          title={fileA ? `Original: ${fileA.name} (${formatBytes(fileA.size)})` : '1. Drop Original PDF (A)'}
          subtitle="First version"
          onFilesSelected={(f) => loadFile('A', f)}
        />
        <DropZone
          accept=".pdf,application/pdf"
          title={fileB ? `Updated: ${fileB.name} (${formatBytes(fileB.size)})` : '2. Drop Updated PDF (B)'}
          subtitle="Second version"
          onFilesSelected={(f) => loadFile('B', f)}
        />
      </div>

      {fileA && fileB && (
        <div className="card">
          <div className="card__header">
            <h3>
              <GitCompare size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Page {currentPage} of {maxPages} ·{' '}
              {diffPixels === 0
                ? 'Pages look visually identical'
                : `${diffPixels?.toLocaleString() ?? 0} changed pixels highlighted in rose`}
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
                disabled={currentPage >= maxPages}
                onClick={() => setCurrentPage((p) => p + 1)}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="compare-grid">
            <div className="compare-pane">
              <span className="compare-pane__label">Original (A)</span>
              <canvas ref={canvasARef} className="stage-canvas" />
            </div>
            <div className="compare-pane">
              <span className="compare-pane__label">Updated (B)</span>
              <canvas ref={canvasBRef} className="stage-canvas" />
            </div>
            <div className="compare-pane">
              <span className="compare-pane__label">Visual Diff Overlay</span>
              <canvas ref={diffCanvasRef} className="stage-canvas" />
            </div>
          </div>

          {textDiffSummary && (
            <div className="options-grid">
              <div className="card" style={{ padding: 12 }}>
                <strong style={{ color: 'var(--emerald)' }}>
                  Added in Updated ({textDiffSummary.added.length})
                </strong>
                <ul className="diff-list">
                  {textDiffSummary.added.length === 0 ? (
                    <li className="muted">No new text lines detected.</li>
                  ) : (
                    textDiffSummary.added.map((line, i) => <li key={i}>+ {line}</li>)
                  )}
                </ul>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <strong style={{ color: 'var(--danger)' }}>
                  Removed from Original ({textDiffSummary.removed.length})
                </strong>
                <ul className="diff-list">
                  {textDiffSummary.removed.length === 0 ? (
                    <li className="muted">No removed text lines detected.</li>
                  ) : (
                    textDiffSummary.removed.map((line, i) => <li key={i}>− {line}</li>)
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}
