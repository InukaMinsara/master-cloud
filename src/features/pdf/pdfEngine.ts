import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  MasterPdfProjectBundle,
  PdfAnnotation,
  PdfPageNumbersConfig,
  PdfWatermarkConfig,
} from './types';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = String(hex || '#0f172a').replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r || 0, g || 0, b || 0];
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 0, Number.isFinite(b) ? b : 0];
}

function pdfColor(hex: string) {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgb(r, g, b);
}

/** Sanitizes text for StandardFonts (WinAnsi encoding) so special glyphs never crash pdf-lib. */
function safeWinAnsiText(input: string): string {
  return String(input || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

/** Creates a crisp starter sample PDF (clean Contract / Study Summary) so users can test editing immediately. */
export async function createStarterSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const page1 = doc.addPage([595, 842]); // A4
  page1.drawRectangle({ x: 0, y: 745, width: 595, height: 97, color: rgb(0.11, 0.22, 0.45) });
  page1.drawText('MASTER PDF STUDIO — EDITABLE DOCUMENT', { x: 48, y: 800, size: 18, font: fontBold, color: rgb(1, 1, 1) });
  page1.drawText('Document Reference: MC-2026-PDF-PRO  |  Status: Ready to Edit, Sign & Organize', { x: 48, y: 774, size: 10, font: fontRegular, color: rgb(0.82, 0.89, 1) });

  page1.drawText('1. Direct Text Editing & Whiteout Replacement', { x: 48, y: 700, size: 14, font: fontBold, color: rgb(0.08, 0.12, 0.2) });
  page1.drawText('Pick the "Edit Text" tool below and click any line on this page to edit wording directly.', { x: 48, y: 676, size: 11, font: fontRegular, color: rgb(0.2, 0.25, 0.33) });
  page1.drawText('You can also highlight key clauses, add typed notes, draw freehand, or place stamps.', { x: 48, y: 656, size: 11, font: fontRegular, color: rgb(0.2, 0.25, 0.33) });

  page1.drawText('2. Approval & Digital Signature Box', { x: 48, y: 600, size: 14, font: fontBold, color: rgb(0.08, 0.12, 0.2) });
  page1.drawText('Client / Reviewer Name:   Nimal Perera', { x: 48, y: 572, size: 11, font: fontRegular, color: rgb(0.1, 0.15, 0.22) });
  page1.drawText('Approved Amount:         USD 2,500.00', { x: 48, y: 550, size: 11, font: fontRegular, color: rgb(0.1, 0.15, 0.22) });
  page1.drawText('Submission Date:         December 2026', { x: 48, y: 528, size: 11, font: fontRegular, color: rgb(0.1, 0.15, 0.22) });

  page1.drawRectangle({ x: 48, y: 390, width: 240, height: 90, borderColor: rgb(0.55, 0.62, 0.72), borderWidth: 1.2, color: rgb(0.97, 0.98, 1) });
  page1.drawText('Place Authorized Signature Here (Click Sign Tool)', { x: 58, y: 400, size: 9, font: fontRegular, color: rgb(0.4, 0.45, 0.55) });

  page1.drawRectangle({ x: 315, y: 390, width: 230, height: 90, borderColor: rgb(0.55, 0.62, 0.72), borderWidth: 1.2, color: rgb(0.97, 0.98, 1) });
  page1.drawText('Official Stamp Area (APPROVED / CONFIRMED)', { x: 325, y: 400, size: 9, font: fontRegular, color: rgb(0.4, 0.45, 0.55) });

  const page2 = doc.addPage([595, 842]);
  page2.drawText('Page 2 — Appendix & Multi-Page Organization', { x: 48, y: 780, size: 16, font: fontBold, color: rgb(0.08, 0.12, 0.2) });
  page2.drawText('Use the Left Thumbnails rail to Rotate 90 deg, Reorder pages, Duplicate, Delete, or Split.', { x: 48, y: 748, size: 11, font: fontRegular, color: rgb(0.25, 0.3, 0.4) });
  page2.drawText('Click Merge PDF in the top bar to append another PDF directly into this document.', { x: 48, y: 726, size: 11, font: fontRegular, color: rgb(0.25, 0.3, 0.4) });

  return doc.save();
}

/** Creates a clean blank A4 PDF page document. */
export async function createBlankPdfBytes(title = 'New PDF Document'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.addPage([595, 842]);
  return doc.save();
}

/** Appends a fresh blank A4 page after a given index (or at end). */
export async function insertBlankPageInPdf(pdfBytes: Uint8Array, afterIndex?: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const idx = afterIndex !== undefined ? Math.min(doc.getPageCount(), Math.max(0, afterIndex + 1)) : doc.getPageCount();
  doc.insertPage(idx, [595, 842]);
  return doc.save();
}

/** Rotates a single page cleanly by deltaDeg (+90 or -90) and returns new PDF bytes. */
export async function rotatePageInPdf(pdfBytes: Uint8Array, pageIndex: number, deltaDeg: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const page = doc.getPage(pageIndex);
  if (page) {
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + deltaDeg + 360) % 360));
  }
  return doc.save();
}

