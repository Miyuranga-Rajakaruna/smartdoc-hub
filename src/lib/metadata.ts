import { PDFDocument, PDFName } from 'pdf-lib'
import { getExtension } from './format'
import type { MetadataEntry, MetadataInspectionResult } from './types'

function decodeAscii(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    const code = bytes[i]
    if (code === 0) break
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code)
    }
  }
  return out.trim()
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\0+$/, '').trim()
}

function readUint16(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (offset + 1 >= bytes.length) return 0
  return littleEndian
    ? bytes[offset] | (bytes[offset + 1] << 8)
    : (bytes[offset] << 8) | bytes[offset + 1]
}

function readUint32(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (offset + 3 >= bytes.length) return 0
  if (littleEndian) {
    return (
      (bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)) >>>
      0
    )
  }
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  )
}

function parseTiffExif(tiff: Uint8Array): { entries: MetadataEntry[]; hasGps: boolean } {
  const entries: MetadataEntry[] = []
  let hasGps = false
  if (tiff.length < 8) return { entries, hasGps }

  const byteOrder = String.fromCharCode(tiff[0], tiff[1])
  const littleEndian = byteOrder === 'II'
  if (!littleEndian && byteOrder !== 'MM') return { entries, hasGps }

  const magic = readUint16(tiff, 2, littleEndian)
  if (magic !== 42) return { entries, hasGps }

  const ifd0Offset = readUint32(tiff, 4, littleEndian)
  if (ifd0Offset + 2 > tiff.length) return { entries, hasGps }

  const count = readUint16(tiff, ifd0Offset, littleEndian)
  const tagLabels: Record<number, { name: string; risk: 'high' | 'medium' | 'low' }> = {
    0x010f: { name: 'Camera Make', risk: 'medium' },
    0x0110: { name: 'Camera Model', risk: 'medium' },
    0x0112: { name: 'Orientation', risk: 'low' },
    0x0131: { name: 'Software', risk: 'medium' },
    0x0132: { name: 'Date/Time', risk: 'medium' },
    0x013b: { name: 'Artist / Author', risk: 'high' },
    0x8298: { name: 'Copyright', risk: 'medium' },
    0x9003: { name: 'DateTimeOriginal', risk: 'medium' },
  }

  for (let i = 0; i < Math.min(count, 100); i++) {
    const entryOffset = ifd0Offset + 2 + i * 12
    if (entryOffset + 12 > tiff.length) break

    const tag = readUint16(tiff, entryOffset, littleEndian)
    const fieldType = readUint16(tiff, entryOffset + 2, littleEndian)
    const numValues = readUint32(tiff, entryOffset + 4, littleEndian)
    const valueOrOffset = readUint32(tiff, entryOffset + 8, littleEndian)

    if (tag === 0x8825) {
      hasGps = true
      entries.push({
        key: 'GPS Location IFD',
        value: 'Embedded GPS coordinates block detected',
        risk: 'high',
        source: 'EXIF',
      })
      continue
    }

    if (tag === 0x8769) {
      entries.push({
        key: 'ExifIFD',
        value: 'Extended camera/capture settings block',
        risk: 'low',
        source: 'EXIF',
      })
      continue
    }

    const label = tagLabels[tag]
    if (!label) continue

    if (fieldType === 2 && numValues > 0 && numValues < 512) {
      let strValue = ''
      if (numValues <= 4) {
        strValue = decodeAscii(tiff.slice(entryOffset + 8, entryOffset + 8 + numValues))
      } else if (valueOrOffset + numValues <= tiff.length) {
        strValue = decodeAscii(tiff.slice(valueOrOffset, valueOrOffset + numValues))
      }
      if (strValue) {
        entries.push({
          key: label.name,
          value: strValue,
          risk: label.risk,
          source: 'EXIF',
        })
      }
    } else if (fieldType === 3) {
      entries.push({
        key: label.name,
        value: String(readUint16(tiff, entryOffset + 8, littleEndian)),
        risk: label.risk,
        source: 'EXIF',
      })
    }
  }

  return { entries, hasGps }
}

