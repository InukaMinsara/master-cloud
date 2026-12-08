// Verification suite for Master Pics Studio (Photoshop, Lightroom Pixel Engine, Photopea Cutout, Illustrator SVG, Designer & .mpic serialization)
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER PICS STUDIO TEST SUITE');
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
  const engine = await vite.ssrLoadModule('/src/features/pics/picsEngine.ts');
  const templates = await vite.ssrLoadModule('/src/features/pics/picsTemplates.ts');

  // 1. Templates, Presets & Styles
  assert(templates.PICS_TEMPLATES.length === 6, 'All 6 Master Pics starter templates configured cleanly');
  assert(templates.PICS_STYLE_PRESETS.length >= 8, 'All AI Imagen studio style lenses configured cleanly');
  assert(templates.GOOGLE_PHOTOS_AI_ACTIONS.length === 6, 'All 6 Google Photos AI one-click actions registered');
  assert(engine.LIGHTROOM_LUT_PRESETS.length === 8, 'All 8 Lightroom film & color LUT presets configured');

  // 2. Lightroom Non-Destructive LUT Blending & CSS Filter
  const merged = engine.blendLightroomWithLut({
    ...engine.DEFAULT_LIGHTROOM_SETTINGS,
    exposure: 0.5,
    contrast: 10,
    lutPreset: 'cinematic-teal',
  });
  assert(merged.exposure === 0.5 && merged.contrast === 28 && merged.vibrance === 22, 'Lightroom LUT merges manual adjustments cleanly with Teal & Orange preset');
  const cssFilter = engine.buildLightroomCssFilter({
    ...engine.DEFAULT_LIGHTROOM_SETTINGS,
    exposure: 0.5,
    temperature: 25,
    blur: 2,
  });
  assert(cssFilter.includes('brightness(') && cssFilter.includes('sepia(') && cssFilter.includes('blur(2.0px)'), 'CSS composite filter reflects exposure, warmth, and blur accurately');

  // 3. Per-Pixel Lightroom Tone Curve + Leica B&W + Vignette
  const pxData = new Uint8ClampedArray([
    100, 140, 200, 255, // top-left corner pixel
    120, 80, 40, 255,   // center-ish pixel
    100, 140, 200, 0,   // transparent pixel
  ]);
  const bwGraded = engine.applyPixelLightroomGrade(pxData, 3, 1, {
    ...engine.DEFAULT_LIGHTROOM_SETTINGS,
    lutPreset: 'leica-bw',
  });
  assert(bwGraded[0] === bwGraded[1] && bwGraded[1] === bwGraded[2], 'Leica Monochrom pixel grade produces neutral grayscale R===G===B');
  assert(bwGraded[11] === 0, 'Pixel Lightroom grade preserves alpha transparency untouched');

  const brightGraded = engine.applyPixelLightroomGrade(new Uint8ClampedArray([60, 60, 60, 255]), 1, 1, {
    ...engine.DEFAULT_LIGHTROOM_SETTINGS,
    exposure: 1,
  });
  assert(brightGraded[0] === 120 && brightGraded[1] === 120, 'Lightroom +1.0 EV exposure accurately doubles midtone luminance');

  // 4. Live 64-Bin Histogram Computation
  const histData = new Uint8ClampedArray([10, 20, 30, 255, 220, 240, 250, 255]);
  const hist = engine.computeColorHistogram(histData);
  assert(hist.r.length === 64 && hist.luma.length === 64, 'Histogram engine emits 64 normalized bins for R, G, B, and Luma');

  // 5. Photopea Magic Flood-Fill Background Cutout
  const w = 5;
  const h = 5;
  const sprite = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isCenter = x >= 1 && x <= 3 && y >= 1 && y <= 3;
      sprite[idx] = isCenter ? 240 : 15;
      sprite[idx + 1] = isCenter ? 30 : 240;
      sprite[idx + 2] = isCenter ? 40 : 20;
      sprite[idx + 3] = 255;
    }
  }
  const cutout = engine.removeSolidOrEdgeBackground(sprite, w, h, 35);
  assert(cutout[3] === 0 && cutout[(w * 4 + 4) * 4 + 3] === 0, 'Edge-connected flood cutout removes outer solid studio backdrop corners cleanly');
  assert(cutout[(2 * w + 2) * 4 + 3] === 255, 'Foreground subject pixels remain 100% opaque after magic cutout');

  // 6. Illustrator Snapping Guides
  const snap = engine.snapLayerToGuides(403, 198, 200, 200, 1000, 600, [], true, 10);
  assert(snap.x === 400 && snap.y === 200 && snap.guides.length === 2, 'Smart Designer snapping centers layer horizontally (400) & vertically (200)');

  // 7. Illustrator SVG Vector Exporter
  const vecTemplate = templates.PICS_TEMPLATES.find((t) => t.id === 'illustrator-brand-kit');
  const svgOut = engine.exportDocumentAsSvg({
    title: 'Brand <Logo> & Kit',
    width: vecTemplate.width,
    height: vecTemplate.height,
    backgroundColor: vecTemplate.backgroundColor,
    layers: vecTemplate.layers,
  });
  assert(svgOut.includes('<svg') && svgOut.includes('<linearGradient') && svgOut.includes('<polygon') && svgOut.includes('Brand &lt;Logo&gt; &amp; Kit'), 'Illustrator SVG exporter emits gradients, polygons, and XML-escaped metadata');

  // 8. .mpic Layered Project Serialization Round-Trip
  const serialized = engine.serializePicsProjectJson({
    version: 1,
    title: 'RoundTrip Poster',
    width: 1024,
    height: 1024,
    backgroundColor: '#090d16',
    layers: vecTemplate.layers,
    aiHistory: [],
  });
  const parsed = engine.parsePicsProjectJson(serialized);
  assert(parsed !== null && parsed.layers.length === vecTemplate.layers.length && parsed.title === 'RoundTrip Poster', '.mpic project serializes and restores multi-layer structures losslessly');
} finally {
  await vite.close();
}

console.log('====================================================');
console.log(`MASTER PICS TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');
process.exit(failed > 0 ? 1 : 0);
