export type SheetsUiSkin = 'wps-emerald' | 'wps-light' | 'wps-dark' | 'app';

export type CellNumberFormat = 'general' | 'number' | 'currency' | 'percent' | 'integer' | 'date' | 'text';

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  wrapText?: boolean;
  borderTop?: string;
  borderBottom?: string;
  borderLeft?: string;
  borderRight?: string;
  numberFormat?: CellNumberFormat;
  decimals?: number;
}

export interface SheetCell {
  raw: string; // Raw user input (e.g. "=SUM(B2:B5)", "1200", "Q1 Revenue")
  value?: string | number | boolean; // Computed display value (cached after calc)
  formulaError?: string;
  style?: CellStyle;
  comment?: string;
}

export interface MergedCellRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface SheetChartWidget {
  id: string;
  kind: 'bar' | 'line' | 'donut';
  title: string;
  dataRange: string; // e.g. "A4:E5" (Row 1 labels / Col 1 labels & values)
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorksheetTab {
  id: string;
  name: string;
  tabColor?: string;
  rowCount: number;
  colCount: number;
  cells: Record<string, SheetCell>; // keyed by "R,C" e.g. "0,0" for A1
  colWidths: Record<number, number>;
  rowHeights: Record<number, number>;
  merges: MergedCellRange[];
  charts: SheetChartWidget[];
  freezeRow: number; // 0 = none, 1 = freeze row 1
  freezeCol: number; // 0 = none, 1 = freeze col A
  filterEnabled: boolean;
  activeFilters: Record<number, string>; // colIdx -> substring filter
  isProtected?: boolean;
}

export interface CellSelectionRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export type SheetsRibbonTab =
  | 'menu'
  | 'home'
  | 'insert'
  | 'formulas'
  | 'data'
  | 'review'
  | 'view';

export interface WorkbookTab {
  id: string;
  fileId: string | null;
  title: string;
  sheets: WorksheetTab[];
  activeSheetId: string;
  historyPast: WorksheetTab[][];
  historyFuture: WorksheetTab[][];
  isDirty: boolean;
  lastSavedAt: string | null;
  author: string;
}

export interface SheetsTemplatePreset {
  id: string;
  name: string;
  category: 'Finance' | 'Operations' | 'Personal' | 'Minimal';
  description: string;
  accent: string;
  buildSheets: () => WorksheetTab[];
}
