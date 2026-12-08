import {
  AlignmentGuide,
  AnchorSide,
  ConnectorRouting,
  DrawElement,
  DrawPoint,
  DrawRenderStyle,
} from './types';

export interface AnchorPoint {
  side: Exclude<AnchorSide, 'auto'>;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rotatePoint(px: number, py: number, cx: number, cy: number, deg: number): DrawPoint {
  if (!deg) return { x: px, y: py };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export function getShapeAnchors(el: DrawElement): Record<Exclude<AnchorSide, 'auto'>, AnchorPoint> {
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;

  const raw: Record<Exclude<AnchorSide, 'auto'>, { x: number; y: number; dx: number; dy: number }> = {
    top: { x: cx, y: el.y, dx: 0, dy: -1 },
    right: { x: el.x + el.width, y: cy, dx: 1, dy: 0 },
    bottom: { x: cx, y: el.y + el.height, dx: 0, dy: 1 },
    left: { x: el.x, y: cy, dx: -1, dy: 0 },
  };

  const deg = el.rotation || 0;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const out = {} as Record<Exclude<AnchorSide, 'auto'>, AnchorPoint>;
  (Object.keys(raw) as Array<Exclude<AnchorSide, 'auto'>>).forEach((side) => {
    const pt = raw[side];
    const p = rotatePoint(pt.x, pt.y, cx, cy, deg);
    out[side] = {
      side,
      x: p.x,
      y: p.y,
      dx: deg ? pt.dx * cos - pt.dy * sin : pt.dx,
      dy: deg ? pt.dx * sin + pt.dy * cos : pt.dy,
    };
  });
  return out;
}

export function getElementBounds(el: DrawElement, elementMap?: Map<string, DrawElement>): BoundingBox {
  if (el.type === 'connector') {
    const { start, end } = resolveConnectorEndpoints(el, elementMap);
    const minX = Math.min(start.x, end.x);
    const minY = Math.min(start.y, end.y);
    const maxX = Math.max(start.x, end.x);
    const maxY = Math.max(start.y, end.y);
    return {
      x: minX,
      y: minY,
      width: Math.max(12, maxX - minX),
      height: Math.max(12, maxY - minY),
    };
  }

  if (el.type === 'freehand' && el.points && el.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of el.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(8, maxX - minX),
      height: Math.max(8, maxY - minY),
    };
  }

  return {
    x: el.x,
    y: el.y,
    width: Math.max(12, el.width),
    height: Math.max(12, el.height),
  };
}

function chooseAutoSide(fromCx: number, fromCy: number, toCx: number, toCy: number): Exclude<AnchorSide, 'auto'> {
  const dx = toCx - fromCx;
  const dy = toCy - fromCy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'bottom' : 'top';
}

export function resolveConnectorEndpoints(
  connector: DrawElement,
  elementMap?: Map<string, DrawElement>
): {
  start: DrawPoint;
  end: DrawPoint;
  startDir: DrawPoint;
  endDir: DrawPoint;
  resolvedFromSide: Exclude<AnchorSide, 'auto'> | null;
  resolvedToSide: Exclude<AnchorSide, 'auto'> | null;
} {
  const fromEl = connector.fromId && elementMap ? elementMap.get(connector.fromId) : undefined;
  const toEl = connector.toId && elementMap ? elementMap.get(connector.toId) : undefined;

  const fallbackStart: DrawPoint = { x: connector.x, y: connector.y };
  const fallbackEnd: DrawPoint = {
    x: typeof connector.x2 === 'number' ? connector.x2 : connector.x + 140,
    y: typeof connector.y2 === 'number' ? connector.y2 : connector.y,
  };

  const targetRefPoint = toEl
    ? { x: toEl.x + toEl.width / 2, y: toEl.y + toEl.height / 2 }
    : fallbackEnd;
  const sourceRefPoint = fromEl
    ? { x: fromEl.x + fromEl.width / 2, y: fromEl.y + fromEl.height / 2 }
    : fallbackStart;

  let start = fallbackStart;
  let startDir: DrawPoint = { x: 1, y: 0 };
  let resolvedFromSide: Exclude<AnchorSide, 'auto'> | null = null;

  if (fromEl) {
    const anchors = getShapeAnchors(fromEl);
    const side =
      connector.fromAnchor && connector.fromAnchor !== 'auto'
        ? connector.fromAnchor
        : chooseAutoSide(fromEl.x + fromEl.width / 2, fromEl.y + fromEl.height / 2, targetRefPoint.x, targetRefPoint.y);
    resolvedFromSide = side;
    const ap = anchors[side];
    start = { x: ap.x, y: ap.y };
    startDir = { x: ap.dx, y: ap.dy };
  }

  let end = fallbackEnd;
  let endDir: DrawPoint = { x: -1, y: 0 };
  let resolvedToSide: Exclude<AnchorSide, 'auto'> | null = null;

  if (toEl) {
    const anchors = getShapeAnchors(toEl);
    const side =
      connector.toAnchor && connector.toAnchor !== 'auto'
        ? connector.toAnchor
        : chooseAutoSide(toEl.x + toEl.width / 2, toEl.y + toEl.height / 2, sourceRefPoint.x, sourceRefPoint.y);
    resolvedToSide = side;
    const ap = anchors[side];
    end = { x: ap.x, y: ap.y };
    endDir = { x: ap.dx, y: ap.dy };
  } else if (fromEl) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    endDir = Math.abs(dx) >= Math.abs(dy) ? { x: dx >= 0 ? -1 : 1, y: 0 } : { x: 0, y: dy >= 0 ? -1 : 1 };
  }

