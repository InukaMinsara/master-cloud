export type PdfEditTool =
  | 'select'
  | 'edit-text'
  | 'text'
  | 'highlight'
  | 'ink'
  | 'whiteout'
  | 'redact'
  | 'rect'
  | 'circle'
  | 'sign'
  | 'stamp'
  | 'image';

export interface PdfExtractedTextSpan {
  id: string;
  pageIndex: number;
  text: string;
  x: number; // top-left in PDF points
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface PdfInkPoint {
  x: number;
  y: number;
}

export interface PdfAnnotationBase {
  id: string;
  pageIndex: number;
  x: number; // top-left PDF points
  y: number;
  width: number;
  height: number;
}

export interface PdfTextAnnotation extends PdfAnnotationBase {
  kind: 'text';
  text: string;
  color: string;
  fontSize: number;
  bold?: boolean;
}

export interface PdfReplaceTextAnnotation extends PdfAnnotationBase {
  kind: 'replace-text';
  originalText: string;
  text: string;
  color: string;
  fontSize: number;
  bgColor?: string;
}

export interface PdfHighlightAnnotation extends PdfAnnotationBase {
  kind: 'highlight';
  color: string;
  opacity?: number;
}

export interface PdfBoxAnnotation extends PdfAnnotationBase {
  kind: 'whiteout' | 'redact' | 'rect' | 'circle';
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface PdfInkAnnotation extends PdfAnnotationBase {
  kind: 'ink';
  points: PdfInkPoint[];
  stroke: string;
  strokeWidth: number;
}

export interface PdfImageAnnotation extends PdfAnnotationBase {
  kind: 'image' | 'signature';
  dataUrl: string;
  title?: string;
}

export interface PdfStampAnnotation extends PdfAnnotationBase {
  kind: 'stamp';
  label: string;
  color: string;
}

export type PdfAnnotation =
  | PdfTextAnnotation
  | PdfReplaceTextAnnotation
  | PdfHighlightAnnotation
  | PdfBoxAnnotation
  | PdfInkAnnotation
  | PdfImageAnnotation
  | PdfStampAnnotation;

export interface PdfWatermarkConfig {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number;
  angleDeg: number;
}

export interface PdfPageNumbersConfig {
  enabled: boolean;
  prefix: string;
  position: 'bottom-center' | 'bottom-right';
}

export interface PdfPageInfo {
  pageIndex: number;
  widthPt: number;
  heightPt: number;
  rotation: number;
  thumbnailDataUrl?: string;
  textSpans?: PdfExtractedTextSpan[];
}

export interface MasterPdfProjectBundle {
  version: number;
  title: string;
  pdfBase64: string;
  annotations: PdfAnnotation[];
  watermark: PdfWatermarkConfig;
  pageNumbers: PdfPageNumbersConfig;
  updatedAt: string;
}