/** Deletes a page (guards against deleting the sole remaining page). */
export async function deletePageInPdf(pdfBytes: Uint8Array, pageIndex: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  if (doc.getPageCount() <= 1) return pdfBytes;
  if (pageIndex >= 0 && pageIndex < doc.getPageCount()) {
    doc.removePage(pageIndex);
  }
  return doc.save();
}

/** Duplicates an existing page right after its original slot. */
export async function duplicatePageInPdf(pdfBytes: Uint8Array, pageIndex: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  if (pageIndex >= 0 && pageIndex < doc.getPageCount()) {
    const [copied] = await doc.copyPages(doc, [pageIndex]);
    doc.insertPage(pageIndex + 1, copied);
  }
  return doc.save();
}

/** Reorders page indices cleanly into a new PDF (e.g. swap or move up/down). */
export async function reorderPagesInPdf(pdfBytes: Uint8Array, newOrderIndices: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(pdfBytes);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, newOrderIndices);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

/** Merges multiple PDF Uint8Arrays sequentially into one unified PDF binary. */
export async function mergeMultiplePdfBytes(pdfList: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const bytes of pdfList) {
    const src = await PDFDocument.load(bytes);
    const indices = src.getPageIndices();
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

/** Splits/extracts selected 0-based page indices into a standalone new PDF. */
export async function extractPagesToPdfBytes(pdfBytes: Uint8Array, pageIndices: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(pdfBytes);
  const count = src.getPageCount();
  const valid = pageIndices.filter((i) => i >= 0 && i < count);
  if (valid.length === 0) throw new Error('No valid pages selected to extract');
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, valid);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

/** Parses 1-based range strings like "1, 3-5" into sorted 0-based page indices. */
export function parsePageRangeExpression(expr: string, maxPages: number): number[] {
  const set = new Set<number>();
  String(expr || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((token) => {
      const m = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        const start = Math.max(1, parseInt(m[1], 10));
        const end = Math.min(maxPages, parseInt(m[2], 10));
        for (let p = start; p <= end; p++) set.add(p - 1);
      } else {
        const single = parseInt(token, 10);
        if (single >= 1 && single <= maxPages) set.add(single - 1);
      }
    });
  return Array.from(set).sort((a, b) => a - b);
}

/** Permanently bakes all user edits (text, replace-text, whiteout, redact, highlight, ink, shapes, stamps, signatures, images, watermark & page numbers) into genuine .pdf bytes! */
export async function bakeEditsIntoPdfBytes(
  basePdfBytes: Uint8Array,
  annotations: PdfAnnotation[],
  watermark?: PdfWatermarkConfig,
  pageNumbers?: PdfPageNumbersConfig
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(basePdfBytes);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const totalPages = pages.length;

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    const page = pages[pIdx];
    const { width: pW, height: pH } = page.getSize();
    const pageAnns = annotations.filter((a) => a.pageIndex === pIdx);

    for (const ann of pageAnns) {
      if (ann.kind === 'replace-text') {
        // Whiteout original box cleanly then draw replacement text
        page.drawRectangle({
          x: ann.x - 1,
          y: pH - ann.y - ann.height - 1,
          width: ann.width + 4,
          height: ann.height + 3,
          color: pdfColor(ann.bgColor || '#ffffff'),
        });
        page.drawText(safeWinAnsiText(ann.text), {
          x: ann.x,
          y: pH - ann.y - ann.fontSize * 0.88,
          size: Math.max(6, ann.fontSize),
          font: fontRegular,
          color: pdfColor(ann.color || '#0f172a'),
        });
      } else if (ann.kind === 'text') {
        const lines = String(ann.text || '').split('\n');
        lines.forEach((line, lIdx) => {
          page.drawText(safeWinAnsiText(line), {
            x: ann.x,
            y: pH - ann.y - ann.fontSize * (0.9 + lIdx * 1.25),
            size: Math.max(6, ann.fontSize),
            font: ann.bold ? fontBold : fontRegular,
            color: pdfColor(ann.color || '#0f172a'),
          });
        });
      } else if (ann.kind === 'highlight') {
        page.drawRectangle({
          x: ann.x,
          y: pH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          color: pdfColor(ann.color || '#fde047'),
          opacity: ann.opacity ?? 0.36,
        });
      } else if (ann.kind === 'whiteout' || ann.kind === 'redact' || ann.kind === 'rect') {
        const isTransparent = ann.fill === 'transparent';
        page.drawRectangle({
          x: ann.x,
          y: pH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          ...(isTransparent ? {} : { color: pdfColor(ann.fill) }),
          ...(ann.strokeWidth > 0 && ann.stroke !== 'transparent'
            ? { borderColor: pdfColor(ann.stroke), borderWidth: ann.strokeWidth }
            : {}),
        });
      } else if (ann.kind === 'circle') {
        const isTransparent = ann.fill === 'transparent';
        page.drawEllipse({
          x: ann.x + ann.width / 2,
          y: pH - ann.y - ann.height / 2,
          xScale: ann.width / 2,
          yScale: ann.height / 2,
          ...(isTransparent ? {} : { color: pdfColor(ann.fill) }),
          ...(ann.strokeWidth > 0 ? { borderColor: pdfColor(ann.stroke), borderWidth: ann.strokeWidth } : {}),
        });
      } else if (ann.kind === 'ink' && ann.points.length >= 2) {
        const col = pdfColor(ann.stroke || '#ef4444');
        for (let i = 1; i < ann.points.length; i++) {
          const a = ann.points[i - 1];
          const b = ann.points[i];
          page.drawLine({
            start: { x: a.x, y: pH - a.y },
            end: { x: b.x, y: pH - b.y },
            thickness: Math.max(1, ann.strokeWidth),
            color: col,
          });
        }
      } else if (ann.kind === 'stamp') {
        const col = pdfColor(ann.color || '#dc2626');
        page.drawRectangle({
          x: ann.x,
          y: pH - ann.y - ann.height,
          width: ann.width,
          height: ann.height,
          borderColor: col,
          borderWidth: 2,
          color: rgb(1, 1, 1),
          opacity: 0.85,
        });
        page.drawText(safeWinAnsiText(ann.label), {
          x: ann.x + 10,
          y: pH - ann.y - ann.height / 2 - 5,
          size: 13,
          font: fontBold,
          color: col,
        });
      } else if ((ann.kind === 'image' || ann.kind === 'signature') && ann.dataUrl) {
        try {
          const isPng = ann.dataUrl.includes('image/png');
          const b64 = ann.dataUrl.split(',')[1] || '';
          const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const embedded = isPng ? await doc.embedPng(bin) : await doc.embedJpg(bin);
          page.drawImage(embedded, {
            x: ann.x,
            y: pH - ann.y - ann.height,
            width: ann.width,
            height: ann.height,
          });
        } catch {
          // Ignore malformed image data URL
        }
      }
    }

    // Optional Diagonal Watermark
    if (watermark?.enabled && watermark.text.trim()) {
      page.drawText(safeWinAnsiText(watermark.text.trim()), {
        x: pW * 0.16,
        y: pH * 0.42,
        size: 46,
        font: fontBold,
        color: pdfColor(watermark.color || '#64748b'),
        opacity: Math.max(0.05, Math.min(0.8, watermark.opacity || 0.22)),
        rotate: degrees(watermark.angleDeg ?? 35),
      });
    }

    // Optional Page Numbers
    if (pageNumbers?.enabled) {
      const label = safeWinAnsiText(`${pageNumbers.prefix || 'Page '}${pIdx + 1} of ${totalPages}`);
      const txX = pageNumbers.position === 'bottom-right' ? Math.max(24, pW - 105) : pW / 2 - 28;
      page.drawText(label, {
        x: txX,
        y: 18,
        size: 9,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.48),
      });
    }
  }

  return doc.save();
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function serializeMpdfJson(bundle: MasterPdfProjectBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseMpdfJson(raw: string): MasterPdfProjectBundle | null {
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p.pdfBase64 !== 'string') return null;
    return {
      version: Number(p.version || 1),
      title: String(p.title || 'Untitled PDF'),
      pdfBase64: p.pdfBase64,
      annotations: Array.isArray(p.annotations) ? p.annotations : [],
      watermark: p.watermark || { enabled: false, text: 'CONFIDENTIAL', color: '#dc2626', opacity: 0.2, angleDeg: 35 },
      pageNumbers: p.pageNumbers || { enabled: false, prefix: 'Page ', position: 'bottom-center' },
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
