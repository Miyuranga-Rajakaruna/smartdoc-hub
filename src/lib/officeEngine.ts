import JSZip from 'jszip'
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import { getExtension, readFileBytes, stripExtension } from './format'
import { canvasToBlob } from './imageEngine'
import { clearPdfDocumentMetadata } from './metadata'
import { extractStructuredPdfPages } from './pdfToWordEngine'
import type { DocToPdfOptions, HandoutOptions, ProcessedArtifact } from './types'

interface ParsedBlock {
  text: string
  kind: 'h1' | 'h2' | 'h3' | 'bullet' | 'body'
}

function wrapTextToWidth(
  text: string,
  maxWidth: number,
  measure: (candidate: string) => number,
): string[] {
  if (!text.trim()) return ['']
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (measure(candidate) <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      // Break single very long word if needed
      if (measure(word) > maxWidth) {
        let chunk = ''
        for (const ch of word) {
          if (measure(chunk + ch) <= maxWidth) {
            chunk += ch
          } else {
            if (chunk) lines.push(chunk)
            chunk = ch
          }
        }
        current = chunk
      } else {
        current = word
      }
    }
  }
  if (current) lines.push(current)
  return lines
}

function parseMarkdownOrText(raw: string, isMarkdown: boolean): ParsedBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  const blocks: ParsedBlock[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) {
      blocks.push({ text: '', kind: 'body' })
      continue
    }
    if (isMarkdown) {
      if (trimmed.startsWith('### ')) {
        blocks.push({ text: trimmed.slice(4).trim(), kind: 'h3' })
        continue
      }
      if (trimmed.startsWith('## ')) {
        blocks.push({ text: trimmed.slice(3).trim(), kind: 'h2' })
        continue
      }
      if (trimmed.startsWith('# ')) {
        blocks.push({ text: trimmed.slice(2).trim(), kind: 'h1' })
        continue
      }
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        blocks.push({ text: `• ${trimmed.slice(2).trim()}`, kind: 'bullet' })
        continue
      }
    }
    blocks.push({ text: line, kind: 'body' })
  }
  return blocks
}

async function parseDocxBlocks(bytes: Uint8Array): Promise<ParsedBlock[]> {
  const zip = await JSZip.loadAsync(bytes)
  const docXmlFile = zip.file('word/document.xml')
  if (!docXmlFile) {
    throw new Error('Invalid DOCX file: missing word/document.xml.')
  }
  const xmlText = await docXmlFile.async('string')
  const parser = new DOMParser()
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml')
  const paragraphs = Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'))
  const blocks: ParsedBlock[] = []

  for (const p of paragraphs) {
    const styleEl = p.getElementsByTagNameNS('*', 'pStyle')[0]
    const styleVal = (styleEl?.getAttribute('w:val') || styleEl?.getAttribute('val') || '').toLowerCase()
    const hasNum = p.getElementsByTagNameNS('*', 'numPr').length > 0
    const texts = Array.from(p.getElementsByTagNameNS('*', 't')).map((t) => t.textContent ?? '')
    const joined = texts.join('').trim()

    if (!joined) {
      blocks.push({ text: '', kind: 'body' })
      continue
    }

    if (styleVal.includes('title') || styleVal === 'heading1' || styleVal === '1') {
      blocks.push({ text: joined, kind: 'h1' })
    } else if (styleVal === 'heading2' || styleVal === '2') {
      blocks.push({ text: joined, kind: 'h2' })
    } else if (styleVal === 'heading3' || styleVal === '3') {
      blocks.push({ text: joined, kind: 'h3' })
    } else if (hasNum) {
      blocks.push({ text: `• ${joined}`, kind: 'bullet' })
    } else {
      blocks.push({ text: joined, kind: 'body' })
    }
  }
  return blocks
}

