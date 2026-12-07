import JSZip from 'jszip'
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  getExtension,
  hexToRgbNormalized,
  parsePageRangeGroups,
  readFileBytes,
  stripExtension,
} from './format'
import { canvasToBlob, extensionForMime, isPdfFile, renderBlobToCanvas } from './imageEngine'
import { clearPdfDocumentMetadata } from './metadata'
import type {
  ImageToPdfOptions,
  NormalizedRect,
  PageNumberOptions,
  PdfCompressOptions,
  PdfToImageOptions,
  ProcessedArtifact,
  SignaturePlacement,
  WatermarkOptions,
} from './types'

let workerConfigured = false
function ensurePdfWorker(): void {
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
    workerConfigured = true
  }
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  return doc.getPageCount()
}

export async function renderPdfPageToCanvas(
  bytes: Uint8Array,
  pageNumber: number,
  scale: number,
  targetCanvas?: HTMLCanvasElement,
): Promise<HTMLCanvasElement> {
  ensurePdfWorker()
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() })
  const pdf = await loadingTask.promise
  try {
    const page = await pdf.getPage(pageNumber)
    const viewport = page.getViewport({ scale })
    const canvas = targetCanvas ?? document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(viewport.width))
    canvas.height = Math.max(1, Math.floor(viewport.height))
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.')
    }
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    return canvas
  } finally {
    await loadingTask.destroy()
  }
}

export async function renderAllPdfThumbnails(
  bytes: Uint8Array,
  maxPages = 80,
  scale = 0.35,
): Promise<{ pageNumber: number; dataUrl: string; width: number; height: number }[]> {
  ensurePdfWorker()
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() })
  const pdf = await loadingTask.promise
  try {
    const count = Math.min(pdf.numPages, maxPages)
    const thumbs: { pageNumber: number; dataUrl: string; width: number; height: number }[] = []

    for (let pageNumber = 1; pageNumber <= count; pageNumber++) {
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      thumbs.push({
        pageNumber,
        dataUrl: canvas.toDataURL('image/jpeg', 0.72),
        width: canvas.width,
        height: canvas.height,
      })
    }
    return thumbs
  } finally {
    await loadingTask.destroy()
  }
}

