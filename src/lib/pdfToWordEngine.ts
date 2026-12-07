import JSZip from 'jszip'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { readFileBytes } from './format'
import { canvasToBlob } from './imageEngine'

let workerConfigured = false
function ensurePdfWorker(): void {
  if (!workerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
    workerConfigured = true
  }
}

export interface PositionedRun {
  x: number
  y: number
  width: number
  fontSize: number
  bold: boolean
  italic: boolean
  colorHex: string
  text: string
}

export interface StyledSegment {
  text: string
  bold: boolean
  italic: boolean
  colorHex: string
  fontSize: number
}

export interface RowCell {
  x: number
  endX: number
  text: string
  fontSize: number
  bold: boolean
  segments: StyledSegment[]
}

export interface VisualRow {
  y: number
  fontSize: number
  cells: RowCell[]
}

export interface ExtractedImage {
  y: number
  x: number
  widthPt: number
  heightPt: number
  pngBytes: Uint8Array
  pixelWidth: number
  pixelHeight: number
}

export interface TableGridBox {
  x1: number
  y1: number
  x2: number
  y2: number
  colBounds: number[]
  rowBounds: number[]
}

export type StructuredBlock =
  | {
      kind: 'heading'
      level: 1 | 2
      text: string
      fontSize: number
      align: 'left' | 'center' | 'right'
      segments: StyledSegment[]
    }
  | {
      kind: 'paragraph'
      text: string
      bold: boolean
      align: 'left' | 'center' | 'right'
      indentPt: number
      spaceBeforePt: number
      segments: StyledSegment[]
    }
  | {
      kind: 'table'
      colWidths: number[]
      rows: { text: string; bold: boolean; segments: StyledSegment[]; shaded?: boolean }[][]
    }
  | {
      kind: 'image'
      image: ExtractedImage
      align: 'left' | 'center'
    }
  | {
      kind: 'hr'
    }