export async function docToPdf(
  file: File,
  options: DocToPdfOptions,
): Promise<ProcessedArtifact> {
  const ext = getExtension(file.name)
  let blocks: ParsedBlock[]

  if (ext === 'docx') {
    const bytes = await readFileBytes(file)
    blocks = await parseDocxBlocks(bytes)
  } else {
    const text = await file.text()
    blocks = parseMarkdownOrText(text, ext === 'md' || ext === 'markdown')
  }

  const outDoc = await PDFDocument.create()
  const regularFont = await outDoc.embedFont(StandardFonts.Helvetica)
  const boldFont = await outDoc.embedFont(StandardFonts.HelveticaBold)

  const pageW = options.pageSize === 'a4' ? 595.28 : 612
  const pageH = options.pageSize === 'a4' ? 841.89 : 792
  const margin = Math.max(24, options.marginPt)
  const maxLineW = pageW - margin * 2

  let page = outDoc.addPage([pageW, pageH])
  let cursorY = pageH - margin

  for (const block of blocks) {
    if (!block.text) {
      cursorY -= options.fontSize * 0.75
      if (cursorY < margin) {
        page = outDoc.addPage([pageW, pageH])
        cursorY = pageH - margin
      }
      continue
    }

    const isHeading = block.kind === 'h1' || block.kind === 'h2' || block.kind === 'h3'
    const font = isHeading ? boldFont : regularFont
    const size =
      block.kind === 'h1'
        ? options.fontSize + 7
        : block.kind === 'h2'
          ? options.fontSize + 4
          : block.kind === 'h3'
            ? options.fontSize + 2
            : options.fontSize
    const lineHeight = size * 1.42
    const indent = block.kind === 'bullet' ? 12 : 0

    if (isHeading) {
      cursorY -= size * 0.35
    }

    const wrappedLines = wrapTextToWidth(block.text, maxLineW - indent, (cand) =>
      font.widthOfTextAtSize(cand, size),
    )

    for (const line of wrappedLines) {
      if (cursorY - lineHeight < margin) {
        page = outDoc.addPage([pageW, pageH])
        cursorY = pageH - margin
      }
      page.drawText(line, {
        x: margin + indent,
        y: cursorY - size,
        size,
        font,
        color: rgb(0.08, 0.1, 0.14),
      })
      cursorY -= lineHeight
    }

    cursorY -= size * 0.25
  }

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })

  return {
    blob,
    fileName: `${stripExtension(file.name)}.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Converted ${ext.toUpperCase()} into ${outDoc.getPageCount()} clean PDF page(s).`,
  }
}

function resolveZipRelativePath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const parts = (baseDir ? baseDir.split('/') : []).filter(Boolean)
  for (const seg of target.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return parts.join('/')
}

function readAttr(el: Element | null | undefined, name: string): string | null {
  if (!el) return null
  return el.getAttribute(name) ?? el.getAttribute(`r:${name}`) ?? el.getAttribute(`a:${name}`)
}

