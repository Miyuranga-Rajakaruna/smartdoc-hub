import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerCode from 'pdfjs-dist/build/pdf.worker.min.mjs?raw'

let workerConfigured = false

/**
 * Configures pdfjs-dist using an in-memory Blob URL with explicit text/javascript MIME type.
 * This avoids static host MIME-type rejections on .mjs files (such as GitHub Pages)
 * and keeps execution 100% offline with zero external worker fetches.
 */
export function ensurePdfWorker(): void {
  if (workerConfigured || typeof window === 'undefined') return
  const blob = new Blob([pdfWorkerCode], { type: 'text/javascript' })
  pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob)
  workerConfigured = true
}
