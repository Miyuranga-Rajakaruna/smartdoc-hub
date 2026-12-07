import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFRadioGroup,
  PDFTextField,
  rgb,
  StandardFonts,
} from 'pdf-lib'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { hexToRgbNormalized, readFileBytes, stripExtension } from './format'
import { canvasToBlob } from './imageEngine'
import { clearPdfDocumentMetadata } from './metadata'
import type { ProcessedArtifact } from './types'

let workerConfigured = false
function ensurePdfWorker(): void {
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
    workerConfigured = true
  }
}

export type PdfAnnotation =
  | {
      id: string
      kind: 'text'
      pageNumber: number
      x: number
      y: number
      text: string
      fontSize: number
      colorHex: string
    }
  | {
      id: string
      kind: 'rect'
      pageNumber: number
      x: number
      y: number
      width: number
      height: number
      colorHex: string
      opacity: number
    }
  | {
      id: string
      kind: 'draw'
      pageNumber: number
      points: { x: number; y: number }[]
      colorHex: string
      strokeWidth: number
    }

export async function applyPdfEdits(
  file: File,
  annotations: PdfAnnotation[],
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  if (annotations.length === 0) {
    throw new Error('Add at least one text, highlight, box, or drawing before saving.')
  }

  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const pages = doc.getPages()

  for (const ann of annotations) {
    const page = pages[ann.pageNumber - 1]
    if (!page) continue
    const { width, height } = page.getSize()
    const c = hexToRgbNormalized(ann.colorHex)
    const pdfColor = rgb(c.r, c.g, c.b)

    if (ann.kind === 'text') {
      page.drawText(ann.text, {
        x: ann.x * width,
        y: Math.max(8, height - ann.y * height - ann.fontSize * 0.8),
        size: ann.fontSize,
        font,
        color: pdfColor,
      })
    } else if (ann.kind === 'rect') {
      page.drawRectangle({
        x: ann.x * width,
        y: height - (ann.y + ann.height) * height,
        width: ann.width * width,
        height: ann.height * height,
        color: pdfColor,
        opacity: ann.opacity,
      })
    } else if (ann.kind === 'draw' && ann.points.length >= 2) {
      for (let i = 1; i < ann.points.length; i++) {
        const p1 = ann.points[i - 1]
        const p2 = ann.points[i]
        page.drawLine({
          start: { x: p1.x * width, y: height - p1.y * height },
          end: { x: p2.x * width, y: height - p2.y * height },
          thickness: ann.strokeWidth,
          color: pdfColor,
        })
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
    fileName: `${stripExtension(file.name)}-edited.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Saved PDF with ${annotations.length} edit(s) applied.`,
  }
}

export interface DetectedFormField {
  name: string
  kind: 'text' | 'checkbox' | 'dropdown' | 'radio'
  value: string | boolean
  options?: string[]
}

export async function inspectPdfFormFields(file: File): Promise<DetectedFormField[]> {
  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const form = doc.getForm()
  const detected: DetectedFormField[] = []

  for (const field of form.getFields()) {
    const name = field.getName()
    if (field instanceof PDFTextField) {
      detected.push({ name, kind: 'text', value: field.getText() ?? '' })
    } else if (field instanceof PDFCheckBox) {
      detected.push({ name, kind: 'checkbox', value: field.isChecked() })
    } else if (field instanceof PDFDropdown) {
      detected.push({
        name,
        kind: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      })
    } else if (field instanceof PDFRadioGroup) {
      detected.push({
        name,
        kind: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      })
    }
  }
  return detected
}

export async function fillPdfFormFields(
  file: File,
  values: Record<string, string | boolean>,
  flatten: boolean,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const form = doc.getForm()

  for (const field of form.getFields()) {
    const val = values[field.getName()]
    if (val === undefined) continue
    if (field instanceof PDFTextField && typeof val === 'string') {
      field.setText(val)
    } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
      if (val) field.check()
      else field.uncheck()
    } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
      field.select(val)
    } else if (field instanceof PDFRadioGroup && typeof val === 'string' && val) {
      field.select(val)
    }
  }

  if (flatten) {
    form.flatten()
  }
  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-filled.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: flatten
      ? 'Filled and locked form fields into permanent PDF content.'
      : 'Saved filled PDF form (fields remain editable).',
  }
}

async function rebuildViaPdfJs(
  bytes: Uint8Array,
  password?: string,
  onProgress?: (current: number, total: number) => void,
): Promise<PDFDocument> {
  ensurePdfWorker()
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(), password: password || undefined })
  const pdf = await loadingTask.promise
  const outDoc = await PDFDocument.create()

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      onProgress?.(pageNum, pdf.numPages)
      const page = await pdf.getPage(pageNum)
      const origVp = page.getViewport({ scale: 1 })
      const renderVp = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(renderVp.width))
      canvas.height = Math.max(1, Math.floor(renderVp.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, canvasContext: ctx, viewport: renderVp }).promise

      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92)
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer())
      const embedded = await outDoc.embedJpg(jpgBytes)
      const outPage = outDoc.addPage([origVp.width, origVp.height])
      outPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height })
    }
    return outDoc
  } finally {
    await loadingTask.destroy()
  }
}

export async function repairPdf(
  file: File,
  stripMetadata: boolean,
  onProgress?: (current: number, total: number) => void,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  let outDoc: PDFDocument
  let method = 'structural rebuild'

  try {
    const srcDoc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      ignoreEncryption: true,
      throwOnInvalidObject: false,
    })
    outDoc = await PDFDocument.create()
    const copied = await outDoc.copyPages(srcDoc, srcDoc.getPageIndices())
    for (const p of copied) outDoc.addPage(p)
  } catch {
    method = 'deep page recovery'
    outDoc = await rebuildViaPdfJs(bytes, undefined, onProgress)
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-repaired.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Repaired ${outDoc.getPageCount()} page(s) via ${method}.`,
  }
}

export async function unlockPdf(
  file: File,
  password: string,
  stripMetadata: boolean,
  onProgress?: (current: number, total: number) => void,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  let outDoc: PDFDocument

  if (!password.trim()) {
    // Try removing owner/permission restrictions without a user password
    const srcDoc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      ignoreEncryption: true,
    })
    if (srcDoc.isEncrypted) {
      // If pdf-lib sees it as encrypted and no password was given, test if pdfjs can open it
      outDoc = await rebuildViaPdfJs(bytes, undefined, onProgress)
    } else {
      outDoc = await PDFDocument.create()
      const copied = await outDoc.copyPages(srcDoc, srcDoc.getPageIndices())
      for (const p of copied) outDoc.addPage(p)
    }
  } else {
    outDoc = await rebuildViaPdfJs(bytes, password, onProgress)
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-unlocked.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Unlocked ${outDoc.getPageCount()} page(s) with restrictions removed.`,
  }
}
