import { ArrowRight, CheckCircle2, Download } from 'lucide-react'
import { downloadBlob, formatBytes, formatSavingsPercent } from '../lib/format'
import type { ProcessedArtifact, ToolId } from '../lib/types'

interface NextToolOption {
  id: ToolId
  label: string
}

const PDF_NEXT_TOOLS: NextToolOption[] = [
  { id: 'sign', label: 'Sign PDF' },
  { id: 'edit-pdf', label: 'Edit PDF' },
  { id: 'pdf-forms', label: 'Fill Forms' },
  { id: 'watermark', label: 'Add Watermark' },
  { id: 'page-numbers', label: 'Page Numbers' },
  { id: 'compress', label: 'Compress' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'organize', label: 'Organize Pages' },
  { id: 'crop', label: 'Crop' },
  { id: 'split', label: 'Split' },
  { id: 'handout-pdf', label: 'Handout (2/4/6-Up)' },
  { id: 'flatten-pdf', label: 'Flatten Forms' },
  { id: 'lock-files', label: 'Lock with Password' },
  { id: 'metadata', label: 'Strip Metadata' },
  { id: 'redact', label: 'Redact' },
  { id: 'pdf-to-image', label: 'Export as JPG/PNG' },
  { id: 'pdf-to-text', label: 'Extract Text' },
]

interface ResultBannerProps {
  artifact: ProcessedArtifact
  currentTool?: ToolId
  onContinueWithTool?: (nextTool: ToolId, file: File) => void
}

export function ResultBanner({ artifact, currentTool, onContinueWithTool }: ResultBannerProps) {
  const showSavings = artifact.originalSize > 0
  const savedSmaller = artifact.outputSize <= artifact.originalSize
  const isPdfResult =
    artifact.blob.type === 'application/pdf' || artifact.fileName.toLowerCase().endsWith('.pdf')

  const handleContinue = (nextTool: ToolId) => {
    if (!onContinueWithTool) return
    const nextFile = new File([artifact.blob], artifact.fileName, {
      type: 'application/pdf',
    })
    onContinueWithTool(nextTool, nextFile)
  }

  return (
    <div className="result-banner-wrap" role="status" aria-live="polite">
      <div className="result-banner">
        <div className="result-banner__info">
          <div className="result-banner__heading">
            <CheckCircle2 size={20} className="text-emerald" />
            <strong>Ready: {artifact.fileName}</strong>
          </div>
          <div className="result-banner__meta">
            <span>Output: {formatBytes(artifact.outputSize)}</span>
            {showSavings && (
              <>
                <span>·</span>
                <span>Original: {formatBytes(artifact.originalSize)}</span>
                <span className={`pill ${savedSmaller ? 'pill--emerald' : 'pill--neutral'}`}>
                  {formatSavingsPercent(artifact.originalSize, artifact.outputSize)}
                </span>
              </>
            )}
          </div>
          {artifact.details && <p className="result-banner__details">{artifact.details}</p>}
        </div>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => downloadBlob(artifact.blob, artifact.fileName)}
        >
          <Download size={16} />
          Download File
        </button>
      </div>

      {isPdfResult && onContinueWithTool && (
        <div className="next-chain">
          <div className="next-chain__label">
            <ArrowRight size={14} className="text-emerald" />
            <span>
              <strong>Continue with this PDF</strong> (no need to download &amp; re-upload):
            </span>
          </div>
          <div className="next-chain__chips">
            {PDF_NEXT_TOOLS.filter((t) => t.id !== currentTool).map((tool) => (
              <button
                key={tool.id}
                type="button"
                className="chain-chip"
                onClick={() => handleContinue(tool.id)}
              >
                {tool.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
