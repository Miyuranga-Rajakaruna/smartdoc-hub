import { PDFDocument, PDFName } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { inspectFileMetadata, stripPdfMetadata } from '../metadata'

describe('PDF metadata inspection and scrubbing', () => {
  it('detects and completely removes Info, XMP /Metadata, and /PieceInfo', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([400, 600])
    doc.setTitle('Secret Roadmap')
    doc.setAuthor('Jane Doe')
    doc.setSubject('Internal Q4')
    doc.setCreator('Word 365')
    doc.setProducer('Acme PDF')
    doc.setKeywords(['confidential', 'internal'])

    const xmpStream = doc.context.flateStream('<x:xmpmeta>secret</x:xmpmeta>')
    const xmpRef = doc.context.register(xmpStream)
    doc.catalog.set(PDFName.of('Metadata'), xmpRef)
    doc.catalog.set(PDFName.of('PieceInfo'), doc.context.obj({ App: 'Secret' }))

    const dirtyBytes = await doc.save()
    const before = await inspectFileMetadata(dirtyBytes, 'secret.pdf', 'application/pdf')

    expect(before.fileType).toBe('pdf')
    expect(before.hasXmp).toBe(true)
    expect(before.entries.some((e) => e.key === 'Author' && e.value === 'Jane Doe')).toBe(true)
    expect(before.entries.some((e) => e.key === 'XMP XML Stream')).toBe(true)
    expect(before.entries.some((e) => e.key === 'Application PieceInfo')).toBe(true)

    const cleanBytes = await stripPdfMetadata(dirtyBytes)
    const after = await inspectFileMetadata(cleanBytes, 'secret-clean.pdf', 'application/pdf')

    expect(after.hasXmp).toBe(false)
    expect(after.entries).toEqual([])

    const reloaded = await PDFDocument.load(cleanBytes, { updateMetadata: false })
    expect(reloaded.getPageCount()).toBe(1)
  })
})

describe('Image binary metadata inspection', () => {
  it('detects EXIF Make and GPS IFD inside JPEG APP1 headers', async () => {
    // Build minimal JPEG with APP1 Exif + Little-Endian TIFF IFD0 (2 entries: Make + GPS IFD)
    const tiff = new Uint8Array(64)
    // "II" + 42 + IFD0 offset 8
    tiff[0] = 0x49
    tiff[1] = 0x49
    tiff[2] = 0x2a
    tiff[3] = 0x00
    tiff[4] = 0x08
    // 2 entries at offset 8
    tiff[8] = 0x02
    // Entry 0: Tag 0x010F (Make), type 2 (ASCII), count 5, offset 36
    tiff[10] = 0x0f
    tiff[11] = 0x01
    tiff[12] = 0x02
    tiff[14] = 0x05
    tiff[18] = 36
    // Entry 1: Tag 0x8825 (GPS IFD), type 4 (LONG), count 1, value 50
    tiff[22] = 0x25
    tiff[23] = 0x88
    tiff[24] = 0x04
    tiff[26] = 0x01
    tiff[30] = 50
    // "SONY\0" at offset 36
    tiff.set([0x53, 0x4f, 0x4e, 0x59, 0x00], 36)

    const app1PayloadLen = 2 + 6 + tiff.length
    const jpeg = new Uint8Array(2 + 2 + app1PayloadLen + 2)
    jpeg[0] = 0xff
    jpeg[1] = 0xd8 // SOI
    jpeg[2] = 0xff
    jpeg[3] = 0xe1 // APP1
    jpeg[4] = (app1PayloadLen >> 8) & 0xff
    jpeg[5] = app1PayloadLen & 0xff
    jpeg.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6) // "Exif\0\0"
    jpeg.set(tiff, 12)
    jpeg[jpeg.length - 2] = 0xff
    jpeg[jpeg.length - 1] = 0xd9 // EOI

    const report = await inspectFileMetadata(jpeg, 'photo.jpg', 'image/jpeg')
    expect(report.fileType).toBe('jpeg')
    expect(report.hasExif).toBe(true)
    expect(report.hasGps).toBe(true)
    expect(report.entries.some((e) => e.key === 'Camera Make' && e.value === 'SONY')).toBe(true)
    expect(report.entries.some((e) => e.key === 'GPS Location IFD')).toBe(true)
  })

  it('detects PNG tEXt metadata chunks', async () => {
    const keyVal = new TextEncoder().encode('Software\0Adobe Photoshop')
    const chunkLen = keyVal.length
    const png = new Uint8Array(8 + 12 + chunkLen + 12)
    // PNG signature
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
    // tEXt chunk
    png[11] = chunkLen
    png.set([0x74, 0x45, 0x58, 0x74], 12) // "tEXt"
    png.set(keyVal, 16)
    // IEND chunk
    png.set([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44], 8 + 12 + chunkLen)

    const report = await inspectFileMetadata(png, 'diagram.png', 'image/png')
    expect(report.fileType).toBe('png')
    expect(report.entries).toHaveLength(1)
    expect(report.entries[0].key).toBe('Software')
    expect(report.entries[0].value).toBe('Adobe Photoshop')
  })
})
