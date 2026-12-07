export type ToolId =
  | 'batch-studio'
  | 'merge'
  | 'split'
  | 'compress'
  | 'pdf-to-image'
  | 'image-to-pdf'
  | 'pptx-to-pdf'
  | 'doc-to-pdf'
  | 'excel-studio'
  | 'pdf-to-text'
  | 'handout-pdf'
  | 'flatten-pdf'
  | 'rotate'
  | 'organize'
  | 'page-numbers'
  | 'sign'
  | 'crop'
  | 'edit-pdf'
  | 'pdf-forms'
  | 'compare-pdf'
  | 'repair-pdf'
  | 'unlock-pdf'
  | 'lock-files'
  | 'watermark'
  | 'metadata'
  | 'redact'

export interface NormalizedRect {
  id: string
  /** Normalized X coordinate in [0, 1] relative to page/image width */
  x: number
  /** Normalized Y coordinate in [0, 1] relative to page/image height */
  y: number
  /** Normalized width in [0, 1] */
  width: number
  /** Normalized height in [0, 1] */
  height: number
}

export interface MetadataEntry {
  key: string
  value: string
  risk: 'high' | 'medium' | 'low'
  source: string
}

export interface MetadataInspectionResult {
  fileType: 'pdf' | 'jpeg' | 'png' | 'webp' | 'unknown'
  fileName: string
  fileSize: number
  entries: MetadataEntry[]
  hasXmp: boolean
  hasExif: boolean
  hasGps: boolean
  hasEmbeddedFiles: boolean
  summary: string
}

export interface WatermarkOptions {
  text: string
  opacity: number
  fontSize: number
  angle: number
  colorHex: string
  layout: 'single' | 'tiled'
}

export interface PdfCompressOptions {
  mode: 'raster' | 'lossless'
  scale: number
  jpegQuality: number
  stripMetadata: boolean
}

export interface ImageCompressOptions {
  format: 'image/jpeg' | 'image/webp' | 'image/png'
  quality: number
  maxDimension: number
}

export interface ProcessedArtifact {
  blob: Blob
  fileName: string
  originalSize: number
  outputSize: number
  details?: string
}

export type PageSizePreset = 'auto' | 'a4' | 'letter'
export type PageOrientation = 'portrait' | 'landscape'

export interface ImageToPdfOptions {
  pageSize: PageSizePreset
  orientation: PageOrientation
  marginPt: number
  stripMetadata: boolean
}

export interface PdfToImageOptions {
  format: 'image/jpeg' | 'image/png'
  scale: number
  quality: number
  pages: number[]
}

export type PageNumberPosition =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-center'
  | 'top-right'
  | 'top-left'

export type PageNumberFormat = 'number' | 'x-of-y' | 'page-x-of-y'

export interface PageNumberOptions {
  position: PageNumberPosition
  format: PageNumberFormat
  startFrom: number
  fontSize: number
  colorHex: string
  marginPt: number
  stripMetadata: boolean
}

export interface SignaturePlacement {
  pageNumber: number
  /** Normalized rect [0..1] on the page (top-left origin, matching browser canvas) */
  rect: NormalizedRect
}

export interface ToolProps {
  initialFile?: File | null
  onContinueWithTool?: (nextTool: ToolId, file: File) => void
}

export interface HandoutOptions {
  pagesPerSheet: 2 | 4 | 6
  pageSize: 'a4' | 'letter'
  orientation: PageOrientation
  drawBorders: boolean
  stripMetadata: boolean
}

export interface DocToPdfOptions {
  pageSize: 'a4' | 'letter'
  fontSize: number
  marginPt: number
  stripMetadata: boolean
}
