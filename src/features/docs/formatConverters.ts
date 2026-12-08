import JSZip from 'jszip';
import { DocumentMetadata } from './types';

export class FormatConverters {
  /**
   * Parse a real .docx file into structured HTML and metadata using JSZip
   */
  static async importDocx(fileOrBlob: Blob | ArrayBuffer): Promise<{ html: string; title?: string }> {
    try {
      const zip = await JSZip.loadAsync(fileOrBlob);
      const docXmlFile = zip.file('word/document.xml');
      if (!docXmlFile) {
        throw new Error('Invalid .docx file: word/document.xml not found.');
      }

      const docXml = await docXmlFile.async('text');

      // Load media relations if present
      const relsFile = zip.file('word/_rels/document.xml.rels');
      const mediaMap: Record<string, string> = {};
      if (relsFile) {
        try {
          const relsXml = await relsFile.async('text');
          const relParser = new DOMParser();
          const relDoc = relParser.parseFromString(relsXml, 'application/xml');
          const relations = relDoc.getElementsByTagName('Relationship');
          for (let i = 0; i < relations.length; i++) {
            const rel = relations[i];
            const id = rel.getAttribute('Id') || '';
            const target = rel.getAttribute('Target') || '';
            if (target.includes('media/')) {
              const mediaPath = target.startsWith('word/') ? target : `word/${target}`;
              const imageFile = zip.file(mediaPath);
              if (imageFile) {
                const base64 = await imageFile.async('base64');
                const ext = target.split('.').pop()?.toLowerCase() || 'png';
                const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : 'image/png';
                mediaMap[id] = `data:${mime};base64,${base64}`;
              }
            }
          }
        } catch (err) {
          console.warn('Failed parsing docx relationships:', err);
        }
      }

      // Parse document.xml with DOMParser
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(docXml, 'application/xml');
      const body = xmlDoc.getElementsByTagName('w:body')[0];
      if (!body) {
        return { html: '<p>Empty Document</p>' };
      }

      let generatedHtml = '';
      let detectedTitle = '';

      const childNodes = Array.from(body.childNodes);
      for (const node of childNodes) {
        const nodeName = node.nodeName;

        // Paragraph
        if (nodeName === 'w:p') {
          const p = node as Element;
          const pPr = p.getElementsByTagName('w:pPr')[0];
          let pStyle = '';
          let align = 'left';
          let isBullet = false;

          if (pPr) {
            const pStyleEl = pPr.getElementsByTagName('w:pStyle')[0];
            if (pStyleEl) {
              pStyle = (pStyleEl.getAttribute('w:val') || '').toLowerCase();
            }
            const jcEl = pPr.getElementsByTagName('w:jc')[0];
            if (jcEl) {
              const jcVal = jcEl.getAttribute('w:val');
              if (jcVal === 'center') align = 'center';
              else if (jcVal === 'right') align = 'right';
              else if (jcVal === 'both') align = 'justify';
            }
            const numPr = pPr.getElementsByTagName('w:numPr')[0];
            if (numPr || pStyle.includes('list') || pStyle.includes('bullet')) {
              isBullet = true;
            }
          }

          // Parse Runs
          let pText = '';
          const runs = p.getElementsByTagName('w:r');
          for (let r = 0; r < runs.length; r++) {
            const run = runs[r];
            const rPr = run.getElementsByTagName('w:rPr')[0];
            let isBold = false;
            let isItalic = false;
            let isUnderline = false;
            let isStrike = false;
            let color = '';
            let fontSize = '';

            if (rPr) {
              isBold = rPr.getElementsByTagName('w:b').length > 0;
              isItalic = rPr.getElementsByTagName('w:i').length > 0;
              isUnderline = rPr.getElementsByTagName('w:u').length > 0;
              isStrike = rPr.getElementsByTagName('w:strike').length > 0;
              const colorEl = rPr.getElementsByTagName('w:color')[0];
              if (colorEl && colorEl.getAttribute('w:val')) {
                color = '#' + colorEl.getAttribute('w:val');
              }
              const szEl = rPr.getElementsByTagName('w:sz')[0];
              if (szEl && szEl.getAttribute('w:val')) {
                const pt = parseInt(szEl.getAttribute('w:val') || '24', 10) / 2;
                fontSize = `${pt}pt`;
              }
            }

            // Text nodes
            let runContent = '';
            const tNodes = run.getElementsByTagName('w:t');
            for (let t = 0; t < tNodes.length; t++) {
              runContent += tNodes[t].textContent || '';
            }

            // Check for images
            const blip = run.getElementsByTagName('a:blip')[0];
            if (blip) {
              const embedId = blip.getAttribute('r:embed');
              if (embedId && mediaMap[embedId]) {
                runContent += `<img src="${mediaMap[embedId]}" alt="Embedded image" style="max-width: 100%; border-radius: 6px; margin: 8px 0;" />`;
              }
            }

            // Apply formatting wrappers
            if (runContent) {
              if (isBold) runContent = `<strong>${runContent}</strong>`;
              if (isItalic) runContent = `<em>${runContent}</em>`;
              if (isUnderline) runContent = `<u>${runContent}</u>`;
              if (isStrike) runContent = `<s>${runContent}</s>`;
              if (color || fontSize) {
                const styles = [color ? `color:${color}` : '', fontSize ? `font-size:${fontSize}` : ''].filter(Boolean).join(';');
                runContent = `<span style="${styles}">${runContent}</span>`;
              }
              pText += runContent;
            }
          }

          if (!detectedTitle && (pStyle.includes('title') || pStyle === 'heading1' || pStyle === 'heading 1')) {
            detectedTitle = p.textContent?.trim() || '';
          }

          const styleAttr = align !== 'left' ? ` style="text-align: ${align};"` : '';
          if (pStyle.includes('title')) {
            generatedHtml += `<h1${styleAttr}>${pText || '<br>'}</h1>`;
          } else if (pStyle === 'heading1' || pStyle === 'heading 1') {
            generatedHtml += `<h1${styleAttr}>${pText || '<br>'}</h1>`;
          } else if (pStyle === 'heading2' || pStyle === 'heading 2') {
            generatedHtml += `<h2${styleAttr}>${pText || '<br>'}</h2>`;
          } else if (pStyle === 'heading3' || pStyle === 'heading 3') {
            generatedHtml += `<h3${styleAttr}>${pText || '<br>'}</h3>`;
          } else if (pStyle === 'heading4' || pStyle === 'heading 4') {
            generatedHtml += `<h4${styleAttr}>${pText || '<br>'}</h4>`;
          } else if (isBullet) {
            generatedHtml += `<ul><li${styleAttr}>${pText || ''}</li></ul>`;
          } else {
            generatedHtml += `<p${styleAttr}>${pText || '<br>'}</p>`;
          }
        }
        // Table
        else if (nodeName === 'w:tbl') {
          const tbl = node as Element;
          let tableHtml = '<table style="width: 100%; border-collapse: collapse; margin: 16px 0;"><tbody>';
          const rows = tbl.getElementsByTagName('w:tr');
          for (let r = 0; r < rows.length; r++) {
            tableHtml += '<tr>';
            const cells = rows[r].getElementsByTagName('w:tc');
            for (let c = 0; c < cells.length; c++) {
              const cell = cells[c];
              let cellContent = '';
              const cellPs = cell.getElementsByTagName('w:p');
              for (let pIdx = 0; pIdx < cellPs.length; pIdx++) {
                cellContent += cellPs[pIdx].textContent || '';
              }
              tableHtml += `<td style="border: 1px solid #cbd5e1; padding: 8px 12px;">${cellContent || '<br>'}</td>`;
            }
            tableHtml += '</tr>';
          }
          tableHtml += '</tbody></table>';
          generatedHtml += tableHtml;
        }
      }

      // Normalize consecutive lists
      generatedHtml = generatedHtml.replace(/<\/ul>\s*<ul>/g, '');

      return {
        html: generatedHtml || '<p>Empty Document</p>',
        title: detectedTitle,
      };
    } catch (err: any) {
      console.error('Error importing .docx file:', err);
      throw new Error(`Failed to import DOCX: ${err.message}`);
    }
  }