export interface StructuredPdfPage {
  pageNumber: number
  pageWidthPt: number
  pageHeightPt: number
  blocks: StructuredBlock[]
  plainText: string
  csvRows: string[][]
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return [clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

function normalizeTextGlyphs(str: string): string {
  // Map common Symbol/Wingdings bullet codepoints to standard Unicode bullet
  return str.replace(/[\uF0B7\uF0A7\uF076\uF0FC]/g, '•')
}

function appendSegment(segments: StyledSegment[], next: StyledSegment, spaceBefore: boolean): void {
  const txt = spaceBefore ? ` ${next.text}` : next.text
  const prev = segments[segments.length - 1]
  if (
    prev &&
    prev.bold === next.bold &&
    prev.italic === next.italic &&
    prev.colorHex === next.colorHex &&
    Math.abs(prev.fontSize - next.fontSize) < 0.8
  ) {
    prev.text += txt
  } else {
    segments.push({ ...next, text: txt })
  }
}

/**
 * Group positioned runs into visual rows sorted top-to-bottom, left-to-right,
 * splitting segments into separate cells when horizontal gaps indicate columns.
 */
export function groupRunsIntoRows(runs: PositionedRun[]): VisualRow[] {
  if (runs.length === 0) return []
  const sorted = [...runs].sort((a, b) => a.y - b.y || a.x - b.x)
  const rows: { ySum: number; count: number; items: PositionedRun[] }[] = []

  for (const run of sorted) {
    const last = rows[rows.length - 1]
    const avgY = last ? last.ySum / last.count : 0
    const tol = Math.max(3.5, run.fontSize * 0.45)
    if (last && Math.abs(run.y - avgY) <= tol) {
      last.items.push(run)
      last.ySum += run.y
      last.count += 1
    } else {
      rows.push({ ySum: run.y, count: 1, items: [run] })
    }
  }

  return rows.map((row) => {
    const items = row.items.sort((a, b) => a.x - b.x)
    const cells: RowCell[] = []

    for (const item of items) {
      const prev = cells[cells.length - 1]
      const gapThreshold = Math.max(12, item.fontSize * 1.25)
      const seg: StyledSegment = {
        text: item.text,
        bold: item.bold,
        italic: item.italic,
        colorHex: item.colorHex || '000000',
        fontSize: item.fontSize,
      }

      if (prev && item.x - prev.endX < gapThreshold) {
        const needsSpace = item.x - prev.endX > Math.max(1.5, item.fontSize * 0.16)
        prev.text = needsSpace ? `${prev.text} ${item.text}` : `${prev.text}${item.text}`
        prev.endX = Math.max(prev.endX, item.x + item.width)
        prev.bold = prev.bold && item.bold
        prev.fontSize = Math.max(prev.fontSize, item.fontSize)
        appendSegment(prev.segments, seg, needsSpace)
      } else {
        cells.push({
          x: item.x,
          endX: item.x + item.width,
          text: item.text,
          fontSize: item.fontSize,
          bold: item.bold,
          segments: [seg],
        })
      }
    }

    const rowFontSize = Math.max(...cells.map((c) => c.fontSize))
    return {
      y: row.ySum / row.count,
      fontSize: rowFontSize,
      cells,
    }
  })
}

function clusterValues(values: number[], tolerance: number): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const clusters: number[] = []
  for (const v of sorted) {
    const last = clusters[clusters.length - 1]
    if (last === undefined || Math.abs(v - last) > tolerance) {
      clusters.push(v)
    }
  }
  return clusters
}

function detectAlignment(
  x: number,
  endX: number,
  pageWidthPt: number,
  leftMarginPt: number,
): 'left' | 'center' | 'right' {
  const center = (x + endX) / 2
  const pageCenter = pageWidthPt / 2
  const textWidth = endX - x
  if (textWidth < pageWidthPt * 0.78 && Math.abs(center - pageCenter) <= 22 && x > leftMarginPt + 20) {
    return 'center'
  }
  if (textWidth < pageWidthPt * 0.45 && endX > pageWidthPt - leftMarginPt - 10 && x > pageCenter) {
    return 'right'
  }
  return 'left'
}

function isStandaloneSubheading(row: VisualRow): boolean {
  if (row.cells.length !== 1) return false
  const cell = row.cells[0]
  const txt = cell.text.trim()
  if (!txt) return false
  if (cell.bold && txt.length <= 95) return true
  if (/^(\d+(\.\d+)*\.?\s+[A-Z]|(Annex|ANNEX)\s+[A-Z0-9])/i.test(txt) && txt.length <= 85) {
    return cell.bold || txt.length <= 45
  }
  return false
}

function isPageFooterNumber(row: VisualRow, pageHeightPt: number, pageWidthPt: number): boolean {
  if (row.cells.length !== 1) return false
  const cell = row.cells[0]
  const txt = cell.text.trim()
  if (!/^\d{1,3}$/.test(txt)) return false
  const nearBottom = row.y > pageHeightPt * 0.84
  const nearTop = row.y < pageHeightPt * 0.1
  const centered = Math.abs((cell.x + cell.endX) / 2 - pageWidthPt / 2) < 40
  return nearBottom || (nearTop && centered)
}

function buildTableBlockFromRows(tableRows: VisualRow[], pageWidthPt: number): StructuredBlock {
  const anchors = clusterValues(
    tableRows.flatMap((r) => r.cells.map((c) => c.x)),
    24,
  )
  const colCount = Math.max(2, anchors.length)
  const colWidths = anchors.map((ax, i) => {
    const next = anchors[i + 1] ?? pageWidthPt - 36
    return Math.max(60, next - ax)
  })

  const mappedRows: { text: string; bold: boolean; segments: StyledSegment[]; shaded?: boolean }[][] =
    []

  for (let rIdx = 0; rIdx < tableRows.length; rIdx++) {
    const row = tableRows[rIdx]
    // If this row only has 1 cell and is vertically very close to the previous row,
    // it may be a wrapped continuation line of one of the previous row's cells.
    if (row.cells.length === 1 && mappedRows.length > 0) {
      const prevRow = mappedRows[mappedRows.length - 1]
      const single = row.cells[0]
      let bestCol = 0
      let bestDist = Infinity
      for (let c = 0; c < anchors.length; c++) {
        const d = Math.abs(single.x - anchors[c])
        if (d < bestDist) {
          bestDist = d
          bestCol = c
        }
      }
      if (bestDist <= 28 && prevRow[bestCol]) {
        const target = prevRow[bestCol]
        target.text = target.text ? `${target.text} ${single.text}` : single.text
        for (let s = 0; s < single.segments.length; s++) {
          appendSegment(target.segments, single.segments[s], s === 0 && target.segments.length > 0)
        }
        continue
      }
    }

    const outCells: { text: string; bold: boolean; segments: StyledSegment[]; shaded?: boolean }[] =
      Array.from({ length: colCount }, () => ({
        text: '',
        bold: false,
        segments: [],
        shaded: rIdx === 0,
      }))

    for (const cell of row.cells) {
      let bestCol = 0
      let bestDist = Infinity
      for (let c = 0; c < anchors.length; c++) {
        const d = Math.abs(cell.x - anchors[c])
        if (d < bestDist) {
          bestDist = d
          bestCol = c
        }
      }
      const target = outCells[bestCol]
      target.text = target.text ? `${target.text} ${cell.text}` : cell.text
      target.bold = target.bold || cell.bold || rIdx === 0
      for (let s = 0; s < cell.segments.length; s++) {
        appendSegment(target.segments, cell.segments[s], s === 0 && target.segments.length > 0)
      }
    }
    mappedRows.push(outCells)
  }

  return { kind: 'table', colWidths, rows: mappedRows }
}

function buildTableBlockFromGrid(
  grid: TableGridBox,
  runsInside: PositionedRun[],
): StructuredBlock {
  const numCols = Math.max(1, grid.colBounds.length - 1)
  const numRows = Math.max(1, grid.rowBounds.length - 1)
  const colWidths = Array.from({ length: numCols }, (_, c) =>
    Math.max(40, grid.colBounds[c + 1] - grid.colBounds[c]),
  )

  const cellBuckets: PositionedRun[][][] = Array.from({ length: numRows }, () =>
    Array.from({ length: numCols }, () => []),
  )

  for (const run of runsInside) {
    const cx = run.x + Math.min(run.width * 0.3, 8)
    const cy = run.y + run.fontSize * 0.4
    let rIdx = grid.rowBounds.findIndex((_, i) => i < numRows && cy >= grid.rowBounds[i] - 3 && cy <= grid.rowBounds[i + 1] + 3)
    let cIdx = grid.colBounds.findIndex((_, i) => i < numCols && cx >= grid.colBounds[i] - 3 && cx <= grid.colBounds[i + 1] + 3)
    if (rIdx < 0) rIdx = 0
    if (cIdx < 0) cIdx = 0
    cellBuckets[rIdx][cIdx].push(run)
  }

  const rows = cellBuckets.map((rowBuckets, rIdx) =>
    rowBuckets.map((cellRuns) => {
      if (cellRuns.length === 0) {
        return { text: '', bold: false, segments: [], shaded: rIdx === 0 }
      }
      const visualLines = groupRunsIntoRows(cellRuns)
      const segments: StyledSegment[] = []
      const textParts: string[] = []
      let allBold = true

      visualLines.forEach((vl, lIdx) => {
        const lineText = vl.cells.map((c) => c.text).join(' ')
        textParts.push(lineText)
        vl.cells.forEach((c, cIdx) => {
          if (!c.bold) allBold = false
          c.segments.forEach((seg, sIdx) => {
            appendSegment(segments, seg, (lIdx > 0 || cIdx > 0 || sIdx > 0) && segments.length > 0)
          })
        })
      })

      return {
        text: textParts.join(' '),
        bold: allBold || rIdx === 0,
        segments,
        shaded: rIdx === 0,
      }
    }),
  )

  return { kind: 'table', colWidths, rows }
}

/**
 * Convert visual rows, drawn table grids, and images into ordered Word blocks.
 */
export function rowsToStructuredBlocks(
  rows: VisualRow[],
  pageWidthPt: number,
  pageHeightPt = 842,
  grids: TableGridBox[] = [],
  gridRuns: Map<number, PositionedRun[]> = new Map(),
  images: ExtractedImage[] = [],
  hrYs: number[] = [],
): StructuredBlock[] {
  const sizes = rows.map((r) => r.fontSize).sort((a, b) => a - b)
  const medianSize = sizes[Math.floor(sizes.length / 2)] || 11
  const leftValues = rows.map((r) => r.cells[0]?.x ?? 72).sort((a, b) => a - b)
  const baseLeftMargin = leftValues[Math.floor(leftValues.length * 0.15)] ?? 54

  type PositionedBlock = { y: number; block: StructuredBlock }
  const positioned: PositionedBlock[] = []

  // Add images
  for (const img of images) {
    const center = img.x + img.widthPt / 2
    const align: 'left' | 'center' = Math.abs(center - pageWidthPt / 2) <= 35 ? 'center' : 'left'
    positioned.push({ y: img.y, block: { kind: 'image', image: img, align } })
  }

  // Add grid tables
  grids.forEach((grid, idx) => {
    const runsInside = gridRuns.get(idx) ?? []
    positioned.push({ y: grid.y1, block: buildTableBlockFromGrid(grid, runsInside) })
  })

  // Add horizontal signature/divider lines not inside grids
  for (const hy of hrYs) {
    positioned.push({ y: hy, block: { kind: 'hr' } })
  }

  // Filter out rows that fall inside any drawn grid
  const freeRows = rows.filter((row) => {
    const y = row.y + row.fontSize * 0.4
    return !grids.some((g) => y >= g.y1 - 4 && y <= g.y2 + 4)
  })

  let i = 0
  while (i < freeRows.length) {
    const row = freeRows[i]

    // Skip/handle bottom page numbers cleanly as centered footer
    if (isPageFooterNumber(row, pageHeightPt, pageWidthPt)) {
      const cell = row.cells[0]
      positioned.push({
        y: row.y,
        block: {
          kind: 'paragraph',
          text: cell.text,
          bold: cell.bold,
          align: 'center',
          indentPt: 0,
          spaceBeforePt: 8,
          segments: cell.segments,
        },
      })
      i++
      continue
    }

    // Heuristic table for borderless tables (2+ cells per row, including wrapped 1-cell continuation lines)
    if (row.cells.length >= 2) {
      // Do not treat Table-of-Contents dot-leader lines ("1. Introduction ........ 3") as a table
      const isTocLeader = row.cells.some((c) => /\.{4,}/.test(c.text))
      if (!isTocLeader) {
        const tableRows: VisualRow[] = [row]
        const anchors = clusterValues(row.cells.map((c) => c.x), 24)
        let j = i + 1
        while (j < freeRows.length) {
          const next = freeRows[j]
          if (next.cells.some((c) => /\.{4,}/.test(c.text))) break
          if (next.cells.length >= 2) {
            tableRows.push(next)
            j++
            continue
          }
          // Check if 1-cell row is a wrapped continuation of a column in the table
          const single = next.cells[0]
          const gap = next.y - freeRows[j - 1].y
          const alignsToCol =
            single &&
            anchors.some((a) => Math.abs(single.x - a) <= 24) &&
            gap <= row.fontSize * 1.9
          if (alignsToCol && tableRows.length >= 2) {
            tableRows.push(next)
            j++
            continue
          }
          break
        }

        if (tableRows.length >= 2) {
          positioned.push({ y: row.y, block: buildTableBlockFromRows(tableRows, pageWidthPt) })
          i = j
          continue
        }
      }
    }

    const firstCell = row.cells[0]
    if (!firstCell || !firstCell.text.trim()) {
      i++
      continue
    }

    // Join multi-cell TOC or single-row key/value line cleanly
    const fullRowText = row.cells.map((c) => c.text).join('  ')
    const fullSegments: StyledSegment[] = []
    row.cells.forEach((c, cIdx) => {
      c.segments.forEach((s, sIdx) =>
        appendSegment(fullSegments, s, (cIdx > 0 || sIdx > 0) && fullSegments.length > 0),
      )
    })
    const rowEndX = row.cells[row.cells.length - 1].endX
    const align = detectAlignment(firstCell.x, rowEndX, pageWidthPt, baseLeftMargin)
    const indentPt = align === 'left' ? Math.max(0, firstCell.x - baseLeftMargin) : 0

    // Heading detection (larger font)
    if (row.fontSize >= medianSize * 1.24) {
      positioned.push({
        y: row.y,
        block: {
          kind: 'heading',
          level: row.fontSize >= medianSize * 1.5 ? 1 : 2,
          text: fullRowText.trim(),
          fontSize: row.fontSize,
          align,
          segments: fullSegments,
        },
      })
      i++
      continue
    }

    // Bold standalone subheading or numbered title -> keep on its own line!
    if (isStandaloneSubheading(row)) {
      positioned.push({
        y: row.y,
        block: {
          kind: 'paragraph',
          text: fullRowText.trim(),
          bold: true,
          align,
          indentPt,
          spaceBeforePt: 6,
          segments: fullSegments,
        },
      })
      i++
      continue
    }

    // Merge consecutive wrapped body lines into a clean paragraph
    let paraText = fullRowText.trim()
    const paraSegments: StyledSegment[] = [...fullSegments.map((s) => ({ ...s }))]
    let prevY = row.y
    let j = i + 1

    while (j < freeRows.length) {
      const next = freeRows[j]
      if (
        next.cells.length !== 1 ||
        next.fontSize >= medianSize * 1.24 ||
        isStandaloneSubheading(next) ||
        isPageFooterNumber(next, pageHeightPt, pageWidthPt)
      ) {
        break
      }
      const nextCell = next.cells[0]
      const nextText = nextCell?.text.trim() ?? ''
      if (!nextText) break

      const nextAlign = detectAlignment(nextCell.x, nextCell.endX, pageWidthPt, baseLeftMargin)
      if (nextAlign !== align) break

      const verticalGap = next.y - prevY
      const startsListOrItem = /^([•\-*]|\d+[.)]|[a-z][.)])\s+/i.test(nextText)
      const prevEndedWithDots = /\.{4,}\s*\d*$/.test(paraText)
      if (verticalGap > row.fontSize * 1.85 || startsListOrItem || prevEndedWithDots) break

      paraText += ` ${nextText}`
      nextCell.segments.forEach((s, sIdx) =>
        appendSegment(paraSegments, s, sIdx === 0),
      )
      prevY = next.y
      j++
    }

