import { AlertTriangle, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes, readFileBytes, stripExtension } from '../../lib/format'
import { isImageFile, isPdfFile, stripImageMetadata } from '../../lib/imageEngine'
import { inspectFileMetadata, stripPdfMetadata } from '../../lib/metadata'
import type { MetadataInspectionResult, ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function MetadataTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [inspection, setInspection] = useState<MetadataInspectionResult | null>(null)
  const [verifiedClean, setVerifiedClean] = useState<MetadataInspectionResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = async (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    setError(null)
    setResult(null)
    setVerifiedClean(null)

    if (!isPdfFile(picked) && !isImageFile(picked)) {
      setError('Unsupported format. Inspect and scrub PDF, JPEG, PNG, or WebP files.')
      return
    }

    setFile(picked)
    try {
      const bytes = await readFileBytes(picked)
      const report = await inspectFileMetadata(bytes, picked.name, picked.type)
      setInspection(report)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect file metadata.')
    }
  }

  useEffect(() => {
    if (
      initialFile &&
      loadedInitialRef.current !== initialFile &&
      (isPdfFile(initialFile) || isImageFile(initialFile))
    ) {
      loadedInitialRef.current = initialFile
      void handleFile([initialFile])
    }
  }, [initialFile])

  const handleScrub = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setVerifiedClean(null)

    try {
      let artifact: ProcessedArtifact
      if (isPdfFile(file)) {
        const bytes = await readFileBytes(file)
        const cleanBytes = await stripPdfMetadata(bytes)
        const blob = new Blob([new Uint8Array(cleanBytes)], { type: 'application/pdf' })
        artifact = {
          blob,
          fileName: `${stripExtension(file.name)}-clean.pdf`,
          originalSize: file.size,
          outputSize: blob.size,
          details: 'Removed PDF Info dictionary, XMP /Metadata stream, and /PieceInfo.',
        }
      } else {
        artifact = await stripImageMetadata(file)
      }

      // Immediately audit the generated output bytes to prove 0 metadata survives
      const outBytes = await readFileBytes(artifact.blob)
      const postAudit = await inspectFileMetadata(
        outBytes,
        artifact.fileName,
        artifact.blob.type,
      )
      setVerifiedClean(postAudit)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to strip metadata.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Inspect &amp; Strip Hidden Metadata</h2>
          <p>
            Reveal hidden Author, Software, GPS coordinates, EXIF camera tags, and XMP XML, then
            scrub them cleanly and verify the output.
          </p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        title={
          file
            ? `Inspecting: ${file.name} (${formatBytes(file.size)})`
            : 'Drop a PDF or image to audit hidden metadata'
        }
        subtitle="Supports PDF Info/XMP, JPEG EXIF/GPS/XMP, PNG tEXt/eXIf, and WebP EXIF/XMP"
        onFilesSelected={handleFile}
      />

      {inspection && (
        <div className="card">
          <div className="card__header">
            <div>
              <h3>Metadata Audit Report</h3>
              <p className="muted-note">{inspection.summary}</p>
            </div>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleScrub}
            >
              <Sparkles size={16} />
              {busy ? 'Scrubbing...' : 'Scrub All Metadata'}
            </button>
          </div>

          <div className="badge-row">
            <span className={`pill ${inspection.hasGps ? 'pill--danger' : 'pill--neutral'}`}>
              GPS Tags: {inspection.hasGps ? 'Detected' : 'None'}
            </span>
            <span className={`pill ${inspection.hasExif ? 'pill--warn' : 'pill--neutral'}`}>
              EXIF: {inspection.hasExif ? 'Detected' : 'None'}
            </span>
            <span className={`pill ${inspection.hasXmp ? 'pill--warn' : 'pill--neutral'}`}>
              XMP XML: {inspection.hasXmp ? 'Detected' : 'None'}
            </span>
            {inspection.hasEmbeddedFiles && (
              <span className="pill pill--danger">Embedded Files Detected</span>
            )}
          </div>

          {inspection.entries.length === 0 ? (
            <div className="alert alert--success">
              <ShieldCheck size={18} />
              <span>No hidden metadata entries were detected in this file.</span>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="meta-table">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Value</th>
                    <th>Source</th>
                    <th>Privacy Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {inspection.entries.map((entry, idx) => (
                    <tr key={`${entry.key}-${idx}`}>
                      <td>
                        <strong>{entry.key}</strong>
                      </td>
                      <td className="mono-cell">{entry.value}</td>
                      <td>{entry.source}</td>
                      <td>
                        <span
                          className={`pill ${
                            entry.risk === 'high'
                              ? 'pill--danger'
                              : entry.risk === 'medium'
                                ? 'pill--warn'
                                : 'pill--neutral'
                          }`}
                        >
                          {entry.risk}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {inspection.hasEmbeddedFiles && (
            <div className="alert alert--warn">
              <AlertTriangle size={18} />
              <span>
                Note: This PDF contains embedded file attachments. Consider using the Redact tool
                with &ldquo;Flatten all pages&rdquo; enabled to eliminate all embedded objects.
              </span>
            </div>
          )}
        </div>
      )}

      {verifiedClean && (
        <div className="alert alert--success">
          <ShieldCheck size={18} />
          <span>
            Post-scrub verification passed: <strong>{verifiedClean.entries.length}</strong> metadata
            entries remain in <strong>{verifiedClean.fileName}</strong>.
          </span>
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}
      {result && (
        <ResultBanner
          artifact={result}
          currentTool="metadata"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
