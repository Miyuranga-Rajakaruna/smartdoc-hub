import { getExtension, stripExtension } from './format'
import type { ImageCompressOptions, ProcessedArtifact, WatermarkOptions, NormalizedRect } from './types'

export function isImageFile(file: { name: string; type?: string }): boolean {
  const mime = (file.type || '').toLowerCase()
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp') {
    return true
  }
  const ext = getExtension(file.name)
  return ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp'
}

export function isPdfFile(file: { name: string; type?: string }): boolean {
  const mime = (file.type || '').toLowerCase()
  return mime === 'application/pdf' || getExtension(file.name) === 'pdf'
}

export async function renderBlobToCanvas(
  blob: Blob,
  maxDimension = 0,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const bitmap = await createImageBitmap(blob)
  try {
    let targetW = bitmap.width
    let targetH = bitmap.height

    if (maxDimension > 0 && Math.max(targetW, targetH) > maxDimension) {
      const ratio = maxDimension / Math.max(targetW, targetH)
      targetW = Math.max(1, Math.round(targetW * ratio))
      targetH = Math.max(1, Math.round(targetH * ratio))
    }

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Browser 2D canvas context is unavailable.')
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH)
    return { canvas, width: targetW, height: targetH }
  } finally {
    bitmap.close()
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode image as ${mimeType}.`))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality,
    )
  })
}

export function extensionForMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png'
  if (mimeType === 'image/webp') return 'webp'
  return 'jpg'
}

export async function stripImageMetadata(file: File): Promise<ProcessedArtifact> {
  const { canvas } = await renderBlobToCanvas(file, 0)
  const mime =
    file.type === 'image/png' || getExtension(file.name) === 'png'
      ? 'image/png'
      : file.type === 'image/webp' || getExtension(file.name) === 'webp'
        ? 'image/webp'
        : 'image/jpeg'
  const quality = mime === 'image/png' ? undefined : 0.94
  const blob = await canvasToBlob(canvas, mime, quality)

  return {
    blob,
    fileName: `${stripExtension(file.name)}-clean.${extensionForMime(mime)}`,
    originalSize: file.size,
    outputSize: blob.size,
    details: 'Re-encoded pixel buffer with all EXIF, GPS, XMP, and text chunks removed.',
  }
}

export async function compressImage(
  file: File,
  options: ImageCompressOptions,
): Promise<ProcessedArtifact> {
  const { canvas, width, height } = await renderBlobToCanvas(file, options.maxDimension)
  const quality = options.format === 'image/png' ? undefined : options.quality
  const blob = await canvasToBlob(canvas, options.format, quality)

  return {
    blob,
    fileName: `${stripExtension(file.name)}-compressed.${extensionForMime(options.format)}`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `${width} × ${height} px (${options.format.replace('image/', '').toUpperCase()}, metadata stripped)`,
  }
}

export function drawWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: WatermarkOptions,
): void {
  const text = options.text.trim()
  if (!text) return

  ctx.save()
  ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity))
  ctx.fillStyle = options.colorHex
  ctx.font = `700 ${Math.max(10, options.fontSize)}px system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const angleRad = (-options.angle * Math.PI) / 180

  if (options.layout === 'single') {
    ctx.translate(width / 2, height / 2)
    ctx.rotate(angleRad)
    ctx.fillText(text, 0, 0)
  } else {
    const metrics = ctx.measureText(text)
    const stepX = Math.max(metrics.width + 90, options.fontSize * 4.5)
    const stepY = Math.max(options.fontSize * 3.4, 110)
    const diagonal = Math.hypot(width, height)

    ctx.translate(width / 2, height / 2)
    ctx.rotate(angleRad)

    for (let y = -diagonal; y <= diagonal; y += stepY) {
      const rowOffset = Math.round(y / stepY) % 2 === 0 ? 0 : stepX / 2
      for (let x = -diagonal; x <= diagonal; x += stepX) {
        ctx.fillText(text, x + rowOffset, y)
      }
    }
  }

  ctx.restore()
}

export async function watermarkImage(
  file: File,
  options: WatermarkOptions,
): Promise<ProcessedArtifact> {
  const { canvas, width, height } = await renderBlobToCanvas(file, 0)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable.')

  // Scale font size relative to image width so previews match large photos sensibly
  const scaleFactor = Math.max(1, width / 900)
  drawWatermarkOnCanvas(ctx, width, height, {
    ...options,
    fontSize: Math.round(options.fontSize * scaleFactor),
  })

  const mime =
    file.type === 'image/png' || getExtension(file.name) === 'png'
      ? 'image/png'
      : 'image/jpeg'
  const blob = await canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : 0.92)

  return {
    blob,
    fileName: `${stripExtension(file.name)}-watermarked.${extensionForMime(mime)}`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Watermark applied & metadata stripped (${width} × ${height} px)`,
  }
}

export async function redactImage(
  file: File,
  rects: NormalizedRect[],
  fillColorHex: string,
): Promise<ProcessedArtifact> {
  const { canvas, width, height } = await renderBlobToCanvas(file, 0)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable.')

  ctx.save()
  ctx.fillStyle = fillColorHex
  for (const rect of rects) {
    ctx.fillRect(
      rect.x * width,
      rect.y * height,
      rect.width * width,
      rect.height * height,
    )
  }
  ctx.restore()

  const mime =
    file.type === 'image/png' || getExtension(file.name) === 'png'
      ? 'image/png'
      : 'image/jpeg'
  const blob = await canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : 0.94)

  return {
    blob,
    fileName: `${stripExtension(file.name)}-redacted.${extensionForMime(mime)}`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `${rects.length} region(s) permanently burned into pixels; EXIF metadata stripped.`,
  }
}