export async function mergeFilesToPdf(
  files: File[],
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  if (files.length === 0) {
    throw new Error('Select at least one PDF or image file to merge.')
  }

  const outDoc = await PDFDocument.create()
  let totalOriginalSize = 0

  for (const file of files) {
    totalOriginalSize += file.size
    const bytes = await readFileBytes(file)

    if (isPdfFile(file)) {
      const srcDoc = await PDFDocument.load(bytes, {
        updateMetadata: false,
        ignoreEncryption: true,
      })
      const copied = await outDoc.copyPages(srcDoc, srcDoc.getPageIndices())
      for (const page of copied) {
        outDoc.addPage(page)
      }
      continue
    }

    const ext = getExtension(file.name)
    let embeddedImage
    if (file.type === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') {
      embeddedImage = await outDoc.embedJpg(bytes)
    } else if (file.type === 'image/png' || ext === 'png') {
      embeddedImage = await outDoc.embedPng(bytes)
    } else {
      // Convert WebP (or other browser-supported image) to PNG cleanly via canvas
      const { canvas } = await renderBlobToCanvas(file, 0)
      const pngBlob = await canvasToBlob(canvas, 'image/png')
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
      embeddedImage = await outDoc.embedPng(pngBytes)
    }

    // Fit large images sensibly onto max 1000pt while preserving exact aspect ratio
    const maxPt = 900
    const scale =
      Math.max(embeddedImage.width, embeddedImage.height) > maxPt
        ? maxPt / Math.max(embeddedImage.width, embeddedImage.height)
        : 1
    const pageW = embeddedImage.width * scale
    const pageH = embeddedImage.height * scale
    const page = outDoc.addPage([pageW, pageH])
    page.drawImage(embeddedImage, { x: 0, y: 0, width: pageW, height: pageH })
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  const baseName = stripExtension(files[0].name)

  return {
    blob,
    fileName: `${baseName}-merged.pdf`,
    originalSize: totalOriginalSize,
    outputSize: blob.size,
    details: `Merged ${files.length} file(s) into ${outDoc.getPageCount()} page(s).`,
  }
}

export type SplitMode = 'extract-single' | 'split-all-zip' | 'split-ranges-zip'

export async function splitPdf(
  file: File,
  mode: SplitMode,
  selectedPages: number[],
  rangesText: string,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const srcDoc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const totalPages = srcDoc.getPageCount()
  const baseName = stripExtension(file.name)

  if (mode === 'extract-single') {
    if (selectedPages.length === 0) {
      throw new Error('Select at least one page to extract.')
    }
    const validPages = selectedPages
      .filter((p) => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b)
    const outDoc = await PDFDocument.create()
    const copied = await outDoc.copyPages(
      srcDoc,
      validPages.map((p) => p - 1),
    )
    for (const page of copied) outDoc.addPage(page)
    if (stripMetadata) clearPdfDocumentMetadata(outDoc)

    const outBytes = await outDoc.save({ useObjectStreams: true })
    const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
    return {
      blob,
      fileName: `${baseName}-extracted.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      details: `Extracted ${validPages.length} page(s) into a single PDF.`,
    }
  }

  const groups: number[][] =
    mode === 'split-all-zip'
      ? Array.from({ length: totalPages }, (_, idx) => [idx + 1])
      : parsePageRangeGroups(rangesText, totalPages)

  const zip = new JSZip()
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i]
    const outDoc = await PDFDocument.create()
    const copied = await outDoc.copyPages(
      srcDoc,
      group.map((p) => p - 1),
    )
    for (const page of copied) outDoc.addPage(page)
    if (stripMetadata) clearPdfDocumentMetadata(outDoc)

    const outBytes = await outDoc.save({ useObjectStreams: true })
    const label =
      group.length === 1
        ? `page-${String(group[0]).padStart(3, '0')}`
        : `pages-${group[0]}-${group[group.length - 1]}`
    zip.file(`${baseName}-${label}.pdf`, outBytes)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  return {
    blob: zipBlob,
    fileName: `${baseName}-split.zip`,
    originalSize: file.size,
    outputSize: zipBlob.size,
    details: `Created ${groups.length} PDF file(s) inside ZIP archive.`,
  }
}

export async function compressPdf(
  file: File,
  options: PdfCompressOptions,
  onProgress?: (current: number, total: number) => void,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const baseName = stripExtension(file.name)

  if (options.mode === 'lossless') {
    const doc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      ignoreEncryption: true,
    })
    if (options.stripMetadata) {
      clearPdfDocumentMetadata(doc)
    }
    const outBytes = await doc.save({ useObjectStreams: true })
    const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
    return {
      blob,
      fileName: `${baseName}-optimized.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      details: 'Lossless object-stream compaction (searchable text preserved).',
    }
  }

  ensurePdfWorker()
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() })
  const pdf = await loadingTask.promise
  const outDoc = await PDFDocument.create()

  try {
    const total = pdf.numPages
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      onProgress?.(pageNumber, total)
      const page = await pdf.getPage(pageNumber)
      const origViewport = page.getViewport({ scale: 1 })
      const renderViewport = page.getViewport({ scale: options.scale })

      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(renderViewport.width))
      canvas.height = Math.max(1, Math.floor(renderViewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable.')

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, canvasContext: ctx, viewport: renderViewport }).promise

      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', options.jpegQuality)
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer())
      const embedded = await outDoc.embedJpg(jpegBytes)

      const outPage = outDoc.addPage([origViewport.width, origViewport.height])
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: origViewport.width,
        height: origViewport.height,
      })
    }
  } finally {
    await loadingTask.destroy()
  }

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })

  return {
    blob,
    fileName: `${baseName}-compressed.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Raster compression at ${Math.round(options.scale * 72)} DPI, ${Math.round(options.jpegQuality * 100)}% JPEG quality.`,
  }
}

