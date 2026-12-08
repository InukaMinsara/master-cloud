import {
  PicsLayer,
  PicsLightroomSettings,
  PicsLutPreset,
  PicsProjectData,
  PicsSnapGuide,
  PicsBlendMode,
} from './types';

export const DEFAULT_LIGHTROOM_SETTINGS: PicsLightroomSettings = {
  temperature: 0,
  tint: 0,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  clarity: 0,
  vibrance: 0,
  saturation: 0,
  vignette: 0,
  grain: 0,
  blur: 0,
  sharpen: 0,
  lutPreset: 'none',
};

export interface PicsLutPresetMeta {
  id: PicsLutPreset;
  label: string;
  badge: string;
  swatch: string;
  delta: Partial<PicsLightroomSettings>;
}

export const LIGHTROOM_LUT_PRESETS: PicsLutPresetMeta[] = [
  { id: 'none', label: 'Original RAW', badge: 'RAW', swatch: 'linear-gradient(135deg,#475569,#94a3b8)', delta: {} },
  {
    id: 'cinematic-teal',
    label: 'Teal & Orange',
    badge: 'CINE',
    swatch: 'linear-gradient(135deg,#0891b2,#f97316)',
    delta: { contrast: 18, temperature: 10, shadows: -10, highlights: 8, vibrance: 22 },
  },
  {
    id: 'kodak-portra',
    label: 'Kodak Portra 400',
    badge: 'FILM',
    swatch: 'linear-gradient(135deg,#f59e0b,#fda4af)',
    delta: { exposure: 0.15, contrast: 8, temperature: 16, shadows: 14, vibrance: 14, grain: 18 },
  },
  {
    id: 'fuji-velvia',
    label: 'Fuji Velvia Vivid',
    badge: 'VIVID',
    swatch: 'linear-gradient(135deg,#10b981,#3b82f6)',
    delta: { contrast: 20, saturation: 28, vibrance: 32, clarity: 15, whites: 10 },
  },
  {
    id: 'leica-bw',
    label: 'Leica Monochrom',
    badge: 'B&W',
    swatch: 'linear-gradient(135deg,#18181b,#f4f4f5)',
    delta: { saturation: -100, contrast: 32, clarity: 25, vignette: 24, grain: 22 },
  },
  {
    id: 'moody-matte',
    label: 'Moody Matte',
    badge: 'MATTE',
    swatch: 'linear-gradient(135deg,#334155,#78716c)',
    delta: { exposure: -0.1, contrast: -12, blacks: 22, saturation: -20, vignette: 35, grain: 14 },
  },
  {
    id: 'cyber-neon',
    label: 'Cyber Neon Glow',
    badge: 'NEON',
    swatch: 'linear-gradient(135deg,#06b6d4,#d946ef)',
    delta: { contrast: 24, tint: 24, temperature: -18, saturation: 35, clarity: 22 },
  },
  {
    id: 'warm-sunset',
    label: 'Golden Hour AI',
    badge: 'GOLD',
    swatch: 'linear-gradient(135deg,#fb923c,#fde047)',
    delta: { temperature: 32, exposure: 0.2, shadows: 18, vibrance: 26, vignette: 16 },
  },
];

export const BLEND_MODE_LABELS: Array<{ id: PicsBlendMode; label: string }> = [
  { id: 'source-over', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'hard-light', label: 'Hard Light' },
  { id: 'darken', label: 'Darken' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'color-dodge', label: 'Color Dodge' },
  { id: 'color-burn', label: 'Color Burn' },
  { id: 'difference', label: 'Difference' },
];