  /**
   * Generates a genuine, fully-compliant Office Open XML .docx file using JSZip
   */
  static async exportDocx(
    htmlContent: string,
    metadata: DocumentMetadata
  ): Promise<Blob> {
    const zip = new JSZip();

    // 1. [Content_Types].xml
    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;
    zip.file('[Content_Types].xml', contentTypesXml);

    // 2. _rels/.rels
    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
    zip.file('_rels/.rels', rootRelsXml);

    // 3. word/_rels/document.xml.rels
    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
    zip.file('word/_rels/document.xml.rels', docRelsXml);

    // 4. word/styles.xml
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
        <w:lang w:val="en-US"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:spacing w:before="240" w:after="120"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="1E3A8A"/>
      <w:sz w:val="36"/>
      <w:szCs w:val="36"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:spacing w:before="180" w:after="80"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="2563EB"/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:spacing w:before="120" w:after="60"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="374151"/>
      <w:sz w:val="24"/>
      <w:szCs w:val="24"/>
    </w:rPr>
  </w:style>
</w:styles>`;
    zip.file('word/styles.xml', stylesXml);

    // 5. word/document.xml - Convert HTML to OpenXML tags
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlContent;

    let bodyXml = '';

    const escapeXml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const processInlineNodes = (node: Node): string => {
      let runXml = '';
      node.childNodes.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const text = child.textContent || '';
          if (text) {
            runXml += `<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
          }
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const el = child as HTMLElement;
          const tagName = el.tagName.toLowerCase();

