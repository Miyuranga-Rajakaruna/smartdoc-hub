import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { runBatchJob, textToDocxBlob } from '../batchEngine'

describe('batchEngine', () => {
  it('builds a valid .docx archive from extracted page text', async () => {
    const blob = await textToDocxBlob([
      { pageNumber: 1, text: 'Hello Office & Students <2026>' },
    ])
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    expect(zip.file('[Content_Types].xml')).not.toBeNull()
    expect(zip.file('word/document.xml')).not.toBeNull()
    const docXml = await zip.file('word/document.xml')!.async('string')
    expect(docXml).toContain('Hello Office &amp; Students &lt;2026&gt;')
  })

  it('converts multiple text/markdown files into separate PDFs inside one ZIP', async () => {
    const f1 = new File(['# Report 1\nBody A'], 'report.md', { type: 'text/markdown' })
    const f2 = new File(['# Report 2\nBody B'], 'report.txt', { type: 'text/plain' })

    const artifact = await runBatchJob([f1, f2], 'files-to-pdf-zip')
    const zip = await JSZip.loadAsync(await artifact.blob.arrayBuffer())
    const names = Object.keys(zip.files)
    expect(names).toContain('report.pdf')
    expect(names).toContain('report (2).pdf')
  })

  it('converts and combines multiple text/markdown files into a single PDF', async () => {
    const f1 = new File(['Doc 1'], 'one.txt', { type: 'text/plain' })
    const f2 = new File(['Doc 2'], 'two.md', { type: 'text/markdown' })

    const artifact = await runBatchJob([f1, f2], 'files-to-single-pdf')
    const merged = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(merged.getPageCount()).toBe(2)
  })
})
