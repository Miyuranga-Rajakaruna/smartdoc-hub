import { Check, Copy, Download, FileCode2, FileSpreadsheet, FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { parseCsvToRows, rowsToXlsxBlob } from '../../lib/excelEngine'
import { downloadBlob, formatBytes, stripExtension } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { extractPdfText } from '../../lib/officeEngine'
import type { ExtractedPdfTextResult } from '../../lib/officeEngine'
import { pdfToEditableDocxBlob, pdfToExactVisualDocxBlob } from '../../lib/pdfToWordEngine'
import type { ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'

export function PdfToTextTool({ initialFile }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [extracted, setExtracted] = useState<ExtractedPdfTextResult | null>(null)
  const [wordMode, setWordMode] = useState<'editable' | 'visual'>('editable')
  const [copied, setCopied] = useState(false)
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [exportingWord, setExportingWord] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    setCopied(false)
    setFile(picked)
    setBusy(true)
    setProgress(null)

    try {
      const res = await extractPdfText(picked, (current, total) =>
        setProgress({ current, total }),
      )
      setExtracted(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract text from PDF.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  const handleCopy = async () => {
    if (!extracted?.fullText) return
    await navigator.clipboard.writeText(extracted.fullText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownloadText = (ext: 'txt' | 'md' | 'csv') => {
    if (!file || !extracted) return
    const content = ext === 'csv' ? extracted.csvText : extracted.fullText
    const mime = ext === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8'
    const blob = new Blob([content], { type: mime })
    downloadBlob(blob, `${stripExtension(file.name)}.${ext}`)
  }

  const handleDownloadDocx = async () => {
    if (!file) return
    setExportingWord(true)
    setError(null)
    try {
      const blob =
        wordMode === 'visual'
          ? await pdfToExactVisualDocxBlob(file)
          : await pdfToEditableDocxBlob(file)
      downloadBlob(blob, `${stripExtension(file.name)}.docx`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build Word (.docx) file.')
    } finally {
      setExportingWord(false)
    }
  }

  const handleDownloadXlsx = async () => {
    if (!file || !extracted) return
    const rows = parseCsvToRows(extracted.csvText)
    const blob = await rowsToXlsxBlob([{ name: 'Extracted', rows }])
    downloadBlob(blob, `${stripExtension(file.name)}.xlsx`)
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>PDF to Word (.docx) / Excel (.xlsx) / Text</h2>
          <p>
            Convert PDFs into structured Word documents with real tables &amp; headings, or export as
            an exact visual-layout Word file, Excel (`.xlsx`), `.csv`, `.txt`, or `.md`.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF file here'}
        subtitle="Preserves table columns, headings, and reading order locally in your browser"
        onFilesSelected={handleFile}
      />

      {busy && (
        <div className="card">
          <p className="muted">
            {progress
              ? `Reading page ${progress.current} of ${progress.total}…`
              : 'Analyzing PDF layout & tables…'}
          </p>
        </div>
      )}

      {file && !busy && extracted && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {extracted.pageCount} page{extracted.pageCount === 1 ? '' : 's'}
            </h3>
          </div>

          <div className="mode-grid">
            <label className={`mode-card ${wordMode === 'editable' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="word-mode"
                checked={wordMode === 'editable'}
                onChange={() => setWordMode('editable')}
              />
              <div>
                <strong>Editable Word (Tables &amp; Text)</strong>
                <span>Reconstructs headings, paragraphs &amp; real Word tables so you can edit text.</span>
              </div>
            </label>
            <label className={`mode-card ${wordMode === 'visual' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="word-mode"
                checked={wordMode === 'visual'}
                onChange={() => setWordMode('visual')}
              />
              <div>
                <strong>Exact Visual Look (100% Same Layout)</strong>
                <span>Keeps exact PDF design, charts, and scanned pages identical inside Word.</span>
              </div>
            </label>
          </div>

          <div className="btn-group">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={exportingWord}
              onClick={handleDownloadDocx}
            >
              <FileText size={14} />
              {exportingWord ? 'Building .DOCX…' : 'Download Word (.DOCX)'}
            </button>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleDownloadXlsx}>
              <FileSpreadsheet size={14} /> Excel (.XLSX)
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => handleDownloadText('csv')}
            >
              <FileSpreadsheet size={14} /> .CSV
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied!' : 'Copy Text'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => handleDownloadText('txt')}
            >
              <Download size={14} /> .TXT
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => handleDownloadText('md')}
            >
              <FileCode2 size={14} /> .MD
            </button>
          </div>

          <textarea
            className="input"
            rows={13}
            value={extracted.fullText}
            readOnly
            placeholder="No selectable text found (this PDF may be a scanned image; choose 'Exact Visual Look' above for Word)."
            style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', resize: 'vertical' }}
          />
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
