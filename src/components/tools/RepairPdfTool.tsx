import { Wrench } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { repairPdf } from '../../lib/advancedPdfEngine'
import { formatBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function RepairPdfTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = (files: File[]) => {
    const picked = files[0]
    if (!picked || !isPdfFile(picked)) {
      setError('Please select a valid PDF file.')
      return
    }
    setError(null)
    setResult(null)
    setFile(picked)
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      handleFile([initialFile])
    }
  }, [initialFile])

  const handleRepair = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setProgress(null)
    try {
      const artifact = await repairPdf(file, stripMetadata, (current, total) =>
        setProgress({ current, total }),
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to repair this PDF.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Repair Damaged PDF</h2>
          <p>
            Recover pages and rebuild corrupted or non-standard PDFs so they open and print
            cleanly everywhere.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a damaged PDF here'}
        subtitle="Attempts structural rebuild first, then deep page recovery"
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
            <span>Strip hidden metadata during rebuild</span>
          </label>

          <div className="actions-row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleRepair}>
              <Wrench size={16} />
              {busy
                ? progress
                  ? `Recovering page ${progress.current}/${progress.total}…`
                  : 'Repairing PDF…'
                : 'Repair & Rebuild PDF'}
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
          currentTool="repair-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
