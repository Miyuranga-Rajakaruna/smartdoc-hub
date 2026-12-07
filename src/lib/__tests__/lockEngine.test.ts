import { PDFDocument } from 'pdf-lib'
import * as pdfjsLib from 'pdfjs-dist'
import { describe, expect, it } from 'vitest'
import { lockAnyFileToSelfUnlockHtml, lockPdfWithPassword } from '../lockEngine'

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

describe('lockEngine', () => {
  it('encrypts a PDF with a password and verifies rejection/acceptance with pdfjs-dist', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([300, 400])
    page.drawText('Secret Salary Report')
    const raw = await doc.save()
    const file = new File([new Uint8Array(raw)], 'salary.pdf', { type: 'application/pdf' })

    const locked = await lockPdfWithPassword(file, 'office2026', 'owner2026', true)
    const lockedBytes = new Uint8Array(await locked.blob.arrayBuffer())

    // Opening without a password must fail with PasswordException
    await expect(pdfjsLib.getDocument({ data: lockedBytes.slice() }).promise).rejects.toThrow()

    // Opening with the right password must succeed
    const task = pdfjsLib.getDocument({
      data: lockedBytes.slice(),
      password: 'office2026',
    })
    const opened = await task.promise
    expect(opened.numPages).toBe(1)
    await task.destroy()
  }, 15000)

  it('encrypts any file (e.g. Word/Excel) into an AES-256-GCM self-unlocking HTML vault', async () => {
    const file = new File(['Secret spreadsheet rows'], 'budget.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const locked = await lockAnyFileToSelfUnlockHtml(file, 'pass1234')
    const html = await locked.blob.text()
    expect(locked.fileName).toBe('budget-locked.html')
    expect(html).toContain('AES-256-GCM')
    expect(html).toContain('budget.xlsx')
  })
})
