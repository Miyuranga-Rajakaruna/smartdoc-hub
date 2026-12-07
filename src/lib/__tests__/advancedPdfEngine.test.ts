import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import {
  applyPdfEdits,
  fillPdfFormFields,
  inspectPdfFormFields,
  repairPdf,
  unlockPdf,
} from '../advancedPdfEngine'

async function makeFormPdfFile(): Promise<File> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([400, 500])
  const form = doc.getForm()
  const nameField = form.createTextField('employeeName')
  nameField.addToPage(page, { x: 40, y: 400, width: 200, height: 28 })
  const agreeBox = form.createCheckBox('agreed')
  agreeBox.addToPage(page, { x: 40, y: 350, width: 20, height: 20 })
  const bytes = await doc.save()
  return new File([new Uint8Array(bytes)], 'hr-form.pdf', { type: 'application/pdf' })
}

describe('advancedPdfEngine', () => {
  it('applies text, rect, and draw edits to a PDF', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([400, 500])
    const file = new File([new Uint8Array(await doc.save())], 'draft.pdf', {
      type: 'application/pdf',
    })

    const artifact = await applyPdfEdits(
      file,
      [
        {
          id: '1',
          kind: 'text',
          pageNumber: 1,
          x: 0.2,
          y: 0.2,
          text: 'Approved',
          fontSize: 16,
          colorHex: '#059669',
        },
        {
          id: '2',
          kind: 'rect',
          pageNumber: 1,
          x: 0.1,
          y: 0.4,
          width: 0.5,
          height: 0.1,
          colorHex: '#fde047',
          opacity: 0.4,
        },
      ],
      true,
    )
    const outDoc = await PDFDocument.load(new Uint8Array(await artifact.blob.arrayBuffer()))
    expect(outDoc.getPageCount()).toBe(1)
  })

  it('inspects and fills interactive PDF form fields', async () => {
    const formFile = await makeFormPdfFile()
    const fields = await inspectPdfFormFields(formFile)
    expect(fields.map((f) => f.name)).toEqual(['employeeName', 'agreed'])

    const filled = await fillPdfFormFields(
      formFile,
      { employeeName: 'Samira', agreed: true },
      true,
      true,
    )
    const outDoc = await PDFDocument.load(new Uint8Array(await filled.blob.arrayBuffer()))
    expect(outDoc.getForm().getFields()).toHaveLength(0)
  })

  it('repairs and unlocks a standard PDF cleanly', async () => {
    const formFile = await makeFormPdfFile()
    const repaired = await repairPdf(formFile, true)
    const unlocked = await unlockPdf(formFile, '', true)

    const repairedDoc = await PDFDocument.load(new Uint8Array(await repaired.blob.arrayBuffer()))
    const unlockedDoc = await PDFDocument.load(new Uint8Array(await unlocked.blob.arrayBuffer()))
    expect(repairedDoc.getPageCount()).toBe(1)
    expect(unlockedDoc.getPageCount()).toBe(1)
  })
})