export async function watermarkPdf(
  file: File,
  options: WatermarkOptions,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  const text = options.text.trim()
  if (!text) {
    throw new Error('Enter watermark text before applying.')
  }

  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const { r, g, b } = hexToRgbNormalized(options.colorHex)
  const color = rgb(r, g, b)
  const pages = doc.getPages()
  const fontSize = Math.max(10, options.fontSize)

  for (const page of pages) {
    const { width, height } = page.getSize()
    const textWidth = font.widthOfTextAtSize(text, fontSize)
    const angleRad = (options.angle * Math.PI) / 180

    if (options.layout === 'single') {
      // Offset baseline so rotated text centers cleanly around page center
      const dx = (textWidth / 2) * Math.cos(angleRad) - (fontSize / 3) * Math.sin(angleRad)
      const dy = (textWidth / 2) * Math.sin(angleRad) + (fontSize / 3) * Math.cos(angleRad)
      page.drawText(text, {
        x: width / 2 - dx,
        y: height / 2 - dy,
        size: fontSize,
        font,
        color,
        opacity: options.opacity,
        rotate: degrees(options.angle),
      })
    } else {
      const stepX = Math.max(textWidth + 80, fontSize * 4)
      const stepY = Math.max(fontSize * 3.5, 110)
      for (let y = -height * 0.2; y < height * 1.2; y += stepY) {
        const stagger = Math.round(y / stepY) % 2 === 0 ? 0 : stepX / 2
        for (let x = -width * 0.2 + stagger; x < width * 1.2; x += stepX) {
          page.drawText(text, {
            x,
            y,
            size: fontSize,
            font,
            color,
            opacity: options.opacity,
            rotate: degrees(options.angle),
          })
        }
      }
    }
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })

  return {
    blob,
    fileName: `${stripExtension(file.name)}-watermarked.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Applied watermark to ${pages.length} page(s).`,
  }
}

export interface PdfRedactOptions {
  fillColorHex: string
  flattenAllPages: boolean
  rasterScale: number
  stripMetadata: boolean
}