export function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function blendLightroomWithLut(lr: PicsLightroomSettings): PicsLightroomSettings {
  const lut = LIGHTROOM_LUT_PRESETS.find((p) => p.id === lr.lutPreset);
  if (!lut || lr.lutPreset === 'none') return { ...lr };
  const d = lut.delta;
  return {
    ...lr,
    temperature: clampNum(lr.temperature + (d.temperature ?? 0), -100, 100),
    tint: clampNum(lr.tint + (d.tint ?? 0), -100, 100),
    exposure: clampNum(lr.exposure + (d.exposure ?? 0), -2, 2),
    contrast: clampNum(lr.contrast + (d.contrast ?? 0), -100, 100),
    highlights: clampNum(lr.highlights + (d.highlights ?? 0), -100, 100),
    shadows: clampNum(lr.shadows + (d.shadows ?? 0), -100, 100),
    whites: clampNum(lr.whites + (d.whites ?? 0), -100, 100),
    blacks: clampNum(lr.blacks + (d.blacks ?? 0), -100, 100),
    clarity: clampNum(lr.clarity + (d.clarity ?? 0), -100, 100),
    vibrance: clampNum(lr.vibrance + (d.vibrance ?? 0), -100, 100),
    saturation: clampNum(lr.saturation + (d.saturation ?? 0), -100, 100),
    vignette: clampNum(lr.vignette + (d.vignette ?? 0), 0, 100),
    grain: clampNum(lr.grain + (d.grain ?? 0), 0, 100),
    blur: clampNum(lr.blur + (d.blur ?? 0), 0, 25),
    sharpen: clampNum(lr.sharpen + (d.sharpen ?? 0), 0, 100),
  };
}

/**
 * Generates fast live CSS/Canvas 2D composite filter string from non-destructive Lightroom sliders.
 */
export function buildLightroomCssFilter(raw: PicsLightroomSettings): string {
  const lr = blendLightroomWithLut(raw);
  const bright = clampNum(Math.round(100 * Math.pow(2, lr.exposure * 0.48) + lr.highlights * 0.12 + lr.shadows * 0.1), 25, 240);
  const cont = clampNum(Math.round(100 + lr.contrast * 0.65 + lr.clarity * 0.25), 25, 220);
  const sat = clampNum(Math.round(100 + lr.saturation + lr.vibrance * 0.45), 0, 250);
  const sepia = lr.temperature > 0 ? Math.min(45, Math.round(lr.temperature * 0.4)) : 0;
  const hue = Math.round(lr.tint * 0.25 + (lr.temperature < 0 ? lr.temperature * 0.2 : 0));
  const blur = lr.blur > 0 ? lr.blur.toFixed(1) : '0';

  const parts = [`brightness(${bright}%)`, `contrast(${cont}%)`, `saturate(${sat}%)`];
  if (sepia > 0) parts.push(`sepia(${sepia}%)`);
  if (hue !== 0) parts.push(`hue-rotate(${hue}deg)`);
  if (Number(blur) > 0) parts.push(`blur(${blur}px)`);
  return parts.join(' ');
}

/**
 * Real per-pixel Lightroom Develop Tone Curve, White Balance, Highlights/Shadows recovery,
 * Vibrance, Vignette & Deterministic Film Grain processor (operates directly on RGBA Uint8ClampedArray).
 */
