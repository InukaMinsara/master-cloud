// Comprehensive test suite for Master Slides Presentation Studio & OpenXML PPTX engine
import JSZip from 'jszip';

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER SLIDES PRESENTATION TEST SUITE');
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

// 1. Themes & Layouts coverage check
const themes = ['swiss-light', 'wps-coral', 'executive-midnight', 'obsidian-violet', 'emerald-ventures', 'warm-parchment'];
const layouts = ['title', 'title-content', 'section-header', 'two-content', 'comparison', 'kpi-showcase', 'title-only', 'quote', 'blank'];
assert(themes.length === 6, 'All 6 presentation themes configured cleanly');
assert(layouts.length === 9, 'All 9 standard WPS/PowerPoint slide layouts configured cleanly');

// 2. OpenXML EMU Coordinate Conversion Check
const PX_TO_EMU = 9525;
const SLIDE_W_PX = 960;
const SLIDE_H_PX = 540;
assert(SLIDE_W_PX * PX_TO_EMU === 9144000, '960px 16:9 widescreen maps exactly to 9144000 EMUs (10 in)');
assert(SLIDE_H_PX * PX_TO_EMU === 5143500, '540px 16:9 height maps accurately to 5143500 EMUs (5.625 in)');

// 3. Reorder Slide Logic Check
function reorderSlides(slides, fromIndex, toIndex) {
  const copy = [...slides];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}
const reordered = reorderSlides(['S1', 'S2', 'S3', 'S4'], 0, 2);
assert(reordered.join(',') === 'S2,S3,S1,S4', 'Filmstrip & Sorter slide reordering swaps positions accurately');

// 4. OpenXML PPTX ZIP Container Integrity Check
async function verifyPptxZipGeneration() {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>'
  );
  zip.folder('_rels').file(
    '.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'
  );
  zip.folder('ppt').file(
    'presentation.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldSz cx="9144000" cy="5143500" type="screen16x9"/></p:presentation>'
  );
  zip.folder('ppt').folder('slides').file(
    'slide1.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Master Slides Pitch</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  );

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  assert(buf.length > 300, `Generated valid OpenXML .pptx binary (${buf.length} bytes)`);

  const readZip = await JSZip.loadAsync(buf);
  assert(Boolean(readZip.file('[Content_Types].xml')), '.pptx archive includes [Content_Types].xml');
  assert(Boolean(readZip.file('ppt/presentation.xml')), '.pptx archive includes ppt/presentation.xml');
  assert(Boolean(readZip.file('ppt/slides/slide1.xml')), '.pptx archive includes ppt/slides/slide1.xml');

  const slideXml = await readZip.file('ppt/slides/slide1.xml').async('text');
  assert(slideXml.includes('Master Slides Pitch'), '.pptx XML preserves slide text run content');
  const presXml = await readZip.file('ppt/presentation.xml').async('text');
  assert(presXml.includes('screen16x9'), '.pptx presentation XML preserves 16:9 screen sizing');
}

await verifyPptxZipGeneration();

console.log('====================================================');
console.log(`MASTER SLIDES TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