    positioned.push({
      y: row.y,
      block: {
        kind: 'paragraph',
        text: paraText,
        bold: firstCell.bold,
        align,
        indentPt,
        spaceBeforePt: i > 0 && row.y - freeRows[i - 1].y > row.fontSize * 1.8 ? 6 : 0,
        segments: paraSegments,
      },
    })
    i = j
  }

  positioned.sort((a, b) => a.y - b.y)
  return positioned.map((p) => p.block)
}

interface SegmentLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

function buildTableGridsFromSegments(
  horizontals: SegmentLine[],
  verticals: SegmentLine[],
): { grids: TableGridBox[]; standaloneHrs: number[] } {
  const grids: TableGridBox[] = []
  const standaloneHrs: number[] = []

  // Group horizontal lines into connected tables if there are vertical borders intersecting them
  const usedH = new Set<number>()
  for (let i = 0; i < horizontals.length; i++) {
    if (usedH.has(i)) continue
    const h = horizontals[i]
    const hLen = Math.abs(h.x2 - h.x1)
    if (hLen < 40) continue

    // Find verticals that overlap this horizontal line's X range and Y
    const nearVerticals = verticals.filter((v) => {
      const vx = (v.x1 + v.x2) / 2
      const vyMin = Math.min(v.y1, v.y2)
      const vyMax = Math.max(v.y1, v.y2)
      return vx >= Math.min(h.x1, h.x2) - 6 && vx <= Math.max(h.x1, h.x2) + 6 && h.y1 >= vyMin - 6 && h.y1 <= vyMax + 6
    })

    if (nearVerticals.length < 2) {
      // Plain horizontal rule (like signature lines)
      if (hLen > 80) standaloneHrs.push(h.y1)
      usedH.add(i)
      continue
    }

    // Expand bounding Y from connected verticals & horizontals
    let minY = Math.min(...nearVerticals.map((v) => Math.min(v.y1, v.y2)))
    let maxY = Math.max(...nearVerticals.map((v) => Math.max(v.y1, v.y2)))
    const minX = Math.min(h.x1, h.x2, ...nearVerticals.map((v) => v.x1))
    const maxX = Math.max(h.x1, h.x2, ...nearVerticals.map((v) => v.x2))

    const groupH: SegmentLine[] = []
    const groupV: SegmentLine[] = [...nearVerticals]

    for (let k = 0; k < horizontals.length; k++) {
      const hk = horizontals[k]
      if (
        hk.y1 >= minY - 6 &&
        hk.y1 <= maxY + 6 &&
        Math.max(hk.x1, hk.x2) >= minX - 6 &&
        Math.min(hk.x1, hk.x2) <= maxX + 6
      ) {
        groupH.push(hk)
        usedH.add(k)
      }
    }

    for (const vk of verticals) {
      const vx = (vk.x1 + vk.x2) / 2
      const vyMin = Math.min(vk.y1, vk.y2)
      const vyMax = Math.max(vk.y1, vk.y2)
      if (vx >= minX - 6 && vx <= maxX + 6 && vyMax >= minY - 6 && vyMin <= maxY + 6) {
        groupV.push(vk)
        minY = Math.min(minY, vyMin)
        maxY = Math.max(maxY, vyMax)
      }
    }

    const rowBounds = clusterValues(
      [minY, maxY, ...groupH.map((g) => g.y1)],
      5,
    )
    const colBounds = clusterValues(
      [minX, maxX, ...groupV.map((g) => (g.x1 + g.x2) / 2)],
      5,
    )

    if (rowBounds.length >= 2 && colBounds.length >= 2) {
      grids.push({ x1: minX, y1: minY, x2: maxX, y2: maxY, colBounds, rowBounds })
    }
  }

  return { grids, standaloneHrs: clusterValues(standaloneHrs, 4) }
}

