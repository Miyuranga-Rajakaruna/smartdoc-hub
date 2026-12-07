import JSZip from 'jszip'
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import { getExtension, readFileBytes, stripExtension } from './format'
import { clearPdfDocumentMetadata } from './metadata'
import type { ProcessedArtifact } from './types'

export interface SpreadsheetSheet {
  name: string
  rows: string[][]
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function colLettersToIndex(letters: string): number {
  let idx = 0
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64)
  }
  return idx - 1
}

function indexToColLetters(index: number): string {
  let n = index + 1
  let out = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

export function parseCsvToRows(csvText: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i]
    const next = csvText[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      i++
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

export function rowsToCsvText(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const val = c ?? ''
          return /[",\r\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val
        })
        .join(','),
    )
    .join('\n')
}

function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function readXmlAttr(tagAttrs: string, name: string): string | null {
  const m = tagAttrs.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))
  return m ? unescapeXml(m[1]) : null
}

function extractTagText(xml: string, localName: string): string {
  const re = new RegExp(`<(?:[a-z0-9_-]+:)?${localName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${localName}>`, 'gi')
  let out = ''
  for (const m of xml.matchAll(re)) {
    out += unescapeXml(m[1])
  }
  return out
}

function matchTagBlocks(xml: string, localName: string): { attrs: string; inner: string }[] {
  const re = new RegExp(
    `<(?:[a-z0-9_-]+:)?${localName}\\b([^>]*)>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${localName}>`,
    'gi',
  )
  return Array.from(xml.matchAll(re), (m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
}

export async function parseXlsxSheets(bytes: Uint8Array): Promise<SpreadsheetSheet[]> {
  const zip = await JSZip.loadAsync(bytes)

  // Shared strings table
  const sharedStrings: string[] = []
  const sstFile = zip.file('xl/sharedStrings.xml')
  if (sstFile) {
    const sstXml = await sstFile.async('string')
    for (const si of matchTagBlocks(sstXml, 'si')) {
      sharedStrings.push(extractTagText(si.inner, 't'))
    }
  }

  // Sheet names from workbook.xml
  const sheetNames: string[] = []
  const wbFile = zip.file('xl/workbook.xml')
  if (wbFile) {
    const wbXml = await wbFile.async('string')
    for (const m of wbXml.matchAll(/<(?:[a-z0-9_-]+:)?sheet\b([^>]*)\/?>/gi)) {
      sheetNames.push(readXmlAttr(m[1] ?? '', 'name') || `Sheet ${sheetNames.length + 1}`)
    }
  }

  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)\.xml/i)?.[1] ?? 0)
      const nb = Number(b.match(/sheet(\d+)\.xml/i)?.[1] ?? 0)
      return na - nb
    })

  if (sheetPaths.length === 0) {
    throw new Error('No worksheets found in this Excel (.xlsx) file.')
  }

  const sheets: SpreadsheetSheet[] = []
  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx++) {
    const xmlStr = await zip.file(sheetPaths[sIdx])!.async('string')
    const rows: string[][] = []

    for (const rowBlock of matchTagBlocks(xmlStr, 'row')) {
      const rowCells: string[] = []
      for (const cBlock of matchTagBlocks(rowBlock.inner, 'c')) {
        const ref = readXmlAttr(cBlock.attrs, 'r') ?? ''
        const colMatch = ref.match(/^([A-Z]+)/i)
        const colIdx = colMatch ? colLettersToIndex(colMatch[1].toUpperCase()) : rowCells.length
        while (rowCells.length <= colIdx) rowCells.push('')

        const cellType = readXmlAttr(cBlock.attrs, 't') ?? ''
        let val = ''
        if (cellType === 'inlineStr') {
          val = extractTagText(cBlock.inner, 't')
        } else {
          const raw = extractTagText(cBlock.inner, 'v')
          val = cellType === 's' ? (sharedStrings[Number(raw)] ?? raw) : raw
        }
        rowCells[colIdx] = val
      }
      if (rowCells.some((c) => c.trim() !== '')) {
        rows.push(rowCells)
      }
    }

    sheets.push({
      name: sheetNames[sIdx] || `Sheet ${sIdx + 1}`,
      rows,
    })
  }
  return sheets
}