function inspectJpegMetadata(bytes: Uint8Array, fileName: string): MetadataInspectionResult {
  const entries: MetadataEntry[] = []
  let hasXmp = false
  let hasExif = false
  let hasGps = false

  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return {
      fileType: 'jpeg',
      fileName,
      fileSize: bytes.length,
      entries,
      hasXmp,
      hasExif,
      hasGps,
      hasEmbeddedFiles: false,
      summary: 'Invalid or truncated JPEG header.',
    }
  }

  let offset = 2
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) break
    const marker = bytes[offset + 1]
    offset += 2

    if (marker === 0xd9 || marker === 0xda) break // EOI or SOS (image stream begins)
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) continue

    if (offset + 1 >= bytes.length) break
    const segLen = (bytes[offset] << 8) | bytes[offset + 1]
    if (segLen < 2 || offset + segLen > bytes.length) break

    const payload = bytes.slice(offset + 2, offset + segLen)

    if (marker === 0xe1) {
      const header = decodeAscii(payload.slice(0, 29))
      if (
        payload.length >= 6 &&
        payload[0] === 0x45 &&
        payload[1] === 0x78 &&
        payload[2] === 0x69 &&
        payload[3] === 0x66
      ) {
        hasExif = true
        const parsed = parseTiffExif(payload.slice(6))
        if (parsed.hasGps) hasGps = true
        entries.push(...parsed.entries)
        if (parsed.entries.length === 0) {
          entries.push({
            key: 'EXIF Segment',
            value: `${payload.length} bytes of EXIF metadata`,
            risk: 'medium',
            source: 'APP1',
          })
        }
      } else if (header.includes('http://ns.adobe.com/xap/1.0/')) {
        hasXmp = true
        entries.push({
          key: 'XMP Metadata',
          value: `${payload.length} bytes of Adobe XMP XML`,
          risk: 'medium',
          source: 'APP1',
        })
      }
    } else if (marker === 0xed) {
      entries.push({
        key: 'IPTC / Photoshop Block',
        value: `${payload.length} bytes of editorial/creator metadata`,
        risk: 'medium',
        source: 'APP13',
      })
    } else if (marker === 0xfe) {
      const comment = decodeUtf8(payload).slice(0, 140)
      entries.push({
        key: 'JPEG Comment',
        value: comment || `${payload.length} bytes`,
        risk: 'low',
        source: 'COM',
      })
    }

    offset += segLen
  }

  return {
    fileType: 'jpeg',
    fileName,
    fileSize: bytes.length,
    entries,
    hasXmp,
    hasExif,
    hasGps,
    hasEmbeddedFiles: false,
    summary:
      entries.length === 0
        ? 'No hidden EXIF, XMP, GPS, or comment metadata found.'
        : `Found ${entries.length} metadata item(s) in JPEG headers.`,
  }
}