async function extractVectorAndImageContent(
  page: pdfjsLib.PDFPageProxy,
  viewport: pdfjsLib.PageViewport,
): Promise<{
  images: ExtractedImage[]
  grids: TableGridBox[]
  standaloneHrs: number[]
}> {
  const images: ExtractedImage[] = []
  const horizontals: SegmentLine[] = []
  const verticals: SegmentLine[] = []

  try {
    const opList = await page.getOperatorList()
    const OPS = pdfjsLib.OPS
    const stack: number[][] = []
    let ctm = [...viewport.transform]

    const transformPt = (m: number[], x: number, y: number) => ({
      x: m[0] * x + m[2] * y + m[4],
      y: m[1] * x + m[3] * y + m[5],
    })

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i]
      const args = opList.argsArray[i]

      if (fn === OPS.save) {
        stack.push([...ctm])
      } else if (fn === OPS.restore) {
        if (stack.length > 0) ctm = stack.pop()!
      } else if (fn === OPS.transform && Array.isArray(args) && args.length === 6) {
        ctm = pdfjsLib.Util.transform(ctm, args as number[])
      } else if (fn === OPS.constructPath && Array.isArray(args)) {
        const ops = args[0] as number[] | undefined
        const coords = args[1] as number[] | undefined
        if (Array.isArray(ops) && Array.isArray(coords)) {
          let cIdx = 0
          let curX = 0
          let curY = 0
          for (const op of ops) {
            if (op === OPS.moveTo) {
              curX = coords[cIdx++]
              curY = coords[cIdx++]
            } else if (op === OPS.lineTo) {
              const nx = coords[cIdx++]
              const ny = coords[cIdx++]
              const p1 = transformPt(ctm, curX, curY)
              const p2 = transformPt(ctm, nx, ny)
              if (Math.abs(p1.y - p2.y) <= 1.5 && Math.abs(p1.x - p2.x) > 15) {
                horizontals.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y })
              } else if (Math.abs(p1.x - p2.x) <= 1.5 && Math.abs(p1.y - p2.y) > 10) {
                verticals.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y })
              }
              curX = nx
              curY = ny
            } else if (op === OPS.curveTo) {
              cIdx += 4
              curX = coords[cIdx++]
              curY = coords[cIdx++]
            } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
              cIdx += 2
              curX = coords[cIdx++]
              curY = coords[cIdx++]
            } else if (op === OPS.rectangle) {
              const rx = coords[cIdx++]
              const ry = coords[cIdx++]
              const rw = coords[cIdx++]
              const rh = coords[cIdx++]
              const p1 = transformPt(ctm, rx, ry)
              const p2 = transformPt(ctm, rx + rw, ry + rh)
              const xMin = Math.min(p1.x, p2.x)
              const xMax = Math.max(p1.x, p2.x)
              const yMin = Math.min(p1.y, p2.y)
              const yMax = Math.max(p1.y, p2.y)
              if (xMax - xMin > 15 && yMax - yMin > 8) {
                horizontals.push({ x1: xMin, y1: yMin, x2: xMax, y2: yMin })
                horizontals.push({ x1: xMin, y1: yMax, x2: xMax, y2: yMax })
                verticals.push({ x1: xMin, y1: yMin, x2: xMin, y2: yMax })
                verticals.push({ x1: xMax, y1: yMin, x2: xMax, y2: yMax })
              } else if (xMax - xMin > 60 && yMax - yMin <= 3) {
                horizontals.push({ x1: xMin, y1: yMin, x2: xMax, y2: yMin })
              }
            }
          }
        }
      } else if (fn === OPS.paintImageXObject && Array.isArray(args) && typeof args[0] === 'string') {
        try {
          const imgObj = await new Promise<{
            width: number
            height: number
            data?: Uint8ClampedArray
            bitmap?: ImageBitmap
          } | null>((resolve) => {
            try {
              page.objs.get(args[0] as string, (val: unknown) =>
                resolve((val as { width: number; height: number; data?: Uint8ClampedArray; bitmap?: ImageBitmap }) ?? null),
              )
            } catch {
              resolve(null)
            }
          })
          if (imgObj && imgObj.width > 8 && imgObj.height > 8 && typeof document !== 'undefined') {
            const p0 = transformPt(ctm, 0, 0)
            const p1 = transformPt(ctm, 1, 1)
            const widthPt = Math.abs(p1.x - p0.x)
            const heightPt = Math.abs(p1.y - p0.y)
            if (widthPt > 16 && heightPt > 16) {
              const canvas = document.createElement('canvas')
              canvas.width = imgObj.width
              canvas.height = imgObj.height
              const ctx = canvas.getContext('2d')
              if (ctx) {
                if (imgObj.bitmap) {
                  ctx.drawImage(imgObj.bitmap, 0, 0)
                } else if (imgObj.data) {
                  const rgba =
                    imgObj.data.length === imgObj.width * imgObj.height * 4
                      ? imgObj.data
                      : (() => {
                          const out = new Uint8ClampedArray(imgObj.width * imgObj.height * 4)
                          for (let p = 0, q = 0; p < imgObj.data!.length; p += 3, q += 4) {
                            out[q] = imgObj.data![p]
                            out[q + 1] = imgObj.data![p + 1]
                            out[q + 2] = imgObj.data![p + 2]
                            out[q + 3] = 255
                          }
                          return out
                        })()
                  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), imgObj.width, imgObj.height), 0, 0)
                }
                const blob = await canvasToBlob(canvas, 'image/png')
                const pngBytes = new Uint8Array(await blob.arrayBuffer())
                images.push({
                  x: Math.min(p0.x, p1.x),
                  y: Math.min(p0.y, p1.y),
                  widthPt,
                  heightPt,
                  pngBytes,
                  pixelWidth: imgObj.width,
                  pixelHeight: imgObj.height,
                })
              }
            }
          }
        } catch {
          // Skip unextractable image objects gracefully
        }
      }
    }
  } catch {
    // Graceful fallback if operator list isn't supported
  }

  const { grids, standaloneHrs } = buildTableGridsFromSegments(horizontals, verticals)
  return { images, grids, standaloneHrs }
}

