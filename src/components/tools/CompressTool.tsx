import { Minimize2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes } from '../../lib/format'
import { compressImage, isImageFile, isPdfFile } from '../../lib/imageEngine'
import { compressPdf } from '../../lib/pdfEngine'
import type {
  ImageCompressOptions,
  PdfCompressOptions,
  ProcessedArtifact,
  ToolProps,
} from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

export function CompressTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [file, setFile] = useState<File | null>(null)
  const [kind, setKind] = useState<'pdf' | 'image' | null>(null)

  const [pdfOpts, setPdfOpts] = useState<PdfCompressOptions>({
    mode: 'raster',
    scale: 1.5,
    jpegQuality: 0.72,
    stripMetadata: true,
  })

  const [imgOpts, setImgOpts] = useState<ImageCompressOptions>({
    format: 'image/webp',
    quality: 0.8,
    maxDimension: 1920,
  })

  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFile = (files: File[]) => {
    const picked = files[0]
    if (!picked) return
    setError(null)
    setResult(null)
    setProgress(null)

    if (isPdfFile(picked)) {
      setFile(picked)
      setKind('pdf')
    } else if (isImageFile(picked)) {
      setFile(picked)
      setKind('image')
    } else {
      setError('Unsupported file. Please choose a PDF, PNG, JPEG, or WebP file.')
    }
  }

  useEffect(() => {
    if (
      initialFile &&
      loadedInitialRef.current !== initialFile &&
      (isPdfFile(initialFile) || isImageFile(initialFile))
    ) {
      loadedInitialRef.current = initialFile
      handleFile([initialFile])
    }
  }, [initialFile])

  const handleCompress = async () => {
    if (!file || !kind) return
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress(null)

    try {
      const artifact =
        kind === 'pdf'
          ? await compressPdf(file, pdfOpts, (current, total) => setProgress({ current, total }))
          : await compressImage(file, imgOpts)
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compression failed.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>Compress PDF &amp; Images</h2>
          <p>Shrink large scanned PDFs or photos directly in your browser while stripping metadata.</p>
        </div>
      </div>

      <DropZone
        accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        title={file ? `Loaded: ${file.name} (${formatBytes(file.size)})` : 'Drop a PDF or image to compress'}
        subtitle="Supports PDF, PNG, JPEG, and WebP · Zero server uploads"
        onFilesSelected={handleFile}
      />

      {file && kind === 'pdf' && (
        <div className="card">
          <div className="card__header">
            <h3>PDF Compression Settings</h3>
          </div>

          <div className="mode-grid">
            <label
              className={`mode-card ${pdfOpts.mode === 'raster' ? 'mode-card--active' : ''}`}
            >
              <input
                type="radio"
                name="pdf-compress-mode"
                checked={pdfOpts.mode === 'raster'}
                onChange={() => setPdfOpts((p) => ({ ...p, mode: 'raster' }))}
              />
              <div>
                <strong>Strong (Re-encode Pages)</strong>
                <span>Best size reduction for scanned docs &amp; heavy images</span>
              </div>
            </label>

            <label
              className={`mode-card ${pdfOpts.mode === 'lossless' ? 'mode-card--active' : ''}`}
            >
              <input
                type="radio"
                name="pdf-compress-mode"
                checked={pdfOpts.mode === 'lossless'}
                onChange={() => setPdfOpts((p) => ({ ...p, mode: 'lossless' }))}
              />
              <div>
                <strong>Lossless Structure</strong>
                <span>Keeps selectable text; compacts PDF streams</span>
              </div>
            </label>
          </div>

          {pdfOpts.mode === 'raster' && (
            <div className="controls-grid">
              <label className="field">
                <span>Resolution Preset</span>
                <select
                  value={pdfOpts.scale}
                  onChange={(e) => setPdfOpts((p) => ({ ...p, scale: Number(e.target.value) }))}
                >
                  <option value={1}>Screen (72 DPI, Smallest)</option>
                  <option value={1.5}>Balanced (108 DPI, Recommended)</option>
                  <option value={2}>Print Ready (144 DPI, Sharp)</option>
                </select>
              </label>

              <label className="field">
                <span>JPEG Quality ({Math.round(pdfOpts.jpegQuality * 100)}%)</span>
                <input
                  type="range"
                  min={0.35}
                  max={0.95}
                  step={0.05}
                  value={pdfOpts.jpegQuality}
                  onChange={(e) =>
                    setPdfOpts((p) => ({ ...p, jpegQuality: Number(e.target.value) }))
                  }
                />
              </label>
            </div>
          )}

          <div className="toolbar">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={pdfOpts.stripMetadata}
                onChange={(e) => setPdfOpts((p) => ({ ...p, stripMetadata: e.target.checked }))}
              />
              <span>Strip hidden PDF metadata</span>
            </label>

            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleCompress}
            >
              <Minimize2 size={16} />
              {busy
                ? progress
                  ? `Compressing page ${progress.current}/${progress.total}...`
                  : 'Compressing...'
                : 'Compress PDF'}
            </button>
          </div>
        </div>
      )}

      {file && kind === 'image' && (
        <div className="card">
          <div className="card__header">
            <h3>Image Compression &amp; Conversion</h3>
          </div>

          <div className="controls-grid">
            <label className="field">
              <span>Output Format</span>
              <select
                value={imgOpts.format}
                onChange={(e) =>
                  setImgOpts((p) => ({
                    ...p,
                    format: e.target.value as ImageCompressOptions['format'],
                  }))
                }
              >
                <option value="image/webp">WebP (Best compression)</option>
                <option value="image/jpeg">JPEG (Universal compatibility)</option>
                <option value="image/png">PNG (Lossless)</option>
              </select>
            </label>

            <label className="field">
              <span>Max Width / Height</span>
              <select
                value={imgOpts.maxDimension}
                onChange={(e) =>
                  setImgOpts((p) => ({ ...p, maxDimension: Number(e.target.value) }))
                }
              >
                <option value={0}>Keep Original Dimensions</option>
                <option value={2560}>2560 px (2.5K)</option>
                <option value={1920}>1920 px (Full HD)</option>
                <option value={1280}>1280 px (Web)</option>
                <option value={800}>800 px (Compact)</option>
              </select>
            </label>

            {imgOpts.format !== 'image/png' && (
              <label className="field">
                <span>Quality ({Math.round(imgOpts.quality * 100)}%)</span>
                <input
                  type="range"
                  min={0.3}
                  max={0.95}
                  step={0.05}
                  value={imgOpts.quality}
                  onChange={(e) =>
                    setImgOpts((p) => ({ ...p, quality: Number(e.target.value) }))
                  }
                />
              </label>
            )}
          </div>

          <div className="toolbar">
            <span className="muted-note">EXIF, GPS &amp; camera tags are stripped automatically.</span>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleCompress}
            >
              <Minimize2 size={16} />
              {busy ? 'Compressing...' : 'Compress Image'}
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}
      {result && (
        <ResultBanner
          artifact={result}
          currentTool="compress"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
