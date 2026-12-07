import { Presentation } from 'lucide-react'
import { useState } from 'react'
import { formatBytes, getExtension } from '../../lib/format'
import { pptxToPdf } from '../../lib/officeEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function PptxToPdfTool({ onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)

  const handleFile = (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    if (getExtension(picked.name) !== 'pptx') {
      setError('Please select a PowerPoint (.pptx) file.')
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
    setProgress(null)
    try {
      const artifact = await pptxToPdf(file, stripMetadata, (current, total) =>
        setProgress({ current, total }),
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert PPTX.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>PowerPoint (PPTX) to PDF</h2>
          <p>
            Turn lecture slides and office presentations (.pptx) into a clean PDF, right inside
            your browser with zero uploads.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a .pptx presentation here'}
        subtitle="Renders slide text, backgrounds, and embedded pictures locally"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>{file.name}</h3>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span>Strip hidden author &amp; presentation metadata</span>
          </label>

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleConvert}
            >
              <Presentation size={16} />
              {busy
                ? progress
                  ? `Rendering Slide ${progress.current}/${progress.total}…`
                  : 'Converting…'
                : 'Convert Slides to PDF'}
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
          currentTool="pptx-to-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