          let isBold = tagName === 'b' || tagName === 'strong';
          let isItalic = tagName === 'i' || tagName === 'em';
          let isUnderline = tagName === 'u';
          let isStrike = tagName === 's' || tagName === 'strike' || tagName === 'del';

          let colorVal = '';
          if (el.style.color) {
            const hexMatch = el.style.color.match(/#([a-fA-F0-9]{6})/);
            if (hexMatch) colorVal = hexMatch[1];
          }

          const rPrXml = [
            isBold ? '<w:b/>' : '',
            isItalic ? '<w:i/>' : '',
            isUnderline ? '<w:u w:val="single"/>' : '',
            isStrike ? '<w:strike/>' : '',
            colorVal ? `<w:color w:val="${colorVal}"/>` : '',
          ].join('');

          const text = el.textContent || '';
          runXml += `<w:r>${rPrXml ? `<w:rPr>${rPrXml}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
        }
      });
      return runXml;
    };

    tempDiv.childNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tagName = el.tagName.toLowerCase();

        // Headings
        if (tagName === 'h1') {
          bodyXml += `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${processInlineNodes(el)}</w:p>`;
        } else if (tagName === 'h2') {
          bodyXml += `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>${processInlineNodes(el)}</w:p>`;
        } else if (tagName === 'h3') {
          bodyXml += `<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr>${processInlineNodes(el)}</w:p>`;
        } else if (tagName === 'h4' || tagName === 'h5' || tagName === 'h6') {
          bodyXml += `<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr>${processInlineNodes(el)}</w:p>`;
        }
        // Lists
        else if (tagName === 'ul' || tagName === 'ol') {
          el.querySelectorAll('li').forEach((li) => {
            bodyXml += `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/></w:pPr><w:r><w:t>• </w:t></w:r>${processInlineNodes(li)}</w:p>`;
          });
        }
        // Table
        else if (tagName === 'table') {
          bodyXml += '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E5E5E5"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E5E5E5"/></w:tblBorders></w:tblPr>';
          el.querySelectorAll('tr').forEach((tr) => {
            bodyXml += '<w:tr>';
            tr.querySelectorAll('td, th').forEach((cell) => {
              bodyXml += `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p>${processInlineNodes(cell)}</w:p></w:tc>`;
            });
            bodyXml += '</w:tr>';
          });
          bodyXml += '</w:tbl>';
        }
        // Page break
        else if (tagName === 'hr' || el.classList.contains('master-docs-page-break')) {
          bodyXml += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
        }
        // Standard Paragraph or Div
        else {
          let jc = '';
          if (el.style.textAlign === 'center') jc = '<w:jc w:val="center"/>';
          else if (el.style.textAlign === 'right') jc = '<w:jc w:val="right"/>';
          else if (el.style.textAlign === 'justify') jc = '<w:jc w:val="both"/>';

          const pPr = jc ? `<w:pPr>${jc}</w:pPr>` : '';
          bodyXml += `<w:p>${pPr}${processInlineNodes(el)}</w:p>`;
        }
      } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        bodyXml += `<w:p><w:r><w:t>${escapeXml(node.textContent)}</w:t></w:r></w:p>`;
      }
    });

    const topDxa = Math.round((metadata.margins.top / 25.4) * 1440);
    const rightDxa = Math.round((metadata.margins.right / 25.4) * 1440);
    const bottomDxa = Math.round((metadata.margins.bottom / 25.4) * 1440);
    const leftDxa = Math.round((metadata.margins.left / 25.4) * 1440);

    const isLandscape = metadata.orientation === 'landscape';
    const widthDxa = isLandscape ? 16838 : 11906; // A4 standard
    const heightDxa = isLandscape ? 11906 : 16838;

    const sectPrXml = `<w:sectPr>
      <w:pgSz w:w="${widthDxa}" w:h="${heightDxa}" ${isLandscape ? 'w:orient="landscape"' : ''}/>
      <w:pgMar w:top="${topDxa}" w:right="${rightDxa}" w:bottom="${bottomDxa}" w:left="${leftDxa}" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>`;

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXml || '<w:p><w:r><w:t>Master Document</w:t></w:r></w:p>'}
    ${sectPrXml}
  </w:body>
