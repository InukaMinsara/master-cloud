import {
  buildConnectorPath,
  buildShapeOutlinePaths,
  getElementBounds,
  resolveConnectorEndpoints,
  smoothFreehandPath,
} from './drawGeometry';
import { createDefaultStyle, genDrawId } from './drawTemplates';
import {
  AnchorSide,
  ConnectorMarker,
  DrawElement,
  DrawFontFamily,
  DrawPageTab,
  MasterDrawDocumentTab,
} from './types';
import { SlideItem } from '@/features/slides/types';
import { genSlideId } from '@/features/slides/slidesThemes';

const escXml = (s: string = ''): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export function resolveFontFamilyCss(family?: DrawFontFamily): string {
  switch (family) {
    case 'mono':
      return '"JetBrains Mono", "Fira Code", Consolas, monospace';
    case 'hand':
      return '"Comic Sans MS", "Segoe Print", "Bradley Hand", cursive, sans-serif';
    default:
      return 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  }
}

export function getStrokeDashArray(style: 'solid' | 'dashed' | 'dotted', width: number): string | undefined {
  if (style === 'dashed') return `${Math.max(6, width * 3.5)} ${Math.max(4, width * 2.2)}`;
  if (style === 'dotted') return `${Math.max(1.5, width)} ${Math.max(4, width * 2.5)}`;
  return undefined;
}

