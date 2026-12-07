import { FileText } from 'lucide-react'
import { useState } from 'react'
import { formatBytes, getExtension } from '../../lib/format'
import { docToPdf } from '../../lib/officeEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

const SUPPORTED = new Set(['docx', 'txt', 'md', 'markdown'])

export function DocToPdfTool({ onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4')
  const [fontSize, setFontSize] = useState(11)
  const [marginPt, setMarginPt] = useState(48)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const handleFile = (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    if (!SUPPORTED.has(getExtension(picked.name))) {
      setError('Please choose a Word (.docx), Text (.txt), or Markdown (.md) file.')
      return
    }
    setError(null)
    setResult(null)
    setFile(picked)
  }

  const handleConvert = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await docToPdf(file, {
        pageSize,
        fontSize,
        marginPt,
        stripMetadata,
      })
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
          <h2>Word / Notes to PDF</h2>
          <p>
            Convert Word documents (.docx), study notes (.md), or plain text (.txt) into a neat,
            printable PDF.
          </p>
        </div>
      </div>

      <DropZone
        accept=".docx,.txt,.md,.markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a .docx, .txt, or .md file here'}
        subtitle="Great for assignments, meeting notes, and quick reports"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>{file.name}</h3>
          </div>

          <div className="options-grid">
            <label className="field">
              <span>Paper Size</span>
              <select
                className="input"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')}
              >
                <option value="a4">A4 (Standard)</option>
                <option value="letter">US Letter</option>
              </select>
            </label>

            <label className="field">
              <span>Text Size: {fontSize} pt</span>
              <input
                type="range"
                min={9}
                max={16}
                step={1}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
            </label>

            <label className="field">
              <span>Page Margins: {marginPt} pt</span>
              <input
                type="range"
                min={24}
                max={72}
                step={8}
                value={marginPt}
                onChange={(e) => setMarginPt(Number(e.target.value))}
              />
            </label>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span>Strip hidden document metadata</span>
          </label>

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleConvert}
            >
              <FileText size={16} />
              {busy ? 'Creating PDF…' : 'Convert to PDF'}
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
          currentTool="doc-to-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
