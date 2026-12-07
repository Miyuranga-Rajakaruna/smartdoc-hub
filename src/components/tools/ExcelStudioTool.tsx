import { FileSpreadsheet, FileText } from 'lucide-react'
import { useState } from 'react'
import { excelToPdf, excelToWord, wordToExcel } from '../../lib/excelEngine'
import { formatBytes, getExtension } from '../../lib/format'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function ExcelStudioTool({ onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [sourceKind, setSourceKind] = useState<'excel' | 'word' | null>(null)
  const [excelTarget, setExcelTarget] = useState<'pdf' | 'docx'>('pdf')
  const [wordTarget, setWordTarget] = useState<'xlsx' | 'csv'>('xlsx')
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape')
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const handleFile = (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    const ext = getExtension(picked.name)
    setError(null)
    setResult(null)

    if (ext === 'xlsx' || ext === 'csv') {
      setFile(picked)
      setSourceKind('excel')
    } else if (ext === 'docx') {
      setFile(picked)
      setSourceKind('word')
    } else {
      setError('Please select an Excel (.xlsx), CSV (.csv), or Word (.docx) file.')
    }
  }

  const handleConvert = async () => {
    if (!file || !sourceKind) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      let artifact: ProcessedArtifact
      if (sourceKind === 'excel') {
        artifact =
          excelTarget === 'pdf'
            ? await excelToPdf(file, { orientation, stripMetadata })
            : await excelToWord(file)
      } else {
        artifact = await wordToExcel(file, wordTarget)
      }
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Excel ↔ Word &amp; PDF Converter</h2>
          <p>
            Convert Excel (`.xlsx` / `.csv`) into formatted PDFs or Word tables, or turn Word
            (`.docx`) tables and lists into Excel spreadsheets, 100% locally.
          </p>
        </div>
      </div>

      <DropZone
        accept=".xlsx,.csv,.docx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        title={
          file
            ? `Loaded: ${file.name} (${formatBytes(file.size)})`
            : 'Drop an Excel (.xlsx / .csv) or Word (.docx) file here'
        }
        subtitle="Supports Excel → PDF, Excel → Word (.docx), and Word → Excel (.xlsx / .csv)"
        onFilesSelected={handleFile}
      />

      {file && sourceKind === 'excel' && (
        <div className="card">
          <div className="card__header">
            <h3>{file.name} · Excel / CSV Options</h3>
          </div>

          <div className="mode-grid">
            <label className={`mode-card ${excelTarget === 'pdf' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="excel-target"
                checked={excelTarget === 'pdf'}
                onChange={() => setExcelTarget('pdf')}
              />
              <div>
                <strong>Excel → PDF Table</strong>
                <span>Clean, bordered table pages ready to print or share.</span>
              </div>
            </label>
            <label className={`mode-card ${excelTarget === 'docx' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="excel-target"
                checked={excelTarget === 'docx'}
                onChange={() => setExcelTarget('docx')}
              />
              <div>
                <strong>Excel → Word (.docx)</strong>
                <span>Turns every worksheet into an editable Word table.</span>
              </div>
            </label>
          </div>

          {excelTarget === 'pdf' && (
            <>
              <div className="options-grid">
                <label className="field">
                  <span>Page Orientation</span>
                  <select
                    className="input"
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as 'landscape' | 'portrait')}
                  >
                    <option value="landscape">Landscape (Best for wide tables)</option>
                    <option value="portrait">Portrait</option>
                  </select>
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
            </>
          )}

          <div className="actions-row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleConvert}>
              {excelTarget === 'pdf' ? <FileSpreadsheet size={16} /> : <FileText size={16} />}
              {busy
                ? 'Converting…'
                : excelTarget === 'pdf'
                  ? 'Convert Excel to PDF'
                  : 'Convert Excel to Word (.docx)'}
            </button>
          </div>
        </div>
      )}

      {file && sourceKind === 'word' && (
        <div className="card">
          <div className="card__header">
            <h3>{file.name} · Word → Excel Options</h3>
          </div>

          <div className="mode-grid">
            <label className={`mode-card ${wordTarget === 'xlsx' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="word-target"
                checked={wordTarget === 'xlsx'}
                onChange={() => setWordTarget('xlsx')}
              />
              <div>
                <strong>Word → Excel (.xlsx)</strong>
                <span>Extracts Word tables &amp; rows into a real Excel workbook.</span>
              </div>
            </label>
            <label className={`mode-card ${wordTarget === 'csv' ? 'mode-card--active' : ''}`}>
              <input
                type="radio"
                name="word-target"
                checked={wordTarget === 'csv'}
                onChange={() => setWordTarget('csv')}
              />
              <div>
                <strong>Word → CSV (.csv)</strong>
                <span>Simple comma-separated file for Excel or Google Sheets.</span>
              </div>
            </label>
          </div>

          <div className="actions-row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleConvert}>
              <FileSpreadsheet size={16} />
              {busy ? 'Converting…' : `Convert Word to ${wordTarget.toUpperCase()}`}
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
          currentTool="excel-studio"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