export function applyPixelLightroomGrade(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  rawSettings: PicsLightroomSettings
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const lr = blendLightroomWithLut(rawSettings);

  const expGain = Math.pow(2, lr.exposure);
  const contFactor = (259 * (lr.contrast * 1.15 + 255)) / (255 * (259 - lr.contrast * 1.15));
  const tempShift = lr.temperature * 0.48;
  const tintShift = lr.tint * 0.35;
  const satMult = Math.max(0, 1 + lr.saturation / 100);
  const vibFactor = lr.vibrance / 100;
  const hlAdj = lr.highlights * 0.45;
  const shAdj = lr.shadows * 0.45;
  const blackLift = lr.blacks * 0.3;
  const whitePush = lr.whites * 0.3;
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.max(1, Math.hypot(cx, cy));

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    const a = data[i + 3];

    if (a === 0) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
      continue;
    }

    // 1. Exposure + Temperature / Tint WB
    r = r * expGain + tempShift - tintShift * 0.3;
    g = g * expGain + tintShift;
    b = b * expGain - tempShift - tintShift * 0.3;

    // 2. Highlights & Shadows & Blacks/Whites selective recovery
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const shadowWeight = Math.pow(Math.max(0, 1 - luma * 1.6), 2);
    const highlightWeight = Math.pow(Math.max(0, luma * 1.5 - 0.5), 2);
    const toneDelta = shAdj * shadowWeight + hlAdj * highlightWeight + blackLift * (1 - luma) + whitePush * luma;
    r += toneDelta;
    g += toneDelta;
    b += toneDelta;

    // 3. Contrast curve
    r = contFactor * (r - 128) + 128;
    g = contFactor * (g - 128) + 128;
    b = contFactor * (b - 128) + 128;

    // 4. Saturation & Smart Vibrance (protects saturated skin/neon tones)
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxCh = Math.max(r, g, b);
    const minCh = Math.min(r, g, b);
    const chSat = maxCh > 1 ? (maxCh - minCh) / maxCh : 0;
    const effectiveSat = satMult * (1 + vibFactor * (1 - chSat));
    r = gray + (r - gray) * effectiveSat;
    g = gray + (g - gray) * effectiveSat;
    b = gray + (b - gray) * effectiveSat;

    // 5. Radial Vignette & Film Grain
    if (lr.vignette > 0 || lr.grain > 0) {
      const px = i >> 2;
      const py = Math.floor(px / width);
      const pxX = px % width;
      if (lr.vignette > 0) {
        const distRatio = Math.hypot(pxX - cx, py - cy) / maxDist;
        const vFactor = Math.max(0.15, 1 - Math.pow(distRatio, 2.2) * (lr.vignette / 100) * 0.92);
        r *= vFactor;
        g *= vFactor;
        b *= vFactor;
      }
      if (lr.grain > 0) {
        const hash = Math.sin(pxX * 12.9898 + py * 78.233) * 43758.5453;
        const noise = ((hash - Math.floor(hash)) - 0.5) * lr.grain * 0.9;
        r += noise;
        g += noise;
        b += noise;
      }
    }

    out[i] = clampNum(Math.round(r), 0, 255);
    out[i + 1] = clampNum(Math.round(g), 0, 255);
    out[i + 2] = clampNum(Math.round(b), 0, 255);
    out[i + 3] = a;
  }

  return out;
}

/**
 * Computes real 64-bin normalized RGB & Luminance histograms for Adobe Lightroom Develop panel.
 */
export function computeColorHistogram(data: Uint8ClampedArray): {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
} {
  const bins = 64;
  const r = new Array(bins).fill(0);
  const g = new Array(bins).fill(0);
  const b = new Array(bins).fill(0);
  const luma = new Array(bins).fill(0);

  const stride = Math.max(1, Math.floor(data.length / (4 * 12000))) * 4;
  for (let i = 0; i < data.length; i += stride) {
    if (data[i + 3] < 20) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = Math.min(255, Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv));
    r[Math.min(bins - 1, rv >> 2)]++;
    g[Math.min(bins - 1, gv >> 2)]++;
    b[Math.min(bins - 1, bv >> 2)]++;
    luma[Math.min(bins - 1, lv >> 2)]++;
  }

  const maxPeak = Math.max(1, ...r.slice(2, bins - 2), ...g.slice(2, bins - 2), ...b.slice(2, bins - 2), ...luma.slice(2, bins - 2));
  const normalize = (arr: number[]) => arr.map((v) => Math.min(1, v / maxPeak));
  return {
    r: normalize(r),
    g: normalize(g),
    b: normalize(b),
    luma: normalize(luma),
  };
}

/**
 * Photopea / Magic Wand edge-connected flood-fill background remover with soft alpha feathering.
 */
