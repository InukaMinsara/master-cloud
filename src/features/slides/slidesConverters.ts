import JSZip from 'jszip';
import { PresentationDeckTab, SlideItem, SlideElement } from './types';
import {
  SLIDE_CANVAS_WIDTH,
  SLIDE_CANVAS_HEIGHT_16_9,
  SLIDE_CANVAS_HEIGHT_4_3,
  getSlideThemeById,
  genSlideId,
} from './slidesThemes';

// OpenXML uses EMUs (English Metric Units): 1 inch = 914400 EMU, 1 px (96 DPI) = 9525 EMU
const PX_TO_EMU = 9525;
const PT_TO_HUNDREDTH = 100;

const escXml = (s: string = ''): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const hexToRgbHex = (color?: string, fallback: string = '1E293B'): string => {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.slice(1).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const c = trimmed.slice(1).toUpperCase();
    return `${c[0]}${c[0]}${c[1]}${c[1]}${c[2]}${c[2]}`;
  }
  return fallback;
};

const getPresetGeometry = (kind?: string): string => {
  switch (kind) {
    case 'rounded-rect':
    case 'pill':
      return 'roundRect';
    case 'circle':
      return 'ellipse';
    case 'triangle':
      return 'triangle';
    case 'arrow-right':
      return 'rightArrow';
    case 'star':
      return 'star5';
    case 'callout':
      return 'wedgeRoundRectCallout';
    case 'line':
      return 'line';
    default:
      return 'rect';
  }
};

