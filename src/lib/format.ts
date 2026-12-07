export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`
}

export function formatSavingsPercent(originalSize: number, outputSize: number): string {
  if (originalSize <= 0) return '0%'
  const delta = ((originalSize - outputSize) / originalSize) * 100
  if (delta >= 0) {
    return `-${delta.toFixed(1)}%`
  }
  return `+${Math.abs(delta).toFixed(1)}%`
}

export function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.')
  return idx > 0 ? fileName.slice(0, idx) : fileName
}

export function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.')
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : ''
}

export function hexToRgbNormalized(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim()
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255
    const g = parseInt(clean[1] + clean[1], 16) / 255
    const b = parseInt(clean[2] + clean[2], 16) / 255
    return { r, g, b }
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255
    const g = parseInt(clean.slice(2, 4), 16) / 255
    const b = parseInt(clean.slice(4, 6), 16) / 255
    return { r, g, b }
  }
  return { r: 0.1, g: 0.1, b: 0.1 }
}

/**
 * Parses 1-indexed page ranges like "1-3, 5, 8-10" into sorted unique 1-based page numbers.
 * Throws an Error on invalid syntax or out-of-bounds pages.
 */
export function parsePageRanges(input: string, totalPages: number): number[] {
  const trimmed = input.trim()
  if (!trimmed) {
    throw new Error('Please enter at least one page number or range (e.g., 1-3, 5).')
  }

  const pages = new Set<number>()
  const parts = trimmed.split(',').map((part) => part.trim()).filter(Boolean)

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const page = Number(part)
      if (page < 1 || page > totalPages) {
        throw new Error(`Page ${page} is out of range (1–${totalPages}).`)
      }
      pages.add(page)
      continue
    }

    const match = /^(\d+)\s*-\s*(\d+)$/.exec(part)
    if (!match) {
      throw new Error(`Invalid range syntax: "${part}". Use formats like "1-3, 5".`)
    }

    const start = Number(match[1])
    const end = Number(match[2])
    if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
      throw new Error(`Range "${part}" is out of bounds (1–${totalPages}).`)
    }
    if (start > end) {
      throw new Error(`Range "${part}" has a start page greater than its end page.`)
    }

    for (let p = start; p <= end; p++) {
      pages.add(p)
    }
  }

  return Array.from(pages).sort((a, b) => a - b)
}

/**
 * Parses comma-separated ranges into distinct groups for multi-PDF splitting.
 * Example: "1-2, 3-5" -> [[1, 2], [3, 4, 5]]
 */
export function parsePageRangeGroups(input: string, totalPages: number): number[][] {
  const trimmed = input.trim()
  if (!trimmed) {
    throw new Error('Please enter page ranges to split (e.g., 1-2, 3-5).')
  }

  const parts = trimmed.split(',').map((part) => part.trim()).filter(Boolean)
  return parts.map((part) => parsePageRanges(part, totalPages))
}

export async function readFileBytes(file: Blob): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer()
  return new Uint8Array(buffer)
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