export async function rowsToXlsxBlob(sheets: SpreadsheetSheet[]): Promise<Blob> {
  const zip = new JSZip()
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: [['']] }]

  const sheetOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('\n  ')

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${sheetOverrides}
</Types>`

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

  const wbSheets = safeSheets
    .map((s, i) => {
      const safeName = escapeXml(s.name.slice(0, 31) || `Sheet${i + 1}`)
      return `<sheet name="${safeName}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    })
    .join('\n    ')

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${wbSheets}
  </sheets>
</workbook>`

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('\n  ')}
</Relationships>`

  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rootRels)
  zip.file('xl/workbook.xml', workbookXml)
  zip.file('xl/_rels/workbook.xml.rels', wbRels)

  safeSheets.forEach((sheet, sIdx) => {
    const rowXml = sheet.rows
      .map((row, rIdx) => {
        const cells = row
          .map((val, cIdx) => {
            const ref = `${indexToColLetters(cIdx)}${rIdx + 1}`
            return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(val ?? '')}</t></is></c>`
          })
          .join('')
        return `<row r="${rIdx + 1}">${cells}</row>`
      })
      .join('\n    ')

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    ${rowXml}
  </sheetData>
</worksheet>`

    zip.file(`xl/worksheets/sheet${sIdx + 1}.xml`, sheetXml)
  })

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

export async function readSpreadsheetFile(file: File): Promise<SpreadsheetSheet[]> {
  const ext = getExtension(file.name)
  if (ext === 'xlsx') {
    const bytes = await readFileBytes(file)
    return parseXlsxSheets(bytes)
  }
  const text = await file.text()
  return [{ name: stripExtension(file.name) || 'Sheet1', rows: parseCsvToRows(text) }]
}

export async function excelToPdf(
  file: File,
  options: { orientation: 'landscape' | 'portrait'; stripMetadata: boolean },
): Promise<ProcessedArtifact> {
  const sheets = await readSpreadsheetFile(file)
  const doc = await PDFDocument.create()
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  const pageW = options.orientation === 'landscape' ? 841.89 : 595.28
  const pageH = options.orientation === 'landscape' ? 595.28 : 841.89
  const margin = 32
  const fontSize = 9
  const rowH = 20

  for (const sheet of sheets) {
    let page = doc.addPage([pageW, pageH])
    let cursorY = pageH - margin

    page.drawText(sheet.name, {
      x: margin,
      y: cursorY - 12,
      size: 13,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    })
    cursorY -= 26

    const maxCols = Math.max(1, ...sheet.rows.map((r) => r.length))
    const usableW = pageW - margin * 2
    const colW = usableW / maxCols

    for (let rIdx = 0; rIdx < sheet.rows.length; rIdx++) {
      if (cursorY - rowH < margin) {
        page = doc.addPage([pageW, pageH])
        cursorY = pageH - margin
      }

      const row = sheet.rows[rIdx]
      const isHeader = rIdx === 0

      if (isHeader) {
        page.drawRectangle({
          x: margin,
          y: cursorY - rowH,
          width: usableW,
          height: rowH,
          color: rgb(0.91, 0.96, 0.95),
        })
      }

      for (let cIdx = 0; cIdx < maxCols; cIdx++) {
        const cellX = margin + cIdx * colW
        const rawText = (row[cIdx] ?? '').replace(/\s+/g, ' ').trim()
        const font = isHeader ? bold : regular

        page.drawRectangle({
          x: cellX,
          y: cursorY - rowH,
          width: colW,
          height: rowH,
          borderColor: rgb(0.8, 0.85, 0.89),
          borderWidth: 0.6,
        })

        // Truncate neatly if a cell overflows column width
        let display = rawText
        while (display.length > 1 && font.widthOfTextAtSize(display, fontSize) > colW - 8) {
          display = display.slice(0, -1)
        }
        if (display.length < rawText.length && display.length > 2) {
          display = `${display.slice(0, -1)}…`
        }

        if (display) {
          page.drawText(display, {
            x: cellX + 4,
            y: cursorY - rowH + 6,
            size: fontSize,
            font,
            color: rgb(0.08, 0.1, 0.14),
          })
        }
      }

      cursorY -= rowH
    }
  }

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Converted ${sheets.length} sheet(s) into ${doc.getPageCount()} formatted PDF page(s).`,
  }
}

export async function excelToWord(file: File): Promise<ProcessedArtifact> {
  const sheets = await readSpreadsheetFile(file)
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

  const bodyParts: string[] = []
  for (const sheet of sheets) {
    bodyParts.push(
      `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>${escapeXml(sheet.name)}</w:t></w:r></w:p>`,
    )
    if (sheet.rows.length === 0) continue

    const trXml = sheet.rows
      .map((row, rIdx) => {
        const tcXml = row
          .map((cell) => {
            const runProps = rIdx === 0 ? '<w:rPr><w:b/></w:rPr>' : ''
            return `<w:tc><w:p><w:r>${runProps}<w:t xml:space="preserve">${escapeXml(cell ?? '')}</w:t></w:r></w:p></w:tc>`
          })
          .join('')
        return `<w:tr>${tcXml}</w:tr>`
      })
      .join('\n')

    bodyParts.push(
      `<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:color="E2E8F0"/></w:tblBorders></w:tblPr>${trXml}</w:tbl><w:p/>`,
    )
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr/>
  </w:body>
</w:document>`

  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rels)
  zip.file('word/document.xml', documentXml)

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  return {
    blob,
    fileName: `${stripExtension(file.name)}.docx`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Converted ${sheets.length} Excel sheet(s) into formatted Word (.docx) tables.`,
  }
}

export async function wordToExcel(
  file: File,
  outputFormat: 'xlsx' | 'csv',
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const zip = await JSZip.loadAsync(bytes)
  const docXmlFile = zip.file('word/document.xml')
  if (!docXmlFile) {
    throw new Error('Invalid Word (.docx) file: missing word/document.xml.')
  }

  const docXml = await docXmlFile.async('string')
  const tables = matchTagBlocks(docXml, 'tbl')
  const sheets: SpreadsheetSheet[] = []

  if (tables.length > 0) {
    tables.forEach((tbl, tIdx) => {
      const rows: string[][] = []
      for (const tr of matchTagBlocks(tbl.inner, 'tr')) {
        const cells = matchTagBlocks(tr.inner, 'tc').map((tc) => extractTagText(tc.inner, 't').trim())
        if (cells.some(Boolean)) rows.push(cells)
      }
      if (rows.length > 0) {
        sheets.push({ name: `Table ${tIdx + 1}`, rows })
      }
    })
  }

  // Fallback to paragraphs if the Word doc has no tables
  if (sheets.length === 0) {
    const rows: string[][] = []
    for (const p of matchTagBlocks(docXml, 'p')) {
      const text = extractTagText(p.inner, 't').trim()
      if (!text) continue
      if (text.includes('\t')) {
        rows.push(text.split('\t').map((c) => c.trim()))
      } else {
        rows.push([text])
      }
    }
    sheets.push({ name: 'Document', rows: rows.length > 0 ? rows : [['']] })
  }

  if (outputFormat === 'csv') {
    const csv = rowsToCsvText(sheets.flatMap((s) => s.rows))
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    return {
      blob,
      fileName: `${stripExtension(file.name)}.csv`,
      originalSize: file.size,
      outputSize: blob.size,
      details: `Extracted ${sheets.reduce((n, s) => n + s.rows.length, 0)} row(s) into CSV.`,
    }
  }

  const blob = await rowsToXlsxBlob(sheets)
  return {
    blob,
    fileName: `${stripExtension(file.name)}.xlsx`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Converted Word content into ${sheets.length} Excel (.xlsx) worksheet(s).`,
  }
}
