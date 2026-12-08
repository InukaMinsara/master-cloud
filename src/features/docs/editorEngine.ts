import { EditorStats, ActiveTableContext } from './types';

export class EditorEngine {
  private static savedSelection: Range | null = null;
  private static formatPainterStyle: {
    fontName?: string;
    fontSize?: string;
    color?: string;
    bgColor?: string;
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
  } | null = null;

  /**
   * Save the current DOM selection range so it can be restored
   */
  static saveSelection(): void {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const editor = document.querySelector('.master-docs-page-canvas [contenteditable]');
      if (editor && sel.anchorNode && editor.contains(sel.anchorNode)) {
        this.savedSelection = sel.getRangeAt(0).cloneRange();
      }
    }
  }

  /**
   * Ensure editor container has active browser focus
   */
  static ensureEditorFocus(): void {
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    if (editor && document.activeElement !== editor) {
      editor.focus();
    }
  }

  /**
   * Restore the saved DOM selection range
   */
  static restoreSelection(): void {
    if (!this.savedSelection) return;
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(this.savedSelection);
    }
  }

  /**
   * Execute standard rich text formatting command
   */
  static execCommand(command: string, value: string = ''): boolean {
    this.ensureEditorFocus();
    this.restoreSelection();
    const result = document.execCommand(command, false, value);
    this.saveSelection();
    return result;
  }

  /**
   * Apply font family with modern CSS styling and fallback
   */
  static applyFontFamily(fontName: string): boolean {
    this.ensureEditorFocus();
    this.restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;

    // Use fontName command
    const success = document.execCommand('fontName', false, fontName);
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]');
    if (editor) {
      const fontEls = editor.querySelectorAll(`font[face="${fontName}"]`);
      fontEls.forEach((el) => {
        (el as HTMLElement).style.fontFamily = `"${fontName}", sans-serif`;
      });
    }

    this.saveSelection();
    return success;
  }

  /**
   * Apply exact font size (in pt or px) rather than browser 1-7 scale
   */
  static applyFontSize(sizePt: string): boolean {
    this.ensureEditorFocus();
    this.restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;

    const formattedSize = sizePt.includes('pt') || sizePt.includes('px') ? sizePt : `${sizePt}pt`;

    if (!sel.isCollapsed) {
      document.execCommand('fontSize', false, '7');
      const editor = document.querySelector('.master-docs-page-canvas [contenteditable]');
      if (editor) {
        const fontEls = editor.querySelectorAll('font[size="7"]');
        fontEls.forEach((el) => {
          el.removeAttribute('size');
          (el as HTMLElement).style.fontSize = formattedSize;
        });
      }
    } else {
      // Empty cursor: insert zero-width span
      const span = document.createElement('span');
      span.style.fontSize = formattedSize;
      span.innerHTML = '&#8203;';
      const range = sel.getRangeAt(0);
      range.insertNode(span);
      range.selectNodeContents(span);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    this.saveSelection();
    return true;
  }

  /**
   * Set heading or block type (h1, h2, h3, h4, p, blockquote, pre)
   */
  static setBlockStyle(tag: string): void {
    this.restoreSelection();
    if (tag === 'p' || tag === 'div') {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, `<${tag}>`);
    }
    this.saveSelection();
  }

  /**
   * Change text casing of current selection
   */
  static changeCase(type: 'sentence' | 'lower' | 'upper' | 'title'): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (!sel || !sel.toString()) return;

    const text = sel.toString();
    let converted = text;

    if (type === 'lower') {
      converted = text.toLowerCase();
    } else if (type === 'upper') {
      converted = text.toUpperCase();
    } else if (type === 'sentence') {
      converted = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
    } else if (type === 'title') {
      converted = text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.substr(1).toLowerCase());
    }

    document.execCommand('insertText', false, converted);
    this.saveSelection();
  }

  /**
   * Adjust line height for selected paragraph
   */
  static setLineHeight(height: string): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.parentElement?.closest('p, h1, h2, h3, h4, div') as HTMLElement | null;
      if (parent) {
        parent.style.lineHeight = height;
      }
    }
    this.saveSelection();
  }

  /**
   * Apply borders to current paragraph
   */
  static setParagraphBorder(type: 'all' | 'outside' | 'top' | 'bottom' | 'none'): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.parentElement?.closest('p, div, blockquote') as HTMLElement | null;
      if (parent) {
        if (type === 'none') {
          parent.style.border = 'none';
          parent.style.padding = '0';
        } else if (type === 'all' || type === 'outside') {
          parent.style.border = '1px solid #94a3b8';
          parent.style.padding = '8px 12px';
          parent.style.borderRadius = '4px';
        } else if (type === 'top') {
          parent.style.borderTop = '1px solid #94a3b8';
          parent.style.paddingTop = '8px';
        } else if (type === 'bottom') {
          parent.style.borderBottom = '1px solid #94a3b8';
          parent.style.paddingBottom = '8px';
        }
      }
    }
    this.saveSelection();
  }

  /**
   * Apply background shading color to current paragraph block
   */
  static setParagraphBackground(color: string): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.parentElement?.closest('p, h1, h2, h3, h4, div, blockquote') as HTMLElement | null;
      if (parent && !parent.hasAttribute('contenteditable')) {
        if (color === 'transparent' || color === 'none') {
          parent.style.backgroundColor = '';
          if (!parent.style.border || parent.style.border === 'none') {
            parent.style.padding = '';
          }
        } else {
          parent.style.backgroundColor = color;
          parent.style.padding = '8px 12px';
          parent.style.borderRadius = '4px';
        }
      }
    }
    this.saveSelection();
  }

  /**
   * Apply list style preset (bullets / numbering formats)
   */
  static applyListStyle(listType: 'ul' | 'ol', styleType: string): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const listEl = sel.anchorNode.parentElement?.closest(listType) as HTMLElement | null;
      if (!listEl) {
        document.execCommand(listType === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
      }
      const nextSel = window.getSelection();
      const targetList = nextSel?.anchorNode?.parentElement?.closest(listType) as HTMLElement | null;
      if (targetList) {
        targetList.style.listStyleType = styleType;
      }
    }
    this.saveSelection();
  }

  /**
   * Adjust exact indentation (in mm) for current paragraph (used by Ruler & Paragraph Dialog)
   */
  static setParagraphIndentMm(leftMm?: number, firstLineMm?: number): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.parentElement?.closest('p, h1, h2, h3, h4, div, blockquote, li') as HTMLElement | null;
      if (parent && !parent.hasAttribute('contenteditable')) {
        if (leftMm !== undefined) parent.style.marginLeft = `${Math.max(0, leftMm)}mm`;
        if (firstLineMm !== undefined) parent.style.textIndent = `${firstLineMm}mm`;
      }
    }
    this.saveSelection();
  }

  /**
   * Apply comprehensive Paragraph Dialog formatting options
   */
  static setParagraphOptions(opts: {
    lineHeight?: string;
    marginTopPt?: number;
    marginBottomPt?: number;
    leftIndentMm?: number;
    firstLineMm?: number;
    align?: 'left' | 'center' | 'right' | 'justify';
  }): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.parentElement?.closest('p, h1, h2, h3, h4, div, blockquote') as HTMLElement | null;
      if (parent && !parent.hasAttribute('contenteditable')) {
        if (opts.lineHeight) parent.style.lineHeight = opts.lineHeight;
        if (opts.marginTopPt !== undefined) parent.style.marginTop = `${opts.marginTopPt}pt`;
        if (opts.marginBottomPt !== undefined) parent.style.marginBottom = `${opts.marginBottomPt}pt`;
        if (opts.leftIndentMm !== undefined) parent.style.marginLeft = `${opts.leftIndentMm}mm`;
        if (opts.firstLineMm !== undefined) parent.style.textIndent = `${opts.firstLineMm}mm`;
        if (opts.align) parent.style.textAlign = opts.align;
      }
    }
    this.saveSelection();
  }

  /**
   * Read Aloud: Text-to-Speech using native SpeechSynthesis
   */
  static readAloud(text: string, onEnd?: () => void): SpeechSynthesisUtterance | null {
    if (!('speechSynthesis' in window)) return null;

    window.speechSynthesis.cancel();
    const plainText = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!plainText) return null;

    const utterance = new SpeechSynthesisUtterance(plainText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    if (onEnd) utterance.onend = onEnd;

    window.speechSynthesis.speak(utterance);
    return utterance;
  }

  /**
   * Stop Read Aloud Speech
   */
  static stopReadAloud(): void {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  /**
   * Paragraph Spacing: add space before or after paragraph
   */
  static setParagraphSpacing(spacing: 'before' | 'after' | 'double'): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.parentElement?.closest('p, h1, h2, h3, h4, div') as HTMLElement | null;
      if (parent) {
        if (spacing === 'before') {
          parent.style.marginTop = '16px';
        } else if (spacing === 'after') {
          parent.style.marginBottom = '16px';
        } else if (spacing === 'double') {
          parent.style.lineHeight = '2.0';
        }
      }
    }
    this.saveSelection();
  }

  /**
   * Format Painter: Copy formatting from current selection
   */
  static copyFormat(): boolean {
    this.saveSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;

    const el = sel.anchorNode?.parentElement;
    if (!el) return false;

    const computed = window.getComputedStyle(el);
    this.formatPainterStyle = {
      fontName: computed.fontFamily,
      fontSize: computed.fontSize,
      color: computed.color,
      bgColor: computed.backgroundColor !== 'rgba(0, 0, 0, 0)' ? computed.backgroundColor : undefined,
      isBold: computed.fontWeight === 'bold' || parseInt(computed.fontWeight, 10) >= 600,
      isItalic: computed.fontStyle === 'italic',
      isUnderline: computed.textDecorationLine.includes('underline'),
    };
    return true;
  }

  /**
   * Format Painter: Apply copied formatting to active selection
   */
  static applyFormat(): boolean {
    if (!this.formatPainterStyle) return false;
    this.restoreSelection();

    const { fontName, fontSize, color, bgColor, isBold, isItalic, isUnderline } = this.formatPainterStyle;

    if (fontName) document.execCommand('fontName', false, fontName);
    if (color) document.execCommand('foreColor', false, color);
    if (bgColor) document.execCommand('hiliteColor', false, bgColor);
    if (isBold !== undefined) {
      if (document.queryCommandState('bold') !== isBold) document.execCommand('bold');
    }
    if (isItalic !== undefined) {
      if (document.queryCommandState('italic') !== isItalic) document.execCommand('italic');
    }
    if (isUnderline !== undefined) {
      if (document.queryCommandState('underline') !== isUnderline) document.execCommand('underline');
    }

    this.formatPainterStyle = null;
    return true;
  }

  static hasCopiedFormat(): boolean {
    return this.formatPainterStyle !== null;
  }

  /**
   * Insert a custom styled table into the document
   */
  static insertTable(rows: number, cols: number): void {
    this.restoreSelection();
    let tableHtml = '<table class="master-docs-table" style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #cbd5e1;">';
    tableHtml += '<thead><tr>';
    for (let c = 0; c < cols; c++) {
      tableHtml += `<th style="border: 1px solid #cbd5e1; padding: 10px; background-color: #f8fafc; font-weight: 600; text-align: left;">Header ${c + 1}</th>`;
    }
    tableHtml += '</tr></thead><tbody>';

    for (let r = 0; r < rows; r++) {
      tableHtml += '<tr>';
      for (let c = 0; c < cols; c++) {
        tableHtml += `<td style="border: 1px solid #cbd5e1; padding: 8px 10px; min-width: 60px;">Cell</td>`;
      }
      tableHtml += '</tr>';
    }
    tableHtml += '</tbody></table><p><br></p>';

    document.execCommand('insertHTML', false, tableHtml);
  }

  /**
   * Table Operations
   */
  static addTableRowAbove(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const row = currentCell.closest('tr');
    if (!row) return;
    const cols = row.children.length;
    const newRow = document.createElement('tr');
    for (let i = 0; i < cols; i++) {
      const td = document.createElement('td');
      td.style.border = '1px solid #cbd5e1';
      td.style.padding = '8px 10px';
      td.innerHTML = '<br>';
      newRow.appendChild(td);
    }
    row.parentNode?.insertBefore(newRow, row);
  }

  static addTableRowBelow(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const row = currentCell.closest('tr');
    if (!row) return;
    const cols = row.children.length;
    const newRow = document.createElement('tr');
    for (let i = 0; i < cols; i++) {
      const td = document.createElement('td');
      td.style.border = '1px solid #cbd5e1';
      td.style.padding = '8px 10px';
      td.innerHTML = '<br>';
      newRow.appendChild(td);
    }
    if (row.nextSibling) {
      row.parentNode?.insertBefore(newRow, row.nextSibling);
    } else {
      row.parentNode?.appendChild(newRow);
    }
  }

  static deleteTableRow(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const row = currentCell.closest('tr');
    const table = currentCell.closest('table');
    if (row && table) {
      row.remove();
      if (table.querySelectorAll('tr').length === 0) table.remove();
    }
  }

  static addTableColumnLeft(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const colIndex = currentCell.cellIndex;
    const table = currentCell.closest('table');
    if (!table) return;

    table.querySelectorAll('tr').forEach((row) => {
      const isHeader = row.parentElement?.tagName.toLowerCase() === 'thead';
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.style.border = '1px solid #cbd5e1';
      newCell.style.padding = isHeader ? '10px' : '8px 10px';
      if (isHeader) newCell.style.backgroundColor = '#f8fafc';
      newCell.innerHTML = isHeader ? 'Header' : '<br>';

      const target = row.children[colIndex];
      if (target) row.insertBefore(newCell, target);
      else row.appendChild(newCell);
    });
  }

  static addTableColumnRight(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const colIndex = currentCell.cellIndex;
    const table = currentCell.closest('table');
    if (!table) return;

    table.querySelectorAll('tr').forEach((row) => {
      const isHeader = row.parentElement?.tagName.toLowerCase() === 'thead';
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.style.border = '1px solid #cbd5e1';
      newCell.style.padding = isHeader ? '10px' : '8px 10px';
      if (isHeader) newCell.style.backgroundColor = '#f8fafc';
      newCell.innerHTML = isHeader ? 'Header' : '<br>';

      const target = row.children[colIndex + 1];
      if (target) row.insertBefore(newCell, target);
      else row.appendChild(newCell);
    });
  }

  static deleteTableColumn(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const colIndex = currentCell.cellIndex;
    const table = currentCell.closest('table');
    if (!table) return;

    table.querySelectorAll('tr').forEach((row) => {
      const cell = row.children[colIndex];
      if (cell) cell.remove();
    });

    const firstRow = table.querySelector('tr');
    if (!firstRow || firstRow.children.length === 0) table.remove();
  }

  static deleteTable(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const table = currentCell.closest('table');
    table?.remove();
  }

  /**
   * Merge selected cell with cell to the right
   */
  static mergeCellRight(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const next = currentCell.nextElementSibling as HTMLTableCellElement | null;
    if (next) {
      const currentSpan = currentCell.colSpan || 1;
      const nextSpan = next.colSpan || 1;
      currentCell.colSpan = currentSpan + nextSpan;
      currentCell.innerHTML = `${currentCell.innerHTML} ${next.innerHTML}`;
      next.remove();
    }
  }

  /**
   * Merge selected cell with cell below it
   */
  static mergeCellDown(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell) return;
    const row = currentCell.parentElement as HTMLTableRowElement | null;
    const nextRow = row?.nextElementSibling as HTMLTableRowElement | null;
    if (!row || !nextRow) return;
    const colIdx = currentCell.cellIndex;
    const targetBelow = nextRow.cells[colIdx];
    if (targetBelow) {
      currentCell.rowSpan = (currentCell.rowSpan || 1) + (targetBelow.rowSpan || 1);
      const belowContent = targetBelow.innerHTML.trim();
      if (belowContent && belowContent !== '<br>') {
        currentCell.innerHTML = `${currentCell.innerHTML}<br>${belowContent}`;
      }
      targetBelow.remove();
    }
  }

  /**
   * Split cell with colSpan > 1
   */
  static splitCell(currentCell: HTMLTableCellElement | null): void {
    if (!currentCell || currentCell.colSpan <= 1) return;
    const totalSpan = currentCell.colSpan;
    currentCell.colSpan = 1;

    for (let i = 1; i < totalSpan; i++) {
      const newCell = document.createElement(currentCell.tagName.toLowerCase()) as HTMLTableCellElement;
      newCell.style.border = '1px solid #cbd5e1';
      newCell.style.padding = '8px 10px';
      newCell.innerHTML = '<br>';
      currentCell.parentNode?.insertBefore(newCell, currentCell.nextSibling);
    }
  }

  /**
   * Equally distribute all columns in active table
   */
  static distributeTableColumns(table: HTMLTableElement | null): void {
    if (!table) return;
    const firstRow = table.rows[0];
    if (!firstRow || firstRow.cells.length === 0) return;
    const colPct = (100 / firstRow.cells.length).toFixed(2) + '%';
    for (let r = 0; r < table.rows.length; r++) {
      for (let c = 0; c < table.rows[r].cells.length; c++) {
        table.rows[r].cells[c].style.width = colPct;
      }
    }
  }

  /**
   * 9-Point Cell Alignment (Horizontal & Vertical)
   */
  static setCellAlignment(
    cell: HTMLTableCellElement | null,
    align: 'left' | 'center' | 'right',
    vAlign: 'top' | 'middle' | 'bottom'
  ): void {
    if (!cell) return;
    cell.style.textAlign = align;
    cell.style.verticalAlign = vAlign;
  }

  /**
   * Convert plain delimited text lines into a formatted table
   */
  static convertTextToTable(rawText: string, delimiter: string = ','): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      this.insertTable(3, 3);
      return;
    }
    const rows = lines.map((line) => line.split(delimiter).map((c) => c.trim()));
    const maxCols = Math.max(...rows.map((r) => r.length), 1);

    let html = '<table class="master-docs-table" style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #cbd5e1;">';
    rows.forEach((rowCells, rIdx) => {
      const isHeader = rIdx === 0;
      html += isHeader ? '<thead><tr>' : '<tr>';
      for (let c = 0; c < maxCols; c++) {
        const tag = isHeader ? 'th' : 'td';
        const bg = isHeader ? 'background-color: #f1f5f9; font-weight: 600;' : '';
        html += `<${tag} style="border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; ${bg}">${rowCells[c] || ''}</${tag}>`;
      }
      html += isHeader ? '</tr></thead><tbody>' : '</tr>';
    });
    html += '</tbody></table><p><br></p>';
    document.execCommand('insertHTML', false, html);
    this.saveSelection();
  }

  /**
   * Insert Image
   */
  static insertImage(src: string, alt: string = 'Document Image', widthPct: number = 80): void {
    this.restoreSelection();
    const imageHtml = `
      <figure class="master-docs-figure" data-width="${widthPct}" data-align="center" data-rotation="0" data-flip="false" data-frame="rounded" style="text-align: center; margin: 16px 0; display: block;">
        <img src="${src}" alt="${alt}" style="width: ${widthPct}%; max-width: 100%; height: auto; border-radius: 8px; box-shadow: 0 4px 10px -2px rgba(0,0,0,0.12); display: inline-block; transition: transform 0.2s ease;" />
        ${alt ? `<figcaption style="font-size: 12px; color: #64748b; margin-top: 6px;">${alt}</figcaption>` : ''}
      </figure>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, imageHtml);
  }

  /**
   * Apply style & geometry transforms to a selected document image
   */
  static applyImageStyle(
    img: HTMLImageElement | null,
    figure: HTMLElement | null,
    opts: {
      widthPct?: number;
      align?: 'left' | 'center' | 'right';
      rotation?: number;
      flipH?: boolean;
      frameStyle?: 'none' | 'rounded' | 'shadow' | 'border';
    }
  ): void {
    if (!img) return;
    if (opts.widthPct !== undefined) {
      img.style.width = `${Math.max(10, Math.min(100, opts.widthPct))}%`;
      if (figure) figure.setAttribute('data-width', String(opts.widthPct));
    }
    if (opts.align && figure) {
      figure.style.textAlign = opts.align;
      figure.setAttribute('data-align', opts.align);
    }
    const rot = opts.rotation ?? Number(figure?.getAttribute('data-rotation') || 0);
    const flip = opts.flipH ?? (figure?.getAttribute('data-flip') === 'true');
    if (figure) {
      figure.setAttribute('data-rotation', String(rot));
      figure.setAttribute('data-flip', String(flip));
    }
    img.style.transform = `rotate(${rot}deg) scaleX(${flip ? -1 : 1})`;

    if (opts.frameStyle) {
      if (figure) figure.setAttribute('data-frame', opts.frameStyle);
      if (opts.frameStyle === 'none') {
        img.style.borderRadius = '0px';
        img.style.boxShadow = 'none';
        img.style.border = 'none';
      } else if (opts.frameStyle === 'rounded') {
        img.style.borderRadius = '10px';
        img.style.boxShadow = '0 4px 10px -2px rgba(0,0,0,0.12)';
        img.style.border = 'none';
      } else if (opts.frameStyle === 'shadow') {
        img.style.borderRadius = '6px';
        img.style.boxShadow = '0 14px 28px -6px rgba(0,0,0,0.28)';
        img.style.border = 'none';
      } else if (opts.frameStyle === 'border') {
        img.style.borderRadius = '4px';
        img.style.border = '3px solid #2563eb';
        img.style.padding = '3px';
        img.style.background = '#ffffff';
      }
    }
  }

  /**
   * Insert Hyperlink
   */
  static insertLink(url: string, text?: string): void {
    this.restoreSelection();
    const cleanUrl = url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:') || url.startsWith('#')
      ? url
      : `https://${url}`;
    if (text) {
      const linkHtml = `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: underline;">${text}</a>`;
      document.execCommand('insertHTML', false, linkHtml);
    } else {
      document.execCommand('createLink', false, cleanUrl);
    }
  }

  /**
   * Insert Cover Page Preset at top of document (DOM-safe without execCommand focus locks)
   */
  static insertCoverPage(preset: 'executive' | 'academic' | 'minimal', title: string, author: string): string {
    const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const escapeHtml = (val: string) =>
      val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const safeTitle = escapeHtml(title || (preset === 'academic' ? 'Research Title' : preset === 'minimal' ? 'Document Title' : 'Annual Strategic Report'));
    const safeAuthor = escapeHtml(author || 'Author');

    let coverHtml = '';
    if (preset === 'executive') {
      coverHtml =
        `<div class="master-docs-cover-page" style="border-left: 8px solid #1e40af; padding: 48px 32px; background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%); margin-bottom: 24px; border-radius: 6px;">` +
        `<p style="font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #2563eb; font-weight: 700; margin: 0 0 18px;">Executive Document</p>` +
        `<h1 style="font-size: 36px; line-height: 1.15; color: #0f172a; margin: 0 0 14px; font-weight: 800;">${safeTitle}</h1>` +
        `<p style="font-size: 16px; color: #475569; margin: 0 0 42px;">Prepared with Master Cloud Document Suite</p>` +
        `<div style="border-top: 1px solid #cbd5e1; padding-top: 16px; font-size: 13px; color: #334155;">` +
        `<p style="margin: 4px 0;"><strong>Author:</strong> ${safeAuthor}</p>` +
        `<p style="margin: 4px 0;"><strong>Date:</strong> ${escapeHtml(today)}</p>` +
        `</div></div>` +
        `<hr class="master-docs-page-break" style="border: none; border-top: 2px dashed #94a3b8; margin: 32px 0;" title="Page Break" />`;
    } else if (preset === 'academic') {
      coverHtml =
        `<div class="master-docs-cover-page" style="text-align: center; padding: 64px 28px; border: 2px double #334155; margin-bottom: 24px;">` +
        `<p style="font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #64748b; margin: 0 0 28px;">Research &amp; Technical Paper</p>` +
        `<h1 style="font-size: 30px; font-family: Georgia, serif; color: #0f172a; margin: 0 0 18px;">${safeTitle}</h1>` +
        `<p style="font-size: 14px; font-style: italic; color: #475569; margin: 0 0 48px;">Comprehensive Analysis &amp; Findings</p>` +
        `<p style="font-size: 13px; color: #1e293b; margin: 6px 0;">Submitted by <strong>${safeAuthor}</strong></p>` +
        `<p style="font-size: 12px; color: #64748b; margin: 4px 0;">${escapeHtml(today)}</p>` +
        `</div>` +
        `<hr class="master-docs-page-break" style="border: none; border-top: 2px dashed #94a3b8; margin: 32px 0;" title="Page Break" />`;
    } else {
      coverHtml =
        `<div class="master-docs-cover-page" style="padding: 56px 24px 36px; border-bottom: 3px solid #0f172a; margin-bottom: 24px;">` +
        `<h1 style="font-size: 38px; font-weight: 300; color: #0f172a; margin: 0 0 12px;">${safeTitle}</h1>` +
        `<p style="font-size: 14px; color: #64748b; margin: 0;">${safeAuthor} &bull; ${escapeHtml(today)}</p>` +
        `</div>` +
        `<hr class="master-docs-page-break" style="border: none; border-top: 2px dashed #94a3b8; margin: 32px 0;" title="Page Break" />`;
    }

    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    if (editor) {
      // Remove any previously inserted cover page + its trailing page break so switching presets replaces cleanly
      const existingCover = editor.querySelector('.master-docs-cover-page');
      if (existingCover) {
        const nextEl = existingCover.nextElementSibling;
        if (nextEl?.classList.contains('master-docs-page-break')) {
          nextEl.remove();
        }
        existingCover.remove();
      }
      editor.insertAdjacentHTML('afterbegin', coverHtml);
    }

    return coverHtml;
  }

  /**
   * Insert Column Break marker
   */
  static insertColumnBreak(): void {
    this.restoreSelection();
    const html = '<div class="master-docs-column-break" style="break-after: column; -webkit-column-break-after: always; border-top: 1px dotted #94a3b8; margin: 12px 0; text-align: center; font-size: 9px; color: #94a3b8; user-select: none;">— Column Break —</div><p><br></p>';
    document.execCommand('insertHTML', false, html);
  }

  /**
   * Insert Page Break
   */
  static insertPageBreak(): void {
    this.restoreSelection();
    const pbHtml = '<hr class="master-docs-page-break" style="border: none; border-top: 2px dashed #94a3b8; margin: 32px 0; position: relative;" title="Page Break" /><p><br></p>';
    document.execCommand('insertHTML', false, pbHtml);
  }

  /**
   * Insert Section Break
   */
  static insertSectionBreak(name: string = 'New Section'): void {
    this.restoreSelection();
    const sbHtml = `
      <div class="master-docs-section-break" style="border-top: 2px solid #6366f1; margin: 32px 0 16px 0; padding-top: 8px;">
        <span style="font-size: 11px; font-weight: bold; color: #6366f1; text-transform: uppercase; letter-spacing: 0.05em;">Section Break — ${name}</span>
      </div>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, sbHtml);
  }

  /**
   * Insert Shapes (SVG Vector)
   */
  static insertShape(shapeType: 'rectangle' | 'circle' | 'arrow' | 'star' | 'callout'): void {
    this.restoreSelection();
    let svgContent = '';
    switch (shapeType) {
      case 'circle':
        svgContent = `<svg width="80" height="80" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="#3b82f6" stroke="#1d4ed8" stroke-width="3"/></svg>`;
        break;
      case 'arrow':
        svgContent = `<svg width="120" height="40" viewBox="0 0 120 40"><path d="M 0 15 L 80 15 L 80 5 L 120 20 L 80 35 L 80 25 L 0 25 Z" fill="#10b981" /></svg>`;
        break;
      case 'star':
        svgContent = `<svg width="70" height="70" viewBox="0 0 100 100"><polygon points="50,5 64,36 98,36 70,57 81,91 50,70 19,91 30,57 2,36 36,36" fill="#f59e0b" stroke="#d97706" stroke-width="2"/></svg>`;
        break;
      case 'callout':
        svgContent = `<svg width="140" height="90" viewBox="0 0 140 90"><path d="M 10 10 Q 10 0 20 0 L 120 0 Q 130 0 130 10 L 130 60 Q 130 70 120 70 L 40 70 L 20 88 L 25 70 L 20 70 Q 10 70 10 60 Z" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2"/><text x="25" y="40" font-size="12" fill="#6d28d9" font-family="sans-serif">Note...</text></svg>`;
        break;
      default: // rectangle
        svgContent = `<svg width="120" height="70" viewBox="0 0 120 70"><rect x="2" y="2" width="116" height="66" rx="8" fill="#e0e7ff" stroke="#4f46e5" stroke-width="2"/></svg>`;
    }

    const shapeHtml = `
      <div class="master-docs-shape" style="display: inline-block; margin: 12px; vertical-align: middle;">
        ${svgContent}
      </div>
    `;
    document.execCommand('insertHTML', false, shapeHtml);
  }

  /**
   * Insert Text Box
   */
  static insertTextBox(): void {
    this.restoreSelection();
    const boxHtml = `
      <div class="master-docs-textbox" style="border: 2px solid #3b82f6; background-color: #f8fafc; border-radius: 8px; padding: 14px 18px; margin: 16px 0; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
        <p style="margin: 0; font-weight: 600; color: #1e40af;">Text Box Callout</p>
        <p style="margin: 6px 0 0 0; color: #334155; font-size: 13px;">Type your highlighted callout, sidebar note, or quote here...</p>
      </div>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, boxHtml);
  }

  /**
   * Insert WordArt Stylized Heading
   */
  static insertWordArt(text: string = 'WordArt Heading'): void {
    this.restoreSelection();
    const artHtml = `
      <div class="master-docs-wordart" style="font-size: 32px; font-weight: 900; background: linear-gradient(135deg, #1d4ed8, #7c3aed, #db2777); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: -0.02em; margin: 16px 0; text-shadow: 2px 2px 4px rgba(0,0,0,0.06); font-family: ui-sans-serif, system-ui, sans-serif;">
        ${text}
      </div>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, artHtml);
  }

  /**
   * Insert Special Characters / Symbols
   */
  static insertSymbol(symbol: string): void {
    this.restoreSelection();
    document.execCommand('insertHTML', false, symbol);
  }

  /**
   * Insert Mathematical Formula / Equation
   */
  static insertEquation(latexOrFormula: string, label?: string): void {
    this.restoreSelection();
    const eqHtml = `
      <div class="master-docs-equation" style="text-align: center; margin: 18px 0; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
        <span style="font-family: 'Times New Roman', serif; font-size: 18px; font-style: italic; letter-spacing: 1px;">
          ${latexOrFormula}
        </span>
        ${label ? `<span style="float: right; color: #64748b; font-size: 12px;">(${label})</span>` : ''}
      </div>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, eqHtml);
  }

  /**
   * Insert Interactive Data Chart (Real Proportional SVG rendering)
   */
  static insertChart(type: 'bar' | 'line' | 'pie', title: string, data: { label: string; value: number }[]): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const safeData = data.length > 0 ? data : [{ label: 'Item A', value: 50 }];
    const maxVal = Math.max(...safeData.map((d) => Math.abs(d.value)), 1);
    const totalVal = Math.max(safeData.reduce((acc, d) => acc + Math.max(0, d.value), 0), 1);
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

    let chartSvg = '';
    if (type === 'pie') {
      const circumference = 2 * Math.PI * 34;
      let cumulativePct = 0;
      const circles = safeData
        .map((d, i) => {
          const pct = Math.max(0, d.value) / totalVal;
          const dash = pct * circumference;
          const offset = -cumulativePct * circumference;
          cumulativePct += pct;
          return `<circle cx="50" cy="50" r="34" fill="transparent" stroke="${colors[i % colors.length]}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 50 50)" />`;
        })
        .join('');

      const legend = safeData
        .map((d, i) => {
          const pctLabel = Math.round((Math.max(0, d.value) / totalVal) * 100);
          return `<div style="display: flex; align-items: center; gap: 6px; font-size: 11px; color: #334155;">
            <span style="display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: ${colors[i % colors.length]};"></span>
            <span><strong>${d.label}</strong>: ${d.value} (${pctLabel}%)</span>
          </div>`;
        })
        .join('');

      chartSvg = `
        <div style="display: flex; align-items: center; justify-content: center; gap: 24px; flex-wrap: wrap; padding: 8px 0;">
          <svg width="160" height="160" viewBox="0 0 100 100" style="display: block;">
            ${circles}
            <circle cx="50" cy="50" r="21" fill="#ffffff" />
          </svg>
          <div style="display: flex; flex-direction: column; gap: 6px; text-align: left;">
            ${legend}
          </div>
        </div>
      `;
    } else if (type === 'line') {
      const w = 360;
      const h = 130;
      const padX = 28;
      const padY = 18;
      const stepX = safeData.length > 1 ? (w - padX * 2) / (safeData.length - 1) : 0;
      const pts = safeData.map((d, idx) => {
        const x = padX + idx * stepX;
        const y = h - padY - ((Math.max(0, d.value) / maxVal) * (h - padY * 2));
        return { x, y, ...d };
      });
      const polyPoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const areaPoints = `${padX},${h - padY} ${polyPoints} ${pts[pts.length - 1].x.toFixed(1)},${h - padY}`;

      chartSvg = `
        <svg width="100%" height="165" viewBox="0 0 ${w} ${h + 24}" style="display: block; margin: auto;">
          <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#cbd5e1" stroke-width="1.5" />
          <polygon points="${areaPoints}" fill="rgba(37, 99, 235, 0.12)" />
          <polyline fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}" />
          ${pts
            .map(
              (p) => `
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#ffffff" stroke="#2563eb" stroke-width="2" />
            <text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">${p.value}</text>
            <text x="${p.x.toFixed(1)}" y="${h + 4}" text-anchor="middle" font-size="10" fill="#64748b">${p.label}</text>
          `
            )
            .join('')}
        </svg>
      `;
    } else {
      // Bar Chart (valid flex-direction: column inline CSS)
      chartSvg = `
        <div style="display: flex; align-items: flex-end; justify-content: space-around; height: 170px; padding: 14px 18px 8px; border-bottom: 2px solid #cbd5e1; gap: 10px;">
          ${safeData
            .map((d, i) => {
              const barH = Math.max(8, Math.round((Math.max(0, d.value) / maxVal) * 112));
              const col = colors[i % colors.length];
              return `
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-width: 44px; height: 100%;">
                  <span style="font-size: 10px; font-weight: 700; color: #334155; margin-bottom: 4px;">${d.value}</span>
                  <div style="width: 30px; height: ${barH}px; background: ${col}; border-radius: 4px 4px 0 0;" title="${d.label}: ${d.value}"></div>
                  <span style="font-size: 10px; color: #64748b; margin-top: 6px; text-align: center; white-space: nowrap;">${d.label}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    const chartHtml = `
      <div class="master-docs-chart" style="margin: 20px auto; max-width: 520px; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; background: #ffffff; box-shadow: 0 4px 8px -2px rgba(0,0,0,0.06); text-align: center;">
        <h4 style="margin: 0 0 12px; font-size: 14px; font-weight: bold; color: #1e293b;">${title}</h4>
        ${chartSvg}
      </div>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, chartHtml);
    this.saveSelection();
  }

  /**
   * Generate or Update Table of Contents scanning H1..H4 with calculated vertical page locations
   */
  static generateTableOfContents(container: HTMLElement | null, updateInPlace: boolean = false): void {
    if (!container) return;
    const headings = container.querySelectorAll('h1, h2, h3, h4');
    if (headings.length === 0) {
      this.ensureEditorFocus();
      this.restoreSelection();
      document.execCommand('insertHTML', false, '<p><em>(Apply Heading 1, 2, or 3 styles to build a Table of Contents)</em></p>');
      return;
    }

    const approxPageBodyPx = 920; // ~245mm body content per A4 page
    let listHtml = '';

    headings.forEach((h, idx) => {
      const el = h as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const text = el.textContent?.trim() || `Heading ${idx + 1}`;
      const anchorId = `heading-${idx}-${text.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`;
      el.id = anchorId;

      const estimatedPage = Math.max(1, Math.floor(el.offsetTop / approxPageBodyPx) + 1);
      const indentPx = tag === 'h1' ? 0 : tag === 'h2' ? 16 : tag === 'h3' ? 32 : 48;
      const fontWeight = tag === 'h1' ? '600' : 'normal';

      listHtml += `
        <li style="margin-left: ${indentPx}px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: baseline; font-weight: ${fontWeight}; font-size: 13px;">
          <a href="#${anchorId}" style="color: #2563eb; text-decoration: none;">${text}</a>
          <span style="flex: 1; border-bottom: 1px dotted #cbd5e1; margin: 0 8px;"></span>
          <span style="color: #64748b; font-family: monospace; font-size: 12px;">p. ${estimatedPage}</span>
        </li>
      `;
    });

    const existingToc = container.querySelector('.master-docs-toc') as HTMLElement | null;
    if (updateInPlace && existingToc) {
      const ul = existingToc.querySelector('ul');
      if (ul) {
        ul.innerHTML = listHtml;
        return;
      }
    }

    const tocHtml = `
      <div class="master-docs-toc" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px 20px; margin: 20px 0;">
        <h3 style="margin: 0 0 10px; color: #1e3a8a; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; font-size: 15px;">TABLE OF CONTENTS</h3>
        <ul style="list-style: none; padding-left: 0; margin: 8px 0 0;">${listHtml}</ul>
      </div><p><br></p>
    `;
    this.ensureEditorFocus();
    this.restoreSelection();
    document.execCommand('insertHTML', false, tocHtml);
    this.saveSelection();
  }

  /**
   * Insert Form Field / Content Control
   */
  static insertFormControl(type: 'text' | 'dropdown' | 'checkbox' | 'date', label: string = ''): void {
    this.restoreSelection();
    let controlHtml = '';
    switch (type) {
      case 'checkbox':
        controlHtml = `<span class="master-docs-form-control" style="border: 1px solid #94a3b8; background: #f1f5f9; padding: 2px 8px; border-radius: 4px; font-size: 12px; margin: 0 4px;"><input type="checkbox" style="vertical-align: middle; margin-right: 4px;" /> ${label || 'Check item'}</span>`;
        break;
      case 'dropdown':
        controlHtml = `<select class="master-docs-form-control" style="border: 1px solid #3b82f6; background: #eff6ff; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin: 0 4px; color: #1e40af;"><option>${label || 'Choose option'}</option><option>Option A</option><option>Option B</option></select>`;
        break;
      case 'date':
        controlHtml = `<input type="date" class="master-docs-form-control" style="border: 1px solid #94a3b8; background: #f8fafc; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin: 0 4px;" />`;
        break;
      default: // text
        controlHtml = `<span class="master-docs-form-control" contenteditable="true" style="border: 1px dashed #3b82f6; background: #f0fdf4; padding: 2px 8px; border-radius: 4px; font-size: 12px; margin: 0 4px; color: #166534;">[${label || 'Click here to enter text'}]</span>`;
    }
    document.execCommand('insertHTML', false, controlHtml);
  }

  /**
   * Insert Footnote / Endnote Reference & Append Real Bottom Notes Section
   */
  static insertFootnote(noteText: string, noteIndex: number, isEndnote: boolean = false): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const prefix = isEndnote ? 'en' : 'fn';
    const label = isEndnote ? `i${noteIndex}` : `${noteIndex}`;
    const supHtml = `<sup id="${prefix}ref-${noteIndex}" class="master-docs-fn-ref" style="color: #2563eb; font-weight: bold; cursor: pointer;"><a href="#${prefix}-${noteIndex}" style="color: #2563eb; text-decoration: none;">[${label}]</a></sup>`;
    document.execCommand('insertHTML', false, supHtml);

    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    if (editor) {
      let fnContainer = editor.querySelector('.master-docs-footnotes-section') as HTMLElement | null;
      if (!fnContainer) {
        fnContainer = document.createElement('div');
        fnContainer.className = 'master-docs-footnotes-section';
        fnContainer.style.marginTop = '36px';
        fnContainer.style.paddingTop = '12px';
        fnContainer.style.borderTop = '1px solid #cbd5e1';
        fnContainer.style.fontSize = '11.5px';
        fnContainer.style.color = '#475569';
        editor.appendChild(fnContainer);
      }
      const noteRow = document.createElement('p');
      noteRow.id = `${prefix}-${noteIndex}`;
      noteRow.style.margin = '4px 0';
      noteRow.innerHTML = `<strong style="color: #2563eb;">[${label}]</strong> ${noteText} <a href="#${prefix}ref-${noteIndex}" style="color: #64748b; text-decoration: none; margin-left: 6px;" title="Back to reference">↩</a>`;
      fnContainer.appendChild(noteRow);
    }
    this.saveSelection();
  }

  /**
   * Scroll smoothly to bookmark or heading ID inside editor
   */
  static jumpToElementById(elementId: string): boolean {
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    if (!editor) return false;
    const target = editor.querySelector(`[id="${elementId}"], a[name="${elementId}"]`) as HTMLElement | null;
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const prevBg = target.style.backgroundColor;
    target.style.backgroundColor = '#fde047';
    setTimeout(() => {
      target.style.backgroundColor = prevBg;
    }, 1500);
    return true;
  }

  /**
   * Mail Merge Engine: substitute {{field}} tags in html
   */
  static applyMailMerge(html: string, record: Record<string, string>): string {
    let result = html;
    for (const [key, val] of Object.entries(record)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'gi');
      result = result.replace(regex, val);
    }
    return result;
  }

  /**
   * Insert horizontal line divider
   */
  static insertHorizontalRule(): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    document.execCommand('insertHorizontalRule');
    this.saveSelection();
  }

  /**
   * Insert dynamic page number element
   */
  static insertPageNumber(): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const html = `<span class="master-docs-page-num" style="display: inline-block; padding: 2px 8px; border: 1px dashed #94a3b8; border-radius: 4px; font-size: 11px; color: #475569; background: #f8fafc; user-select: none;">[Page #]</span>&nbsp;`;
    document.execCommand('insertHTML', false, html);
    this.saveSelection();
  }

  /**
   * Insert a named bookmark anchor
   */
  static insertBookmark(name: string = 'Bookmark_' + Date.now().toString(36)): void {
    this.ensureEditorFocus();
    this.restoreSelection();
    const html = `<a id="${name}" name="${name}" class="master-docs-bookmark" title="Bookmark: ${name}" style="border-bottom: 2px dashed #3b82f6; text-decoration: none; color: inherit;">⚓ ${name}</a>&nbsp;`;
    document.execCommand('insertHTML', false, html);
    this.saveSelection();
  }

  /**
   * Calculate live stats for document
   */
  static calculateStats(htmlContent: string): EditorStats {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;
    const text = temp.innerText || temp.textContent || '';

    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const characters = text.length;
    const charactersNoSpaces = text.replace(/\s/g, '').length;
    const paragraphs = htmlContent.split(/<\/(p|h1|h2|h3|h4|h5|h6|li|tr|div)>/gi).length;
    const lines = text.split('\n').filter((l) => l.trim().length > 0).length || Math.max(1, Math.ceil(words / 12));
    const readingTimeMinutes = Math.max(1, Math.ceil(words / 200));
    const speakingTimeMinutes = Math.max(1, Math.ceil(words / 130));

    const explicitPageBreaks = (htmlContent.match(/class="master-docs-page-break"/g) || []).length;
    const estimatedPages = Math.max(1, explicitPageBreaks + 1, Math.ceil(words / 450));

    return {
      words,
      characters,
      charactersNoSpaces,
      paragraphs,
      lines,
      readingTimeMinutes,
      speakingTimeMinutes,
      pagesEstimated: estimatedPages,
    };
  }
}
