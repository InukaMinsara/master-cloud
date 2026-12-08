import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PdfExtractedTextSpan, PdfPageInfo } from './types';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

/** Loads PDF bytes using pdfjs-dist and extracts all pages metadata, thumbnails, and editable text spans. */
export async function analyzeAndRenderPdfPages(
  pdfBytes: Uint8Array,
  thumbScale = 0.28
): Promise<{ pages: PdfPageInfo[]; fullText: string; pageTexts: string[] }> {
  const copy = new Uint8Array(pdfBytes);
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    standardFontDataUrl: '/node_modules/pdfjs-dist/standard_fonts/',
  });
  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  const pages: PdfPageInfo[] = [];
  const pageTexts: string[] = [];

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const viewport1x = page.getViewport({ scale: 1 });
    const thumbVp = page.getViewport({ scale: thumbScale });

    // Render crisp sidebar thumbnail
    let thumbnailDataUrl = '';
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(40, Math.round(thumbVp.width));
      canvas.height = Math.max(40, Math.round(thumbVp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvas, canvasContext: ctx, viewport: thumbVp }).promise;
        thumbnailDataUrl = canvas.toDataURL('image/png');
      }
    } catch {
      // Ignore thumbnail failure in headless context
    }

    // Extract text items in top-left PDF coordinates (1x scale) for clickable text editing & search
    const textContent = await page.getTextContent();
    const spans: PdfExtractedTextSpan[] = [];
    const lineWords: string[] = [];

    textContent.items.forEach((item: any, idx: number) => {
      const str = String(item.str || '');
      if (!str.trim()) return;
      lineWords.push(str);

      // Transform text matrix via viewport1x.transform
      const tx = pdfjsLib.Util.transform(viewport1x.transform, item.transform);
      const fontSize = Math.max(7, Math.hypot(tx[2], tx[3]) || item.height || 12);
      const w = Math.max(10, item.width || str.length * fontSize * 0.52);
      const h = Math.max(fontSize * 1.18, item.height || 12);

      spans.push({
        id: `span-p${p - 1}-${idx}`,
        pageIndex: p - 1,
        text: str,
        x: tx[4],
        y: tx[5] - fontSize * 0.9,
        width: w,
        height: h,
        fontSize,
      });
    });

    pageTexts.push(lineWords.join(' '));
    pages.push({
      pageIndex: p - 1,
      widthPt: viewport1x.width,
      heightPt: viewport1x.height,
      rotation: page.rotate || 0,
      thumbnailDataUrl,
      textSpans: spans,
    });
  }

  await pdfDoc.cleanup?.();
  await loadingTask.destroy?.();
  return {
    pages,
    fullText: pageTexts.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n'),
    pageTexts,
  };
}

/** Renders a single high-resolution PDF page onto an HTML5 Canvas element cleanly. */
export async function renderPdfPageToCanvas(
  pdfBytes: Uint8Array,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  scale: number
): Promise<void> {
  const copy = new Uint8Array(pdfBytes);
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    standardFontDataUrl: '/node_modules/pdfjs-dist/standard_fonts/',
  });
  const pdfDoc = await loadingTask.promise;
  if (pageIndex < 0 || pageIndex >= pdfDoc.numPages) {
    await pdfDoc.cleanup?.();
  await loadingTask.destroy?.();
    return;
  }
  const page = await pdfDoc.getPage(pageIndex + 1);
  const vp = page.getViewport({ scale });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(vp.width * dpr);
  canvas.height = Math.round(vp.height * dpr);
  canvas.style.width = `${Math.round(vp.width)}px`;
  canvas.style.height = `${Math.round(vp.height)}px`;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
  }
  await pdfDoc.cleanup?.();
  await loadingTask.destroy?.();
}