export class SlidesConverters {
  /**
   * Build a genuine OpenXML PowerPoint (.pptx) ZIP archive using JSZip
   */
  static async exportPptxBlob(deck: PresentationDeckTab): Promise<Blob> {
    const zip = new JSZip();
    const theme = getSlideThemeById(deck.themeId);
    const slides = deck.slides;
    const canvasH = deck.aspectRatio === '4:3' ? SLIDE_CANVAS_HEIGHT_4_3 : SLIDE_CANVAS_HEIGHT_16_9;
    const cxEmu = SLIDE_CANVAS_WIDTH * PX_TO_EMU;
    const cyEmu = canvasH * PX_TO_EMU;

    // 1. [Content_Types].xml
    const slideOverrides = slides
      .map(
        (_, i) =>
          `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
      )
      .join('');
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
        `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
        `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
        `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
        `${slideOverrides}` +
        `</Types>`
    );

    // 2. Root _rels/.rels
    zip.folder('_rels')?.file(
      '.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>` +
        `</Relationships>`
    );

    const pptFolder = zip.folder('ppt');
    const pptRels = pptFolder?.folder('_rels');
    const slidesFolder = pptFolder?.folder('slides');
    const slidesRels = slidesFolder?.folder('_rels');

    // 3. ppt/presentation.xml & ppt/_rels/presentation.xml.rels
    const sldIdLst = slides
      .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
      .join('');
    pptFolder?.file(
      'presentation.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
        `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
        `<p:sldIdLst>${sldIdLst}</p:sldIdLst>` +
        `<p:sldSz cx="${cxEmu}" cy="${cyEmu}" type="${deck.aspectRatio === '4:3' ? 'screen4x3' : 'screen16x9'}"/>` +
        `<p:notesSz cx="${cyEmu}" cy="${cxEmu}"/>` +
        `</p:presentation>`
    );

    const relEntries = slides
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
      )
      .join('');
    pptRels?.file(
      'presentation.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>` +
        `${relEntries}` +
        `<Relationship Id="rId${slides.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>` +
        `</Relationships>`
    );

    // 4. Theme, SlideMaster & SlideLayout scaffolding
    pptFolder?.folder('theme')?.file(
      'theme1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escXml(theme.name)}">` +
        `<a:themeElements><a:clrScheme name="Master"><a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="334155"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2><a:accent1><a:srgbClr val="${hexToRgbHex(theme.accentColor)}"/></a:accent1><a:accent2><a:srgbClr val="${hexToRgbHex(theme.accentSecondary)}"/></a:accent2><a:accent3><a:srgbClr val="10B981"/></a:accent3><a:accent4><a:srgbClr val="F59E0B"/></a:accent4><a:accent5><a:srgbClr val="EC4899"/></a:accent5><a:accent6><a:srgbClr val="6366F1"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme>` +
        `<a:fontScheme name="Master"><a:majorFont><a:latin typeface="Inter"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Inter"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>` +
        `<a:fmtScheme name="Master"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>` +
        `</a:themeElements></a:theme>`
    );

    pptFolder?.folder('slideMasters')?.file(
      'slideMaster1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
        `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
        `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
        `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
        `</p:sldMaster>`
    );
    pptFolder?.folder('slideMasters')?.folder('_rels')?.file(
      'slideMaster1.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>` +
        `</Relationships>`
    );

    pptFolder?.folder('slideLayouts')?.file(
      'slideLayout1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">` +
        `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
        `</p:sldLayout>`
    );
    pptFolder?.folder('slideLayouts')?.folder('_rels')?.file(
      'slideLayout1.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>` +
        `</Relationships>`
    );

    // 5. Individual Slides ppt/slides/slideN.xml
    slides.forEach((slide, idx) => {
      const bgHex = hexToRgbHex(slide.background?.color || theme.bgColor, 'FFFFFF');
      const spTreeShapes = [...slide.elements]
        .sort((a, b) => a.zIndex - b.zIndex)
        .map((el, elIdx) => {
          const x = Math.round(el.x * PX_TO_EMU);
          const y = Math.round(el.y * PX_TO_EMU);
          const w = Math.round(Math.max(10, el.width) * PX_TO_EMU);
          const h = Math.round(Math.max(10, el.height) * PX_TO_EMU);
          const rotAttr = el.rotation ? ` rot="${Math.round(el.rotation * 60000)}"` : '';

          if (el.type === 'table' && el.tableData) {
            const colsXml = (el.tableData[0] || ['Col'])
              .map(() => `<a:gridCol w="${Math.round(w / Math.max(1, el.tableData![0].length))}"/>`)
              .join('');
            const rowsXml = el.tableData
              .map((row) => {
                const cells = row
                  .map(
                    (cell) =>
                      `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200"/><a:t>${escXml(cell)}</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc>`
                  )
                  .join('');
                return `<a:tr h="${Math.round(h / Math.max(1, el.tableData!.length))}">${cells}</a:tr>`;
              })
              .join('');
            return (
              `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${elIdx + 2}" name="Table ${elIdx + 1}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
              `<p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></p:xfrm>` +
              `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${colsXml}</a:tblGrid>${rowsXml}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
            );
          }

          const prstGeom = el.type === 'shape' ? getPresetGeometry(el.shapeKind) : 'rect';
          const fillXml = el.style.backgroundColor
            ? `<a:solidFill><a:srgbClr val="${hexToRgbHex(el.style.backgroundColor)}"/></a:solidFill>`
            : '<a:noFill/>';
          const lnXml =
            el.style.borderWidth && el.style.borderColor
              ? `<a:ln w="${el.style.borderWidth * PX_TO_EMU}"><a:solidFill><a:srgbClr val="${hexToRgbHex(el.style.borderColor)}"/></a:solidFill></a:ln>`
              : '<a:ln><a:noFill/></a:ln>';

          const rawText =
            el.type === 'chart'
              ? `${el.chartTitle || 'Chart'}\n${(el.chartData || []).map((d) => `${d.label}: ${d.value}`).join(' | ')}`
              : el.text || '';
          const fontSz = Math.round((el.style.fontSize || 16) * PT_TO_HUNDREDTH);
          const colorHex = hexToRgbHex(el.style.color || theme.bodyColor, '1E293B');
          const alignAttr =
            el.style.textAlign === 'center' ? 'ctr' : el.style.textAlign === 'right' ? 'r' : el.style.textAlign === 'justify' ? 'just' : 'l';
          const boldAttr = el.style.fontWeight === 'bold' || el.style.fontWeight === 'extrabold' ? ' b="1"' : '';
          const italicAttr = el.style.fontStyle === 'italic' ? ' i="1"' : '';

          const paragraphs = rawText
            .split('\n')
            .map(
              (line) =>
                `<a:p><a:pPr algn="${alignAttr}"/><a:r><a:rPr lang="en-US" sz="${fontSz}"${boldAttr}${italicAttr}><a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill></a:rPr><a:t>${escXml(line)}</a:t></a:r></a:p>`
            )
            .join('');

          return (
            `<p:sp>` +
            `<p:nvSpPr><p:cNvPr id="${elIdx + 2}" name="Shape ${elIdx + 1}"/><p:cNvSpPr${el.type === 'text' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr>` +
            `<p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="${prstGeom}"><a:avLst/></a:prstGeom>${fillXml}${lnXml}</p:spPr>` +
            `<p:txBody><a:bodyPr wrap="square" anchor="${el.style.verticalAlign === 'middle' ? 'ctr' : el.style.verticalAlign === 'bottom' ? 'b' : 't'}"/><a:lstStyle/>${paragraphs}</p:txBody>` +
            `</p:sp>`
          );
        })
        .join('');

      slidesFolder?.file(
        `slide${idx + 1}.xml`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
          `<p:cSld>` +
          `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` +
          `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${spTreeShapes}</p:spTree>` +
          `</p:cSld>` +
          `</p:sld>`
      );

      slidesRels?.file(
        `slide${idx + 1}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
          `</Relationships>`
      );
    });

    return await zip.generateAsync({ type: 'blob' });
  }

  /**
   * Parse an incoming .pptx OpenXML file into Master Slides deck JSON
   */
  static async importPptx(fileOrBlob: Blob | ArrayBuffer): Promise<{ title?: string; slides: SlideItem[] }> {
    const zip = await JSZip.loadAsync(fileOrBlob);
    const slidePaths = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
        const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
        return na - nb;
      });

    if (slidePaths.length === 0) {
      throw new Error('No slides found inside .pptx file');
    }

    const parser = new DOMParser();
    const slides: SlideItem[] = [];

    for (let i = 0; i < slidePaths.length; i++) {
      const xmlStr = await zip.file(slidePaths[i])!.async('text');
      const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
      const elements: SlideElement[] = [];

      // Read background hex if available
      let bgHex = '#ffffff';
      const bgClr = xmlDoc.querySelector('bg srgbClr');
      const bgVal = bgClr?.getAttribute('val');
      if (bgVal && /^[0-9a-f]{6}$/i.test(bgVal)) {
        bgHex = `#${bgVal}`;
      }

      const shapes = Array.from(xmlDoc.getElementsByTagName('p:sp'));
      shapes.forEach((sp, idx) => {
        const off = sp.getElementsByTagName('a:off')[0];
        const ext = sp.getElementsByTagName('a:ext')[0];
        const xPx = off ? Math.round(Number(off.getAttribute('x') || 0) / PX_TO_EMU) : 80;
        const yPx = off ? Math.round(Number(off.getAttribute('y') || 0) / PX_TO_EMU) : 80 + idx * 60;
        const wPx = ext ? Math.round(Number(ext.getAttribute('cx') || 0) / PX_TO_EMU) : 400;
        const hPx = ext ? Math.round(Number(ext.getAttribute('cy') || 0) / PX_TO_EMU) : 90;

        const paras = Array.from(sp.getElementsByTagName('a:p')).map((p) =>
          Array.from(p.getElementsByTagName('a:t'))
            .map((t) => t.textContent || '')
            .join('')
        );
        const text = paras.join('\n').trim();
        if (!text && !sp.getElementsByTagName('a:solidFill').length) return;

        elements.push({
          id: genSlideId('imp'),
          type: 'text',
          x: Math.max(0, Math.min(860, xPx)),
          y: Math.max(0, Math.min(480, yPx)),
          width: Math.max(80, Math.min(900, wPx || 520)),
          height: Math.max(40, Math.min(460, hPx || 100)),
          zIndex: idx + 1,
          text: text || 'Imported Text',
          style: {
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: idx === 0 ? 30 : 18,
            fontWeight: idx === 0 ? 'bold' : 'normal',
            color: bgHex.toLowerCase() === '#ffffff' ? '#0f172a' : '#f8fafc',
            textAlign: 'left',
            padding: 10,
          },
        });
      });

      slides.push({
        id: genSlideId('slide'),
        title: `Slide ${i + 1}`,
        layout: 'blank',
        background: { mode: 'solid', color: bgHex, pattern: 'none' },
        elements,
        notes: '',
        hidden: false,
        transition: { type: 'fade', durationSec: 0.4 },
      });
    }

    return { slides };
  }

  /**
   * Print / Save slides deck as PDF handout via clean browser print sheet
   */
  static printSlidesDeck(deck: PresentationDeckTab): void {
    const theme = getSlideThemeById(deck.themeId);
    const slidesHtml = deck.slides
      .filter((s) => !s.hidden)
      .map((slide, idx) => {
        const bg =
          slide.background.mode === 'solid'
            ? slide.background.color
            : slide.background.gradient || theme.bgGradient || theme.bgColor;
        const els = [...slide.elements]
          .sort((a, b) => a.zIndex - b.zIndex)
          .map((el) => {
            const inner =
              el.type === 'image' && el.imageSrc
                ? `<img src="${el.imageSrc}" style="width:100%;height:100%;object-fit:contain;" />`
                : `<div style="white-space:pre-wrap;">${escXml(el.text || el.chartTitle || '')}</div>`;
            return `<div style="position:absolute;left:${(el.x / SLIDE_CANVAS_WIDTH) * 100}%;top:${(el.y / SLIDE_CANVAS_HEIGHT_16_9) * 100}%;width:${(el.width / SLIDE_CANVAS_WIDTH) * 100}%;height:${(el.height / SLIDE_CANVAS_HEIGHT_16_9) * 100}%;background:${el.style.backgroundColor || 'transparent'};color:${el.style.color || theme.bodyColor};font-size:${el.style.fontSize || 16}px;font-weight:${el.style.fontWeight || 'normal'};text-align:${el.style.textAlign || 'left'};padding:${el.style.padding ?? 8}px;border-radius:${el.style.borderRadius ?? 0}px;box-sizing:border-box;">${inner}</div>`;
          })
          .join('');
        return `<div style="page-break-after:always;width:100%;aspect-ratio:16/9;position:relative;overflow:hidden;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:24px;background:${bg};">${els}<span style="position:absolute;right:12px;bottom:8px;font-size:11px;opacity:0.5;color:${theme.mutedColor};">${idx + 1}</span></div>`;
      })
      .join('');

    const win = window.open('', '_blank', 'width=1024,height=768');
    if (!win) return;
    win.document.write(
      `<!DOCTYPE html><html><head><title>${escXml(deck.title)}</title><style>body{font-family:Inter,system-ui,sans-serif;margin:20px;background:#fff;}@media print{@page{size:landscape;margin:10mm;}}</style></head><body>${slidesHtml}</body></html>`
    );
    win.document.close();
    setTimeout(() => win.print(), 250);
  }
}