export async function extractStructuredPdfPages(
  file: File,
  onProgress?: (current: number, total: number) => void,
): Promise<StructuredPdfPage[]> {
  ensurePdfWorker()
  const bytes = await readFileBytes(file)
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    disableFontFace: true,
    verbosity: 0,
  })
  const pdf = await loadingTask.promise

  try {
    const pages: StructuredPdfPage[] = []
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      onProgress?.(pageNumber, pdf.numPages)
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const { images, grids, standaloneHrs } = await extractVectorAndImageContent(page, viewport)

      const runs: PositionedRun[] = []
      const gridRuns = new Map<number, PositionedRun[]>()

      for (const item of content.items) {
        if (!('str' in item)) continue
        const cleanStr = normalizeTextGlyphs(item.str).trim()
        if (!cleanStr) continue

        const tx = pdfjsLib.Util.transform(viewport.transform, item.transform)
        const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 11)
        const x = tx[4]
        const y = tx[5] - fontSize * 0.8
        const styleName = (item.fontName || '').toLowerCase()
        const fontFamily = (content.styles?.[item.fontName]?.fontFamily || '').toLowerCase()
        const descriptor = `${styleName} ${fontFamily}`
        const bold = /bold|black|heavy|demi|semibold/.test(descriptor)
        const italic = /italic|oblique/.test(descriptor)
        const colorArr = (item as { color?: number[] }).color
        const colorHex =
          Array.isArray(colorArr) && colorArr.length >= 3
            ? rgbToHex(colorArr[0], colorArr[1], colorArr[2])
            : '000000'

        const run: PositionedRun = {
          x,
          y,
          width: Math.max(1, Number(item.width) || cleanStr.length * fontSize * 0.5),
          fontSize,
          bold,
          italic,
          colorHex,
          text: cleanStr,
        }

        const gridIdx = grids.findIndex(
          (g) => x >= g.x1 - 5 && x <= g.x2 + 5 && y + fontSize * 0.4 >= g.y1 - 4 && y + fontSize * 0.4 <= g.y2 + 4,
        )
        if (gridIdx >= 0) {
          const list = gridRuns.get(gridIdx) ?? []
          list.push(run)
          gridRuns.set(gridIdx, list)
        } else {
          runs.push(run)
        }
      }

      const visualRows = groupRunsIntoRows(runs)
      const blocks = rowsToStructuredBlocks(
        visualRows,
        viewport.width,
        viewport.height,
        grids,
        gridRuns,
        images,
        standaloneHrs,
      )

      const csvRows = visualRows.map((r) => r.cells.map((c) => c.text))
      const plainText = blocks
        .map((b) => {
          if (b.kind === 'heading' || b.kind === 'paragraph') return b.text
          if (b.kind === 'table') return b.rows.map((r) => r.map((c) => c.text).join('\t')).join('\n')
          return ''
        })
        .filter(Boolean)
        .join('\n\n')

      pages.push({
        pageNumber,
        pageWidthPt: viewport.width,
        pageHeightPt: viewport.height,
        blocks,
        plainText,
        csvRows,
      })
    }
    return pages
  } finally {
    await loadingTask.destroy()
  }
}

