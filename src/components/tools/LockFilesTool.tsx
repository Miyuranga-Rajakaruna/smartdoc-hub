import { Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import { lockAnyFileToSelfUnlockHtml, lockPdfWithPassword } from '../../lib/lockEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function LockFilesTool({ initialFile }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [lockMode, setLockMode] = useState<'pdf-standard' | 'aes-vault'>('pdf-standard')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    setError(null)
    setResult(null)
    setFile(picked)
    setLockMode(isPdfFile(picked) ? 'pdf-standard' : 'aes-vault')
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile) {
      loadedInitialRef.current = initialFile
      handleFile([initialFile])
    }
  }, [initialFile])

  const isPdf = file ? isPdfFile(file) : false
  const passwordsMatch = password.length > 0 && password === confirmPassword

  const handleLock = async () => {
    if (!file) return
    if (!password.trim()) {
      setError('Please enter a password.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-type to confirm.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const artifact =
        isPdf && lockMode === 'pdf-standard'
          ? await lockPdfWithPassword(file, password, password, stripMetadata)
          : await lockAnyFileToSelfUnlockHtml(file, password)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to lock file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Lock PDF &amp; Protect Any File</h2>
          <p>
            Add a password to any PDF (opens in any PDF reader) or encrypt Word, Excel, PowerPoint,
            photos, and ZIPs with AES-256-GCM.
          </p>
        </div>
      </div>

      <DropZone
        accept="*/*"
        title={
          file
            ? `Loaded: ${file.name} (${formatBytes(file.size)})`
            : 'Drop a PDF, Word, Excel, PowerPoint, Image, or any file here'
        }
        subtitle="Encrypted 100% locally in your browser; passwords never leave your device"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>{file.name}</h3>
          </div>

          {isPdf && (
            <div className="mode-grid">
              <label
                className={`mode-card ${lockMode === 'pdf-standard' ? 'mode-card--active' : ''}`}
              >
                <input
                  type="radio"
                  name="lock-mode"
                  checked={lockMode === 'pdf-standard'}
                  onChange={() => setLockMode('pdf-standard')}
                />
                <div>
                  <strong>Password-Protected PDF (.pdf)</strong>
                  <span>Prompts for password in Chrome, Edge, Acrobat &amp; Preview.</span>
                </div>
              </label>
              <label
                className={`mode-card ${lockMode === 'aes-vault' ? 'mode-card--active' : ''}`}
              >
                <input
                  type="radio"
                  name="lock-mode"
                  checked={lockMode === 'aes-vault'}
                  onChange={() => setLockMode('aes-vault')}
                />
                <div>
                  <strong>AES-256 Self-Unlocking Vault (.html)</strong>
                  <span>Military-grade AES-256-GCM wrapper; unlocks offline in any browser.</span>
                </div>
              </label>
            </div>
          )}

          <div className="options-grid">
            <label className="field">
              <span>Set Password</span>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter a strong password"
              />
            </label>
            <label className="field">
              <span>Confirm Password</span>
              <input
                type="password"
                className="input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
              />
            </label>
          </div>

          {isPdf && lockMode === 'pdf-standard' && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={stripMetadata}
                onChange={(e) => setStripMetadata(e.target.checked)}
              />
              <span>Strip hidden metadata before locking</span>
            </label>
          )}

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || !passwordsMatch}
              onClick={handleLock}
            >
              <Lock size={16} />
              {busy
                ? 'Encrypting…'
                : isPdf && lockMode === 'pdf-standard'
                  ? 'Lock PDF with Password'
                  : 'Encrypt File with AES-256'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {result && <ResultBanner artifact={result} currentTool="lock-files" />}
    </div>
  )
}
