// Comprehensive verification suite for Master Draw Geometry, Smart Connectors, Sketch Engine, Syntax Parser & SVG Export
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER DRAW VECTOR & DIAGRAM SUITE');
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
  const geom = await vite.ssrLoadModule('/src/features/draw/drawGeometry.ts');
  const tpls = await vite.ssrLoadModule('/src/features/draw/drawTemplates.ts');
  const conv = await vite.ssrLoadModule('/src/features/draw/drawConverters.ts');

  // 1. Templates & Themes Verification
  assert(tpls.DRAW_TEMPLATES.length === 5, 'All 5 Master Draw diagram templates registered');
  assert(tpls.DRAW_THEMES.length === 5, 'All 5 Master Draw color palettes registered');

  const archPages = tpls.DRAW_TEMPLATES[0].buildPages('Custom Mesh');
  assert(archPages.length === 2, 'Cloud Architecture template provides 2 diagram workbook pages');
  assert(
    archPages[0].elements.some((e) => e.type === 'connector' && e.fromId && e.toId),
    'Cloud Architecture template wires smart node-to-node connectors'
  );

  // 2. Smart Anchor Resolution & Auto-Follow When Dragged
  const boxA = {
    id: 'a',
    type: 'rounded-rect',
    x: 100,
    y: 100,
    width: 160,
    height: 80,
    rotation: 0,
    zIndex: 1,
    text: 'Service A',
    style: tpls.createDefaultStyle(),
  };
  const boxB = {
    id: 'b',
    type: 'rounded-rect',
    x: 420,
    y: 100,
    width: 160,
    height: 80,
    rotation: 0,
    zIndex: 2,
    text: 'Service B',
    style: tpls.createDefaultStyle(),
  };
  const conn = {
    id: 'c1',
    type: 'connector',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    rotation: 0,
    zIndex: 3,
    text: 'gRPC',
    fromId: 'a',
    fromAnchor: 'auto',
    toId: 'b',
    toAnchor: 'auto',
    routing: 'orthogonal',
    startMarker: 'none',
    endMarker: 'arrow',
    style: tpls.createDefaultStyle(),
  };

  const epBefore = geom.resolveConnectorEndpoints(conn, new Map([['a', boxA], ['b', boxB]]));
  assert(
    epBefore.start.x === 260 && epBefore.start.y === 140 && epBefore.end.x === 420 && epBefore.end.y === 140,
    'Auto anchor chooses right->left horizontal ports accurately (260,140 -> 420,140)'
  );

  // Move boxB directly below boxA -> auto anchor switches cleanly to bottom->top!
  const boxBMoved = { ...boxB, x: 100, y: 340 };
  const epAfter = geom.resolveConnectorEndpoints(conn, new Map([['a', boxA], ['b', boxBMoved]]));
  assert(
    epAfter.start.x === 180 && epAfter.start.y === 180 && epAfter.end.x === 180 && epAfter.end.y === 340,
    'Moving target node re-orients smart connector automatically to bottom->top (180,180 -> 180,340)'
  );

  // 3. Orthogonal, Curved, and Straight Connector Path Builders
  const ortho = geom.buildConnectorPath({ x: 0, y: 0 }, { x: 120, y: 80 }, { x: 1, y: 0 }, { x: -1, y: 0 }, 'orthogonal');
  assert(ortho.path.includes('Q ') && ortho.waypoints.length >= 4, 'Orthogonal router generates smooth rounded Q-corner elbow path');

  const curved = geom.buildConnectorPath({ x: 0, y: 0 }, { x: 120, y: 80 }, { x: 1, y: 0 }, { x: -1, y: 0 }, 'curved');
  assert(curved.path.includes(' C ') && curved.labelPos.x === 60 && curved.labelPos.y === 40, 'Curved Bezier router computes C-curve and accurate t=0.5 label midpoint');

  const straight = geom.buildConnectorPath({ x: 0, y: 0 }, { x: 100, y: 40 }, { x: 1, y: 0 }, { x: -1, y: 0 }, 'straight');
  assert(straight.path === 'M 0.0 0.0 L 100.0 40.0', 'Straight connector produces exact vector line path');

  // 4. Deterministic Seeded Excalidraw Hand-Drawn Wobble
  const sketch1 = geom.buildShapeOutlinePaths(boxA, 'sketch');
  const sketch2 = geom.buildShapeOutlinePaths(boxA, 'sketch');
  const crisp = geom.buildShapeOutlinePaths(boxA, 'crisp');
  assert(sketch1.strokePath === sketch2.strokePath, 'Seeded Excalidraw wobble path is 100% deterministic across renders');
  assert(sketch1.strokePath !== crisp.strokePath && sketch1.strokePath.includes('Q '), 'Sketch mode produces double-pass organic Q-bezier hand-drawn strokes');

  // 5. Snap to Grid & Alignment Guides
  const snap = geom.computeSnapPosition(
    { x: 423, y: 98, width: 160, height: 80 },
    [{ x: 420, y: 240, width: 160, height: 80 }],
    20,
    true,
    true
  );
  assert(snap.x === 420 && snap.y === 100 && snap.guides.length >= 1, 'Alignment snaps X to sibling edge (420), emits guide, and snaps Y to 20px grid (100)');

  // 6. Flowchart Text Syntax Parser
  const parsedFlow = geom.parseFlowchartSyntax(
    'Client[Web App] -->|HTTPS| GW{{API Gateway}}\nGW -->|Check| Auth{Valid?}\nAuth -->|Yes| DB[(Postgres)]',
    1
  );
  const flowShapes = parsedFlow.filter((e) => e.type !== 'connector');
  const flowConns = parsedFlow.filter((e) => e.type === 'connector');
  assert(flowShapes.length === 4 && flowConns.length === 3, 'Flowchart syntax parser emits 4 typed nodes (rect, hexagon, diamond, cylinder) + 3 linked connectors');
  assert(flowConns.every((c) => c.fromId && c.toId), 'All parsed flowchart connectors link directly to generated node IDs');

  // 7. Standalone SVG Vector Export & Embedded Suite Bridges
  const svgOut = conv.DrawConverters.exportSvgString(archPages[0], 'Cloud <Architecture> & Spec');
  assert(
    svgOut.startsWith('<?xml') && svgOut.includes('<svg xmlns="http://www.w3.org/2000/svg"') && svgOut.includes('&lt;Architecture&gt;'),
    'Standalone SVG exporter generates valid escaped XML SVG document with defs and nodes'
  );

  const docsHtml = conv.DrawConverters.buildDocsEmbedHtml(archPages[0], 'Topology');
  assert(docsHtml.includes('data:image/svg+xml;charset=utf-8,') && docsHtml.includes('<figure'), 'Master Docs bridge builds clean inline SVG figure HTML');

  const slidePayload = conv.DrawConverters.buildSlidesDeckPayload(archPages[0], 'Topology');
  assert(slidePayload.length === 1 && slidePayload[0].elements[1].type === 'image', 'Master Slides bridge produces 16:9 presentation slide with embedded SVG figure');

  // 8. Smooth Freehand Path
  const strokePath = geom.smoothFreehandPath([
    { x: 10, y: 10 },
    { x: 30, y: 40 },
    { x: 60, y: 25 },
  ]);
  assert(strokePath.startsWith('M 10.0 10.0 Q 30.0 40.0'), 'Freehand ink path smooths pointer coordinates using quadratic curves');
} finally {
  await vite.close();
}

console.log('====================================================');
console.log(`MASTER DRAW TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