export async function redactPdf(
  file: File,
  redactionsByPage: Record<number, NormalizedRect[]>,
  options: PdfRedactOptions,
  onProgress?: (current: number, total: number) => void,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const srcDoc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const totalPages = srcDoc.getPageCount()
  const outDoc = await PDFDocument.create()

  const anyPageNeedsRaster =
    options.flattenAllPages ||
    Object.values(redactionsByPage).some((rects) => rects && rects.length > 0)

  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null
  let pdfJsDoc: pdfjsLib.PDFDocumentProxy | null = null
  if (anyPageNeedsRaster) {
    ensurePdfWorker()
    loadingTask = pdfjsLib.getDocument({ data: bytes.slice() })
    pdfJsDoc = await loadingTask.promise
  }

  let redactedCount = 0

  try {
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      onProgress?.(pageNumber, totalPages)
      const rects = redactionsByPage[pageNumber] ?? []
      redactedCount += rects.length

      if ((rects.length > 0 || options.flattenAllPages) && pdfJsDoc) {
        const pdfJsPage = await pdfJsDoc.getPage(pageNumber)
        const origViewport = pdfJsPage.getViewport({ scale: 1 })
        const renderViewport = pdfJsPage.getViewport({ scale: options.rasterScale })

        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.floor(renderViewport.width))
        canvas.height = Math.max(1, Math.floor(renderViewport.height))
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas 2D context unavailable.')

        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        await pdfJsPage.render({ canvas, canvasContext: ctx, viewport: renderViewport }).promise

        // Burn permanent opaque redaction rectangles into raster pixels
        ctx.fillStyle = options.fillColorHex
        for (const rect of rects) {
          ctx.fillRect(
            rect.x * canvas.width,
            rect.y * canvas.height,
            rect.width * canvas.width,
            rect.height * canvas.height,
          )
        }

        const pngBlob = await canvasToBlob(canvas, 'image/png')
        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
        const embeddedPng = await outDoc.embedPng(pngBytes)

        const outPage = outDoc.addPage([origViewport.width, origViewport.height])
        outPage.drawImage(embeddedPng, {
          x: 0,
          y: 0,
          width: origViewport.width,
          height: origViewport.height,
        })
      } else {
        const [copied] = await outDoc.copyPages(srcDoc, [pageNumber - 1])
        outDoc.addPage(copied)
      }
    }
  } finally {
    if (loadingTask) {
      await loadingTask.destroy()
    }
  }

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })

  return {
    blob,
    fileName: `${stripExtension(file.name)}-redacted.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `${redactedCount} region(s) permanently burned into pixel-flattened pages; metadata stripped.`,
  }
}

export async function imagesToPdf(
  files: File[],
  options: ImageToPdfOptions,
): Promise<ProcessedArtifact> {
  if (files.length === 0) {
    throw new Error('Select at least one image file to convert.')
  }

  const outDoc = await PDFDocument.create()
  let totalOriginalSize = 0

  for (const file of files) {
    totalOriginalSize += file.size
    const bytes = await readFileBytes(file)
    const ext = getExtension(file.name)

    let embeddedImage
    if (file.type === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') {
      embeddedImage = await outDoc.embedJpg(bytes)
    } else if (file.type === 'image/png' || ext === 'png') {
      embeddedImage = await outDoc.embedPng(bytes)
    } else {
      const { canvas } = await renderBlobToCanvas(file, 0)
      const pngBlob = await canvasToBlob(canvas, 'image/png')
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
      embeddedImage = await outDoc.embedPng(pngBytes)
    }

    let pageW: number
    let pageH: number
    const margin = Math.max(0, options.marginPt)

    if (options.pageSize === 'auto') {
      const maxPt = 900
      const scale =
        Math.max(embeddedImage.width, embeddedImage.height) > maxPt
          ? maxPt / Math.max(embeddedImage.width, embeddedImage.height)
          : 1
      pageW = embeddedImage.width * scale + margin * 2
      pageH = embeddedImage.height * scale + margin * 2
      const page = outDoc.addPage([pageW, pageH])
      page.drawImage(embeddedImage, {
        x: margin,
        y: margin,
        width: embeddedImage.width * scale,
        height: embeddedImage.height * scale,
      })
    } else {
      const baseW = options.pageSize === 'a4' ? 595.28 : 612
      const baseH = options.pageSize === 'a4' ? 841.89 : 792
      pageW = options.orientation === 'landscape' ? baseH : baseW
      pageH = options.orientation === 'landscape' ? baseW : baseH

      const availW = Math.max(20, pageW - margin * 2)
      const availH = Math.max(20, pageH - margin * 2)
      const scale = Math.min(availW / embeddedImage.width, availH / embeddedImage.height)
      const drawW = embeddedImage.width * scale
      const drawH = embeddedImage.height * scale
      const x = (pageW - drawW) / 2
      const y = (pageH - drawH) / 2

      const page = outDoc.addPage([pageW, pageH])
      page.drawImage(embeddedImage, { x, y, width: drawW, height: drawH })
    }
  }

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  const baseName = stripExtension(files[0].name)

  return {
    blob,
    fileName: `${baseName}-images.pdf`,
    originalSize: totalOriginalSize,
    outputSize: blob.size,
    details: `Converted ${files.length} image(s) into ${outDoc.getPageCount()} PDF page(s).`,
  }
}

export async function pdfToImages(
  file: File,
  options: PdfToImageOptions,
  onProgress?: (current: number, total: number) => void,
): Promise<ProcessedArtifact> {
  ensurePdfWorker()
  const bytes = await readFileBytes(file)
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() })
  const pdf = await loadingTask.promise
  const baseName = stripExtension(file.name)
  const ext = extensionForMime(options.format)

  try {
    const targetPages =
      options.pages.length > 0
        ? options.pages.filter((p) => p >= 1 && p <= pdf.numPages).sort((a, b) => a - b)
        : Array.from({ length: pdf.numPages }, (_, i) => i + 1)

    if (targetPages.length === 0) {
      throw new Error('Select at least one page to export.')
    }

    if (targetPages.length === 1) {
      onProgress?.(1, 1)
      const page = await pdf.getPage(targetPages[0])
      const viewport = page.getViewport({ scale: options.scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable.')
      if (options.format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      const blob = await canvasToBlob(
        canvas,
        options.format,
        options.format === 'image/png' ? undefined : options.quality,
      )
      return {
        blob,
        fileName: `${baseName}-page-${targetPages[0]}.${ext}`,
        originalSize: file.size,
        outputSize: blob.size,
        details: `Exported page ${targetPages[0]} as ${ext.toUpperCase()} (${canvas.width} × ${canvas.height} px).`,
      }
    }

    const zip = new JSZip()
    for (let i = 0; i < targetPages.length; i++) {
      const pageNumber = targetPages[i]
      onProgress?.(i + 1, targetPages.length)
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale: options.scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable.')
      if (options.format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      const imgBlob = await canvasToBlob(
        canvas,
        options.format,
        options.format === 'image/png' ? undefined : options.quality,
      )
      const imgBytes = new Uint8Array(await imgBlob.arrayBuffer())
      zip.file(`${baseName}-page-${String(pageNumber).padStart(3, '0')}.${ext}`, imgBytes)
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' })
    return {
      blob: zipBlob,
      fileName: `${baseName}-pages-${ext}.zip`,
      originalSize: file.size,
      outputSize: zipBlob.size,
      details: `Exported ${targetPages.length} pages as ${ext.toUpperCase()} inside ZIP archive.`,
    }
  } finally {
    await loadingTask.destroy()
  }
}

export async function rotatePdf(
  file: File,
  pageRotations: Record<number, number>,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const pages = doc.getPages()
  let rotatedCount = 0

  pages.forEach((page, index) => {
    const delta = pageRotations[index + 1] ?? 0
    if (delta % 360 !== 0) {
      const current = page.getRotation().angle
      page.setRotation(degrees((((current + delta) % 360) + 360) % 360))
      rotatedCount++
    }
  })

  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-rotated.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Rotated ${rotatedCount} of ${pages.length} page(s).`,
  }
}