export function removeSolidOrEdgeBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 42
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const total = width * height;
  if (total === 0) return out;

  // Average the 4 corner pixels as background reference key
  const corners = [0, width - 1, (height - 1) * width, total - 1];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  for (const idx of corners) {
    refR += out[idx * 4];
    refG += out[idx * 4 + 1];
    refB += out[idx * 4 + 2];
  }
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const seedIfMatch = (pIdx: number) => {
    if (visited[pIdx]) return;
    visited[pIdx] = 1;
    const o = pIdx * 4;
    const dist = Math.hypot(out[o] - refR, out[o + 1] - refG, out[o + 2] - refB);
    if (dist <= tolerance) {
      queue[tail++] = pIdx;
    }
  };

  for (let x = 0; x < width; x++) {
    seedIfMatch(x);
    seedIfMatch((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    seedIfMatch(y * width);
    seedIfMatch(y * width + (width - 1));
  }

  const softBand = Math.max(12, tolerance * 0.45);
  while (head < tail) {
    const p = queue[head++];
    const o = p * 4;
    const dist = Math.hypot(out[o] - refR, out[o + 1] - refG, out[o + 2] - refB);
    if (dist <= tolerance - softBand * 0.4) {
      out[o + 3] = 0;
    } else {
      const feather = Math.max(0, Math.min(1, (dist - (tolerance - softBand * 0.4)) / softBand));
      out[o + 3] = Math.round(out[o + 3] * feather);
    }

    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) seedIfMatch(p - 1);
    if (x < width - 1) seedIfMatch(p + 1);
    if (y > 0) seedIfMatch(p - width);
    if (y < height - 1) seedIfMatch(p + width);
  }

  return out;
}

/**
 * Smart Illustrator/Designer magenta snapping against canvas center & sibling edges.
 */