function inspectPngMetadata(bytes: Uint8Array, fileName: string): MetadataInspectionResult {
  const entries: MetadataEntry[] = []
  let hasExif = false
  let hasXmp = false

  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  if (!isPng) {
    return {
      fileType: 'png',
      fileName,
      fileSize: bytes.length,
      entries,
      hasXmp,
      hasExif,
      hasGps: false,
      hasEmbeddedFiles: false,
      summary: 'Invalid or truncated PNG header.',
    }
  }

  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset, false)
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    )
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > bytes.length) break

    const chunkData = bytes.slice(dataStart, dataEnd)

    if (type === 'tEXt') {
      const nullIdx = chunkData.indexOf(0)
      const key = nullIdx >= 0 ? decodeAscii(chunkData.slice(0, nullIdx)) : 'Text'
      const val = nullIdx >= 0 ? decodeUtf8(chunkData.slice(nullIdx + 1)) : ''
      if (key.toLowerCase().includes('xmp')) hasXmp = true
      entries.push({
        key: key || 'tEXt',
        value: val.slice(0, 160) || '(empty)',
        risk: key.toLowerCase().includes('author') || key.toLowerCase().includes('software') ? 'medium' : 'low',
        source: 'PNG tEXt',
      })
    } else if (type === 'iTXt') {
      const nullIdx = chunkData.indexOf(0)
      const key = nullIdx >= 0 ? decodeAscii(chunkData.slice(0, nullIdx)) : 'iTXt'
      if (key.toLowerCase().includes('xmp')) hasXmp = true
      entries.push({
        key: key || 'iTXt',
        value: `${length} bytes of international text/XML metadata`,
        risk: 'medium',
        source: 'PNG iTXt',
      })
    } else if (type === 'zTXt') {
      const nullIdx = chunkData.indexOf(0)
      const key = nullIdx >= 0 ? decodeAscii(chunkData.slice(0, nullIdx)) : 'zTXt'
      entries.push({
        key: key || 'zTXt',
        value: `${length} bytes of compressed text metadata`,
        risk: 'low',
        source: 'PNG zTXt',
      })
    } else if (type === 'eXIf') {
      hasExif = true
      const parsed = parseTiffExif(chunkData)
      entries.push(...parsed.entries)
      if (parsed.entries.length === 0) {
        entries.push({
          key: 'PNG eXIf Chunk',
          value: `${length} bytes of EXIF metadata`,
          risk: 'medium',
          source: 'PNG eXIf',
        })
      }
    } else if (type === 'tIME' && chunkData.length >= 7) {
      const year = (chunkData[0] << 8) | chunkData[1]
      const month = String(chunkData[2]).padStart(2, '0')
      const day = String(chunkData[3]).padStart(2, '0')
      entries.push({
        key: 'Last Modified Time',
        value: `${year}-${month}-${day}`,
        risk: 'low',
        source: 'PNG tIME',
      })
    }

    if (type === 'IEND') break
    offset = dataEnd + 4
  }

  return {
    fileType: 'png',
    fileName,
    fileSize: bytes.length,
    entries,
    hasXmp,
    hasExif,
    hasGps: entries.some((e) => e.key.includes('GPS')),
    hasEmbeddedFiles: false,
    summary:
      entries.length === 0
        ? 'No hidden PNG text, EXIF, or timestamp chunks found.'
        : `Found ${entries.length} metadata chunk(s) inside PNG.`,
  }
}

function inspectWebpMetadata(bytes: Uint8Array, fileName: string): MetadataInspectionResult {
  const entries: MetadataEntry[] = []
  let hasExif = false
  let hasXmp = false
  let hasGps = false

  if (
    bytes.length < 12 ||
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RIFF' ||
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== 'WEBP'
  ) {
    return {
      fileType: 'webp',
      fileName,
      fileSize: bytes.length,
      entries,
      hasXmp,
      hasExif,
      hasGps,
      hasEmbeddedFiles: false,
      summary: 'Invalid WebP container.',
    }
  }

  let offset = 12
  while (offset + 8 <= bytes.length) {
    const fourCC = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    )
    const size = readUint32(bytes, offset + 4, true)
    const dataStart = offset + 8
    const dataEnd = Math.min(dataStart + size, bytes.length)

    if (fourCC === 'EXIF') {
      hasExif = true
      const payload = bytes.slice(dataStart, dataEnd)
      const parsed = parseTiffExif(payload)
      if (parsed.hasGps) hasGps = true
      entries.push(...parsed.entries)
      if (parsed.entries.length === 0) {
        entries.push({
          key: 'EXIF Chunk',
          value: `${size} bytes`,
          risk: 'medium',
          source: 'WebP EXIF',
        })
      }
    } else if (fourCC === 'XMP ') {
      hasXmp = true
      entries.push({
        key: 'XMP Chunk',
        value: `${size} bytes of XMP XML`,
        risk: 'medium',
        source: 'WebP XMP',
      })
    }

    offset = dataStart + size + (size % 2)
  }

  return {
    fileType: 'webp',
    fileName,
    fileSize: bytes.length,
    entries,
    hasXmp,
    hasExif,
    hasGps,
    hasEmbeddedFiles: false,
    summary:
      entries.length === 0
        ? 'No hidden EXIF or XMP chunks found in WebP.'
        : `Found ${entries.length} metadata chunk(s) inside WebP.`,
  }
}

