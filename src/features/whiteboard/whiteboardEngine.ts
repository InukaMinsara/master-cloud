import {
  ConnectorElement,
  FrameElement,
  InkPoint,
  MasterWhiteboardDoc,
  ShapeElement,
  StickyElement,
  WhiteboardElement,
  WhiteboardShapeKind,
} from './types';

/** Converts pointer sample points into a silky smooth quadratic Bezier SVG path. */
export function buildSmoothInkPath(points: InkPoint[]): string {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${(p.y + 0.5).toFixed(1)}`;
  }
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

/** Recognizes drawn ink strokes into crisp geometry (line, circle, rect, triangle) for Smart Ink-to-Shape. */
export function detectInkShape(
  points: InkPoint[]
): { kind: 'line' | WhiteboardShapeKind; x: number; y: number; width: number; height: number; x2?: number; y2?: number } | null {
  if (!points || points.length < 4) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let pathLen = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      pathLen += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    }
  }

  const width = Math.max(16, maxX - minX);
  const height = Math.max(16, maxY - minY);
  const start = points[0];
  const end = points[points.length - 1];
  const chord = Math.hypot(end.x - start.x, end.y - start.y);
  const closedRatio = chord / Math.max(width, height, 1);

  // 1. Straight Line: path length closely matches start-to-end chord
  if (pathLen > 24 && chord > 24 && pathLen / chord < 1.18) {
    return { kind: 'line', x: start.x, y: start.y, width, height, x2: end.x, y2: end.y };
  }

  // Must be reasonably closed for 2D shapes
  if (closedRatio > 0.65) return null;

  // Compute radial variance around bounding center to separate circle vs polygon/rect
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const avgR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const variance = radii.reduce((acc, r) => acc + Math.abs(r - avgR) / Math.max(avgR, 1), 0) / radii.length;

  const aspect = Math.min(width, height) / Math.max(width, height);
  if (variance < 0.16 && aspect > 0.68) {
    return { kind: 'circle', x: minX, y: minY, width, height };
  }

  // Check top-half narrowness vs bottom width for Triangle detection
  const topWidth = points.filter((p) => p.y < minY + height * 0.3).reduce((acc, p, _, arr) => {
    const xs = arr.map((q) => q.x);
    return Math.max(...xs) - Math.min(...xs);
  }, width);
  if (topWidth < width * 0.42 && height > 28) {
    return { kind: 'triangle', x: minX, y: minY, width, height };
  }

  return { kind: 'rounded', x: minX, y: minY, width, height };
}

/** Computes crisp cubic/straight SVG connector path connecting two board elements (or endpoints). */
export function computeConnectorGeometry(
  conn: ConnectorElement,
  elements: WhiteboardElement[]
): { x1: number; y1: number; x2: number; y2: number; path: string; angleDeg: number } {
  const fromEl = conn.fromId ? elements.find((e) => e.id === conn.fromId) : null;
  const toEl = conn.toId ? elements.find((e) => e.id === conn.toId) : null;

  const x1 = fromEl ? fromEl.x + fromEl.width / 2 : conn.x;
  const y1 = fromEl ? fromEl.y + fromEl.height / 2 : conn.y;
  const x2 = toEl ? toEl.x + toEl.width / 2 : conn.x2;
  const y2 = toEl ? toEl.y + toEl.height / 2 : conn.y2;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

  if (!conn.curved) {
    return {
      x1,
      y1,
      x2,
      y2,
      path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      angleDeg,
    };
  }

  const cx1 = x1 + dx * 0.45;
  const cy1 = y1;
  const cx2 = x2 - dx * 0.45;
  const cy2 = y2;
  return {
    x1,
    y1,
    x2,
    y2,
    path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    angleDeg,
  };
}

/** Auto-arranges AI generated groups into visual Frames, Mindmap Branches, Sticky Notes, & Connectors. */
export function buildElementsFromAiPlan(
  boardPlan: { title: string; mode?: string; centerLabel?: string; groups: { name: string; color?: string; cards: string[] }[] },
  originX = 120,
  originY = 120,
  baseZ = 10
): WhiteboardElement[] {
  const out: WhiteboardElement[] = [];
  let z = baseZ;
  const groups = boardPlan.groups || [];
  const mode = boardPlan.mode || 'mindmap';

  if (mode === 'kanban' || mode === 'swot' || mode === 'brainstorm') {
    groups.forEach((grp, gIdx) => {
      const fx = originX + gIdx * 280;
      const fy = originY;
      const cards = grp.cards || [];
      const frameH = Math.max(360, 90 + cards.length * 145);

      const frame: FrameElement = {
        id: `ai-frame-${Date.now()}-${gIdx}`,
        kind: 'frame',
        title: grp.name,
        x: fx,
        y: fy,
        width: 250,
        height: frameH,
        fill: '#f8fafc',
        stroke: '#94a3b8',
        orderIndex: gIdx + 1,
        zIndex: z++,
      };
      out.push(frame);

      cards.forEach((cardText, cIdx) => {
        const sticky: StickyElement = {
          id: `ai-sticky-${Date.now()}-${gIdx}-${cIdx}`,
          kind: 'sticky',
          x: fx + 25,
          y: fy + 58 + cIdx * 140,
          width: 200,
          height: 122,
          text: cardText,
          color: grp.color || '#fef08a',
          votes: 0,
          reactions: {},
          zIndex: z++,
        };
        out.push(sticky);
      });
    });
    return out;
  }

  // Radial Mindmap Layout
  const centerX = originX + 360;
  const centerY = originY + 260;
  const hub: ShapeElement = {
    id: `ai-hub-${Date.now()}`,
    kind: 'shape',
    shape: 'rounded',
    x: centerX - 105,
    y: centerY - 40,
    width: 210,
    height: 80,
    text: boardPlan.centerLabel || boardPlan.title,
    fill: '#6366f1',
    stroke: '#4338ca',
    strokeWidth: 2,
    zIndex: z++,
  };
  out.push(hub);

  groups.forEach((grp, gIdx) => {
    const angle = (gIdx / Math.max(1, groups.length)) * Math.PI * 2 - Math.PI / 2;
    const gx = centerX + Math.cos(angle) * 290 - 85;
    const gy = centerY + Math.sin(angle) * 230 - 34;

    const branchShape: ShapeElement = {
      id: `ai-branch-${Date.now()}-${gIdx}`,
      kind: 'shape',
      shape: 'rounded',
      x: gx,
      y: gy,
      width: 170,
      height: 68,
      text: grp.name,
      fill: grp.color || '#bae6fd',
      stroke: '#0284c7',
      strokeWidth: 2,
      zIndex: z++,
    };
    out.push(branchShape);

    const mainConn: ConnectorElement = {
      id: `ai-conn-${Date.now()}-${gIdx}`,
      kind: 'connector',
      x: centerX,
      y: centerY,
      width: Math.max(10, Math.abs(gx + 85 - centerX)),
      height: Math.max(10, Math.abs(gy + 34 - centerY)),
      x2: gx + 85,
      y2: gy + 34,
      fromId: hub.id,
      toId: branchShape.id,
      stroke: '#64748b',
      strokeWidth: 2.5,
      arrowEnd: true,
      curved: true,
      zIndex: z++,
    };
    out.push(mainConn);

    (grp.cards || []).forEach((card, cIdx) => {
      const subAngle = angle + (cIdx - ((grp.cards.length - 1) / 2)) * 0.42;
      const sx = gx + Math.cos(subAngle) * 220;
      const sy = gy + Math.sin(subAngle) * 160;
      const sticky: StickyElement = {
        id: `ai-node-${Date.now()}-${gIdx}-${cIdx}`,
        kind: 'sticky',
        x: sx,
        y: sy,
        width: 175,
        height: 105,
        text: card,
        color: grp.color || '#fef08a',
        votes: 0,
        reactions: {},
        zIndex: z++,
      };
      out.push(sticky);
      out.push({
        id: `ai-subconn-${Date.now()}-${gIdx}-${cIdx}`,
        kind: 'connector',
        x: gx + 85,
        y: gy + 34,
        width: Math.max(10, Math.abs(sx + 87 - (gx + 85))),
        height: Math.max(10, Math.abs(sy + 52 - (gy + 34))),
        x2: sx + 87,
        y2: sy + 52,
        fromId: branchShape.id,
        toId: sticky.id,
        stroke: '#94a3b8',
        strokeWidth: 2,
        arrowEnd: false,
        curved: true,
        zIndex: z++,
      });
    });
  });

  return out;
}

/** Tidy-clusters all sticky notes by background color into neat columns for rapid Affinity Mapping. */
export function clusterStickyNotesByColor(elements: WhiteboardElement[], startX = 80, startY = 100): WhiteboardElement[] {
  const stickies = elements.filter((e): e is StickyElement => e.kind === 'sticky');
  if (stickies.length === 0) return elements;

  const byColor = new Map<string, StickyElement[]>();
  stickies.forEach((s) => {
    const arr = byColor.get(s.color) || [];
    arr.push(s);
    byColor.set(s.color, arr);
  });

  const updatedPositions = new Map<string, { x: number; y: number }>();
  let colIdx = 0;
  for (const [, list] of byColor) {
    list.sort((a, b) => b.votes - a.votes);
    list.forEach((st, rowIdx) => {
      updatedPositions.set(st.id, {
        x: startX + colIdx * 235,
        y: startY + rowIdx * 175,
      });
    });
    colIdx++;
  }

  return elements.map((el) => {
    const nextPos = updatedPositions.get(el.id);
    return nextPos ? { ...el, x: nextPos.x, y: nextPos.y } : el;
  });
}

function escapeXml(str: string): string {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Exports entire whiteboard contents cleanly to standalone scalable SVG markup. */
export function exportBoardToSvg(board: MasterWhiteboardDoc): string {
  const els = board.elements;
  let minX = 0;
  let minY = 0;
  let maxX = 1200;
  let maxY = 800;

  els.forEach((el) => {
    if (el.x < minX) minX = el.x;
    if (el.y < minY) minY = el.y;
    if (el.x + el.width > maxX) maxX = el.x + el.width;
    if (el.y + el.height > maxY) maxY = el.y + el.height;
  });

  const pad = 40;
  const vb = `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;
  const isDark = board.surface === 'chalkboard-green' || board.surface === 'blackboard-dark';
  const bg = board.surface === 'chalkboard-green' ? '#14422a' : board.surface === 'blackboard-dark' ? '#0f172a' : '#f8fafc';

  const body = els
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((el) => {
      if (el.kind === 'frame') {
        return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="12" fill="${el.fill}" fill-opacity="0.4" stroke="${el.stroke}" stroke-width="2" stroke-dasharray="6 4"/><text x="${el.x + 12}" y="${el.y + 24}" font-size="14" font-weight="bold" fill="${isDark ? '#fff' : '#334155'}">${escapeXml(el.title)}</text>`;
      }
      if (el.kind === 'sticky') {
        return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="10" fill="${el.color}" stroke="rgba(0,0,0,0.12)"/><text x="${el.x + 16}" y="${el.y + 32}" font-size="14" fill="#1e293b">${escapeXml(el.text)}</text>`;
      }
      if (el.kind === 'shape') {
        if (el.shape === 'circle') {
          return `<ellipse cx="${el.x + el.width / 2}" cy="${el.y + el.height / 2}" rx="${el.width / 2}" ry="${el.height / 2}" fill="${el.fill}" stroke="${el.stroke}" stroke-width="${el.strokeWidth}"/><text x="${el.x + el.width / 2}" y="${el.y + el.height / 2}" text-anchor="middle" font-size="14" fill="#0f172a">${escapeXml(el.text)}</text>`;
        }
        return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="10" fill="${el.fill}" stroke="${el.stroke}" stroke-width="${el.strokeWidth}"/><text x="${el.x + el.width / 2}" y="${el.y + el.height / 2}" text-anchor="middle" font-size="14" fill="#0f172a">${escapeXml(el.text)}</text>`;
      }
      if (el.kind === 'text') {
        return `<text x="${el.x}" y="${el.y + 24}" font-size="${el.fontSize}" fill="${el.color}">${escapeXml(el.text)}</text>`;
      }
      if (el.kind === 'ink') {
        const d = buildSmoothInkPath(el.points);
        return `<path d="${d}" fill="none" stroke="${el.stroke}" stroke-width="${el.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" opacity="${el.isHighlighter ? 0.4 : el.opacity ?? 1}"/>`;
      }
      if (el.kind === 'connector') {
        const g = computeConnectorGeometry(el, els);
        return `<path d="${g.path}" fill="none" stroke="${el.stroke}" stroke-width="${el.strokeWidth}" stroke-linecap="round"/>`;
      }
      return '';
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><rect x="${minX - pad}" y="${minY - pad}" width="${maxX - minX + pad * 2}" height="${maxY - minY + pad * 2}" fill="${bg}"/>\n${body}\n</svg>`;
}

/** Converts sticky notes, headings & polls on the whiteboard into clean Markdown for Master Docs export. */
export function exportBoardToMarkdown(board: MasterWhiteboardDoc): string {
  const lines: string[] = [`# ${board.title} — Whiteboard Notes`, ''];
  const frames = board.elements.filter((e): e is FrameElement => e.kind === 'frame').sort((a, b) => a.orderIndex - b.orderIndex);
  if (frames.length) {
    lines.push('## Presentation Sections');
    frames.forEach((f, i) => lines.push(`${i + 1}. **${f.title}**`));
    lines.push('');
  }
  const stickies = board.elements.filter((e): e is StickyElement => e.kind === 'sticky').sort((a, b) => b.votes - a.votes);
  if (stickies.length) {
    lines.push('## Ideas & Sticky Notes (Ranked by Votes)');
    stickies.forEach((s) => lines.push(`- ${s.text}${s.votes > 0 ? ` *(👍 ${s.votes} votes)*` : ''}`));
    lines.push('');
  }
  const texts = board.elements.filter((e) => e.kind === 'text');
  if (texts.length) {
    lines.push('## Annotations');
    texts.forEach((t: any) => lines.push(`- ${t.text}`));
  }
  return lines.join('\n');
}

export function serializeMboardJson(doc: MasterWhiteboardDoc): string {
  return JSON.stringify(doc, null, 2);
}

export function parseMboardJson(raw: string): MasterWhiteboardDoc | null {
  try {
    const p = JSON.parse(raw);
    if (!p || !Array.isArray(p.elements)) return null;
    return {
      version: Number(p.version || 1),
      id: String(p.id || `board-${Date.now()}`),
      fileId: p.fileId || null,
      title: String(p.title || 'Untitled Whiteboard'),
      surface: p.surface || 'dots-light',
      panX: Number(p.panX || 0),
      panY: Number(p.panY || 0),
      zoom: Number(p.zoom || 1),
      elements: p.elements,
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
