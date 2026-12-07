import JSZip from 'jszip'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import {
  groupRunsIntoRows,
  pdfToEditableDocxBlob,
  rowsToStructuredBlocks,
} from '../pdfToWordEngine'

// Node <25 polyfills for pdfjs-dist v6 in Vitest
const u8Proto = Uint8Array.prototype as Uint8Array & { toHex?: () => string }
if (typeof u8Proto.toHex !== 'function') {
  u8Proto.toHex = function () {
    return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join('')
  }
}
const promiseCtor = Promise as unknown as {
  try?: <T>(fn: (...args: unknown[]) => T, ...args: unknown[]) => Promise<T>
}
if (typeof promiseCtor.try !== 'function') {
  promiseCtor.try = function (fn, ...args) {
    return new Promise((resolve) => resolve(fn(...args)))
  }
}

describe('pdfToWordEngine layout reconstruction', () => {
  it('sorts out-of-order runs, keeps bold subheadings separate, and merges wrapped table cells', () => {
    const runs = [
      { x: 250, y: 200, width: 40, fontSize: 11, bold: false, italic: false, colorHex: '000000', text: '1200' },
      { x: 180, y: 60, width: 235, fontSize: 18, bold: true, italic: false, colorHex: '000000', text: 'University Report' },
      { x: 50, y: 200, width: 90, fontSize: 11, bold: false, italic: false, colorHex: '000000', text: 'Department of' },
      { x: 50, y: 213, width: 85, fontSize: 11, bold: false, italic: false, colorHex: '000000', text: 'Management' },
      { x: 50, y: 170, width: 40, fontSize: 11, bold: true, italic: false, colorHex: '000000', text: 'Item' },
      { x: 250, y: 170, width: 50, fontSize: 11, bold: true, italic: false, colorHex: '000000', text: 'Price' },
      { x: 50, y: 95, width: 110, fontSize: 11, bold: true, italic: false, colorHex: '000000', text: '1. Introduction' },
      { x: 50, y: 112, width: 200, fontSize: 11, bold: false, italic: false, colorHex: '000000', text: 'Overview line one.' },
      { x: 50, y: 126, width: 180, fontSize: 11, bold: false, italic: false, colorHex: '000000', text: 'Continuation of paragraph.' },
    ]

    const rows = groupRunsIntoRows(runs)
    const blocks = rowsToStructuredBlocks(rows, 595, 842)

    expect(blocks[0]).toMatchObject({ kind: 'heading', text: 'University Report', align: 'center' })
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', text: '1. Introduction', bold: true })
    expect(blocks[2]).toMatchObject({
      kind: 'paragraph',
      text: 'Overview line one. Continuation of paragraph.',
    })
    expect(blocks[3].kind).toBe('table')
    if (blocks[3].kind === 'table') {
      expect(blocks[3].rows[0].map((c) => c.text)).toEqual(['Item', 'Price'])
      expect(blocks[3].rows[1].map((c) => c.text)).toEqual(['Department of Management', '1200'])
    }
  })

  it('converts a real PDF with headings and a table into a structured Word (.docx) with <w:tbl>', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([595, 842])
    const bold = await doc.embedFont(StandardFonts.HelveticaBold)
    const regular = await doc.embedFont(StandardFonts.Helvetica)

    page.drawText('Monthly Report', { x: 220, y: 780, size: 20, font: bold })
    page.drawText('Department', { x: 50, y: 700, size: 11, font: bold })
    page.drawText('Budget', { x: 260, y: 700, size: 11, font: bold })
    page.drawText('Engineering', { x: 50, y: 680, size: 11, font: regular })
    page.drawText('$5000', { x: 260, y: 680, size: 11, font: regular })

    const pdfBytes = await doc.save()
    const file = new File([new Uint8Array(pdfBytes)], 'report.pdf', { type: 'application/pdf' })

    const docxBlob = await pdfToEditableDocxBlob(file)
    const zip = await JSZip.loadAsync(await docxBlob.arrayBuffer())
    const docXml = await zip.file('word/document.xml')!.async('string')

    expect(docXml).toContain('Monthly Report')
    expect(docXml).toContain('<w:tbl>')
    expect(docXml).toContain('Engineering')
    expect(docXml).toContain('$5000')
  }, 15000)
})