export async function inspectPdfMetadata(
  bytes: Uint8Array,
  fileName: string,
): Promise<MetadataInspectionResult> {
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })

  const entries: MetadataEntry[] = []
  const pushIfPresent = (key: string, value: string | Date | undefined, risk: 'high' | 'medium' | 'low') => {
    if (value instanceof Date) {
      entries.push({ key, value: value.toISOString(), risk, source: 'PDF Info' })
      return
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      entries.push({ key, value: value.trim(), risk, source: 'PDF Info' })
    }
  }

  pushIfPresent('Title', doc.getTitle(), 'low')
  pushIfPresent('Author', doc.getAuthor(), 'high')
  pushIfPresent('Subject', doc.getSubject(), 'low')
  pushIfPresent('Keywords', doc.getKeywords(), 'low')
  pushIfPresent('Creator App', doc.getCreator(), 'medium')
  pushIfPresent('PDF Producer', doc.getProducer(), 'medium')
  pushIfPresent('Creation Date', doc.getCreationDate(), 'medium')
  pushIfPresent('Modification Date', doc.getModificationDate(), 'medium')

  const hasXmp = doc.catalog.has(PDFName.of('Metadata'))
  if (hasXmp) {
    entries.push({
      key: 'XMP XML Stream',
      value: 'Catalog contains embedded /Metadata XML stream',
      risk: 'high',
      source: 'PDF Catalog',
    })
  }

  if (doc.catalog.has(PDFName.of('PieceInfo'))) {
    entries.push({
      key: 'Application PieceInfo',
      value: 'Private app-specific state (/PieceInfo) embedded',
      risk: 'medium',
      source: 'PDF Catalog',
    })
  }

  let hasEmbeddedFiles = false
  const namesObj = doc.catalog.lookup(PDFName.of('Names'))
  if (namesObj && 'has' in namesObj && typeof namesObj.has === 'function') {
    if (namesObj.has(PDFName.of('EmbeddedFiles'))) {
      hasEmbeddedFiles = true
      entries.push({
        key: 'Embedded Files',
        value: 'Document contains embedded file attachments',
        risk: 'high',
        source: 'PDF Names',
      })
    }
  }

  return {
    fileType: 'pdf',
    fileName,
    fileSize: bytes.length,
    entries,
    hasXmp,
    hasExif: false,
    hasGps: false,
    hasEmbeddedFiles,
    summary:
      entries.length === 0
        ? 'Clean PDF: no Info dictionary, XMP stream, or PieceInfo metadata detected.'
        : `Detected ${entries.length} hidden PDF metadata item(s).`,
  }
}

export async function inspectFileMetadata(
  bytes: Uint8Array,
  fileName: string,
  mimeType?: string,
): Promise<MetadataInspectionResult> {
  const ext = getExtension(fileName)
  if (mimeType === 'application/pdf' || ext === 'pdf') {
    return inspectPdfMetadata(bytes, fileName)
  }
  if (mimeType === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') {
    return inspectJpegMetadata(bytes, fileName)
  }
  if (mimeType === 'image/png' || ext === 'png') {
    return inspectPngMetadata(bytes, fileName)
  }
  if (mimeType === 'image/webp' || ext === 'webp') {
    return inspectWebpMetadata(bytes, fileName)
  }
  return {
    fileType: 'unknown',
    fileName,
    fileSize: bytes.length,
    entries: [],
    hasXmp: false,
    hasExif: false,
    hasGps: false,
    hasEmbeddedFiles: false,
    summary: 'Unsupported file format for deep inspection.',
  }
}

/**
 * Strips all standard PDF Info dictionary fields, trailer /Info pointer,
 * catalog /Metadata (XMP), and catalog /PieceInfo from a PDFDocument in-place.
 */
export function clearPdfDocumentMetadata(doc: PDFDocument): void {
  doc.setTitle('')
  doc.setAuthor('')
  doc.setSubject('')
  doc.setKeywords([])
  doc.setCreator('')
  doc.setProducer('')

  delete doc.context.trailerInfo.Info
  doc.catalog.delete(PDFName.of('Metadata'))
  doc.catalog.delete(PDFName.of('PieceInfo'))
}

export async function stripPdfMetadata(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  clearPdfDocumentMetadata(doc)
  return doc.save({ useObjectStreams: true })
}
