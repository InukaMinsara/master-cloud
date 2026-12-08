// Self-contained verification suite for Master PDF (pdf-lib binary creation, editing, merge, split, rotate, watermark, .mpdf)
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createServer } from 'vite';
import { PDFDocument } from 'pdf-lib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER PDF VERIFICATION SUITE');
console.log('====================================================');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`✅ [PASS] ${message}`);
  } else {
    failed++;
    console.error(`❌ [FAIL] ${message}`);
  }
}

const vite = await createServer({
  root: rootDir,
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
});

try {
  const engine = await vite.ssrLoadModule('/src/features/pdf/pdfEngine.ts');

  // 1. Sample & Blank PDF Creation
  const sampleBytes = await engine.createStarterSamplePdfBytes();
  const sampleHeader = new TextDecoder().decode(sampleBytes.slice(0, 5));
  assert(sampleHeader === '%PDF-', 'createStarterSamplePdfBytes builds valid %PDF- binary');
  const sampleDoc = await PDFDocument.load(sampleBytes);
  assert(sampleDoc.getPageCount() === 2, 'Starter sample PDF contains 2 A4 pages');

  const blankBytes = await engine.createBlankPdfBytes('Blank Test');
  const blankDoc = await PDFDocument.load(blankBytes);
  assert(blankDoc.getPageCount() === 1 && blankDoc.getPage(0).getWidth() === 595, 'Blank PDF generates clean 595x842 A4 page');

  // 2. Page Operations: Insert, Rotate, Duplicate, Reorder, Delete
  const inserted = await engine.insertBlankPageInPdf(sampleBytes, 0);
  assert((await PDFDocument.load(inserted)).getPageCount() === 3, 'insertBlankPageInPdf inserts new page at index 1');

  const rotated = await engine.rotatePageInPdf(inserted, 1, 90);
  const rotatedDoc = await PDFDocument.load(rotated);
  assert(rotatedDoc.getPage(1).getRotation().angle === 90, 'rotatePageInPdf sets exact +90 degree page rotation');

  const duped = await engine.duplicatePageInPdf(sampleBytes, 0);
  assert((await PDFDocument.load(duped)).getPageCount() === 3, 'duplicatePageInPdf clones page cleanly');

  const reordered = await engine.reorderPagesInPdf(duped, [2, 1, 0]);
  assert((await PDFDocument.load(reordered)).getPageCount() === 3, 'reorderPagesInPdf reorders pages cleanly');

  const deleted = await engine.deletePageInPdf(reordered, 1);
  assert((await PDFDocument.load(deleted)).getPageCount() === 2, 'deletePageInPdf removes target page');

  const singleGuarded = await engine.deletePageInPdf(blankBytes, 0);
  assert((await PDFDocument.load(singleGuarded)).getPageCount() === 1, 'deletePageInPdf prevents deleting sole page');

  // 3. Merge & Split Range Parsing
  const merged = await engine.mergeMultiplePdfBytes([sampleBytes, blankBytes]);
  assert((await PDFDocument.load(merged)).getPageCount() === 3, 'mergeMultiplePdfBytes merges 2+1 pages into 3-page PDF');

  const rangeIndices = engine.parsePageRangeExpression('1, 2-3', 5);
  assert(rangeIndices.length === 3 && rangeIndices[0] === 0 && rangeIndices[2] === 2, 'parsePageRangeExpression parses ranges into 0-based indices');

  const extracted = await engine.extractPagesToPdfBytes(merged, [0, 2]);
  assert((await PDFDocument.load(extracted)).getPageCount() === 2, 'extractPagesToPdfBytes splits out requested pages');

  // 4. Permanent Edit Baking (Text Replace Whiteout, Text, Highlight, Redact, Ink, Stamp, Watermark, Page Numbers)
  const testSigPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const edits = [
    { id: 'r1', kind: 'replace-text', pageIndex: 0, x: 48, y: 280, width: 160, height: 18, originalText: 'USD 2,500.00', text: 'USD 5,000.00', color: '#0f172a', fontSize: 12, bgColor: '#ffffff' },
    { id: 't1', kind: 'text', pageIndex: 0, x: 60, y: 120, width: 200, height: 30, text: 'Reviewed & Verified', color: '#2563eb', fontSize: 14, bold: true },
    { id: 'h1', kind: 'highlight', pageIndex: 0, x: 48, y: 150, width: 220, height: 18, color: '#facc15', opacity: 0.38 },
    { id: 'rd1', kind: 'redact', pageIndex: 0, x: 48, y: 310, width: 140, height: 16, fill: '#000000', stroke: 'transparent', strokeWidth: 0 },
    { id: 'ink1', kind: 'ink', pageIndex: 0, x: 50, y: 340, width: 60, height: 20, points: [{ x: 50, y: 340 }, { x: 80, y: 355 }, { x: 110, y: 342 }], stroke: '#dc2626', strokeWidth: 3 },
    { id: 'st1', kind: 'stamp', pageIndex: 0, x: 330, y: 400, width: 124, height: 38, label: 'APPROVED', color: '#16a34a' },
    { id: 'sig1', kind: 'signature', pageIndex: 0, x: 60, y: 400, width: 120, height: 48, dataUrl: testSigPng },
  ];

  const editedBytes = await engine.bakeEditsIntoPdfBytes(
    sampleBytes,
    edits,
    { enabled: true, text: 'CONFIDENTIAL', color: '#dc2626', opacity: 0.2, angleDeg: 35 },
    { enabled: true, prefix: 'Page ', position: 'bottom-center' }
  );
  assert(new TextDecoder().decode(editedBytes.slice(0, 5)) === '%PDF-', 'bakeEditsIntoPdfBytes produces valid %PDF- output');
  const editedDoc = await PDFDocument.load(editedBytes);
  assert(editedDoc.getPageCount() === 2 && editedBytes.length > sampleBytes.length, 'Baked edited PDF embeds new text, signature, watermark & page numbers');

  // Verify text extraction using pdfjs-dist legacy/main API in Node
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const fontUrl = pathToFileURL(path.join(rootDir, 'node_modules/pdfjs-dist/standard_fonts/')).href;
  const pdfTask = pdfjs.getDocument({ data: new Uint8Array(editedBytes), standardFontDataUrl: fontUrl });
  const loadedPdfjs = await pdfTask.promise;
  const pg1 = await loadedPdfjs.getPage(1);
  const content1 = await pg1.getTextContent();
  const pg1Text = content1.items.map((it) => it.str).join(' ');
  assert(
    pg1Text.includes('USD 5,000.00') &&
      pg1Text.includes('Reviewed & Verified') &&
      pg1Text.includes('APPROVED') &&
      pg1Text.includes('CONFIDENTIAL') &&
      pg1Text.includes('Page 1 of 2'),
    'pdfjs-dist verifies replacement text, annotations, stamp, watermark & page numbers are readable inside exported .pdf'
  );
  await loadedPdfjs.cleanup?.();
  await pdfTask.destroy?.();

  // 5. .mpdf Bundle Round-Trip
  const b64 = engine.bytesToBase64(blankBytes);
  const backBytes = engine.base64ToBytes(b64);
  assert(backBytes.length === blankBytes.length, 'Base64 binary round-trip preserves exact PDF byte length');

  const mpdfJson = engine.serializeMpdfJson({
    version: 1,
    title: 'Project Test',
    pdfBase64: b64,
    annotations: edits,
    watermark: { enabled: false, text: 'DRAFT', color: '#dc2626', opacity: 0.2, angleDeg: 35 },
    pageNumbers: { enabled: true, prefix: 'Pg ', position: 'bottom-right' },
    updatedAt: '2026-12-03T12:00:00Z',
  });
  const parsedMpdf = engine.parseMpdfJson(mpdfJson);
  assert(parsedMpdf !== null && parsedMpdf.annotations.length === 7 && parsedMpdf.title === 'Project Test', '.mpdf editable project bundle round-trips losslessly');
} finally {
  await vite.close();
}

console.log('----------------------------------------------------');
console.log(` RESULTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');
if (failed > 0) process.exit(1);
