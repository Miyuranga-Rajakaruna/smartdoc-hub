import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import {
  excelToPdf,
  excelToWord,
  parseXlsxSheets,
  rowsToXlsxBlob,
  wordToExcel,
} from '../excelEngine'

describe('excelEngine bidirectional conversions', () => {
  it('writes and parses an .xlsx workbook cleanly', async () => {
    const blob = await rowsToXlsxBlob([
      {
        name: 'Sales',
        rows: [
          ['Item', 'Qty', 'Total'],
          ['Laptop', '2', '2400'],
        ],
      },
    ])
    const sheets = await parseXlsxSheets(new Uint8Array(await blob.arrayBuffer()))
    expect(sheets).toHaveLength(1)
    expect(sheets[0].name).toBe('Sales')
    expect(sheets[0].rows[1]).toEqual(['Laptop', '2', '2400'])
  })

  it('converts CSV/Excel to PDF and Word, and converts Word back to Excel', async () => {
    const csvFile = new File(['Name,Score\nAlice,95\nBob,88'], 'grades.csv', {
      type: 'text/csv',
    })

    const pdfArtifact = await excelToPdf(csvFile, {
      orientation: 'landscape',
      stripMetadata: true,
    })
    const pdfDoc = await PDFDocument.load(new Uint8Array(await pdfArtifact.blob.arrayBuffer()))
    expect(pdfDoc.getPageCount()).toBe(1)

    const wordArtifact = await excelToWord(csvFile)
    const docxZip = await JSZip.loadAsync(await wordArtifact.blob.arrayBuffer())
    expect(docxZip.file('word/document.xml')).not.toBeNull()

    const wordFile = new File([await wordArtifact.blob.arrayBuffer()], 'grades.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    const backToExcel = await wordToExcel(wordFile, 'xlsx')
    const parsedBack = await parseXlsxSheets(new Uint8Array(await backToExcel.blob.arrayBuffer()))
    expect(parsedBack[0].rows[0]).toEqual(['Name', 'Score'])
    expect(parsedBack[0].rows[1]).toEqual(['Alice', '95'])
  })
})
