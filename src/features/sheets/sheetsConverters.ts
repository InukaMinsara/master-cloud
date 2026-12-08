import * as XLSX from 'xlsx';
import { WorkbookTab, WorksheetTab, SheetCell } from './types';
import { createBlankWorksheet } from './sheetsTemplates';
import { cellKey, parseCellKey, coordsToA1, FormulaEvaluator } from './formulaEngine';

export class SheetsConverters {
  /**
   * Export entire multi-tab workbook as a genuine .xlsx Excel binary using SheetJS
   */
  static exportXlsxBlob(workbook: WorkbookTab): Blob {
    const wb = XLSX.utils.book_new();

    workbook.sheets.forEach((sheet) => {
      let maxR = 0;
      let maxC = 0;
      Object.keys(sheet.cells).forEach((k) => {
        const { row, col } = parseCellKey(k);
        if (row > maxR) maxR = row;
        if (col > maxC) maxC = col;
      });

      const ws: XLSX.WorkSheet = {};
      for (let r = 0; r <= maxR; r++) {
        for (let c = 0; c <= maxC; c++) {
          const cell = sheet.cells[cellKey(r, c)];
          if (!cell || (!cell.raw && cell.value === undefined)) continue;

          const a1 = coordsToA1(r, c);
          if (cell.raw.startsWith('=')) {
            const numVal = typeof cell.value === 'number' ? cell.value : undefined;
            ws[a1] = {
              t: numVal !== undefined ? 'n' : 's',
              v: numVal !== undefined ? numVal : String(cell.value ?? ''),
              f: cell.raw.slice(1),
            };
          } else if (typeof cell.value === 'number') {
            ws[a1] = { t: 'n', v: cell.value };
          } else if (typeof cell.value === 'boolean') {
            ws[a1] = { t: 'b', v: cell.value };
          } else {
            ws[a1] = { t: 's', v: String(cell.value ?? cell.raw) };
          }
        }
      }

      ws['!ref'] = `A1:${coordsToA1(Math.max(0, maxR), Math.max(0, maxC))}`;
      XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
    });

    const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([wbOut], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  /**
   * Export active worksheet as CSV text
   */
  static exportCsv(sheet: WorksheetTab): string {
    let maxR = 0;
    let maxC = 0;
    Object.keys(sheet.cells).forEach((k) => {
      const { row, col } = parseCellKey(k);
      if (row > maxR) maxR = row;
      if (col > maxC) maxC = col;
    });

    const lines: string[] = [];
    for (let r = 0; r <= maxR; r++) {
      const rowCells: string[] = [];
      for (let c = 0; c <= maxC; c++) {
        const display = FormulaEvaluator.formatDisplayValue(sheet.cells[cellKey(r, c)]);
        const escaped = display.includes(',') || display.includes('"') || display.includes('\n')
          ? `"${display.replace(/"/g, '""')}"`
          : display;
        rowCells.push(escaped);
      }
      lines.push(rowCells.join(','));
    }
    return lines.join('\n');
  }

  /**
   * Import real .xlsx, .xls, or .csv Blob / ArrayBuffer into Master Sheets worksheets
   */
  static async importSpreadsheet(fileOrBlob: Blob | ArrayBuffer, fallbackName: string = 'Sheet1'): Promise<WorksheetTab[]> {
    const buffer = fileOrBlob instanceof ArrayBuffer ? fileOrBlob : await fileOrBlob.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });

    const sheets: WorksheetTab[] = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      const rowsAoA = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: false }) || [];
      const rowCount = Math.max(40, rowsAoA.length + 10);
      const maxCols = rowsAoA.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0);
      const colCount = Math.max(20, maxCols + 5);

      const tab = createBlankWorksheet(name || fallbackName, rowCount, colCount);
      const cells: Record<string, SheetCell> = {};

      // Read formulas & values per cell coordinate cleanly
      if (ws['!ref']) {
        const range = XLSX.utils.decode_range(ws['!ref']);
        for (let r = range.s.r; r <= range.e.r; r++) {
          for (let c = range.s.c; c <= range.e.c; c++) {
            const addr = XLSX.utils.encode_cell({ r, c });
            const rawCell = ws[addr];
            if (!rawCell) continue;
            const raw = rawCell.f ? `=${rawCell.f}` : rawCell.v !== undefined ? String(rawCell.v) : '';
            if (!raw) continue;
            cells[cellKey(r, c)] = {
              raw,
              style: r === 0 ? { bold: true, backgroundColor: '#f1f5f9' } : undefined,
            };
          }
        }
      }

      tab.cells = cells;
      return tab;
    });

    if (sheets.length === 0) return [createBlankWorksheet(fallbackName, 40, 20)];
    return sheets.map((s) => ({
      ...s,
      cells: FormulaEvaluator.evaluateSheetAndRelated(sheets, s.id),
    }));
  }

  /**
   * Print clean landscape spreadsheet view to PDF
   */
  static printSheet(workbook: WorkbookTab, sheet: WorksheetTab): void {
    let maxR = 0;
    let maxC = 0;
    Object.keys(sheet.cells).forEach((k) => {
      const { row, col } = parseCellKey(k);
      if (row > maxR) maxR = row;
      if (col > maxC) maxC = col;
    });

    let rowsHtml = '';
    for (let r = 0; r <= Math.min(maxR, 100); r++) {
      let tds = '';
      for (let c = 0; c <= Math.min(maxC, 26); c++) {
        const cell = sheet.cells[cellKey(r, c)];
        const txt = FormulaEvaluator.formatDisplayValue(cell);
        const s = cell?.style || {};
        tds += `<td style="border:1px solid #cbd5e1;padding:5px 8px;font-weight:${s.bold ? 700 : 400};background:${s.backgroundColor || 'transparent'};color:${s.color || '#0f172a'};text-align:${s.textAlign || 'left'};">${txt.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</td>`;
      }
      rowsHtml += `<tr>${tds}</tr>`;
    }

    const win = window.open('', '_blank', 'width=1050,height=760');
    if (!win) return;
    win.document.write(
      `<!DOCTYPE html><html><head><title>${workbook.title} — ${sheet.name}</title><style>body{font-family:Inter,system-ui,sans-serif;margin:16px;}h2{margin:0 0 12px;font-size:16px;color:#107c41;}table{border-collapse:collapse;width:100%;font-size:11.5px;}@media print{@page{size:landscape;margin:10mm;}}</style></head><body><h2>${workbook.title} — ${sheet.name}</h2><table>${rowsHtml}</table></body></html>`
    );
    win.document.close();
    setTimeout(() => win.print(), 250);
  }
}