function renderRunsXml(segments: StyledSegment[], overrideBold = false, overrideHalfPt?: number): string {
  return segments
    .map((seg) => {
      const halfPt = overrideHalfPt ?? Math.max(16, Math.min(56, Math.round(seg.fontSize * 2)))
      const boldXml = seg.bold || overrideBold ? '<w:b/>' : ''
      const italicXml = seg.italic ? '<w:i/>' : ''
      const colorXml =
        seg.colorHex && seg.colorHex !== '000000' ? `<w:color w:val="${seg.colorHex}"/>` : ''
      return `<w:r><w:rPr>${boldXml}${italicXml}${colorXml}<w:sz w:val="${halfPt}"/></w:rPr><w:t xml:space="preserve">${escapeXml(seg.text)}</w:t></w:r>`
    })
    .join('')
}

export async function pdfToEditableDocxBlob(
  file: File,
  onProgress?: (current: number, total: number) => void,
): Promise<Blob> {
  const pages = await extractStructuredPdfPages(file, onProgress)
  const zip = new JSZip()
  const relEntries: string[] = []
  let imgCounter = 0

  const bodyXml: string[] = []

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) {
      bodyXml.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
    }

    for (const block of page.blocks) {
      if (block.kind === 'image') {
        imgCounter++
        const imgName = `img${imgCounter}.png`
        const rId = `rImg${imgCounter}`
        zip.file(`word/media/${imgName}`, block.image.pngBytes)
        relEntries.push(
          `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${imgName}"/>`,
        )
        const cx = Math.round(block.image.widthPt * 12700)
        const cy = Math.round(block.image.heightPt * 12700)
        const jcXml = block.align === 'center' ? '<w:jc w:val="center"/>' : ''
        bodyXml.push(
          `<w:p><w:pPr>${jcXml}<w:spacing w:after="100"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imgCounter}" name="${imgName}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${imgCounter}" name="${imgName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
        )
      } else if (block.kind === 'hr') {
        bodyXml.push(
          '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="334155"/></w:pBdr><w:spacing w:after="80"/></w:pPr></w:p>',
        )
      } else if (block.kind === 'heading') {
        const halfPt = Math.min(52, Math.max(24, Math.round(block.fontSize * 2)))
        const jcXml = block.align !== 'left' ? `<w:jc w:val="${block.align}"/>` : ''
        bodyXml.push(
          `<w:p><w:pPr>${jcXml}<w:spacing w:before="140" w:after="80"/></w:pPr>${renderRunsXml(block.segments, true, halfPt)}</w:p>`,
        )
      } else if (block.kind === 'paragraph') {
        const jcXml = block.align !== 'left' ? `<w:jc w:val="${block.align}"/>` : ''
        const indTwips = Math.round(block.indentPt * 20)
        const indXml = indTwips > 80 ? `<w:ind w:left="${indTwips}"/>` : ''
        const spaceBefore = Math.round(block.spaceBeforePt * 20)
        bodyXml.push(
          `<w:p><w:pPr>${jcXml}${indXml}<w:spacing w:before="${spaceBefore}" w:after="100"/></w:pPr>${renderRunsXml(block.segments)}</w:p>`,
        )
      } else {
        const totalW = block.colWidths.reduce((s, w) => s + w, 0) || 1
        const dxaWidths = block.colWidths.map((w) => Math.max(700, Math.round((w / totalW) * 9360)))
        const gridCols = dxaWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')

        const trXml = block.rows
          .map((row, rIdx) => {
            const tcXml = row
              .map((cell, cIdx) => {
                const w = dxaWidths[cIdx] ?? 1500
                const shd =
                  cell.shaded || rIdx === 0
                    ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>'
                    : ''
                const innerRuns =
                  cell.segments.length > 0 ? renderRunsXml(cell.segments, cell.bold) : '<w:r><w:t></w:t></w:r>'
                return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${shd}</w:tcPr><w:p><w:pPr><w:spacing w:after="40"/></w:pPr>${innerRuns}</w:p></w:tc>`
              })
              .join('')
            return `<w:tr>${tcXml}</w:tr>`
          })
          .join('\n')

        bodyXml.push(
          `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="94A3B8"/><w:left w:val="single" w:sz="4" w:color="94A3B8"/><w:bottom w:val="single" w:sz="4" w:color="94A3B8"/><w:right w:val="single" w:sz="4" w:color="94A3B8"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${trXml}</w:tbl><w:p/>`,
        )
      }
    }
  })

  if (bodyXml.length === 0) {
    bodyXml.push('<w:p><w:r><w:t></w:t></w:r></w:p>')
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join('\n  ')}
</Relationships>`

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml.join('\n    ')}
    <w:sectPr><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>
  </w:body>
</w:document>`

  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rootRels)
  zip.file('word/_rels/document.xml.rels', docRels)
  zip.file('word/document.xml', documentXml)

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}