export async function organizePdf(
  file: File,
  pageOrder: number[],
  slotRotations: Record<number, number>,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  if (pageOrder.length === 0) {
    throw new Error('Keep at least one page in the document.')
  }

  const bytes = await readFileBytes(file)
  const srcDoc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const total = srcDoc.getPageCount()
  const validIndices = pageOrder
    .filter((p) => p >= 1 && p <= total)
    .map((p) => p - 1)

  if (validIndices.length === 0) {
    throw new Error('No valid pages selected.')
  }

  const outDoc = await PDFDocument.create()
  const copied = await outDoc.copyPages(srcDoc, validIndices)
  copied.forEach((page, slotIdx) => {
    const delta = slotRotations[slotIdx] ?? 0
    if (delta % 360 !== 0) {
      const current = page.getRotation().angle
      page.setRotation(degrees((((current + delta) % 360) + 360) % 360))
    }
    outDoc.addPage(page)
  })

  if (stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-organized.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Saved organized PDF with ${outDoc.getPageCount()} page(s).`,
  }
}

export async function addPageNumbersToPdf(
  file: File,
  options: PageNumberOptions,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const color = hexToRgbNormalized(options.colorHex)
  const pages = doc.getPages()
  const total = pages.length

  pages.forEach((page, index) => {
    const num = options.startFrom + index
    const totalDisplay = options.startFrom + total - 1
    const label =
      options.format === 'number'
        ? `${num}`
        : options.format === 'x-of-y'
          ? `${num} / ${totalDisplay}`
          : `Page ${num} of ${totalDisplay}`

    const { width, height } = page.getSize()
    const textWidth = font.widthOfTextAtSize(label, options.fontSize)
    const margin = Math.max(12, options.marginPt)

    let x = (width - textWidth) / 2
    if (options.position.endsWith('left')) x = margin
    if (options.position.endsWith('right')) x = Math.max(margin, width - textWidth - margin)

    const y = options.position.startsWith('top')
      ? Math.max(margin, height - margin - options.fontSize * 0.8)
      : margin

    page.drawText(label, {
      x,
      y,
      size: options.fontSize,
      font,
      color: rgb(color.r, color.g, color.b),
    })
  })

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-numbered.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Added page numbers to ${total} page(s).`,
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export async function signPdf(
  file: File,
  signatureDataUrl: string,
  placements: SignaturePlacement[],
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  if (placements.length === 0) {
    throw new Error('Place your signature on at least one page before saving.')
  }

  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const sigBytes = dataUrlToUint8Array(signatureDataUrl)
  const sigImage = await doc.embedPng(sigBytes)
  const pages = doc.getPages()

  for (const placement of placements) {
    const page = pages[placement.pageNumber - 1]
    if (!page) continue
    const { width, height } = page.getSize()
    const drawW = placement.rect.width * width
    const drawH = placement.rect.height * height
    const x = placement.rect.x * width
    const y = height - (placement.rect.y + placement.rect.height) * height

    page.drawImage(sigImage, { x, y, width: drawW, height: drawH })
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-signed.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Embedded ${placements.length} signature placement(s) locally.`,
  }
}

export async function cropPdf(
  file: File,
  cropRect: NormalizedRect,
  targetPages: number[] | 'all',
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const pages = doc.getPages()
  let croppedCount = 0

  pages.forEach((page, idx) => {
    const pageNumber = idx + 1
    if (targetPages !== 'all' && !targetPages.includes(pageNumber)) return

    const box = page.getCropBox()
    const newW = Math.max(10, cropRect.width * box.width)
    const newH = Math.max(10, cropRect.height * box.height)
    const newX = box.x + cropRect.x * box.width
    const newY = box.y + (1 - cropRect.y - cropRect.height) * box.height

    page.setCropBox(newX, newY, newW, newH)
    page.setMediaBox(newX, newY, newW, newH)
    croppedCount++
  })

  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-cropped.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Cropped ${croppedCount} page(s).`,
  }
}
