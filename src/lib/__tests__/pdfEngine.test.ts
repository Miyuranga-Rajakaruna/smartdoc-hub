import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { inspectFileMetadata } from '../metadata'
import {
  addPageNumbersToPdf,
  cropPdf,
  mergeFilesToPdf,
  organizePdf,
  rotatePdf,
  splitPdf,
  watermarkPdf,
} from '../pdfEngine'

async function makeSamplePdfFile(name: string, pages: number, author?: string): Promise<File> {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) {
    doc.addPage([300, 400])
  }
  if (author) doc.setAuthor(author)
  const bytes = await doc.save()
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' })
}

describe('pdfEngine merge, split, and watermark', () => {
  it('merges multiple PDFs and strips metadata when requested', async () => {
    const f1 = await makeSamplePdfFile('one.pdf', 2, 'Alice')
    const f2 = await makeSamplePdfFile('two.pdf', 3, 'Bob')

    const artifact = await mergeFilesToPdf([f1, f2], true)
    const outBytes = new Uint8Array(await artifact.blob.arrayBuffer())
    const mergedDoc = await PDFDocument.load(outBytes, { updateMetadata: false })
    const audit = await inspectFileMetadata(outBytes, artifact.fileName, 'application/pdf')

    expect(mergedDoc.getPageCount()).toBe(5)
    expect(audit.entries).toEqual([])
  })

  it('extracts selected pages into a single PDF and splits into ZIP', async () => {
    const f = await makeSamplePdfFile('report.pdf', 4, 'Alice')

    const single = await splitPdf(f, 'extract-single', [2, 4], '', true)
    const singleDoc = await PDFDocument.load(new Uint8Array(await single.blob.arrayBuffer()))
    expect(singleDoc.getPageCount()).toBe(2)

    const zipped = await splitPdf(f, 'split-all-zip', [], '', true)
    const zip = await JSZip.loadAsync(await zipped.blob.arrayBuffer())
    expect(Object.keys(zip.files)).toHaveLength(4)
  })

  it('applies watermarks across every page without changing page count', async () => {
    const f = await makeSamplePdfFile('contract.pdf', 3)
    const artifact = await watermarkPdf(
      f,
      {
        text: 'DRAFT',
        opacity: 0.3,
        fontSize: 36,
        angle: 35,
        colorHex: '#ef4444',
        layout: 'tiled',
      },
      true,
    )
    const outBytes = new Uint8Array(await artifact.blob.arrayBuffer())
    const outDoc = await PDFDocument.load(outBytes)
    expect(outDoc.getPageCount()).toBe(3)
  })

  it('rotates selected pages and strips metadata', async () => {
    const f = await makeSamplePdfFile('slides.pdf', 3, 'Alice')
    const artifact = await rotatePdf(f, { 1: 90, 3: 180 }, true)
    const outDoc = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(outDoc.getPage(0).getRotation().angle).toBe(90)
    expect(outDoc.getPage(1).getRotation().angle).toBe(0)
    expect(outDoc.getPage(2).getRotation().angle).toBe(180)
  })

  it('organizes pages by reordering and deleting', async () => {
    const f = await makeSamplePdfFile('book.pdf', 4)
    const artifact = await organizePdf(f, [4, 1, 2], {}, true)
    const outDoc = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(outDoc.getPageCount()).toBe(3)
  })

  it('adds page numbers and crops pages', async () => {
    const f = await makeSamplePdfFile('doc.pdf', 2)
    const numbered = await addPageNumbersToPdf(f, {
      position: 'bottom-center',
      format: 'page-x-of-y',
      startFrom: 1,
      fontSize: 12,
      colorHex: '#1e293b',
      marginPt: 24,
      stripMetadata: true,
    })
    const numberedDoc = await PDFDocument.load(new Uint8Array(await numbered.blob.arrayBuffer()))
    expect(numberedDoc.getPageCount()).toBe(2)

    const cropped = await cropPdf(
      f,
      { id: 'c1', x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
      'all',
      true,
    )
    const croppedDoc = await PDFDocument.load(new Uint8Array(await cropped.blob.arrayBuffer()))
    const box = croppedDoc.getPage(0).getCropBox()
    expect(Math.round(box.width)).toBe(240)
    expect(Math.round(box.height)).toBe(320)
  })
})
