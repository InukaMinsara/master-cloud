// Comprehensive verification suite for Master Vids CapCut NLE Timeline Engine, Split, Trim, Snap & Color LUTs
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER VIDS (CAPCUT) NLE TEST SUITE');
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
  const engine = await vite.ssrLoadModule('/src/features/vids/vidsEngine.ts');
  const templates = await vite.ssrLoadModule('/src/features/vids/vidsTemplates.ts');

  // 1. Resolution & Timecode Mapping
  const r16 = engine.getResolutionForAspectRatio('16:9');
  const r9 = engine.getResolutionForAspectRatio('9:16');
  const r1 = engine.getResolutionForAspectRatio('1:1');
  assert(r16.width === 1280 && r16.height === 720, '16:9 maps cleanly to 1280x720 HD');
  assert(r9.width === 720 && r9.height === 1280, '9:16 TikTok/Shorts maps cleanly to 720x1280 vertical');
  assert(r1.width === 960 && r1.height === 960, '1:1 Square maps accurately to 960x960');
  assert(engine.formatTimecode(65.5, 30) === '01:05:15', 'SMPTE frame timecode formats 65.5s at 30fps as 01:05:15');

  // 2. Templates & Multi-Track Layout
  assert(templates.VIDS_TEMPLATES.length === 3, 'All 3 CapCut starter project templates defined');
  const promo = templates.VIDS_TEMPLATES[0].buildProject('Launch Test');
  assert(promo.tracks.length === 4, 'Promo template initializes 4 tracks (text, overlay, video, audio)');
  assert(promo.clips.some((c) => c.type === 'video') && promo.clips.some((c) => c.type === 'text') && promo.clips.some((c) => c.type === 'audio'), 'Promo timeline contains layered video, kinetic captions, and waveform audio');
  assert(engine.getProjectTotalDuration(promo.clips) === 12, 'Promo reel total timeline duration computes accurately (12s)');

  // 3. Layer Compositing Ordering
  const activeAt05 = engine.getActiveVisualClipsAtTime(promo.clips, promo.tracks, 0.5);
  assert(
    activeAt05.length === 2 && activeAt05[0].type === 'video' && activeAt05[1].type === 'text',
    'Compositor orders base video track beneath text overlay track cleanly'
  );

  // 4. Precision Split Clip (Ctrl+B) + Source Offset Math
  const sampleClip = promo.clips[1]; // Scene 2: startSec=4, duration=4, speed=1.25, offset=0
  const splitPair = engine.splitClipAtTime(sampleClip, 5.6);
  assert(Boolean(splitPair), 'Splits 4s clip cleanly at playhead t=5.6s');
  const [left, right] = splitPair;
  assert(
    left.durationSec === 1.6 && right.startSec === 5.6 && right.durationSec === 2.4 && right.sourceOffsetSec === 2,
    'Split computes exact speed-scaled sourceOffsetSec (1.6s * 1.25x = 2.0s offset)'
  );

  // 5. Edge Trim Clamp
  const trimmed = engine.trimClipEdges(sampleClip, 4, 20, 0);
  assert(trimmed.durationSec <= 4.8, 'Right trim clamps cleanly against max speed-adjusted source duration (6 / 1.25 = 4.8s)');

  // 6. Magnetic Snapping & CSS Color Filters
  const snapped = engine.autoSnapTime(4.11, [promo.clips[0]], 1.0, true, 0.2);
  assert(snapped === 4, 'Magnetic snap pulls dragged clip start from 4.11s cleanly to adjacent clip boundary 4.00s');

  const filterStr = engine.buildCssFilterString({
    brightness: 10,
    contrast: 20,
    saturation: 0,
    filterPreset: 'cyber',
  });
  assert(filterStr.includes('brightness(1.10)') && filterStr.includes('contrast(1.20)') && filterStr.includes('hue-rotate(14deg)'), 'CSS color grading merges user sliders with Cyber Neon LUT cleanly');

  // 7. Deterministic Waveform Generator
  const wf1 = engine.generateWaveformBars('beat-track', 24);
  const wf2 = engine.generateWaveformBars('beat-track', 24);
  assert(wf1.length === 24 && wf1.join(',') === wf2.join(','), 'Audio waveform bar generator outputs 24 deterministic normalized peaks');
} finally {
  await vite.close();
}

console.log('====================================================');
console.log(`MASTER VIDS TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