  return { start, end, startDir, endDir, resolvedFromSide, resolvedToSide };
}

function roundedOrthogonalSvgPath(pts: DrawPoint[], radius: number): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }

  const parts: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      parts.push(`L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`);
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    parts.push(`L ${p1x.toFixed(1)} ${p1y.toFixed(1)}`);
    parts.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`);
  }

  const last = pts[pts.length - 1];
  parts.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return parts.join(' ');
}

function buildOrthogonalWaypoints(
  start: DrawPoint,
  end: DrawPoint,
  startDir: DrawPoint,
  endDir: DrawPoint
): DrawPoint[] {
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  const isStartHorizontal = Math.abs(startDir.x) >= Math.abs(startDir.y);
  const isEndHorizontal = Math.abs(endDir.x) >= Math.abs(endDir.y);

  const stub = 22;
  const p1 = { x: start.x + startDir.x * stub, y: start.y + startDir.y * stub };
  const p2 = { x: end.x + endDir.x * stub, y: end.y + endDir.y * stub };

  if (isStartHorizontal && isEndHorizontal) {
    // Both horizontal exits
    const sameFacing = startDir.x * dx > stub * 1.4 && endDir.x * -dx > stub * 1.4;
    if (sameFacing) {
      const midX = (start.x + end.x) / 2;
      return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
    }
    const midY = (p1.y + p2.y) / 2;
    return [start, p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2, end];
  }

  if (!isStartHorizontal && !isEndHorizontal) {
    // Both vertical exits
    const sameFacing = startDir.y * dy > stub * 1.4 && endDir.y * -dy > stub * 1.4;
    if (sameFacing) {
      const midY = (start.y + end.y) / 2;
      return [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
    }
    const midX = (p1.x + p2.x) / 2;
    return [start, p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2, end];
  }

  // Perpendicular exits -> single clean L-bend if facing outward toward target
  if (isStartHorizontal) {
    const corner = { x: end.x, y: start.y };
    const forwardOk = (corner.x - start.x) * startDir.x >= 8 && (corner.y - end.y) * endDir.y >= 8;
    if (forwardOk) return [start, corner, end];
    return [start, p1, { x: p1.x, y: p2.y }, p2, end];
  } else {
    const corner = { x: start.x, y: end.y };
    const forwardOk = (corner.y - start.y) * startDir.y >= 8 && (corner.x - end.x) * endDir.x >= 8;
    if (forwardOk) return [start, corner, end];
    return [start, p1, { x: p2.x, y: p1.y }, p2, end];
  }
}

function polylineMidpoint(pts: DrawPoint[]): DrawPoint {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segs.push(d);
    total += d;
  }
  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= half && segs[i] > 0) {
      const t = (half - acc) / segs[i];
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
      };
    }
    acc += segs[i];
  }
  return pts[Math.floor(pts.length / 2)];
}

export function buildConnectorPath(
  start: DrawPoint,
  end: DrawPoint,
  startDir: DrawPoint,
  endDir: DrawPoint,
  routing: ConnectorRouting = 'orthogonal'
): { path: string; labelPos: DrawPoint; waypoints: DrawPoint[] } {
  if (routing === 'straight') {
    return {
      path: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      labelPos: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      waypoints: [start, end],
    };
  }

  if (routing === 'curved') {
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    const offset = Math.max(36, Math.min(180, dist * 0.45));
    const c1 = { x: start.x + startDir.x * offset, y: start.y + startDir.y * offset };
    const c2 = { x: end.x + endDir.x * offset, y: end.y + endDir.y * offset };
    // Cubic Bezier evaluated at t = 0.5
    const labelPos = {
      x: 0.125 * start.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * end.x,
      y: 0.125 * start.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * end.y,
    };
    return {
      path: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      labelPos,
      waypoints: [start, c1, c2, end],
    };
  }

  // Orthogonal Manhattan with subtle rounded joints
  const pts = buildOrthogonalWaypoints(start, end, startDir, endDir);
  return {
    path: roundedOrthogonalSvgPath(pts, 10),
    labelPos: polylineMidpoint(pts),
    waypoints: pts,
  };
}

/**
 * Generates deterministic Excalidraw-inspired rough/wobbly SVG paths for strokes.
 */
function wobbleLineSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  roughness: number,
  rand: () => number,
  moveFirst = true
): string {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1 || roughness <= 0) {
    return `${moveFirst ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} ` : ''}L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }

  const maxOffset = Math.min(roughness * 2.1, len * 0.06);
  const midX = (x1 + x2) / 2 + (rand() - 0.5) * maxOffset * 2;
  const midY = (y1 + y2) / 2 + (rand() - 0.5) * maxOffset * 2;
  const startJx = x1 + (rand() - 0.5) * maxOffset * 0.8;
  const startJy = y1 + (rand() - 0.5) * maxOffset * 0.8;
  const endJx = x2 + (rand() - 0.5) * maxOffset * 0.8;
  const endJy = y2 + (rand() - 0.5) * maxOffset * 0.8;

  const prefix = moveFirst ? `M ${startJx.toFixed(1)} ${startJy.toFixed(1)} ` : '';
  return `${prefix}Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endJx.toFixed(1)} ${endJy.toFixed(1)}`;
}

function wobblePolygonPath(pts: DrawPoint[], roughness: number, rand: () => number): string {
  if (pts.length < 2) return '';
  const segs: string[] = [];
  // Double-pass stroke like Excalidraw!
  const passes = roughness >= 1 ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      segs.push(wobbleLineSegment(a.x, a.y, b.x, b.y, roughness, rand, true));
    }
  }
  return segs.join(' ');
}

function wobbleEllipsePath(x: number, y: number, w: number, h: number, roughness: number, rand: () => number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const steps = 20;
  const passes = roughness >= 1 ? 2 : 1;
  const parts: string[] = [];

  for (let p = 0; p < passes; p++) {
    const pts: DrawPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2 + (p === 1 ? 0.08 : 0);
      const jr = 1 + (rand() - 0.5) * roughness * 0.035;
      pts.push({
        x: cx + Math.cos(a) * rx * jr + (rand() - 0.5) * roughness * 1.4,
        y: cy + Math.sin(a) * ry * jr + (rand() - 0.5) * roughness * 1.4,
      });
    }
    parts.push(smoothFreehandPath(pts));
  }
  return parts.join(' ');
}

export function buildShapeOutlinePaths(
  el: DrawElement,
  pageRenderStyle: DrawRenderStyle
): { fillPath: string; strokePath: string; detailPath?: string } {
  const effRoughness =
    el.style.roughness > 0 ? el.style.roughness : pageRenderStyle === 'sketch' ? 1.35 : 0;
  const x = 0;
  const y = 0;
  const w = Math.max(12, el.width);
  const h = Math.max(12, el.height);
  const rand = mulberry32(hashSeed(`${el.id}:${Math.round(w)}x${Math.round(h)}:${effRoughness}`));

  switch (el.type) {
    case 'diamond': {
      const pts: DrawPoint[] = [
        { x: w / 2, y: 0 },
        { x: w, y: h / 2 },
        { x: w / 2, y: h },
        { x: 0, y: h / 2 },
      ];
      const crisp = `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y} L ${pts[2].x} ${pts[2].y} L ${pts[3].x} ${pts[3].y} Z`;
      return {
        fillPath: crisp,
        strokePath: effRoughness > 0 ? wobblePolygonPath(pts, effRoughness, rand) : crisp,
      };
    }

    case 'hexagon': {
      const inset = Math.min(w * 0.22, 26);
      const pts: DrawPoint[] = [
        { x: inset, y: 0 },
        { x: w - inset, y: 0 },
        { x: w, y: h / 2 },
        { x: w - inset, y: h },
        { x: inset, y: h },
        { x: 0, y: h / 2 },
      ];
      const crisp = `M ${pts.map((p) => `${p.x} ${p.y}`).join(' L ')} Z`;
      return {
        fillPath: crisp,
        strokePath: effRoughness > 0 ? wobblePolygonPath(pts, effRoughness, rand) : crisp,
      };
    }

    case 'parallelogram': {
      const skew = Math.min(w * 0.22, 26);
      const pts: DrawPoint[] = [
        { x: skew, y: 0 },
        { x: w, y: 0 },
        { x: w - skew, y: h },
        { x: 0, y: h },
      ];
      const crisp = `M ${pts.map((p) => `${p.x} ${p.y}`).join(' L ')} Z`;
      return {
        fillPath: crisp,
        strokePath: effRoughness > 0 ? wobblePolygonPath(pts, effRoughness, rand) : crisp,
      };
    }

    case 'ellipse': {
      const rx = w / 2;
      const ry = h / 2;
      const crisp = `M ${rx} 0 A ${rx} ${ry} 0 1 1 ${rx - 0.01} 0 Z`;
      return {
        fillPath: crisp,
        strokePath: effRoughness > 0 ? wobbleEllipsePath(x, y, w, h, effRoughness, rand) : crisp,
      };
    }

    case 'cylinder': {
      const ry = Math.min(14, h * 0.22);
      const fillPath = `M 0 ${ry} A ${w / 2} ${ry} 0 1 1 ${w} ${ry} L ${w} ${h - ry} A ${w / 2} ${ry} 0 1 1 0 ${h - ry} Z`;
      const detailPath = `M 0 ${ry} A ${w / 2} ${ry} 0 0 0 ${w} ${ry}`;
      return {
        fillPath,
        strokePath: fillPath,
        detailPath,
      };
    }

    case 'cloud': {
      // Normalized vector cloud scaled to w x h
      const sx = w / 120;
      const sy = h / 76;
      const p = `M ${(30 * sx).toFixed(1)} ${(64 * sy).toFixed(1)} C ${(12 * sx).toFixed(1)} ${(64 * sy).toFixed(1)}, ${(2 * sx).toFixed(1)} ${(52 * sy).toFixed(1)}, ${(8 * sx).toFixed(1)} ${(38 * sy).toFixed(1)} C ${(6 * sx).toFixed(1)} ${(24 * sy).toFixed(1)}, ${(18 * sx).toFixed(1)} ${(14 * sy).toFixed(1)}, ${(34 * sx).toFixed(1)} ${(16 * sy).toFixed(1)} C ${(42 * sx).toFixed(1)} ${(4 * sy).toFixed(1)}, ${(64 * sx).toFixed(1)} ${(2 * sy).toFixed(1)}, ${(78 * sx).toFixed(1)} ${(12 * sy).toFixed(1)} C ${(94 * sx).toFixed(1)} ${(10 * sy).toFixed(1)}, ${(112 * sx).toFixed(1)} ${(22 * sy).toFixed(1)}, ${(112 * sx).toFixed(1)} ${(38 * sy).toFixed(1)} C ${(120 * sx).toFixed(1)} ${(48 * sy).toFixed(1)}, ${(112 * sx).toFixed(1)} ${(64 * sy).toFixed(1)}, ${(94 * sx).toFixed(1)} ${(64 * sy).toFixed(1)} Z`;
      return { fillPath: p, strokePath: p };
    }

    case 'actor': {
      const cx = w / 2;
      const r = Math.min(w * 0.22, h * 0.16, 16);
      const headCy = r + 4;
      const bodyTop = headCy + r;
      const armY = bodyTop + h * 0.16;
      const hipY = h * 0.64;
      const footY = h - 4;
      const d = [
        `M ${cx} ${headCy - r} A ${r} ${r} 0 1 0 ${cx} ${headCy + r} A ${r} ${r} 0 1 0 ${cx} ${headCy - r}`,
        `M ${cx} ${bodyTop} L ${cx} ${hipY}`,
        `M ${cx - w * 0.34} ${armY} L ${cx + w * 0.34} ${armY}`,
        `M ${cx} ${hipY} L ${cx - w * 0.28} ${footY}`,
        `M ${cx} ${hipY} L ${cx + w * 0.28} ${footY}`,
      ].join(' ');
      return { fillPath: '', strokePath: d };
    }

    case 'rounded-rect':
    case 'sticky':
    case 'frame':
    case 'rect':
    default: {
      const r =
        el.type === 'rounded-rect'
          ? Math.min(el.style.borderRadius || 12, w / 2, h / 2)
          : el.type === 'frame'
          ? Math.min(el.style.borderRadius || 10, w / 2, h / 2)
          : el.type === 'sticky'
          ? 6
          : Math.min(el.style.borderRadius || 0, w / 2, h / 2);

      const crisp =
        r > 0
          ? `M ${r} 0 L ${w - r} 0 Q ${w} 0 ${w} ${r} L ${w} ${h - r} Q ${w} ${h} ${w - r} ${h} L ${r} ${h} Q 0 ${h} 0 ${h - r} L 0 ${r} Q 0 0 ${r} 0 Z`
          : `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z`;

      if (effRoughness > 0 && el.type !== 'sticky') {
        const pts: DrawPoint[] = [
          { x: r * 0.4, y: 0 },
          { x: w - r * 0.4, y: 0 },
          { x: w, y: r * 0.4 },
          { x: w, y: h - r * 0.4 },
          { x: w - r * 0.4, y: h },
          { x: r * 0.4, y: h },
          { x: 0, y: h - r * 0.4 },
          { x: 0, y: r * 0.4 },
        ];
        return {
          fillPath: crisp,
          strokePath: wobblePolygonPath(
            r > 0 ? pts : [
              { x: 0, y: 0 },
              { x: w, y: 0 },
              { x: w, y: h },
              { x: 0, y: h },
            ],
            effRoughness,
            rand
          ),
        };
      }
      return { fillPath: crisp, strokePath: crisp };
    }
  }
}

export function smoothFreehandPath(points: DrawPoint[]): string {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${(points[0].x + 0.5).toFixed(1)} ${(points[0].y + 0.5).toFixed(1)}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const d: string[] = [`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`];
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d.push(`Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`);
  }
  const last = points[points.length - 1];
  d.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return d.join(' ');
}

export function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function computeSnapPosition(
  moving: BoundingBox,
  siblings: BoundingBox[],
  gridSize: number,
  snapToGrid: boolean,
  snapToObjects: boolean
): { x: number; y: number; guides: AlignmentGuide[] } {
  let nextX = moving.x;
  let nextY = moving.y;
  const guides: AlignmentGuide[] = [];
  const threshold = 7;

  let snappedX = false;
  let snappedY = false;

  if (snapToObjects && siblings.length > 0) {
    const mLeft = moving.x;
    const mCenter = moving.x + moving.width / 2;
    const mRight = moving.x + moving.width;
    const mTop = moving.y;
    const mMiddle = moving.y + moving.height / 2;
    const mBottom = moving.y + moving.height;

    let bestDx = threshold;
    let bestDy = threshold;
    let bestVGuide: AlignmentGuide | null = null;
    let bestHGuide: AlignmentGuide | null = null;

    for (const sib of siblings) {
      const sLeft = sib.x;
      const sCenter = sib.x + sib.width / 2;
      const sRight = sib.x + sib.width;
      const sTop = sib.y;
      const sMiddle = sib.y + sib.height / 2;
      const sBottom = sib.y + sib.height;

      const xPairs: Array<[number, number, number]> = [
        [mLeft, sLeft, sLeft],
        [mCenter, sCenter, sCenter - moving.width / 2],
        [mRight, sRight, sRight - moving.width],
        [mLeft, sRight, sRight],
        [mRight, sLeft, sLeft - moving.width],
      ];

      for (const [mVal, sVal, candX] of xPairs) {
        const diff = Math.abs(mVal - sVal);
        if (diff < bestDx) {
          bestDx = diff;
          nextX = candX;
          snappedX = true;
          bestVGuide = {
            orientation: 'vertical',
            position: sVal,
            start: Math.min(mTop, sTop) - 20,
            end: Math.max(mBottom, sBottom) + 20,
          };
        }
      }

      const yPairs: Array<[number, number, number]> = [
        [mTop, sTop, sTop],
        [mMiddle, sMiddle, sMiddle - moving.height / 2],
        [mBottom, sBottom, sBottom - moving.height],
        [mTop, sBottom, sBottom],
        [mBottom, sTop, sTop - moving.height],
      ];

      for (const [mVal, sVal, candY] of yPairs) {
        const diff = Math.abs(mVal - sVal);
        if (diff < bestDy) {
          bestDy = diff;
          nextY = candY;
          snappedY = true;
          bestHGuide = {
            orientation: 'horizontal',
            position: sVal,
            start: Math.min(mLeft, sLeft) - 20,
            end: Math.max(mRight, sRight) + 20,
          };
        }
      }
    }

    if (bestVGuide) guides.push(bestVGuide);
    if (bestHGuide) guides.push(bestHGuide);
  }

  if (snapToGrid && gridSize > 2) {
    if (!snappedX) nextX = Math.round(nextX / gridSize) * gridSize;
    if (!snappedY) nextY = Math.round(nextY / gridSize) * gridSize;
  }

  return { x: Math.round(nextX), y: Math.round(nextY), guides };
}

/**
 * Parses lightweight Mermaid-like flowchart syntax into native connected DrawElements.
 * Supports: A[Rect] --> B{Decision}, B -->|Yes| C[(Database)], A --> D((Circle)), etc.
 */
export function parseFlowchartSyntax(
  input: string,
  baseZIndex: number = 1
): DrawElement[] {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%') && !/^(flowchart|graph)\s+/i.test(l));

  interface ParsedNode {
    key: string;
    label: string;
    type: DrawElement['type'];
    id: string;
    level: number;
  }
  interface ParsedEdge {
    fromKey: string;
    toKey: string;
    label: string;
    dashed: boolean;
  }

  const nodes = new Map<string, ParsedNode>();
  const edges: ParsedEdge[] = [];

  const inferNode = (rawToken: string): { key: string; label: string; type: DrawElement['type'] } => {
    const token = rawToken.trim();
    const dbMatch = token.match(/^([A-Za-z0-9_-]+)\[\((.+?)\)\]$/);
    if (dbMatch) return { key: dbMatch[1], label: dbMatch[2].trim(), type: 'cylinder' };

    const circleMatch = token.match(/^([A-Za-z0-9_-]+)\(\((.+?)\)\)$/);
    if (circleMatch) return { key: circleMatch[1], label: circleMatch[2].trim(), type: 'ellipse' };

    const pillMatch = token.match(/^([A-Za-z0-9_-]+)\((.+?)\)$/);
    if (pillMatch) return { key: pillMatch[1], label: pillMatch[2].trim(), type: 'rounded-rect' };

    const hexMatch = token.match(/^([A-Za-z0-9_-]+)\{\{(.+?)\}\}$/);
    if (hexMatch) return { key: hexMatch[1], label: hexMatch[2].trim(), type: 'hexagon' };

    const diamondMatch = token.match(/^([A-Za-z0-9_-]+)\{(.+?)\}$/);
    if (diamondMatch) return { key: diamondMatch[1], label: diamondMatch[2].trim(), type: 'diamond' };

    const rectMatch = token.match(/^([A-Za-z0-9_-]+)\[(.+?)\]$/);
    if (rectMatch) return { key: rectMatch[1], label: rectMatch[2].trim(), type: 'rounded-rect' };

    return { key: token, label: token, type: 'rounded-rect' };
  };

  const upsertNode = (token: string): ParsedNode => {
    const info = inferNode(token);
    const existing = nodes.get(info.key);
    if (existing) {
      if (info.label !== info.key && existing.label === existing.key) {
        existing.label = info.label;
        existing.type = info.type;
      }
      return existing;
    }
    const created: ParsedNode = {
      key: info.key,
      label: info.label,
      type: info.type,
      id: `draw_node_${info.key}_${Math.random().toString(36).slice(2, 6)}`,
      level: 0,
    };
    nodes.set(info.key, created);
    return created;
  };

  for (const line of lines) {
    const edgeMatch = line.match(
      /^(.+?)\s*(-\.->|==>|--?>|---)\s*(?:\|([^|]+)\|)?\s*(.+)$/
    );
    if (edgeMatch) {
      const fromNode = upsertNode(edgeMatch[1]);
      const arrow = edgeMatch[2];
      const edgeLabel = (edgeMatch[3] || '').trim();
      const toNode = upsertNode(edgeMatch[4]);
      toNode.level = Math.max(toNode.level, fromNode.level + 1);
      edges.push({
        fromKey: fromNode.key,
        toKey: toNode.key,
        label: edgeLabel,
        dashed: arrow.includes('.'),
      });
    } else if (/^[A-Za-z0-9_-]+(\[|\(|\{)/.test(line)) {
      upsertNode(line);
    }
  }

  // Group nodes by BFS level into clean horizontal tiers
  const levels = new Map<number, ParsedNode[]>();
  Array.from(nodes.values()).forEach((n) => {
    const arr = levels.get(n.level) || [];
    arr.push(n);
    levels.set(n.level, arr);
  });

  const elements: DrawElement[] = [];
  let z = baseZIndex;

  const sortedLevels = Array.from(levels.keys()).sort((a, b) => a - b);
  for (const lvl of sortedLevels) {
    const rowNodes = levels.get(lvl) || [];
    const totalW = rowNodes.length * 220;
    const startX = 480 - totalW / 2;
    rowNodes.forEach((n, idx) => {
      const isDecision = n.type === 'diamond';
      const w = isDecision ? 156 : 168;
      const h = isDecision ? 104 : n.type === 'cylinder' ? 92 : 76;
      const fillMap: Record<string, string> = {
        diamond: '#fef3c7',
        cylinder: '#dbeafe',
        ellipse: '#dcfce7',
        hexagon: '#f3e8ff',
      };
      const strokeMap: Record<string, string> = {
        diamond: '#d97706',
        cylinder: '#2563eb',
        ellipse: '#16a34a',
        hexagon: '#7c3aed',
      };
      elements.push({
        id: n.id,
        type: n.type,
        name: n.label,
        x: Math.round(startX + idx * 220 + (200 - w) / 2),
        y: 120 + lvl * 156,
        width: w,
        height: h,
        rotation: 0,
        zIndex: z++,
        text: n.label,
        style: {
          fill: fillMap[n.type] || '#fdf2f8',
          stroke: strokeMap[n.type] || '#db2777',
          strokeWidth: 2,
          strokeStyle: 'solid',
          opacity: 1,
          roughness: 0,
          shadow: true,
          borderRadius: 12,
          fontSize: 13,
          fontWeight: 'semibold',
          fontFamily: 'sans',
          textAlign: 'center',
          textColor: '#0f172a',
        },
      });
    });
  }

  for (const edge of edges) {
    const fromNode = nodes.get(edge.fromKey);
    const toNode = nodes.get(edge.toKey);
    if (!fromNode || !toNode) continue;
    elements.push({
      id: `draw_edge_${z}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'connector',
      name: edge.label || `${fromNode.label} -> ${toNode.label}`,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      rotation: 0,
      zIndex: z++,
      text: edge.label,
      fromId: fromNode.id,
      fromAnchor: 'auto',
      toId: toNode.id,
      toAnchor: 'auto',
      routing: 'orthogonal',
      startMarker: 'none',
      endMarker: 'arrow',
      style: {
        fill: 'transparent',
        stroke: '#475569',
        strokeWidth: 2,
        strokeStyle: edge.dashed ? 'dashed' : 'solid',
        opacity: 1,
        roughness: 0,
        shadow: false,
        borderRadius: 0,
        fontSize: 11,
        fontWeight: 'semibold',
        fontFamily: 'sans',
        textAlign: 'center',
        textColor: '#334155',
      },
    });
  }

  return elements;
}
