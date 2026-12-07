import { ClipboardList } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { fillPdfFormFields, inspectPdfFormFields } from '../../lib/advancedPdfEngine'
import type { DetectedFormField } from '../../lib/advancedPdfEngine'
import { formatBytes } from '../../lib/format'
import { isPdfFile } from '../../lib/imageEngine'
import type { ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function PdfFormsTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [fields, setFields] = useState<DetectedFormField[]>([])
  const [values, setValues] = useState<Record<string, string | boolean>>({})
  const [flatten, setFlatten] = useState(true)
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
    setFile(picked)
    try {
      const detected = await inspectPdfFormFields(picked)
      setFields(detected)
      const initialVals: Record<string, string | boolean> = {}
      for (const f of detected) {
        initialVals[f.name] = f.value
      }
      setValues(initialVals)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF form fields.')
    }
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isPdfFile(initialFile)) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  const handleSave = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const artifact = await fillPdfFormFields(file, values, flatten, stripMetadata)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fill PDF form.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>PDF Forms Filler</h2>
          <p>
            Automatically detect interactive form fields in a PDF, fill them in cleanly, and lock
            or save your completed form.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a fillable PDF form here'}
        subtitle="Detects text boxes, checkboxes, dropdowns, and radio buttons locally"
        onFilesSelected={handleFile}
      />

      {file && (
        <div className="card">
          <div className="card__header">
            <h3>
              {file.name} · {fields.length} form field{fields.length === 1 ? '' : 's'} found
            </h3>
          </div>

          {fields.length === 0 ? (
            <p className="muted">
              No interactive AcroForm fields were found in this PDF. Tip: use <strong>Edit PDF</strong>{' '}
              or <strong>Sign PDF</strong> to type text directly onto flat/scanned forms!
            </p>
          ) : (
            <>
              <div className="options-grid">
                {fields.map((field) => {
                  if (field.kind === 'checkbox') {
                    return (
                      <label key={field.name} className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={Boolean(values[field.name])}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.name]: e.target.checked }))
                          }
                        />
                        <span>{field.name}</span>
                      </label>
                    )
                  }
                  if ((field.kind === 'dropdown' || field.kind === 'radio') && field.options?.length) {
                    return (
                      <label key={field.name} className="field">
                        <span>{field.name}</span>
                        <select
                          className="input"
                          value={String(values[field.name] ?? '')}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                          }
                        >
                          <option value="">-- Select --</option>
                          {field.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </label>
                    )
                  }
                  return (
                    <label key={field.name} className="field">
                      <span>{field.name}</span>
                      <input
                        type="text"
                        className="input"
                        value={String(values[field.name] ?? '')}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                      />
                    </label>
                  )
                })}
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={flatten}
                  onChange={(e) => setFlatten(e.target.checked)}
                />
                <span>Lock (flatten) filled fields so they cannot be accidentally edited</span>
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
                <button type="button" className="btn btn--primary" disabled={busy} onClick={handleSave}>
                  <ClipboardList size={16} />
                  {busy ? 'Saving Form…' : 'Save Filled PDF'}
                </button>
              </div>
            </>
          )}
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
          currentTool="pdf-forms"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
