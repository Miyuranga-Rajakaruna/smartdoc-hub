import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { createHandoutPdf, docToPdf, flattenPdf } from '../officeEngine'

async function makeSamplePdfFile(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) {
    doc.addPage([300, 400])
  }
  const bytes = await doc.save()
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' })
}

describe('officeEngine', () => {
  it('converts Markdown/Text notes into a paginated PDF', async () => {
    const md = '# Lecture Notes\n\n## Topic 1\n- Point A\n- Point B\n\nSummary paragraph.'
    const file = new File([md], 'notes.md', { type: 'text/markdown' })

    const artifact = await docToPdf(file, {
      pageSize: 'a4',
      fontSize: 11,
      marginPt: 40,
      stripMetadata: true,
    })
    const outDoc = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(outDoc.getPageCount()).toBe(1)
    expect(artifact.fileName).toBe('notes.pdf')
  })

  it('creates a 4-up handout PDF from an 8-page PDF', async () => {
    const pdf = await makeSamplePdfFile('slides.pdf', 8)
    const artifact = await createHandoutPdf(pdf, {
      pagesPerSheet: 4,
      pageSize: 'a4',
      orientation: 'landscape',
      drawBorders: true,
      stripMetadata: true,
    })
    const outDoc = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(outDoc.getPageCount()).toBe(2)
  })

  it('flattens and cleans a PDF safely', async () => {
    const pdf = await makeSamplePdfFile('form.pdf', 2)
    const artifact = await flattenPdf(pdf, true)
    const outDoc = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(outDoc.getPageCount()).toBe(2)
  })
})
