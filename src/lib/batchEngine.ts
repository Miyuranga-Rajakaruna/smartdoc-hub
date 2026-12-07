import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { excelToPdf, parseCsvToRows, rowsToXlsxBlob } from './excelEngine'
import { getExtension, readFileBytes, stripExtension } from './format'
import { isImageFile, isPdfFile } from './imageEngine'
import { clearPdfDocumentMetadata } from './metadata'
import { docToPdf, extractPdfText, pptxToPdf } from './officeEngine'
import { compressPdf, imagesToPdf, pdfToImages } from './pdfEngine'
import { pdfToEditableDocxBlob } from './pdfToWordEngine'
import type { ProcessedArtifact } from './types'

export type BatchMode =
  | 'files-to-pdf-zip'
  | 'files-to-single-pdf'
  | 'pdfs-to-docx-zip'
  | 'pdfs-to-xlsx-zip'
  | 'pdfs-to-csv-zip'
  | 'pdfs-to-txt-zip'
  | 'pdfs-to-images-zip'
  | 'pdfs-compress-zip'

export interface BatchProgress {
  current: number
  total: number
  fileName: string
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export async function textToDocxBlob(
  pages: { pageNumber: number; text: string }[],
): Promise<Blob> {
  const zip = new JSZip()

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

  const paragraphs: string[] = []
  for (const page of pages) {
    paragraphs.push(
      `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${escapeXml(`Page ${page.pageNumber}`)}</w:t></w:r></w:p>`,
    )
    const lines = page.text.split(/\r?\n/)
    for (const line of lines) {
      const clean = line.trim()
      if (!clean) {
        paragraphs.push('<w:p/>')
      } else {
        paragraphs.push(
          `<w:p><w:r><w:t xml:space="preserve">${escapeXml(clean)}</w:t></w:r></w:p>`,
        )
      }
    }
  }

  if (paragraphs.length === 0) {
    paragraphs.push('<w:p><w:r><w:t></w:t></w:r></w:p>')
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n    ')}
    <w:sectPr/>
  </w:body>
</w:document>`

  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rels)
  zip.file('word/document.xml', documentXml)

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}

function uniqueEntryName(used: Set<string>, desired: string): string {
  if (!used.has(desired)) {
    used.add(desired)
    return desired
  }
  const dot = desired.lastIndexOf('.')
  const stem = dot > 0 ? desired.slice(0, dot) : desired
  const ext = dot > 0 ? desired.slice(dot) : ''
  let counter = 2
  while (used.has(`${stem} (${counter})${ext}`)) {
    counter++
  }
  const next = `${stem} (${counter})${ext}`
  used.add(next)
  return next
}

async function convertSingleAnyFileToPdfBytes(file: File): Promise<Uint8Array> {
  const ext = getExtension(file.name)
  if (isPdfFile(file)) {
    return readFileBytes(file)
  }
  if (ext === 'pptx') {
    const res = await pptxToPdf(file, true)
    return new Uint8Array(await res.blob.arrayBuffer())
  }
  if (ext === 'docx' || ext === 'txt' || ext === 'md' || ext === 'markdown') {
    const res = await docToPdf(file, {
      pageSize: 'a4',
      fontSize: 11,
      marginPt: 44,
      stripMetadata: true,
    })
    return new Uint8Array(await res.blob.arrayBuffer())
  }
  if (ext === 'xlsx' || ext === 'csv') {
    const res = await excelToPdf(file, { orientation: 'landscape', stripMetadata: true })
    return new Uint8Array(await res.blob.arrayBuffer())
  }
  if (isImageFile(file)) {
    const res = await imagesToPdf([file], {
      pageSize: 'a4',
      orientation: 'portrait',
      marginPt: 24,
      stripMetadata: true,
    })
    return new Uint8Array(await res.blob.arrayBuffer())
  }
  throw new Error(`Unsupported file format: ${file.name}`)
}

export async function runBatchJob(
  files: File[],
  mode: BatchMode,
  options: {
    imageFormat?: 'image/jpeg' | 'image/png'
    stripMetadata?: boolean
  } = {},
  onProgress?: (progress: BatchProgress) => void,
): Promise<ProcessedArtifact> {
  if (files.length === 0) {
    throw new Error('Add at least one file to run a batch job.')
  }

  const totalOriginalSize = files.reduce((sum, f) => sum + f.size, 0)
  const stripMeta = options.stripMetadata ?? true
  const usedNames = new Set<string>()

  if (mode === 'files-to-single-pdf') {
    const mergedDoc = await PDFDocument.create()
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      onProgress?.({ current: i + 1, total: files.length, fileName: file.name })
      const pdfBytes = await convertSingleAnyFileToPdfBytes(file)
      const srcDoc = await PDFDocument.load(pdfBytes, {
        updateMetadata: false,
        ignoreEncryption: true,
      })
      const copied = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices())
      for (const page of copied) mergedDoc.addPage(page)
    }
    if (stripMeta) clearPdfDocumentMetadata(mergedDoc)
    const outBytes = await mergedDoc.save({ useObjectStreams: true })
    const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
    return {
      blob,
      fileName: 'batch-combined.pdf',
      originalSize: totalOriginalSize,
      outputSize: blob.size,
      details: `Converted & merged ${files.length} file(s) into ${mergedDoc.getPageCount()} PDF page(s).`,
    }
  }

  const zip = new JSZip()

  if (mode === 'files-to-pdf-zip') {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      onProgress?.({ current: i + 1, total: files.length, fileName: file.name })
      const pdfBytes = await convertSingleAnyFileToPdfBytes(file)
      const entry = uniqueEntryName(usedNames, `${stripExtension(file.name)}.pdf`)
      zip.file(entry, pdfBytes)
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' })
    return {
      blob: zipBlob,
      fileName: 'batch-pdfs.zip',
      originalSize: totalOriginalSize,
      outputSize: zipBlob.size,
      details: `Converted ${files.length} file(s) to PDF inside one ZIP archive.`,
    }
  }

  const pdfFiles = files.filter((f) => isPdfFile(f))
  if (pdfFiles.length === 0) {
    throw new Error('This batch mode requires at least one PDF file.')
  }

  if (
    mode === 'pdfs-to-docx-zip' ||
    mode === 'pdfs-to-xlsx-zip' ||
    mode === 'pdfs-to-csv-zip' ||
    mode === 'pdfs-to-txt-zip'
  ) {
    for (let i = 0; i < pdfFiles.length; i++) {
      const file = pdfFiles[i]
      onProgress?.({ current: i + 1, total: pdfFiles.length, fileName: file.name })
      const extracted = await extractPdfText(file)
      if (mode === 'pdfs-to-docx-zip') {
        const docxBlob = await pdfToEditableDocxBlob(file)
        const entry = uniqueEntryName(usedNames, `${stripExtension(file.name)}.docx`)
        zip.file(entry, new Uint8Array(await docxBlob.arrayBuffer()))
      } else if (mode === 'pdfs-to-xlsx-zip') {
        const xlsxBlob = await rowsToXlsxBlob([
          { name: 'Extracted', rows: parseCsvToRows(extracted.csvText) },
        ])
        const entry = uniqueEntryName(usedNames, `${stripExtension(file.name)}.xlsx`)
        zip.file(entry, new Uint8Array(await xlsxBlob.arrayBuffer()))
      } else if (mode === 'pdfs-to-csv-zip') {
        const entry = uniqueEntryName(usedNames, `${stripExtension(file.name)}.csv`)
        zip.file(entry, extracted.csvText)
      } else {
        const entry = uniqueEntryName(usedNames, `${stripExtension(file.name)}.txt`)
        zip.file(entry, extracted.fullText)
      }
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' })
    return {
      blob: zipBlob,
      fileName:
        mode === 'pdfs-to-docx-zip'
          ? 'batch-word-docs.zip'
          : mode === 'pdfs-to-xlsx-zip'
            ? 'batch-excel-workbooks.zip'
            : mode === 'pdfs-to-csv-zip'
              ? 'batch-excel-csv.zip'
              : 'batch-text-files.zip',
      originalSize: totalOriginalSize,
      outputSize: zipBlob.size,
      details: `Converted ${pdfFiles.length} PDF(s) to ${
        mode === 'pdfs-to-docx-zip'
          ? 'Word (.docx)'
          : mode === 'pdfs-to-xlsx-zip'
            ? 'Excel (.xlsx)'
            : mode === 'pdfs-to-csv-zip'
              ? 'Excel (.csv)'
              : 'Text (.txt)'
      } inside one ZIP archive.`,
    }
  }

  if (mode === 'pdfs-to-images-zip') {
    const imgFormat = options.imageFormat ?? 'image/jpeg'
    for (let i = 0; i < pdfFiles.length; i++) {
      const file = pdfFiles[i]
      onProgress?.({ current: i + 1, total: pdfFiles.length, fileName: file.name })
      const artifact = await pdfToImages(file, {
        format: imgFormat,
        scale: 2,
        quality: 0.9,
        pages: [],
      })
      const ext = getExtension(artifact.fileName)
      if (ext === 'zip') {
        const innerZip = await JSZip.loadAsync(await artifact.blob.arrayBuffer())
        const folder = uniqueEntryName(usedNames, stripExtension(file.name))
        for (const [name, zipEntry] of Object.entries(innerZip.files)) {
          if (!zipEntry.dir) {
            zip.file(`${folder}/${name}`, await zipEntry.async('uint8array'))
          }
        }
      } else {
        const entry = uniqueEntryName(usedNames, artifact.fileName)
        zip.file(entry, new Uint8Array(await artifact.blob.arrayBuffer()))
      }
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' })
    return {
      blob: zipBlob,
      fileName: 'batch-pdf-images.zip',
      originalSize: totalOriginalSize,
      outputSize: zipBlob.size,
      details: `Exported pages from ${pdfFiles.length} PDF(s) into images inside one ZIP.`,
    }
  }

  // pdfs-compress-zip
  for (let i = 0; i < pdfFiles.length; i++) {
    const file = pdfFiles[i]
    onProgress?.({ current: i + 1, total: pdfFiles.length, fileName: file.name })
    const artifact = await compressPdf(file, {
      mode: 'raster',
      scale: 1.5,
      jpegQuality: 0.72,
      stripMetadata: stripMeta,
    })
    const entry = uniqueEntryName(usedNames, `${stripExtension(file.name)}-compressed.pdf`)
    zip.file(entry, new Uint8Array(await artifact.blob.arrayBuffer()))
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  return {
    blob: zipBlob,
    fileName: 'batch-compressed-pdfs.zip',
    originalSize: totalOriginalSize,
    outputSize: zipBlob.size,
    details: `Compressed ${pdfFiles.length} PDF(s) into one ZIP archive.`,
  }
}