/**
 * Exact Visual Mode: embeds each PDF page as a high-DPI image inside Word (.docx)
 * so tables, charts, fonts, and complex layouts look 100% identical to the PDF.
 */
export async function pdfToExactVisualDocxBlob(
  file: File,
  onProgress?: (current: number, total: number) => void,
): Promise<Blob> {
  ensurePdfWorker()
  const bytes = await readFileBytes(file)
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    disableFontFace: true,
    verbosity: 0,
  })
  const pdf = await loadingTask.promise
  const zip = new JSZip()

  const relEntries: string[] = []
  const bodyXml: string[] = []

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      onProgress?.(pageNumber, pdf.numPages)
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 2.0 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, canvasContext: ctx, viewport }).promise

      const pngBlob = await canvasToBlob(canvas, 'image/png')
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
      const imgName = `page${pageNumber}.png`
      const rId = `rImg${pageNumber}`
      zip.file(`word/media/${imgName}`, pngBytes)
      relEntries.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${imgName}"/>`,
      )

      const maxCx = 6858000
      const maxCy = 9144000
      const ratio = Math.min(maxCx / canvas.width, maxCy / canvas.height)
      const cx = Math.round(canvas.width * ratio)
      const cy = Math.round(canvas.height * ratio)

      if (pageNumber > 1) {
        bodyXml.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
      }

      bodyXml.push(
        `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${pageNumber}" name="Page ${pageNumber}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${pageNumber}" name="${imgName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
      )
    }
  } finally {
    await loadingTask.destroy()
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join('\n  ')}
</Relationships>`

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml.join('\n    ')}
    <w:sectPr><w:pgMar w:top="540" w:right="540" w:bottom="540" w:left="540"/></w:sectPr>
  </w:body>
</w:document>`

  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rootRels)
  zip.file('word/_rels/document.xml.rels', docRels)
  zip.file('word/document.xml', documentXml)

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}