export function computeDiagramBoundingBox(page: DrawPageTab, padding = 48) {
  const visible = page.elements.filter((el) => el.visible !== false);
  if (visible.length === 0) {
    return { minX: 0, minY: 0, width: 960, height: 600 };
  }
  const map = new Map(visible.map((e) => [e.id, e]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of visible) {
    const b = getElementBounds(el, map);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return {
    minX: Math.floor(minX - padding),
    minY: Math.floor(minY - padding),
    width: Math.max(240, Math.ceil(maxX - minX + padding * 2)),
    height: Math.max(180, Math.ceil(maxY - minY + padding * 2)),
  };
}

function markerIdFor(marker: ConnectorMarker | undefined, color: string, end: 'start' | 'end'): string | undefined {
  if (!marker || marker === 'none') return undefined;
  const cleanColor = color.replace(/[^a-zA-Z0-9]/g, '');
  return `m_${marker}_${end}_${cleanColor}`;
}

export class DrawConverters {
  /**
   * Generate a self-contained, standards-compliant SVG string for export, Docs, or Slides embedding.
   */
  static exportSvgString(
    page: DrawPageTab,
    title: string = 'Master Draw Diagram',
    options?: { includeBackground?: boolean; padding?: number }
  ): string {
    const includeBg = options?.includeBackground ?? true;
    const padding = options?.padding ?? 48;
    const box = computeDiagramBoundingBox(page, padding);
    const visible = [...page.elements]
      .filter((el) => el.visible !== false)
      .sort((a, b) => a.zIndex - b.zIndex);
    const map = new Map(visible.map((e) => [e.id, e]));

    // Collect distinct connector marker defs
    const markerDefs = new Map<string, string>();
    for (const el of visible) {
      if (el.type !== 'connector') continue;
      const stroke = el.style.stroke || '#475569';
      (['start', 'end'] as const).forEach((pos) => {
        const mType = pos === 'start' ? el.startMarker : el.endMarker;
        const mId = markerIdFor(mType, stroke, pos);
        if (!mId || markerDefs.has(mId)) return;
        const orient = pos === 'start' ? 'auto-start-reverse' : 'auto';
        if (mType === 'arrow') {
          markerDefs.set(
            mId,
            `<marker id="${mId}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="${orient}"><path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${escXml(stroke)}" /></marker>`
          );
        } else if (mType === 'open-arrow') {
          markerDefs.set(
            mId,
            `<marker id="${mId}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="${orient}"><path d="M 1.5 1.5 L 8.5 5 L 1.5 8.5" fill="none" stroke="${escXml(stroke)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></marker>`
          );
        } else if (mType === 'diamond') {
          markerDefs.set(
            mId,
            `<marker id="${mId}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="${orient}"><path d="M 1 6 L 6 2 L 11 6 L 6 10 z" fill="${escXml(stroke)}" /></marker>`
          );
        } else if (mType === 'dot') {
          markerDefs.set(
            mId,
            `<marker id="${mId}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6"><circle cx="5" cy="5" r="3.5" fill="${escXml(stroke)}" /></marker>`
          );
        }
      });
    }

    const svgBodyParts: string[] = [];

    for (const el of visible) {
      const dash = getStrokeDashArray(el.style.strokeStyle, el.style.strokeWidth);
      const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
      const opacityAttr = el.style.opacity < 1 ? ` opacity="${el.style.opacity}"` : '';

      if (el.type === 'connector') {
        const { start, end, startDir, endDir } = resolveConnectorEndpoints(el, map);
        const { path, labelPos } = buildConnectorPath(start, end, startDir, endDir, el.routing || 'orthogonal');
        const mStart = markerIdFor(el.startMarker, el.style.stroke, 'start');
        const mEnd = markerIdFor(el.endMarker, el.style.stroke, 'end');
        svgBodyParts.push(
          `<g${opacityAttr}>` +
            `<path d="${path}" fill="none" stroke="${escXml(el.style.stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}` +
            (mStart ? ` marker-start="url(#${mStart})"` : '') +
            (mEnd ? ` marker-end="url(#${mEnd})"` : '') +
            ` />` +
            (el.text
              ? `<rect x="${(labelPos.x - Math.max(24, el.text.length * 4 + 8)).toFixed(1)}" y="${(labelPos.y - 11).toFixed(1)}" width="${Math.max(48, el.text.length * 8 + 16).toFixed(1)}" height="22" rx="6" fill="${escXml(page.backgroundColor || '#ffffff')}" stroke="${escXml(el.style.stroke)}" stroke-width="1" opacity="0.95" />` +
                `<text x="${labelPos.x.toFixed(1)}" y="${(labelPos.y + 4).toFixed(1)}" text-anchor="middle" font-family="${escXml(resolveFontFamilyCss(el.style.fontFamily))}" font-size="${el.style.fontSize}" font-weight="600" fill="${escXml(el.style.textColor || el.style.stroke)}">${escXml(el.text)}</text>`
              : '') +
            `</g>`
        );
        continue;
      }

      if (el.type === 'freehand' && el.points && el.points.length > 0) {
        const d = smoothFreehandPath(el.points);
        svgBodyParts.push(
          `<path d="${d}" fill="none" stroke="${escXml(el.style.stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${opacityAttr}${dashAttr} />`
        );
        continue;
      }

      const cx = el.width / 2;
      const cy = el.height / 2;
      const transform = el.rotation
        ? `translate(${el.x.toFixed(1)} ${el.y.toFixed(1)}) rotate(${el.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})`
        : `translate(${el.x.toFixed(1)} ${el.y.toFixed(1)})`;

      if (el.type === 'image' && el.imageSrc) {
        svgBodyParts.push(
          `<g transform="${transform}"${opacityAttr}><image href="${escXml(el.imageSrc)}" width="${el.width}" height="${el.height}" preserveAspectRatio="xMidYMid meet" /></g>`
        );
        continue;
      }

      const { fillPath, strokePath, detailPath } = buildShapeOutlinePaths(el, page.renderStyle);
      const lines = (el.text || '').split('\n');
      const fontCss = resolveFontFamilyCss(el.style.fontFamily);
      const lineHeight = el.style.fontSize * 1.35;

      let textSvg = '';
      if (lines.some((l) => l.trim().length > 0)) {
        const startY =
          el.type === 'frame'
            ? 22
            : el.type === 'actor'
            ? el.height + 16
            : cy - ((lines.length - 1) * lineHeight) / 2 + el.style.fontSize * 0.36;
        const anchorX =
          el.style.textAlign === 'left' ? 14 : el.style.textAlign === 'right' ? el.width - 14 : cx;
        const textAnchor =
          el.style.textAlign === 'left' ? 'start' : el.style.textAlign === 'right' ? 'end' : 'middle';
        const tspans = lines
          .map(
            (ln, idx) =>
              `<tspan x="${anchorX.toFixed(1)}" dy="${idx === 0 ? 0 : lineHeight.toFixed(1)}">${escXml(ln || ' ')}</tspan>`
          )
          .join('');
        textSvg = `<text x="${anchorX.toFixed(1)}" y="${startY.toFixed(1)}" text-anchor="${textAnchor}" font-family="${escXml(fontCss)}" font-size="${el.style.fontSize}" font-weight="${el.style.fontWeight === 'bold' ? '700' : el.style.fontWeight === 'semibold' ? '600' : '400'}" fill="${escXml(el.style.textColor)}">${tspans}</text>`;
      }

      const filterAttr = el.style.shadow ? ' filter="url(#draw_shadow)"' : '';
      const fillSvg =
        el.type !== 'text' && fillPath
          ? `<path d="${fillPath}" fill="${escXml(el.style.fill)}" stroke="none"${filterAttr} />`
          : '';
      const strokeSvg =
        el.type !== 'text' && strokePath
          ? `<path d="${strokePath}" fill="none" stroke="${escXml(el.style.stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} />`
          : '';
      const detailSvg = detailPath
        ? `<path d="${detailPath}" fill="none" stroke="${escXml(el.style.stroke)}" stroke-width="${Math.max(1.2, el.style.strokeWidth * 0.85)}" />`
        : '';

      svgBodyParts.push(`<g transform="${transform}"${opacityAttr}>${fillSvg}${strokeSvg}${detailSvg}${textSvg}</g>`);
    }

    const bgRect = includeBg
      ? `<rect x="${box.minX}" y="${box.minY}" width="${box.width}" height="${box.height}" fill="${escXml(page.backgroundColor || '#ffffff')}" />`
      : '';

    return (
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.minX} ${box.minY} ${box.width} ${box.height}" width="${box.width}" height="${box.height}" role="img" aria-label="${escXml(title)}">\n` +
      `  <defs>\n` +
      `    <filter id="draw_shadow" x="-15%" y="-15%" width="130%" height="135%">\n` +
      `      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.10" />\n` +
      `    </filter>\n` +
      `    ${Array.from(markerDefs.values()).join('\n    ')}\n` +
      `  </defs>\n` +
      `  ${bgRect}\n` +
      `  ${svgBodyParts.join('\n  ')}\n` +
      `</svg>`
    );
  }

  /**
   * Render diagram SVG cleanly onto a high-DPI offscreen Canvas and resolve PNG Blob.
   */
  static async exportPngBlob(
    page: DrawPageTab,
    title: string,
    options?: { scale?: number; includeBackground?: boolean }
  ): Promise<Blob> {
    const scale = options?.scale ?? 2;
    const includeBackground = options?.includeBackground ?? true;
    const svg = this.exportSvgString(page, title, { includeBackground, padding: 48 });
    const box = computeDiagramBoundingBox(page, 48);

    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed rasterizing diagram SVG'));
        el.src = url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(box.width * scale));
      canvas.height = Math.max(1, Math.round(box.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.scale(scale, scale);
      if (includeBackground) {
        ctx.fillStyle = page.backgroundColor || '#ffffff';
        ctx.fillRect(0, 0, box.width, box.height);
      }
      ctx.drawImage(img, 0, 0, box.width, box.height);

      return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Failed generating PNG blob'));
          },
          'image/png',
          1.0
        );
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  static exportMdrawBlob(tab: MasterDrawDocumentTab): Blob {
    const payload = JSON.stringify(
      {
        format: 'mdraw',
        version: '1.0',
        title: tab.title,
        activeThemeId: tab.activeThemeId,
        pages: tab.pages,
        author: tab.author,
        updatedAt: new Date().toISOString(),
      },
      null,
      2
    );
    return new Blob([payload], { type: 'application/x-master-draw' });
  }

  /**
   * Parse basic SVG shapes/lines/text into editable Master Draw elements.
   */
  static importSvgToElements(svgText: string): DrawElement[] {
    if (typeof DOMParser === 'undefined') return [];
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const elements: DrawElement[] = [];
    let z = 1;

    const nodes = doc.querySelectorAll('rect, circle, ellipse, line, text');
    nodes.forEach((node) => {
      const tag = node.tagName.toLowerCase();
      const fill = node.getAttribute('fill') || '#fdf2f8';
      const stroke = node.getAttribute('stroke') || '#db2777';
      const strokeWidth = parseFloat(node.getAttribute('stroke-width') || '2') || 2;

      if (tag === 'rect') {
        const w = parseFloat(node.getAttribute('width') || '0');
        const h = parseFloat(node.getAttribute('height') || '0');
        // Skip full-canvas background rect
        if (w <= 0 || h <= 0 || (w > 2000 && h > 2000)) return;
        const rx = parseFloat(node.getAttribute('rx') || '0') || 0;
        elements.push({
          id: genDrawId('svg_rect'),
          type: rx > 2 ? 'rounded-rect' : 'rect',
          x: parseFloat(node.getAttribute('x') || '80') || 80,
          y: parseFloat(node.getAttribute('y') || '80') || 80,
          width: w,
          height: h,
          rotation: 0,
          zIndex: z++,
          text: '',
          style: createDefaultStyle({
            fill: fill === 'none' ? 'transparent' : fill,
            stroke: stroke === 'none' ? 'transparent' : stroke,
            strokeWidth,
            borderRadius: rx,
            shadow: false,
          }),
        });
      } else if (tag === 'circle' || tag === 'ellipse') {
        const cx = parseFloat(node.getAttribute('cx') || '120') || 120;
        const cy = parseFloat(node.getAttribute('cy') || '120') || 120;
        const rx = parseFloat(node.getAttribute('rx') || node.getAttribute('r') || '40') || 40;
        const ry = parseFloat(node.getAttribute('ry') || node.getAttribute('r') || '40') || 40;
        elements.push({
          id: genDrawId('svg_ell'),
          type: 'ellipse',
          x: cx - rx,
          y: cy - ry,
          width: rx * 2,
          height: ry * 2,
          rotation: 0,
          zIndex: z++,
          text: '',
          style: createDefaultStyle({
            fill: fill === 'none' ? 'transparent' : fill,
            stroke: stroke === 'none' ? '#db2777' : stroke,
            strokeWidth,
            shadow: false,
          }),
        });
      } else if (tag === 'line') {
        elements.push({
          id: genDrawId('svg_line'),
          type: 'connector',
          x: parseFloat(node.getAttribute('x1') || '100') || 100,
          y: parseFloat(node.getAttribute('y1') || '100') || 100,
          x2: parseFloat(node.getAttribute('x2') || '260') || 260,
          y2: parseFloat(node.getAttribute('y2') || '100') || 100,
          width: 0,
          height: 0,
          rotation: 0,
          zIndex: z++,
          text: '',
          routing: 'straight',
          fromAnchor: 'auto' as AnchorSide,
          toAnchor: 'auto' as AnchorSide,
          startMarker: 'none',
          endMarker: 'arrow',
          style: createDefaultStyle({
            fill: 'transparent',
            stroke: stroke === 'none' ? '#475569' : stroke,
            strokeWidth,
            shadow: false,
          }),
        });
      } else if (tag === 'text') {
        const txt = (node.textContent || '').trim();
        if (!txt) return;
        elements.push({
          id: genDrawId('svg_txt'),
          type: 'text',
          x: parseFloat(node.getAttribute('x') || '100') || 100,
          y: Math.max(20, (parseFloat(node.getAttribute('y') || '100') || 100) - 18),
          width: Math.max(120, txt.length * 8 + 20),
          height: 34,
          rotation: 0,
          zIndex: z++,
          text: txt,
          style: createDefaultStyle({
            fill: 'transparent',
            stroke: 'transparent',
            shadow: false,
            textColor: fill !== 'none' ? fill : '#0f172a',
            fontSize: parseFloat(node.getAttribute('font-size') || '14') || 14,
          }),
        });
      }
    });

    return elements;
  }

  /**
   * Build embedded Master Docs HTML wrapper containing high-res SVG data URI figure
   */
  static buildDocsEmbedHtml(page: DrawPageTab, title: string): string {
    const svg = this.exportSvgString(page, title, { includeBackground: true, padding: 36 });
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return (
      `<h2>${escXml(title)} — ${escXml(page.name)}</h2>` +
      `<figure style="margin:16px 0;padding:16px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;text-align:center;">` +
      `<img src="${dataUri}" alt="${escXml(title)}" style="max-width:100%;height:auto;border-radius:8px;" />` +
      `<figcaption style="margin-top:8px;font-size:12px;color:#64748b;">Created with Master Draw Studio (${page.elements.length} vector elements)</figcaption>` +
      `</figure><p><br></p>`
    );
  }

  /**
   * Build a 16:9 Master Slides SlideItem embedding the rendered vector diagram
   */
  static buildSlidesDeckPayload(page: DrawPageTab, title: string): SlideItem[] {
    const svg = this.exportSvgString(page, title, { includeBackground: true, padding: 36 });
    const box = computeDiagramBoundingBox(page, 36);
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

    const maxW = 860;
    const maxH = 390;
    const ratio = Math.min(maxW / box.width, maxH / box.height);
    const drawW = Math.round(box.width * ratio);
    const drawH = Math.round(box.height * ratio);

    return [
      {
        id: genSlideId('slide'),
        title: `${title} (${page.name})`,
        layout: 'title-content',
        background: { mode: 'solid', color: '#ffffff', pattern: 'none' },
        notes: `Vector diagram exported from Master Draw page "${page.name}" (${page.elements.length} elements).`,
        transition: { type: 'fade', durationSec: 0.4 },
        elements: [
          {
            id: genSlideId('el'),
            type: 'text',
            x: 50,
            y: 28,
            width: 860,
            height: 44,
            zIndex: 1,
            text: `${title} — ${page.name}`,
            style: {
              fontSize: 26,
              fontWeight: 'bold',
              color: '#0f172a',
              textAlign: 'left',
            },
          },
          {
            id: genSlideId('el'),
            type: 'image',
            x: Math.round((960 - drawW) / 2),
            y: Math.round(86 + (420 - drawH) / 2),
            width: drawW,
            height: drawH,
            zIndex: 2,
            imageSrc: dataUri,
            imageAlt: `${title} Diagram`,
            style: {
              borderRadius: 10,
              borderColor: '#e2e8f0',
              borderWidth: 1,
              borderStyle: 'solid',
              shadow: 'md',
            },
          },
        ],
      },
    ];
  }

  static printDiagram(page: DrawPageTab, title: string): void {
    const svg = this.exportSvgString(page, title, { includeBackground: true, padding: 40 });
    const win = window.open('', '_blank', 'width=1024,height=768');
    if (!win) return;
    win.document.open();
    win.document.write(
      `<!DOCTYPE html><html><head><title>${escXml(title)} - Print</title><style>body{margin:0;padding:24px;font-family:Inter,sans-serif;background:#fff;display:flex;flex-direction:column;align-items:center;}h1{font-size:16px;margin:0 0 12px;color:#0f172a;}svg{max-width:100%;height:auto;border:1px solid #e2e8f0;border-radius:8px;}@media print{body{padding:0;}h1{margin-bottom:8px;}svg{border:none;}}</style></head><body><h1>${escXml(title)} — ${escXml(page.name)}</h1>${svg}<script>window.onload=()=>{setTimeout(()=>window.print(),150);};</script></body></html>`
    );
    win.document.close();
  }
}