export async function pptxToPdf(
  file: File,
  stripMetadata: boolean,
  onProgress?: (current: number, total: number) => void,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const zip = await JSZip.loadAsync(bytes)
  const parser = new DOMParser()

  // Read presentation dimensions (default 16:9 widescreen)
  let slideCx = 12192000
  let slideCy = 6858000
  const presFile = zip.file('ppt/presentation.xml')
  let orderedSlidePaths: string[] = []

  if (presFile) {
    const presDoc = parser.parseFromString(await presFile.async('string'), 'application/xml')
    const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0]
    if (sldSz) {
      const cx = Number(sldSz.getAttribute('cx'))
      const cy = Number(sldSz.getAttribute('cy'))
      if (cx > 0 && cy > 0) {
        slideCx = cx
        slideCy = cy
      }
    }

    const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels')
    if (presRelsFile) {
      const relsDoc = parser.parseFromString(await presRelsFile.async('string'), 'application/xml')
      const relMap = new Map<string, string>()
      for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
        const id = rel.getAttribute('Id')
        const target = rel.getAttribute('Target')
        if (id && target) {
          relMap.set(id, resolveZipRelativePath('ppt', target))
        }
      }
      for (const sldId of Array.from(presDoc.getElementsByTagNameNS('*', 'sldId'))) {
        const rid = readAttr(sldId, 'id')
        const resolved = rid ? relMap.get(rid) : undefined
        if (resolved && zip.file(resolved)) {
          orderedSlidePaths.push(resolved)
        }
      }
    }
  }

  if (orderedSlidePaths.length === 0) {
    orderedSlidePaths = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0)
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0)
        return na - nb
      })
  }

  if (orderedSlidePaths.length === 0) {
    throw new Error('No slides found in this PPTX file.')
  }

  const canvasW = 1280
  const canvasH = Math.max(480, Math.round((canvasW * slideCy) / slideCx))
  const scaleX = canvasW / slideCx
  const scaleY = canvasH / slideCy

  const outDoc = await PDFDocument.create()
  const pdfPageW = 720
  const pdfPageH = (pdfPageW * canvasH) / canvasW

  for (let i = 0; i < orderedSlidePaths.length; i++) {
    onProgress?.(i + 1, orderedSlidePaths.length)
    const slidePath = orderedSlidePaths[i]
    const slideXml = await zip.file(slidePath)!.async('string')
    const slideDoc = parser.parseFromString(slideXml, 'application/xml')

    // Load slide relationships for embedded images
    const slideName = slidePath.split('/').pop()!
    const relsPath = `ppt/slides/_rels/${slideName}.rels`
    const relMap = new Map<string, string>()
    const relsFile = zip.file(relsPath)
    if (relsFile) {
      const relsDoc = parser.parseFromString(await relsFile.async('string'), 'application/xml')
      for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
        const id = rel.getAttribute('Id')
        const target = rel.getAttribute('Target')
        if (id && target) {
          relMap.set(id, resolveZipRelativePath('ppt/slides', target))
        }
      }
    }

    const canvas = document.createElement('canvas')
    canvas.width = canvasW
    canvas.height = canvasH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable.')

    // Background color
    ctx.fillStyle = '#ffffff'
    const bgEl = slideDoc.getElementsByTagNameNS('*', 'bg')[0]
    const bgClr = bgEl?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val')
    if (bgClr && /^[0-9a-f]{6}$/i.test(bgClr)) {
      ctx.fillStyle = `#${bgClr}`
    }
    ctx.fillRect(0, 0, canvasW, canvasH)

    // Draw embedded pictures (p:pic)
    for (const pic of Array.from(slideDoc.getElementsByTagNameNS('*', 'pic'))) {
      const blip = pic.getElementsByTagNameNS('*', 'blip')[0]
      const rId = readAttr(blip, 'embed')
      const mediaPath = rId ? relMap.get(rId) : undefined
      const mediaFile = mediaPath ? zip.file(mediaPath) : null
      if (!mediaFile) continue

      const xfrm = pic.getElementsByTagNameNS('*', 'xfrm')[0]
      const off = xfrm?.getElementsByTagNameNS('*', 'off')[0]
      const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0]
      const x = Number(off?.getAttribute('x') ?? 0) * scaleX
      const y = Number(off?.getAttribute('y') ?? 0) * scaleY
      const w = Number(ext?.getAttribute('cx') ?? slideCx * 0.4) * scaleX
      const h = Number(ext?.getAttribute('cy') ?? slideCy * 0.4) * scaleY

      try {
        const imgBytes = await mediaFile.async('uint8array')
        const imgBlob = new Blob([new Uint8Array(imgBytes)])
        const bitmap = await createImageBitmap(imgBlob)
        ctx.drawImage(bitmap, x, y, w, h)
        bitmap.close()
      } catch {
        // Skip unsupported vector/EMF media cleanly
      }
    }

    // Draw text shapes (p:sp)
    let fallbackY = 70
    for (const sp of Array.from(slideDoc.getElementsByTagNameNS('*', 'sp'))) {
      const txBody = sp.getElementsByTagNameNS('*', 'txBody')[0]
      if (!txBody) continue

      const xfrm = sp.getElementsByTagNameNS('*', 'xfrm')[0]
      const off = xfrm?.getElementsByTagNameNS('*', 'off')[0]
      const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0]

      const hasBox = Boolean(off && ext)
      const boxX = hasBox ? Number(off!.getAttribute('x') ?? 0) * scaleX + 12 : 64
      let boxY = hasBox ? Number(off!.getAttribute('y') ?? 0) * scaleY + 12 : fallbackY
      const boxW = hasBox ? Math.max(120, Number(ext!.getAttribute('cx') ?? 0) * scaleX - 24) : canvasW - 128

      const paragraphs = Array.from(txBody.getElementsByTagNameNS('*', 'p'))
      for (const p of paragraphs) {
        const runs = Array.from(p.getElementsByTagNameNS('*', 'r'))
        const pText = runs
          .map((r) => r.getElementsByTagNameNS('*', 't')[0]?.textContent ?? '')
          .join('')
          .trim()
        if (!pText) {
          boxY += 16
          continue
        }

        const firstRPr = runs[0]?.getElementsByTagNameNS('*', 'rPr')[0]
        const szAttr = Number(firstRPr?.getAttribute('sz') ?? 1800)
        const fontSizePx = Math.max(14, Math.min(64, Math.round((szAttr / 100) * 1.45)))
        const isBold = firstRPr?.getAttribute('b') === '1'
        const clrVal = firstRPr?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val')
        const color = clrVal && /^[0-9a-f]{6}$/i.test(clrVal) ? `#${clrVal}` : '#0f172a'

        const pPr = p.getElementsByTagNameNS('*', 'pPr')[0]
        const algn = pPr?.getAttribute('algn') ?? 'l'

        ctx.save()
        ctx.fillStyle = color
        ctx.font = `${isBold ? '700' : '400'} ${fontSizePx}px Inter, -apple-system, sans-serif`
        ctx.textBaseline = 'top'
        ctx.textAlign = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left'

        const wrapped = wrapTextToWidth(pText, boxW, (cand) => ctx.measureText(cand).width)
        const anchorX = algn === 'ctr' ? boxX + boxW / 2 : algn === 'r' ? boxX + boxW : boxX

        for (const line of wrapped) {
          ctx.fillText(line, anchorX, boxY)
          boxY += fontSizePx * 1.32
        }
        ctx.restore()
      }

      if (!hasBox) {
        fallbackY = boxY + 12
      }
    }

    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92)
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer())
    const embedded = await outDoc.embedJpg(jpgBytes)
    const page = outDoc.addPage([pdfPageW, pdfPageH])
    page.drawImage(embedded, { x: 0, y: 0, width: pdfPageW, height: pdfPageH })
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Converted ${orderedSlidePaths.length} PowerPoint slide(s) to PDF.`,
  }
}

export interface ExtractedPdfTextResult {
  pageCount: number
  pages: { pageNumber: number; text: string }[]
  fullText: string
  csvText: string
}

function escapeCsvCell(value: string): string {
  const trimmed = value.trim()
  if (/[",\r\n]/.test(trimmed)) {
    return `"${trimmed.replace(/"/g, '""')}"`
  }
  return trimmed
}

