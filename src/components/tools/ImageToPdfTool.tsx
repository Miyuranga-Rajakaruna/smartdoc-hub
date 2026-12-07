import { ArrowDown, ArrowUp, FileImage, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatBytes } from '../../lib/format'
import { isImageFile } from '../../lib/imageEngine'
import { imagesToPdf } from '../../lib/pdfEngine'
import type { PageOrientation, PageSizePreset, ProcessedArtifact, ToolProps } from '../../lib/types'
import { DropZone } from '../DropZone'
import { ResultBanner } from '../ResultBanner'

interface QueuedImage {
  id: string
  file: File
  previewUrl: string
}

export function ImageToPdfTool({ initialFile, onContinueWithTool }: ToolProps) {
  const [items, setItems] = useState<QueuedImage[]>([])
  const [pageSize, setPageSize] = useState<PageSizePreset>('a4')
  const [orientation, setOrientation] = useState<PageOrientation>('portrait')
  const [marginPt, setMarginPt] = useState(24)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedArtifact | null>(null)
  const loadedInitialRef = useRef<File | null>(null)

  const handleFilesSelected = (selected: File[]) => {
    setError(null)
    setResult(null)
    const valid = selected.filter((f) => isImageFile(f))
    if (valid.length < selected.length) {
      setError('Some files were skipped. Only PNG, JPEG, and WebP images are supported.')
    }
    const mapped = valid.map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }))
    setItems((prev) => [...prev, ...mapped])
  }

  useEffect(() => {
    if (initialFile && loadedInitialRef.current !== initialFile && isImageFile(initialFile)) {
      loadedInitialRef.current = initialFile
      handleFilesSelected([initialFile])
    }
  }, [initialFile])

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= items.length) return
    setItems((prev) => {
      const copy = [...prev]
      const [removed] = copy.splice(index, 1)
      copy.splice(nextIdx, 0, removed)
      return copy
    })
  }

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((i) => i.id !== id)
    })
  }

  const handleConvert = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const artifact = await imagesToPdf(
        items.map((i) => i.file),
        { pageSize, orientation, marginPt, stripMetadata },
      )
      setResult(artifact)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div>
          <h2>JPG / PNG to PDF</h2>
          <p>
            Convert one or multiple images into a clean, print-ready PDF with custom page size,
            orientation, and margins.
          </p>
        </div>
      </div>

      <DropZone
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        multiple
        title="Drop images here or click to browse"
        subtitle="Supports PNG, JPEG, and WebP · Reorder images before converting"
        onFilesSelected={handleFilesSelected}
      />

      {items.length > 0 && (
        <div className="card">
          <div className="card__header">
            <h3>Image Queue ({items.length})</h3>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                items.forEach((i) => URL.revokeObjectURL(i.previewUrl))
                setItems([])
                setResult(null)
              }}
            >
              Clear All
            </button>
          </div>

          <ul className="file-list">
            {items.map((item, idx) => (
              <li key={item.id} className="file-item">
                <div className="file-item__meta">
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    style={{
                      width: 38,
                      height: 38,
                      objectFit: 'cover',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                    }}
                  />
                  <div>
                    <div className="file-item__name">{item.file.name}</div>
                    <div className="file-item__size">{formatBytes(item.file.size)}</div>
                  </div>
                </div>
                <div className="file-item__actions">
                  <button
                    type="button"
                    className="btn btn--icon"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--icon"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    aria-label="Move down"
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--icon btn--danger"
                    onClick={() => removeItem(item.id)}
                    aria-label="Remove image"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="options-grid">
            <label className="field">
              <span>Page Size</span>
              <select
                className="input"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as PageSizePreset)}
              >
                <option value="a4">A4 (Standard International)</option>
                <option value="letter">US Letter</option>
                <option value="auto">Fit to Image Size</option>
              </select>
            </label>

            {pageSize !== 'auto' && (
              <label className="field">
                <span>Orientation</span>
                <select
                  className="input"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
            )}

            <label className="field">
              <span>Margin: {marginPt} pt</span>
              <input
                type="range"
                min={0}
                max={64}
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
            <span>Strip all PDF metadata &amp; EXIF info on export</span>
          </label>

          <div className="actions-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={handleConvert}
            >
              <FileImage size={16} />
              {busy ? 'Creating PDF…' : `Convert ${items.length} Image(s) to PDF`}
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
          currentTool="image-to-pdf"
          onContinueWithTool={onContinueWithTool}
        />
      )}
    </div>
  )
}
