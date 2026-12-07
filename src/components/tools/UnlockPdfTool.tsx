import { Unlock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { unlockPdf } from '../../lib/advancedPdfEngine'
import { formatBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function UnlockPdfTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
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

  const handleUnlock = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setProgress(null)
    try {
      const artifact = await unlockPdf(file, password, stripMetadata, (current, total) =>
        setProgress({ current, total }),
      )
      setResult(artifact)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not unlock PDF. If it requires an open password, enter it above.',
      )
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Unlock PDF</h2>
          <p>
            Remove print/copy restrictions on PDFs, or unlock a password-protected PDF you have the
            password for, right in your browser.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a locked PDF here'}
        subtitle="Leave password blank for print/copy restriction removal, or enter open password"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>{file.name}</h3>
          </div>

          <label className="field">
            <span>Open Password (optional if only print/copy locked)</span>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter PDF password if required"
            />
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
            <button type="button" className="btn btn--primary" disabled={busy} onClick={handleUnlock}>
              <Unlock size={16} />
              {busy
                ? progress
                  ? `Unlocking page ${progress.current}/${progress.total}…`
                  : 'Unlocking…'
                : 'Unlock PDF'}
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
          currentTool="unlock-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