export async function extractPdfText(
  file: File,
  onProgress?: (current: number, total: number) => void,
): Promise<ExtractedPdfTextResult> {
  const structured = await extractStructuredPdfPages(file, onProgress)
  const pages = structured.map((p) => ({ pageNumber: p.pageNumber, text: p.plainText }))
  const fullText = pages.map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`).join('\n\n')
  const csvText = structured
    .flatMap((p) => p.csvRows)
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n')
  return { pageCount: structured.length, pages, fullText, csvText }
}

export async function createHandoutPdf(
  file: File,
  options: HandoutOptions,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const srcDoc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  const outDoc = await PDFDocument.create()
  const srcPages = srcDoc.getPages()
  for (const page of srcPages) {
    if (!page.node.Contents()) {
      page.drawRectangle({ x: 0, y: 0, width: 1, height: 1, opacity: 0 })
    }
  }
  const embeddedPages = await outDoc.embedPages(srcPages)

  const baseW = options.pageSize === 'a4' ? 595.28 : 612
  const baseH = options.pageSize === 'a4' ? 841.89 : 792
  const sheetW = options.orientation === 'landscape' ? baseH : baseW
  const sheetH = options.orientation === 'landscape' ? baseW : baseH

  const cols =
    options.pagesPerSheet === 2
      ? options.orientation === 'landscape'
        ? 2
        : 1
      : options.pagesPerSheet === 4
        ? 2
        : options.orientation === 'landscape'
          ? 3
          : 2
  const rows = options.pagesPerSheet / cols

  const outerMargin = 24
  const gap = 14
  const cellW = (sheetW - outerMargin * 2 - gap * (cols - 1)) / cols
  const cellH = (sheetH - outerMargin * 2 - gap * (rows - 1)) / rows

  for (let i = 0; i < embeddedPages.length; i += options.pagesPerSheet) {
    const sheet = outDoc.addPage([sheetW, sheetH])
    for (let slot = 0; slot < options.pagesPerSheet; slot++) {
      const embedded = embeddedPages[i + slot]
      if (!embedded) break

      const col = slot % cols
      const row = Math.floor(slot / cols)
      const cellX = outerMargin + col * (cellW + gap)
      const cellY = sheetH - outerMargin - (row + 1) * cellH - row * gap

      const scale = Math.min(cellW / embedded.width, cellH / embedded.height)
      const drawW = embedded.width * scale
      const drawH = embedded.height * scale
      const drawX = cellX + (cellW - drawW) / 2
      const drawY = cellY + (cellH - drawH) / 2

      sheet.drawPage(embedded, { x: drawX, y: drawY, width: drawW, height: drawH })

      if (options.drawBorders) {
        sheet.drawRectangle({
          x: cellX,
          y: cellY,
          width: cellW,
          height: cellH,
          borderColor: rgb(0.75, 0.8, 0.86),
          borderWidth: 0.75,
        })
      }
    }
  }

  if (options.stripMetadata) {
    clearPdfDocumentMetadata(outDoc)
  }

  const outBytes = await outDoc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-${options.pagesPerSheet}up.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Combined ${embeddedPages.length} pages onto ${outDoc.getPageCount()} handout sheet(s) (${options.pagesPerSheet} per page).`,
  }
}

export async function flattenPdf(
  file: File,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })

  let flattened = false
  try {
    const form = doc.getForm()
    if (form.getFields().length > 0) {
      form.flatten()
      flattened = true
    }
  } catch {
    // Some PDFs have malformed or unsupported XFA forms; still save clean rebuilt PDF
  }

  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  const outBytes = await doc.save({ useObjectStreams: true })
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-clean.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: flattened
      ? `Flattened form fields into permanent content across ${doc.getPageCount()} page(s).`
      : `Rebuilt and cleaned ${doc.getPageCount()} page(s) for universal printing and sharing.`,
  }
}
