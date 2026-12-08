// Self-contained verification suite for Master Whiteboard Engine & Templates
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER WHITEBOARD TEST SUITE');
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
  const engine = await vite.ssrLoadModule('/src/features/whiteboard/whiteboardEngine.ts');
  const templates = await vite.ssrLoadModule('/src/features/whiteboard/whiteboardTemplates.ts');

  // 1. Catalogs & Starter Templates
  assert(templates.STICKY_COLORS.length === 6, 'All 6 FigJam sticky note colors defined');
  assert(templates.PEN_PALETTE.length === 8, 'All 8 pen & chalk colors defined');
  assert(templates.BOARD_SURFACES.length === 6, 'All 6 board surfaces (dots, grid, lined, plain, chalkboard, blackboard) registered');
  assert(templates.WHITEBOARD_TEMPLATES.length === 4, 'All 4 starter board templates present');

  const brainstormTpl = templates.WHITEBOARD_TEMPLATES.find((t) => t.id === 'product-brainstorm');
  assert(brainstormTpl && brainstormTpl.buildElements().length >= 5, 'Product Brainstorm template builds rich frames & stickies');

  // 2. Smooth Quadratic Ink Path
  const singlePath = engine.buildSmoothInkPath([{ x: 10, y: 20 }]);
  assert(singlePath.startsWith('M 10.0 20.0'), 'Single point renders micro-dot SVG command');
  const curvePath = engine.buildSmoothInkPath([
    { x: 0, y: 0 },
    { x: 20, y: 15 },
    { x: 45, y: 30 },
    { x: 75, y: 25 },
  ]);
  assert(curvePath.includes(' Q ') && curvePath.includes(' L '), 'Multi-point ink generates smooth quadratic Bezier curves');

  // 3. Smart Ink-to-Shape Recognition
  const linePts = Array.from({ length: 12 }, (_, i) => ({ x: 10 + i * 15, y: 50 + i * 2 }));
  const lineHit = engine.detectInkShape(linePts);
  assert(lineHit?.kind === 'line', 'Detects nearly straight ink stroke as line');

  const circlePts = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    circlePts.push({ x: 200 + Math.cos(a) * 75, y: 200 + Math.sin(a) * 75 });
  }
  const circleHit = engine.detectInkShape(circlePts);
  assert(circleHit?.kind === 'circle', 'Detects hand-drawn closed loop with low radial variance as circle');

  const triPts = [
    { x: 200, y: 40 },
    { x: 240, y: 110 },
    { x: 280, y: 180 },
    { x: 200, y: 180 },
    { x: 120, y: 180 },
    { x: 160, y: 110 },
    { x: 200, y: 44 },
  ];
  const triHit = engine.detectInkShape(triPts);
  assert(triHit?.kind === 'triangle', 'Detects narrow-apex wide-base stroke as triangle');

  const rectPts = [
    { x: 50, y: 50 },
    { x: 150, y: 50 },
    { x: 250, y: 50 },
    { x: 250, y: 120 },
    { x: 250, y: 180 },
    { x: 150, y: 180 },
    { x: 50, y: 180 },
    { x: 50, y: 120 },
    { x: 52, y: 55 },
  ];
  const rectHit = engine.detectInkShape(rectPts);
  assert(rectHit?.kind === 'rounded', 'Detects wide-top closed rectangle stroke as rounded box');

  const openSquiggle = [
    { x: 10, y: 10 },
    { x: 40, y: 90 },
    { x: 90, y: 15 },
    { x: 140, y: 110 },
    { x: 190, y: 40 },
  ];
  assert(engine.detectInkShape(openSquiggle) === null, 'Leaves open freehand writing untouched without false snapping');

  // 4. Smart Connector Anchor Math
  const dummyEls = [
    { id: 'n1', kind: 'shape', shape: 'rect', x: 0, y: 0, width: 100, height: 60, text: 'A', fill: '#fff', stroke: '#000', strokeWidth: 2, zIndex: 1 },
    { id: 'n2', kind: 'shape', shape: 'rect', x: 300, y: 100, width: 100, height: 60, text: 'B', fill: '#fff', stroke: '#000', strokeWidth: 2, zIndex: 2 },
  ];
  const connGeom = engine.computeConnectorGeometry(
    { id: 'c1', kind: 'connector', x: 0, y: 0, width: 1, height: 1, x2: 0, y2: 0, fromId: 'n1', toId: 'n2', stroke: '#000', strokeWidth: 2, arrowEnd: true, curved: true, zIndex: 3 },
    dummyEls
  );
  assert(connGeom.x1 === 50 && connGeom.y1 === 30 && connGeom.x2 === 350 && connGeom.y2 === 130 && connGeom.path.includes(' C '), 'Connector dynamically anchors to element centers with smooth cubic Bezier');

  // 5. AI Mindmap & Kanban Generators
  const aiPlan = {
    title: 'Solar Microgrid',
    mode: 'mindmap',
    centerLabel: 'Solar Microgrid',
    groups: [
      { name: 'Panels', color: '#fef08a', cards: ['Monocrystalline 550W', 'MPPT Charge'] },
      { name: 'Storage', color: '#bbf7d0', cards: ['LiFePO4 48V', 'BMS Guard'] },
    ],
  };
  const mindmapEls = engine.buildElementsFromAiPlan(aiPlan, 100, 100, 1);
  assert(mindmapEls.some((e) => e.kind === 'shape' && e.text === 'Solar Microgrid'), 'AI Mindmap creates central topic node');
  assert(mindmapEls.filter((e) => e.kind === 'sticky').length === 4, 'AI Mindmap places all branch sticky cards');
  assert(mindmapEls.filter((e) => e.kind === 'connector').length === 6, 'AI Mindmap connects center->branches and branches->cards');

  const kanbanEls = engine.buildElementsFromAiPlan({ ...aiPlan, mode: 'kanban' }, 50, 50, 1);
  assert(kanbanEls.filter((e) => e.kind === 'frame').length === 2, 'AI Kanban creates one frame column per group');

  // 6. Sticky Color Affinity Clustering
  const messyStickies = [
    { id: 's1', kind: 'sticky', x: 500, y: 400, width: 200, height: 120, text: 'Low Vote Yellow', color: '#fef08a', votes: 1, reactions: {}, zIndex: 1 },
    { id: 's2', kind: 'sticky', x: 10, y: 900, width: 200, height: 120, text: 'Blue Card', color: '#bae6fd', votes: 2, reactions: {}, zIndex: 2 },
    { id: 's3', kind: 'sticky', x: 800, y: 10, width: 200, height: 120, text: 'Top Vote Yellow', color: '#fef08a', votes: 7, reactions: {}, zIndex: 3 },
  ];
  const clustered = engine.clusterStickyNotesByColor(messyStickies, 80, 100);
  const topYellow = clustered.find((e) => e.id === 's3');
  const lowYellow = clustered.find((e) => e.id === 's1');
  const blueCard = clustered.find((e) => e.id === 's2');
  assert(topYellow.x === lowYellow.x && topYellow.y < lowYellow.y, 'Cluster aligns same-color stickies in a column sorted by highest votes first');
  assert(blueCard.x > topYellow.x, 'Cluster shifts next color category cleanly to adjacent column');

  // 7. SVG & Markdown Exports + .mboard Round-Trip
  const boardDoc = {
    version: 1,
    id: 'wb-test-1',
    fileId: null,
    title: 'Physics & Ideas <Test>',
    surface: 'chalkboard-green',
    panX: 0,
    panY: 0,
    zoom: 1,
    elements: [
      { id: 'f1', kind: 'frame', title: 'Mechanics', x: 20, y: 20, width: 300, height: 220, fill: '#f8fafc', stroke: '#94a3b8', orderIndex: 1, zIndex: 1 },
      ...clustered,
    ],
    updatedAt: '2026-12-03T12:00:00Z',
  };

  const svg = engine.exportBoardToSvg(boardDoc);
  assert(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && svg.includes('#14422a') && svg.includes('Top Vote Yellow'), 'SVG export renders valid chalkboard SVG containing escaped notes');

  const md = engine.exportBoardToMarkdown(boardDoc);
  assert(md.includes('# Physics & Ideas <Test>') && md.includes('Top Vote Yellow *(👍 7 votes)*'), 'Markdown export ranks sticky notes by vote count for Master Docs');

  const serialized = engine.serializeMboardJson(boardDoc);
  const restored = engine.parseMboardJson(serialized);
  assert(restored !== null && restored.id === 'wb-test-1' && restored.elements.length === 4 && restored.surface === 'chalkboard-green', '.mboard JSON round-trips losslessly');
  assert(engine.parseMboardJson('{corrupt') === null, 'parseMboardJson returns null safely on malformed input');
} finally {
  await vite.close();
}

console.log('----------------------------------------------------');
console.log(` RESULTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');
if (failed > 0) process.exit(1);
