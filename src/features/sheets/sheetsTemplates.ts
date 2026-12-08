import { WorksheetTab, SheetsTemplatePreset, SheetCell } from './types';
import { cellKey, FormulaEvaluator } from './formulaEngine';

export const genSheetId = (prefix: string = 'sh') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export function createBlankWorksheet(
  name: string = 'Sheet1',
  rows: number = 40,
  cols: number = 20
): WorksheetTab {
  return {
    id: genSheetId('tab'),
    name,
    rowCount: rows,
    colCount: cols,
    cells: {},
    colWidths: {},
    rowHeights: {},
    merges: [],
    charts: [],
    freezeRow: 0,
    freezeCol: 0,
    filterEnabled: false,
    activeFilters: {},
  };
}

function populateAndEvaluate(sheets: WorksheetTab[]): WorksheetTab[] {
  return sheets.map((s) => ({
    ...s,
    cells: FormulaEvaluator.evaluateSheetAndRelated(sheets, s.id),
  }));
}

export const SHEETS_TEMPLATES: SheetsTemplatePreset[] = [
  {
    id: 'operating-model',
    name: 'Quarterly Operating Model (P&L)',
    category: 'Finance',
    description: '2-tab financial forecast with live =SUM formulas, Net Margin %, Conditional P&L & embedded Revenue Chart.',
    accent: '#107c41',
    buildSheets: () => {
      const sheet1 = createBlankWorksheet('Operating Model', 45, 16);
      sheet1.tabColor = '#107c41';
      sheet1.freezeRow = 3;
      sheet1.colWidths = { 0: 210, 1: 115, 2: 115, 3: 115, 4: 115, 5: 130, 6: 120 };

      const set = (r: number, c: number, raw: string, style?: SheetCell['style']) => {
        sheet1.cells[cellKey(r, c)] = { raw, style };
      };

      // Title Banner
      set(0, 0, 'MASTER CLOUD ENTERPRISE — FY2026 OPERATING MODEL', {
        bold: true,
        fontSize: 13,
        color: '#ffffff',
        backgroundColor: '#107c41',
        verticalAlign: 'middle',
      });
      sheet1.merges.push({ startRow: 0, startCol: 0, endRow: 0, endCol: 6 });

      set(1, 0, 'All revenue & OPEX values calculated dynamically with Excel formulas', {
        italic: true,
        fontSize: 10.5,
        color: '#475569',
        backgroundColor: '#ecfdf5',
      });
      sheet1.merges.push({ startRow: 1, startCol: 0, endRow: 1, endCol: 6 });

      // Table Header (Row 3 -> index 2)
      const headers = ['Line Item', 'Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026', 'FY Total', 'Status'];
      headers.forEach((h, idx) =>
        set(2, idx, h, {
          bold: true,
          color: '#ffffff',
          backgroundColor: '#0f172a',
          textAlign: idx === 0 ? 'left' : 'right',
          borderBottom: '2px solid #107c41',
        })
      );
      set(2, 6, 'Health', {
        bold: true,
        color: '#ffffff',
        backgroundColor: '#0f172a',
        textAlign: 'center',
        borderBottom: '2px solid #107c41',
      });

      const cur: SheetCell['style'] = { numberFormat: 'currency', decimals: 0, textAlign: 'right' };
      const curBold: SheetCell['style'] = { numberFormat: 'currency', decimals: 0, textAlign: 'right', bold: true, backgroundColor: '#f1f5f9' };

      // Row 4 (idx 3): Cloud Subscriptions
      set(3, 0, 'Cloud Subscription ARR', { bold: true });
      set(3, 1, '240000', cur);
      set(3, 2, '385000', cur);
      set(3, 3, '520000', cur);
      set(3, 4, '760000', cur);
      set(3, 5, '=SUM(B4:E4)', curBold);
      set(3, 6, '=IF(F4>1500000,"Strong","Watch")', { textAlign: 'center', bold: true, color: '#059669' });

      // Row 5 (idx 4): AI Enterprise Licensing
      set(4, 0, 'Enterprise AI Licenses');
      set(4, 1, '85000', cur);
      set(4, 2, '142000', cur);
      set(4, 3, '215000', cur);
      set(4, 4, '340000', cur);
      set(4, 5, '=SUM(B5:E5)', curBold);
      set(4, 6, '=IF(E5>B5*2,"Expanding","Steady")', { textAlign: 'center', color: '#2563eb', bold: true });

      // Row 6 (idx 5): Total Revenue
      set(5, 0, 'Total Revenue', { bold: true, backgroundColor: '#dcfce7', color: '#065f46' });
      ['B', 'C', 'D', 'E', 'F'].forEach((col, i) =>
        set(5, i + 1, `=SUM(${col}4:${col}5)`, {
          ...cur,
          bold: true,
          backgroundColor: '#dcfce7',
          color: '#065f46',
          borderTop: '1px solid #10b981',
        })
      );
      set(5, 6, 'On Target', { textAlign: 'center', bold: true, backgroundColor: '#dcfce7', color: '#065f46' });

      // Expenses
      set(6, 0, 'Cloud Infrastructure & GPU');
      set(6, 1, '72000', cur);
      set(6, 2, '94000', cur);
      set(6, 3, '118000', cur);
      set(6, 4, '146000', cur);
      set(6, 5, '=SUM(B7:E7)', curBold);
      set(6, 6, 'Optimized', { textAlign: 'center', color: '#64748b' });

      set(7, 0, 'R&D and Engineering');
      set(7, 1, '110000', cur);
      set(7, 2, '125000', cur);
      set(7, 3, '140000', cur);
      set(7, 4, '165000', cur);
      set(7, 5, '=SUM(B8:E8)', curBold);
      set(7, 6, 'Within Cap', { textAlign: 'center', color: '#64748b' });

      set(8, 0, 'Sales & Marketing');
      set(8, 1, '48000', cur);
      set(8, 2, '66000', cur);
      set(8, 3, '88000', cur);
      set(8, 4, '115000', cur);
      set(8, 5, '=SUM(B9:E9)', curBold);
      set(8, 6, 'Scaling', { textAlign: 'center', color: '#64748b' });

      // Total OPEX
      set(9, 0, 'Total Operating Cost', { bold: true, backgroundColor: '#fee2e2', color: '#991b1b' });
      ['B', 'C', 'D', 'E', 'F'].forEach((col, i) =>
        set(9, i + 1, `=SUM(${col}7:${col}9)`, {
          ...cur,
          bold: true,
          backgroundColor: '#fee2e2',
          color: '#991b1b',
        })
      );
      set(9, 6, 'Audited', { textAlign: 'center', backgroundColor: '#fee2e2', color: '#991b1b', bold: true });

      // Net Profit
      set(10, 0, 'Net Operating Profit', { bold: true, backgroundColor: '#dbeafe', color: '#1e3a8a' });
      ['B', 'C', 'D', 'E', 'F'].forEach((col, i) =>
        set(10, i + 1, `=${col}6-${col}10`, {
          ...cur,
          bold: true,
          backgroundColor: '#dbeafe',
          color: '#1e3a8a',
          borderBottom: '2px solid #2563eb',
        })
      );
      set(10, 6, '=IF(F11>0,"Profitable","Deficit")', {
        textAlign: 'center',
        bold: true,
        backgroundColor: '#dbeafe',
        color: '#059669',
      });

      // Net Margin %
      set(11, 0, 'Net Operating Margin %', { bold: true });
      ['B', 'C', 'D', 'E', 'F'].forEach((col, i) =>
        set(11, i + 1, `=${col}11/${col}6`, {
          numberFormat: 'percent',
          decimals: 1,
          textAlign: 'right',
          bold: true,
          color: '#059669',
        })
      );
      set(11, 6, '=AVERAGE(B12:E12)', {
        numberFormat: 'percent',
        decimals: 1,
        textAlign: 'center',
        bold: true,
      });

      // Embedded Floating Chart Linked Live to Total Revenue (Row 6: B6:E6)
      sheet1.charts.push({
        id: genSheetId('cht'),
        kind: 'bar',
        title: 'Quarterly Revenue vs Net Profit',
        dataRange: 'B6:E6',
        x: 38,
        y: 356,
        width: 470,
        height: 235,
      });

      // Sheet 2: KPIs (Cross-Sheet Formula Linked!)
      const sheet2 = createBlankWorksheet('Executive Summary', 30, 12);
      sheet2.tabColor = '#2563eb';
      sheet2.colWidths = { 0: 240, 1: 160, 2: 200 };
      sheet2.cells[cellKey(0, 0)] = {
        raw: 'EXECUTIVE SUMMARY (LINKED TO OPERATING MODEL)',
        style: { bold: true, fontSize: 12, color: '#ffffff', backgroundColor: '#1e3a8a' },
      };
      sheet2.merges.push({ startRow: 0, startCol: 0, endRow: 0, endCol: 2 });

      sheet2.cells[cellKey(2, 0)] = { raw: 'Metric', style: { bold: true, backgroundColor: '#f1f5f9' } };
      sheet2.cells[cellKey(2, 1)] = { raw: 'Value', style: { bold: true, backgroundColor: '#f1f5f9', textAlign: 'right' } };
      sheet2.cells[cellKey(2, 2)] = { raw: 'Formula Source', style: { bold: true, backgroundColor: '#f1f5f9' } };

      sheet2.cells[cellKey(3, 0)] = { raw: 'Total FY26 Revenue' };
      sheet2.cells[cellKey(3, 1)] = { raw: "='Operating Model'!F6", style: { ...curBold } };
      sheet2.cells[cellKey(3, 2)] = { raw: 'Cross-sheet reference', style: { color: '#64748b' } };

      sheet2.cells[cellKey(4, 0)] = { raw: 'Total FY26 Operating Cost' };
      sheet2.cells[cellKey(4, 1)] = { raw: "='Operating Model'!F10", style: { ...cur } };
      sheet2.cells[cellKey(4, 2)] = { raw: 'Cross-sheet reference', style: { color: '#64748b' } };

      sheet2.cells[cellKey(5, 0)] = { raw: 'FY26 Net Profit', style: { bold: true } };
      sheet2.cells[cellKey(5, 1)] = { raw: "='Operating Model'!F11", style: { ...curBold, color: '#059669' } };
      sheet2.cells[cellKey(5, 2)] = { raw: 'Cross-sheet reference', style: { color: '#64748b' } };

      return populateAndEvaluate([sheet1, sheet2]);
    },
  },
  {
    id: 'personal-budget',
    name: 'Personal Monthly Budget',
    category: 'Personal',
    description: 'Track income, housing, food, and automated savings goal progress.',
    accent: '#059669',
    buildSheets: () => {
      const sh = createBlankWorksheet('Monthly Budget', 35, 12);
      sh.colWidths = { 0: 190, 1: 120, 2: 120, 3: 120 };
      const cur: SheetCell['style'] = { numberFormat: 'currency', decimals: 0, textAlign: 'right' };

      sh.cells[cellKey(0, 0)] = { raw: 'Category', style: { bold: true, backgroundColor: '#059669', color: '#fff' } };
      sh.cells[cellKey(0, 1)] = { raw: 'Planned', style: { bold: true, backgroundColor: '#059669', color: '#fff', textAlign: 'right' } };
      sh.cells[cellKey(0, 2)] = { raw: 'Actual', style: { bold: true, backgroundColor: '#059669', color: '#fff', textAlign: 'right' } };
      sh.cells[cellKey(0, 3)] = { raw: 'Variance', style: { bold: true, backgroundColor: '#059669', color: '#fff', textAlign: 'right' } };

      const items = [
        ['Housing & Rent', '1450', '1450'],
        ['Groceries & Dining', '550', '490'],
        ['Utilities & Fiber', '240', '225'],
        ['Cloud & Software', '110', '95'],
        ['Savings Reserve', '800', '920'],
      ];
      items.forEach((it, idx) => {
        const r = idx + 1;
        sh.cells[cellKey(r, 0)] = { raw: it[0] };
        sh.cells[cellKey(r, 1)] = { raw: it[1], style: cur };
        sh.cells[cellKey(r, 2)] = { raw: it[2], style: cur };
        sh.cells[cellKey(r, 3)] = { raw: `=B${r + 1}-C${r + 1}`, style: { ...cur, bold: true } };
      });

      sh.cells[cellKey(6, 0)] = { raw: 'Total Outflow', style: { bold: true, backgroundColor: '#ecfdf5' } };
      sh.cells[cellKey(6, 1)] = { raw: '=SUM(B2:B6)', style: { ...cur, bold: true, backgroundColor: '#ecfdf5' } };
      sh.cells[cellKey(6, 2)] = { raw: '=SUM(C2:C6)', style: { ...cur, bold: true, backgroundColor: '#ecfdf5' } };
      sh.cells[cellKey(6, 3)] = { raw: '=SUM(D2:D6)', style: { ...cur, bold: true, backgroundColor: '#ecfdf5', color: '#059669' } };
      sh.freezeRow = 1;

      return populateAndEvaluate([sh]);
    },
  },
  {
    id: 'blank-workbook',
    name: 'Blank Workbook',
    category: 'Minimal',
    description: 'Clean empty spreadsheet grid ready for formulas, data tables, and imports.',
    accent: '#107c41',
    buildSheets: () => [createBlankWorksheet('Sheet1', 50, 26)],
  },
];