export function snapLayerToGuides(
  x: number,
  y: number,
  w: number,
  h: number,
  canvasW: number,
  canvasH: number,
  others: PicsLayer[],
  enabled = true,
  threshold = 8
): { x: number; y: number; guides: PicsSnapGuide[] } {
  if (!enabled) return { x, y, guides: [] };
  let snappedX = x;
  let snappedY = y;
  const guides: PicsSnapGuide[] = [];

  const targetXLines: number[] = [0, canvasW / 2 - w / 2, canvasW - w];
  const targetYLines: number[] = [0, canvasH / 2 - h / 2, canvasH - h];

  for (const o of others) {
    targetXLines.push(o.x, o.x + o.width - w, o.x + o.width / 2 - w / 2, o.x + o.width);
    targetYLines.push(o.y, o.y + o.height - h, o.y + o.height / 2 - h / 2, o.y + o.height);
  }

  let bestDx = threshold + 1;
  let guideX: number | null = null;
  for (const tx of targetXLines) {
    const d = Math.abs(x - tx);
    if (d < bestDx) {
      bestDx = d;
      snappedX = tx;
      guideX = tx === canvasW / 2 - w / 2 ? canvasW / 2 : tx;
    }
  }
  if (guideX !== null && bestDx <= threshold) guides.push({ axis: 'x', pos: Math.round(guideX) });

  let bestDy = threshold + 1;
  let guideY: number | null = null;
  for (const ty of targetYLines) {
    const d = Math.abs(y - ty);
    if (d < bestDy) {
      bestDy = d;
      snappedY = ty;
      guideY = ty === canvasH / 2 - h / 2 ? canvasH / 2 : ty;
    }
  }
  if (guideY !== null && bestDy <= threshold) guides.push({ axis: 'y', pos: Math.round(guideY) });

  return { x: Math.round(snappedX), y: Math.round(snappedY), guides };
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function drawPolygonPath(ctx: CanvasRenderingContext2D, sides: number, cx: number, cy: number, rx: number, ry: number, innerRatio = 1) {
  ctx.beginPath();
  const step = Math.PI / sides;
  const totalPts = innerRatio < 1 ? sides * 2 : sides;
  for (let i = 0; i < totalPts; i++) {
    const rMult = innerRatio < 1 && i % 2 === 1 ? innerRatio : 1;
    const angle = (innerRatio < 1 ? i * step : i * ((Math.PI * 2) / sides)) - Math.PI / 2;
    const px = cx + Math.cos(angle) * rx * rMult;
    const py = cy + Math.sin(angle) * ry * rMult;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Composites all visible Photoshop/Lightroom/Illustrator/Designer layers onto a 2D Canvas.
 */
export function compositeDocumentToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  doc: { backgroundColor: string; layers: PicsLayer[] },
  imageCache: Map<string, HTMLImageElement>,
  options?: { drawCheckerboard?: boolean }
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (options?.drawCheckerboard && doc.backgroundColor === 'transparent') {
    const cell = 24;
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#1e293b' : '#0f172a';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  } else if (doc.backgroundColor && doc.backgroundColor !== 'transparent') {
    ctx.fillStyle = doc.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;

    ctx.save();
    ctx.globalAlpha = clampNum(layer.opacity, 0, 1);
    ctx.globalCompositeOperation = layer.blendMode || 'source-over';
    ctx.filter = buildLightroomCssFilter(layer.lightroom);

    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    ctx.translate(cx, cy);
    if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
    if (layer.flipX || layer.flipY) ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);

    const hw = layer.width / 2;
    const hh = layer.height / 2;

    if ((layer.kind === 'raster' || layer.kind === 'ai-generated') && layer.imageDataUrl) {
      const img = imageCache.get(layer.imageDataUrl);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -hw, -hh, layer.width, layer.height);
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.fillRect(-hw, -hh, layer.width, layer.height);
      }
    } else if (layer.kind === 'vector') {
      if (layer.gradient?.enabled) {
        const rad = ((layer.gradient.angle || 135) * Math.PI) / 180;
        const gx = Math.cos(rad) * hw;
        const gy = Math.sin(rad) * hh;
        const grad = ctx.createLinearGradient(-gx, -gy, gx, gy);
        grad.addColorStop(0, layer.gradient.from);
        grad.addColorStop(1, layer.gradient.to);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = layer.fill || '#06b6d4';
      }
      ctx.strokeStyle = layer.stroke || 'transparent';
      ctx.lineWidth = layer.strokeWidth || 0;

      const shape = layer.shapeKind || 'rect';
      if (shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
        ctx.fill();
        if (ctx.lineWidth > 0 && layer.stroke && layer.stroke !== 'transparent') ctx.stroke();
      } else if (shape === 'star') {
        drawPolygonPath(ctx, 5, 0, 0, hw, hh, 0.45);
        ctx.fill();
        if (ctx.lineWidth > 0 && layer.stroke && layer.stroke !== 'transparent') ctx.stroke();
      } else if (shape === 'polygon') {
        drawPolygonPath(ctx, 6, 0, 0, hw, hh, 1);
        ctx.fill();
        if (ctx.lineWidth > 0 && layer.stroke && layer.stroke !== 'transparent') ctx.stroke();
      } else if (shape === 'path' && layer.points && layer.points.length > 1) {
        ctx.beginPath();
        layer.points.forEach((pt, idx) => {
          const px = pt.x - hw;
          const py = pt.y - hh;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = layer.stroke && layer.stroke !== 'transparent' ? layer.stroke : layer.fill || '#06b6d4';
        ctx.lineWidth = Math.max(2, layer.strokeWidth || 6);
        ctx.stroke();
      } else {
        const radius = shape === 'badge' ? Math.min(hw, hh) : clampNum(layer.cornerRadius || 0, 0, Math.min(hw, hh));
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, layer.width, layer.height, radius);
        ctx.fill();
        if (ctx.lineWidth > 0 && layer.stroke && layer.stroke !== 'transparent') ctx.stroke();
      }
    } else if (layer.kind === 'text') {
      ctx.filter = 'none';
      const fontSize = Math.max(12, layer.fontSize || 48);
      const fontWeight = layer.fontWeight || '800';
      const family = layer.fontFamily || 'Inter, system-ui, sans-serif';
      ctx.font = `${fontWeight} ${fontSize}px ${family}`;
      ctx.textAlign = layer.textAlign || 'center';
      ctx.textBaseline = 'middle';

      const textStr = layer.text || 'Master Design';
      const lines = textStr.split('\n');
      const lh = fontSize * 1.24;

      if (layer.bgPillColor && layer.bgPillColor !== 'transparent') {
        ctx.fillStyle = layer.bgPillColor;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.bgPillRadius ?? 18);
        ctx.fill();
      }

      if (layer.shadowBlur && layer.shadowBlur > 0) {
        ctx.shadowBlur = layer.shadowBlur;
        ctx.shadowColor = layer.shadowColor || 'rgba(0,0,0,0.65)';
        ctx.shadowOffsetY = Math.round(layer.shadowBlur * 0.25);
      }

      ctx.fillStyle = layer.textColor || '#ffffff';
      const tx = layer.textAlign === 'left' ? -hw + 14 : layer.textAlign === 'right' ? hw - 14 : 0;
      const startY = -((lines.length - 1) * lh) / 2;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, tx, startY + idx * lh, layer.width - 16);
      });
    }

    // Layer-level Lightroom Vignette overlay
    const mergedLr = blendLightroomWithLut(layer.lightroom);
    if (mergedLr.vignette > 0 && (layer.kind === 'raster' || layer.kind === 'ai-generated')) {
      ctx.filter = 'none';
      const grad = ctx.createRadialGradient(0, 0, Math.min(hw, hh) * 0.35, 0, 0, Math.max(hw, hh) * 1.1);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${((mergedLr.vignette / 100) * 0.78).toFixed(2)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, layer.width, layer.height);
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Generates an Adobe Illustrator-compatible SVG preserving vector shapes, gradients, text & raster layers.
 */
export function exportDocumentAsSvg(doc: {
  title: string;
  width: number;
  height: number;
  backgroundColor: string;
  layers: PicsLayer[];
}): string {
  const defs: string[] = [];
  const body: string[] = [];

  if (doc.backgroundColor && doc.backgroundColor !== 'transparent') {
    body.push(`<rect x="0" y="0" width="${doc.width}" height="${doc.height}" fill="${escapeXml(doc.backgroundColor)}" />`);
  }

  doc.layers.forEach((layer, idx) => {
    if (!layer.visible || layer.opacity <= 0) return;
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    const transforms: string[] = [];
    if (layer.rotation) transforms.push(`rotate(${layer.rotation} ${cx} ${cy})`);
    const transformAttr = transforms.length ? ` transform="${transforms.join(' ')}"` : '';
    const opacityAttr = layer.opacity < 1 ? ` opacity="${layer.opacity.toFixed(2)}"` : '';
    const filterCss = buildLightroomCssFilter(layer.lightroom);
    const styleAttr = filterCss ? ` style="mix-blend-mode:${layer.blendMode === 'source-over' ? 'normal' : layer.blendMode};filter:${escapeXml(filterCss)};"` : '';

    if ((layer.kind === 'raster' || layer.kind === 'ai-generated') && layer.imageDataUrl) {
      body.push(
        `<image href="${escapeXml(layer.imageDataUrl)}" x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="none"${opacityAttr}${transformAttr}${styleAttr} />`
      );
      return;
    }

    if (layer.kind === 'vector') {
      let fillVal = escapeXml(layer.fill || '#06b6d4');
      if (layer.gradient?.enabled) {
        const gradId = `mpic-grad-${idx}`;
        defs.push(
          `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeXml(layer.gradient.from)}" /><stop offset="100%" stop-color="${escapeXml(layer.gradient.to)}" /></linearGradient>`
        );
        fillVal = `url(#${gradId})`;
      }
      const strokeAttr = layer.stroke && layer.stroke !== 'transparent' ? ` stroke="${escapeXml(layer.stroke)}" stroke-width="${layer.strokeWidth || 2}"` : '';

      if (layer.shapeKind === 'ellipse') {
        body.push(
          `<ellipse cx="${cx}" cy="${cy}" rx="${layer.width / 2}" ry="${layer.height / 2}" fill="${fillVal}"${strokeAttr}${opacityAttr}${transformAttr} />`
        );
      } else if (layer.shapeKind === 'path' && layer.points && layer.points.length > 1) {
        const d = layer.points
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${Math.round(layer.x + p.x)} ${Math.round(layer.y + p.y)}`)
          .join(' ');
        const pStroke = escapeXml(layer.stroke && layer.stroke !== 'transparent' ? layer.stroke : layer.fill || '#06b6d4');
        body.push(
          `<path d="${d}" fill="none" stroke="${pStroke}" stroke-width="${Math.max(2, layer.strokeWidth || 6)}" stroke-linecap="round" stroke-linejoin="round"${opacityAttr}${transformAttr} />`
        );
      } else if (layer.shapeKind === 'star' || layer.shapeKind === 'polygon') {
        const sides = layer.shapeKind === 'star' ? 5 : 6;
        const inner = layer.shapeKind === 'star' ? 0.45 : 1;
        const pts: string[] = [];
        const total = inner < 1 ? sides * 2 : sides;
        const step = Math.PI / sides;
        for (let i = 0; i < total; i++) {
          const rm = inner < 1 && i % 2 === 1 ? inner : 1;
          const ang = (inner < 1 ? i * step : i * ((Math.PI * 2) / sides)) - Math.PI / 2;
          pts.push(`${Math.round(cx + Math.cos(ang) * (layer.width / 2) * rm)},${Math.round(cy + Math.sin(ang) * (layer.height / 2) * rm)}`);
        }
        body.push(`<polygon points="${pts.join(' ')}" fill="${fillVal}"${strokeAttr}${opacityAttr}${transformAttr} />`);
      } else {
        const rx = layer.shapeKind === 'badge' ? Math.min(layer.width, layer.height) / 2 : layer.cornerRadius || 0;
        body.push(
          `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${rx}" fill="${fillVal}"${strokeAttr}${opacityAttr}${transformAttr} />`
        );
      }
      return;
    }

    if (layer.kind === 'text') {
      const fSize = layer.fontSize || 48;
      const anchor = layer.textAlign === 'left' ? 'start' : layer.textAlign === 'right' ? 'end' : 'middle';
      const tx = layer.textAlign === 'left' ? layer.x + 14 : layer.textAlign === 'right' ? layer.x + layer.width - 14 : cx;
      const lines = (layer.text || '').split('\n');
      const pill =
        layer.bgPillColor && layer.bgPillColor !== 'transparent'
          ? `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${layer.bgPillRadius ?? 18}" fill="${escapeXml(layer.bgPillColor)}" />`
          : '';
      const textEls = lines
        .map(
          (ln, li) =>
            `<text x="${tx}" y="${cy + (li - (lines.length - 1) / 2) * (fSize * 1.24)}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escapeXml(layer.fontFamily || 'Inter, sans-serif')}" font-size="${fSize}" font-weight="${layer.fontWeight || '800'}" fill="${escapeXml(layer.textColor || '#ffffff')}">${escapeXml(ln)}</text>`
        )
        .join('');
      body.push(`<g${opacityAttr}${transformAttr}>${pill}${textEls}</g>`);
    }
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.width} ${doc.height}" width="${doc.width}" height="${doc.height}">\n  <title>${escapeXml(doc.title)}</title>\n  <defs>\n    ${defs.join('\n    ')}\n  </defs>\n  ${body.join('\n  ')}\n</svg>`;
}

/**
 * Generates rich deterministic SVG Data URI artwork for Lightroom RAW / Illustrator / Designer starters
 * (works identically in browser & Node SSR with zero broken external image links).
 */
export function buildSampleArtSvgDataUrl(theme: 'alpine-sunset' | 'product-studio' | 'cyber-portrait'): string {
  let svg = '';
  if (theme === 'alpine-sunset') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="48%" stop-color="#6d28d9"/><stop offset="78%" stop-color="#f97316"/><stop offset="100%" stop-color="#fde047"/></linearGradient><radialGradient id="sun" cx="52%" cy="56%" r="28%"><stop offset="0%" stop-color="#fff7ed"/><stop offset="40%" stop-color="#fb923c" stop-opacity="0.8"/><stop offset="100%" stop-color="#f97316" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="800" fill="url(#sky)"/><circle cx="624" cy="448" r="240" fill="url(#sun)"/><circle cx="624" cy="448" r="78" fill="#fef08a"/><path d="M0 580 L190 420 L360 510 L580 340 L790 490 L980 385 L1200 540 L1200 800 L0 800 Z" fill="#1e1b4b"/><path d="M0 640 L260 510 L480 610 L740 470 L1020 600 L1200 520 L1200 800 L0 800 Z" fill="#0f172a"/><ellipse cx="624" cy="705" rx="340" ry="38" fill="#fb923c" fill-opacity="0.22"/></svg>`;
  } else if (theme === 'cyber-portrait') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#050814"/><stop offset="50%" stop-color="#0e7490"/><stop offset="100%" stop-color="#701a75"/></linearGradient></defs><rect width="1000" height="1000" fill="url(#bg)"/><circle cx="500" cy="430" r="240" fill="#22d3ee" fill-opacity="0.18"/><circle cx="500" cy="390" r="130" fill="#0f172a" stroke="#06b6d4" stroke-width="6"/><path d="M290 860 C310 610 690 610 710 860 Z" fill="#0f172a" stroke="#f43f5e" stroke-width="5"/><rect x="380" y="345" width="240" height="58" rx="28" fill="#06b6d4" fill-opacity="0.9"/></svg>`;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><defs><linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#090d16"/><stop offset="55%" stop-color="#0c4a6e"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient><linearGradient id="orb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><rect width="1080" height="1080" fill="url(#pbg)"/><circle cx="540" cy="520" r="290" fill="url(#orb)" fill-opacity="0.24"/><rect x="340" y="320" width="400" height="400" rx="88" fill="#0f172a" stroke="url(#orb)" stroke-width="10"/><circle cx="540" cy="520" r="110" fill="url(#orb)"/></svg>`;
  }
  const encoded = typeof btoa !== 'undefined'
    ? btoa(unescape(encodeURIComponent(svg)))
    : Buffer.from(svg, 'utf-8').toString('base64');
  return `data:image/svg+xml;base64,${encoded}`;
}

export function serializePicsProjectJson(proj: PicsProjectData): string {
  return JSON.stringify(proj, null, 2);
}

export function parsePicsProjectJson(raw: string): PicsProjectData | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.layers)) return null;
    return {
      version: Number(parsed.version) || 1,
      title: String(parsed.title || 'Untitled Design'),
      width: Math.max(200, Number(parsed.width) || 1080),
      height: Math.max(200, Number(parsed.height) || 1080),
      backgroundColor: String(parsed.backgroundColor || '#0b1020'),
      layers: parsed.layers.map((l: any) => ({
        ...l,
        lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS, ...(l.lightroom || {}) },
      })),
      aiHistory: Array.isArray(parsed.aiHistory) ? parsed.aiHistory : [],
    };
  } catch {
    return null;
  }
}