</w:document>`;

    zip.file('word/document.xml', documentXml);

    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  }

  /**
   * PDF Export / Print Engine
   */
  static exportPdf(htmlContent: string, metadata: DocumentMetadata) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }

    const { pageSize, orientation, margins, headerFooter, title, watermark } = metadata;

    const watermarkCss = watermark?.enabled && watermark.text
      ? `
      body::before {
        content: "${watermark.text}";
        position: fixed;
        top: 40%;
        left: 20%;
        transform: rotate(${watermark.angle || -45}deg);
        font-size: 72pt;
        font-weight: 800;
        color: ${watermark.color || '#cbd5e1'};
        opacity: ${watermark.opacity || 0.15};
        pointer-events: none;
        z-index: 9999;
        text-transform: uppercase;
        letter-spacing: 0.1em;
      }
    `
      : '';

    const printHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title || 'Master Document'}</title>
  <style>
    @page {
      size: ${pageSize.toLowerCase()} ${orientation};
      margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.6;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #ffffff;
      position: relative;
    }
    ${watermarkCss}
    .print-header {
      font-size: 8.5pt;
      color: #6b7280;
      border-bottom: 1px solid #e5e7eb;
      padding-bottom: 6px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
    }
    .print-footer {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      font-size: 8.5pt;
      color: #9ca3af;
      border-top: 1px solid #e5e7eb;
      padding-top: 6px;
      display: flex;
      justify-content: space-between;
    }
    h1 { font-size: 22pt; color: #1e3a8a; margin-top: 0; }
    h2 { font-size: 16pt; color: #1e40af; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    h3 { font-size: 13pt; color: #1f2937; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 10pt; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    img { max-width: 100%; height: auto; }
    hr { border: none; border-top: 1px solid #cbd5e1; margin: 20px 0; }
    .master-docs-page-break { page-break-after: always; break-after: page; }
  </style>
</head>
<body>
  ${
    headerFooter.headerText
      ? `<div class="print-header"><span>${headerFooter.headerText}</span><span>${title}</span></div>`
      : ''
  }
  <div class="print-content">
    ${htmlContent}
  </div>
  ${
    headerFooter.footerText || headerFooter.showPageNumbers
      ? `<div class="print-footer"><span>${headerFooter.footerText}</span><span>${metadata.author || 'Master Cloud'}</span></div>`
      : ''
  }
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 300);
    };
  </script>
</body>
</html>
    `;

    printWindow.document.write(printHtml);
    printWindow.document.close();
  }

  /**
   * Rich Text Format (.rtf) Exporter
   */
  static exportRtf(htmlContent: string, title: string): string {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;

    let rtf = '{\\rtf1\\ansi\\deff0\\nouicompat{\\fonttbl{\\f0\\fnil\\fcharset0 Calibri;}}\n';
    rtf += '{\\colortbl ;\\red30\\green58\\blue138;\\red37\\green99\\blue235;\\red51\\green65\\blue85;}\n';
    rtf += '\\viewkind4\\uc1\\pard\\sa200\\sl276\\slmult1\\f0\\fs22 ';

    temp.childNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        const text = el.innerText || '';

        if (tag === 'h1') {
          rtf += `\\pard\\sa240\\cf1\\b\\fs36 ${text}\\b0\\cf0\\par\n`;
        } else if (tag === 'h2') {
          rtf += `\\pard\\sa180\\cf2\\b\\fs28 ${text}\\b0\\cf0\\par\n`;
        } else if (tag === 'h3') {
          rtf += `\\pard\\sa120\\cf3\\b\\fs24 ${text}\\b0\\cf0\\par\n`;
        } else if (tag === 'ul' || tag === 'ol') {
          el.querySelectorAll('li').forEach((li) => {
            rtf += `\\pard\\fi-360\\li720\\sa100 \\bullet  ${li.innerText}\\par\n`;
          });
        } else {
          rtf += `\\pard\\sa160 ${text}\\par\n`;
        }
      } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        rtf += `${node.textContent.trim()}\\par\n`;
      }
    });

    rtf += '}';
    return rtf;
  }

  /**
   * Markdown exporter
   */
  static exportMarkdown(htmlContent: string): string {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;

    let md = '';
    temp.childNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        const text = el.innerText || '';

        if (tag === 'h1') md += `# ${text}\n\n`;
        else if (tag === 'h2') md += `## ${text}\n\n`;
        else if (tag === 'h3') md += `### ${text}\n\n`;
        else if (tag === 'h4') md += `#### ${text}\n\n`;
        else if (tag === 'ul') {
          el.querySelectorAll('li').forEach((li) => {
            md += `* ${li.innerText}\n`;
          });
          md += '\n';
        } else if (tag === 'ol') {
          let idx = 1;
          el.querySelectorAll('li').forEach((li) => {
            md += `${idx++}. ${li.innerText}\n`;
          });
          md += '\n';
        } else if (tag === 'blockquote') {
          md += `> ${text}\n\n`;
        } else if (tag === 'hr') {
          md += `---\n\n`;
        } else {
          md += `${text}\n\n`;
        }
      } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        md += `${node.textContent.trim()}\n\n`;
      }
    });

    return md.trim();
  }

  /**
   * Plain text export
   */
  static exportPlainText(htmlContent: string): string {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;
    return temp.innerText || temp.textContent || '';
  }

  /**
   * Standalone HTML document export
   */
  static exportHtml(htmlContent: string, title: string): string {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.6; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #1e293b; }
    h1 { color: #1e3a8a; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    td, th { border: 1px solid #cbd5e1; padding: 8px 12px; }
    img { max-width: 100%; height: auto; border-radius: 8px; }
  </style>
</head>
<body>
  ${htmlContent}
</body>
</html>`;
  }
}
