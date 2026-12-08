import { create } from 'zustand';
import {
  WorkbookTab,
  WorksheetTab,
  SheetCell,
  CellStyle,
  CellSelectionRange,
  SheetsRibbonTab,
  SheetsUiSkin,
  SheetChartWidget,
} from '../types';
import {
  SHEETS_TEMPLATES,
  createBlankWorksheet,
  genSheetId,
} from '../sheetsTemplates';
import {
  cellKey,
  parseCellKey,
  coordsToA1,
  shiftFormulaReferences,
  FormulaEvaluator,
} from '../formulaEngine';
import { api } from '@/services/api';

const STORAGE_SKIN_KEY = 'master_sheets_ui_skin';
const STORAGE_DRAFT_KEY = 'master_sheets_autosave_v1';

const getInitialSkin = (): SheetsUiSkin => {
  try {
    const raw = localStorage.getItem(STORAGE_SKIN_KEY);
    if (raw === 'wps-emerald' || raw === 'wps-light' || raw === 'wps-dark' || raw === 'app') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'wps-emerald';
};

const createInitialWorkbook = (
  templateId: string = 'operating-model',
  customTitle?: string,
  author: string = 'Master Cloud User'
): WorkbookTab => {
  const tpl = SHEETS_TEMPLATES.find((t) => t.id === templateId) || SHEETS_TEMPLATES[0];
  const sheets = tpl.buildSheets();
  return {
    id: genSheetId('wb'),
    fileId: null,
    title: customTitle || tpl.name.split(' (')[0],
    sheets,
    activeSheetId: sheets[0].id,
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author,
  };
};

const cloneSheets = (sheets: WorksheetTab[]): WorksheetTab[] => JSON.parse(JSON.stringify(sheets));

const recalculateAllSheets = (sheets: WorksheetTab[]): WorksheetTab[] =>
  sheets.map((s) => ({
    ...s,
    cells: FormulaEvaluator.evaluateSheetAndRelated(sheets, s.id),
  }));

interface MasterSheetsState {
  tabs: WorkbookTab[];
  activeTabId: string;

  // Cursor & Range Selection
  activeCell: { row: number; col: number };
  selection: CellSelectionRange;
  editingCell: { row: number; col: number } | null;
  draftInput: string;
  clipboardRange: {
    rows: number;
    cols: number;
    data: Record<string, SheetCell>; // keyed "rOffset,cOffset"
  } | null;

  // Chrome & View State
  uiSkin: SheetsUiSkin;
  activeRibbonTab: SheetsRibbonTab;
  isRibbonCollapsed: boolean;
  isBackstageOpen: boolean;
  backstageSection: 'info' | 'new' | 'open' | 'export';
  showGridlines: boolean;
  showFormulaBar: boolean;
  showHeadings: boolean;
  showFormulasMode: boolean;
  zoomLevel: number;
  isSaving: boolean;

  // Modals
  isCommandPaletteOpen: boolean;
  isFindReplaceOpen: boolean;
  isInsertChartOpen: boolean;
  isInsertFunctionOpen: boolean;
  isCommentModalOpen: boolean;
  isShortcutsOpen: boolean;

  // Actions
  setUiSkin: (skin: SheetsUiSkin) => void;
  setActiveRibbonTab: (tab: SheetsRibbonTab) => void;
  toggleRibbonCollapsed: () => void;
  openBackstage: (sec?: MasterSheetsState['backstageSection']) => void;
  closeBackstage: () => void;
  toggleGridlines: () => void;
  toggleFormulaBar: () => void;
  toggleHeadings: () => void;
  toggleShowFormulasMode: () => void;
  setZoomLevel: (zoom: number) => void;

  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsFindReplaceOpen: (open: boolean) => void;
  setIsInsertChartOpen: (open: boolean) => void;
  setIsInsertFunctionOpen: (open: boolean) => void;
  setIsCommentModalOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;

  // Workbook management
  setActiveTabId: (id: string) => void;
  openNewWorkbook: (templateId?: string, title?: string) => void;
  openImportedWorkbook: (title: string, sheets: WorksheetTab[], fileId?: string | null) => void;
  closeTab: (id: string) => void;
  updateWorkbookTitle: (title: string) => void;
  saveWorkbook: () => Promise<void>;

  // Worksheet management
  setActiveSheetId: (sheetId: string) => void;
  addSheet: () => void;
  renameSheet: (sheetId: string, name: string) => void;
  deleteSheet: (sheetId: string) => void;
  duplicateSheet: (sheetId: string) => void;
  setSheetTabColor: (sheetId: string, color?: string) => void;

  // Selection & Editing
  selectCell: (row: number, col: number, extend?: boolean) => void;
  setSelectionRange: (range: CellSelectionRange) => void;
  startEditing: (row?: number, col?: number, initialDraft?: string) => void;
  setDraftInput: (val: string) => void;
  commitEditing: () => void;
  cancelEditing: () => void;

  // Undo / Redo & Recalc
  undo: () => void;
  redo: () => void;
  recalculateNow: () => void;

  // Cell Mutations & Formatting
  setCellValue: (row: number, col: number, raw: string) => void;
  applyStyleToSelection: (stylePatch: Partial<CellStyle>) => void;
  setOuterBordersToSelection: (mode: 'none' | 'all' | 'bottom' | 'box') => void;
  clearSelectedRange: (mode: 'contents' | 'formats' | 'all') => void;
  mergeSelectedCells: () => void;
  unmergeSelectedCells: () => void;
  autoFillSelectionTo: (targetEndRow: number, targetEndCol: number) => void;
  copySelection: () => void;
  pasteAtActiveCell: () => void;
  applyAutoSum: (fnName: 'SUM' | 'AVERAGE' | 'COUNT' | 'MIN' | 'MAX') => void;
  setCellComment: (row: number, col: number, comment: string) => void;

  // Rows, Columns, Freeze, Sort, Filter, Protect
  insertRow: (above?: boolean) => void;
  deleteRow: () => void;
  insertCol: (left?: boolean) => void;
  deleteCol: () => void;
  setColWidth: (col: number, width: number) => void;
  setRowHeight: (row: number, height: number) => void;
  setFreezePane: (freezeRow: number, freezeCol: number) => void;
  sortColumn: (asc: boolean) => void;
  toggleFilter: () => void;
  setColumnFilter: (col: number, query: string) => void;
  toggleProtectSheet: () => void;
  removeDuplicatesInCol: () => number;

  // Charts & Find/Replace
  addChart: (chart: Omit<SheetChartWidget, 'id'>) => void;
  updateChart: (chartId: string, patch: Partial<SheetChartWidget>) => void;
  deleteChart: (chartId: string) => void;
  findAndReplaceAll: (findText: string, replaceWith: string) => number;
}

const normalizeRange = (sel: CellSelectionRange): CellSelectionRange => ({
  startRow: Math.min(sel.startRow, sel.endRow),
  startCol: Math.min(sel.startCol, sel.endCol),
  endRow: Math.max(sel.startRow, sel.endRow),
  endCol: Math.max(sel.startCol, sel.endCol),
});

const mutateWorkbook = (
  state: MasterSheetsState,
  sheetMutator: (activeSheet: WorksheetTab, tab: WorkbookTab) => WorksheetTab[],
  recordHistory: boolean = true
): Partial<MasterSheetsState> => {
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== state.activeTabId) return tab;
    const active = tab.sheets.find((s) => s.id === tab.activeSheetId);
    if (!active) return tab;

    const historyPast = recordHistory
      ? [...tab.historyPast.slice(-29), cloneSheets(tab.sheets)]
      : tab.historyPast;
    const nextSheets = recalculateAllSheets(sheetMutator(active, tab));
    return {
      ...tab,
      sheets: nextSheets,
      historyPast,
      historyFuture: recordHistory ? [] : tab.historyFuture,
      isDirty: true,
    };
  });

  try {
    const active = tabs.find((t) => t.id === state.activeTabId);
    if (active) {
      localStorage.setItem(
        STORAGE_DRAFT_KEY,
        JSON.stringify({ title: active.title, sheets: active.sheets })
      );
    }
  } catch {
    // ignore quota errors
  }

  return { tabs };
};

const defaultWorkbook = createInitialWorkbook('operating-model');

export const useMasterSheetsStore = create<MasterSheetsState>((set, get) => ({
  tabs: [defaultWorkbook],
  activeTabId: defaultWorkbook.id,

  activeCell: { row: 0, col: 0 },
  selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
  editingCell: null,
  draftInput: defaultWorkbook.sheets[0]?.cells['0,0']?.raw || '',
  clipboardRange: null,

  uiSkin: getInitialSkin(),
  activeRibbonTab: 'home',
  isRibbonCollapsed: false,
  isBackstageOpen: false,
  backstageSection: 'info',
  showGridlines: true,
  showFormulaBar: true,
  showHeadings: true,
  showFormulasMode: false,
  zoomLevel: 100,
  isSaving: false,

  isCommandPaletteOpen: false,
  isFindReplaceOpen: false,
  isInsertChartOpen: false,
  isInsertFunctionOpen: false,
  isCommentModalOpen: false,
  isShortcutsOpen: false,

  setUiSkin: (uiSkin) => {
    try {
      localStorage.setItem(STORAGE_SKIN_KEY, uiSkin);
    } catch {
      // ignore
    }
    set({ uiSkin });
  },

  setActiveRibbonTab: (tab) => {
    if (tab === 'menu') {
      set({ isBackstageOpen: true });
      return;
    }
    set({ activeRibbonTab: tab, isRibbonCollapsed: false });
  },

  toggleRibbonCollapsed: () => set((s) => ({ isRibbonCollapsed: !s.isRibbonCollapsed })),
  openBackstage: (backstageSection = 'info') => set({ isBackstageOpen: true, backstageSection }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  toggleGridlines: () => set((s) => ({ showGridlines: !s.showGridlines })),
  toggleFormulaBar: () => set((s) => ({ showFormulaBar: !s.showFormulaBar })),
  toggleHeadings: () => set((s) => ({ showHeadings: !s.showHeadings })),
  toggleShowFormulasMode: () => set((s) => ({ showFormulasMode: !s.showFormulasMode })),
  setZoomLevel: (zoom) => set({ zoomLevel: Math.max(60, Math.min(160, zoom)) }),

  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsFindReplaceOpen: (open) => set({ isFindReplaceOpen: open }),
  setIsInsertChartOpen: (open) => set({ isInsertChartOpen: open }),
  setIsInsertFunctionOpen: (open) => set({ isInsertFunctionOpen: open }),
  setIsCommentModalOpen: (open) => set({ isCommentModalOpen: open }),
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),

  setActiveTabId: (id) =>
    set((s) => {
      const target = s.tabs.find((t) => t.id === id);
      const sheet = target?.sheets.find((sh) => sh.id === target.activeSheetId);
      return {
        activeTabId: id,
        activeCell: { row: 0, col: 0 },
        selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
        editingCell: null,
        draftInput: sheet?.cells['0,0']?.raw || '',
      };
    }),

  openNewWorkbook: (templateId = 'operating-model', title) => {
    const wb = createInitialWorkbook(templateId, title);
    set((s) => ({
      tabs: [...s.tabs, wb],
      activeTabId: wb.id,
      activeCell: { row: 0, col: 0 },
      selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
      editingCell: null,
      draftInput: wb.sheets[0]?.cells['0,0']?.raw || '',
      isBackstageOpen: false,
      activeRibbonTab: 'home',
    }));
  },

  openImportedWorkbook: (title, sheets, fileId = null) => {
    const safeSheets = recalculateAllSheets(sheets.length > 0 ? sheets : [createBlankWorksheet('Sheet1')]);
    const wb: WorkbookTab = {
      id: genSheetId('wb'),
      fileId,
      title: title || 'Imported Workbook',
      sheets: safeSheets,
      activeSheetId: safeSheets[0].id,
      historyPast: [],
      historyFuture: [],
      isDirty: false,
      lastSavedAt: fileId ? new Date().toISOString() : null,
      author: 'Master Cloud User',
    };
    set((s) => ({
      tabs: [...s.tabs, wb],
      activeTabId: wb.id,
      activeCell: { row: 0, col: 0 },
      selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
      editingCell: null,
      draftInput: safeSheets[0]?.cells['0,0']?.raw || '',
      isBackstageOpen: false,
    }));
  },

  closeTab: (id) => {
    const state = get();
    if (state.tabs.length <= 1) {
      const blank = createInitialWorkbook('blank-workbook');
      set({
        tabs: [blank],
        activeTabId: blank.id,
        activeCell: { row: 0, col: 0 },
        selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
        editingCell: null,
        draftInput: '',
      });
      return;
    }
    const remaining = state.tabs.filter((t) => t.id !== id);
    const nextActive = state.activeTabId === id ? remaining[remaining.length - 1].id : state.activeTabId;
    set({ activeTabId: nextActive, editingCell: null });
  },

  updateWorkbookTitle: (title) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, title, isDirty: true } : t)),
    })),

  saveWorkbook: async () => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === state.activeTabId);
    if (!tab) return;
    set({ isSaving: true });
    try {
      const payload = JSON.stringify({
        format: 'msheet',
        version: '1.0',
        title: tab.title,
        sheets: tab.sheets,
        updatedAt: new Date().toISOString(),
      });
      localStorage.setItem(STORAGE_DRAFT_KEY, payload);
      if (tab.fileId) {
        const blob = new Blob([payload], { type: 'application/x-master-sheet' });
        await api.uploadFile(
          new File([blob], `${tab.title.trim() || 'Workbook'}.msheet`, { type: 'application/x-master-sheet' }),
          null
        );
      }
      set((s) => ({
        isSaving: false,
        tabs: s.tabs.map((t) =>
          t.id === tab.id ? { ...t, isDirty: false, lastSavedAt: new Date().toISOString() } : t
        ),
      }));
    } catch {
      set({ isSaving: false });
    }
  },

  setActiveSheetId: (sheetId) =>
    set((s) => {
      const wb = s.tabs.find((t) => t.id === s.activeTabId);
      const targetSheet = wb?.sheets.find((sh) => sh.id === sheetId);
      return {
        editingCell: null,
        activeCell: { row: 0, col: 0 },
        selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
        draftInput: targetSheet?.cells['0,0']?.raw || '',
        tabs: s.tabs.map((t) =>
          t.id === s.activeTabId ? { ...t, activeSheetId: sheetId } : t
        ),
      };
    }),

  addSheet: () =>
    set((s) =>
      mutateWorkbook(s, (_active, tab) => {
        const nextNum = tab.sheets.length + 1;
        const fresh = createBlankWorksheet(`Sheet${nextNum}`);
        return [...tab.sheets, fresh];
      })
    ),

  renameSheet: (sheetId, name) =>
    set((s) =>
      mutateWorkbook(s, (_active, tab) => {
        const clean = name.trim() || 'Sheet';
        return tab.sheets.map((sh) => (sh.id === sheetId ? { ...sh, name: clean } : sh));
      })
    ),

  deleteSheet: (sheetId) =>
    set((s) => {
      const updated = mutateWorkbook(s, (_active, tab) => {
        if (tab.sheets.length <= 1) return tab.sheets;
        return tab.sheets.filter((sh) => sh.id !== sheetId);
      });
      const tabs = (updated.tabs || s.tabs).map((tab) => {
        if (tab.id !== s.activeTabId) return tab;
        const stillExists = tab.sheets.some((sh) => sh.id === tab.activeSheetId);
        return stillExists ? tab : { ...tab, activeSheetId: tab.sheets[0].id };
      });
      return { tabs };
    }),

  duplicateSheet: (sheetId) =>
    set((s) =>
      mutateWorkbook(s, (_active, tab) => {
        const idx = tab.sheets.findIndex((sh) => sh.id === sheetId);
        if (idx < 0) return tab.sheets;
        const copy: WorksheetTab = JSON.parse(JSON.stringify(tab.sheets[idx]));
        copy.id = genSheetId('tab');
        copy.name = `${copy.name} (Copy)`;
        const next = [...tab.sheets];
        next.splice(idx + 1, 0, copy);
        return next;
      })
    ),

  setSheetTabColor: (sheetId, color) =>
    set((s) =>
      mutateWorkbook(
        s,
        (_active, tab) => tab.sheets.map((sh) => (sh.id === sheetId ? { ...sh, tabColor: color } : sh)),
        false
      )
    ),

  selectCell: (row, col, extend = false) =>
    set((s) => {
      const wb = s.tabs.find((t) => t.id === s.activeTabId);
      const sheet = wb?.sheets.find((sh) => sh.id === wb.activeSheetId);
      const maxR = (sheet?.rowCount || 40) - 1;
      const maxC = (sheet?.colCount || 20) - 1;
      const clampedR = Math.max(0, Math.min(maxR, row));
      const clampedC = Math.max(0, Math.min(maxC, col));

      if (extend) {
        return {
          selection: {
            startRow: s.selection.startRow,
            startCol: s.selection.startCol,
            endRow: clampedR,
            endCol: clampedC,
          },
        };
      }
      const raw = sheet?.cells[cellKey(clampedR, clampedC)]?.raw || '';
      return {
        activeCell: { row: clampedR, col: clampedC },
        selection: { startRow: clampedR, startCol: clampedC, endRow: clampedR, endCol: clampedC },
        editingCell: null,
        draftInput: raw,
      };
    }),

  setSelectionRange: (selection) => set({ selection }),

  startEditing: (row, col, initialDraft) =>
    set((s) => {
      const r = row ?? s.activeCell.row;
      const c = col ?? s.activeCell.col;
      const wb = s.tabs.find((t) => t.id === s.activeTabId);
      const sheet = wb?.sheets.find((sh) => sh.id === wb.activeSheetId);
      if (sheet?.isProtected) return {};
      const existing = sheet?.cells[cellKey(r, c)]?.raw || '';
      return {
        activeCell: { row: r, col: c },
        selection: { startRow: r, startCol: c, endRow: r, endCol: c },
        editingCell: { row: r, col: c },
        draftInput: initialDraft !== undefined ? initialDraft : existing,
      };
    }),

  setDraftInput: (draftInput) => set({ draftInput }),

  commitEditing: () => {
    const state = get();
    const target = state.editingCell || state.activeCell;
    state.setCellValue(target.row, target.col, state.draftInput);
    set({ editingCell: null });
  },

  cancelEditing: () =>
    set((s) => {
      const wb = s.tabs.find((t) => t.id === s.activeTabId);
      const sheet = wb?.sheets.find((sh) => sh.id === wb.activeSheetId);
      const raw = sheet?.cells[cellKey(s.activeCell.row, s.activeCell.col)]?.raw || '';
      return { editingCell: null, draftInput: raw };
    }),

  undo: () =>
    set((s) => ({
      editingCell: null,
      tabs: s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId || tab.historyPast.length === 0) return tab;
        const prev = tab.historyPast[tab.historyPast.length - 1];
        return {
          ...tab,
          sheets: prev,
          activeSheetId: prev.some((sh) => sh.id === tab.activeSheetId) ? tab.activeSheetId : prev[0].id,
          historyPast: tab.historyPast.slice(0, -1),
          historyFuture: [cloneSheets(tab.sheets), ...tab.historyFuture].slice(0, 30),
          isDirty: true,
        };
      }),
    })),

  redo: () =>
    set((s) => ({
      editingCell: null,
      tabs: s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId || tab.historyFuture.length === 0) return tab;
        const next = tab.historyFuture[0];
        return {
          ...tab,
          sheets: next,
          activeSheetId: next.some((sh) => sh.id === tab.activeSheetId) ? tab.activeSheetId : next[0].id,
          historyPast: [...tab.historyPast, cloneSheets(tab.sheets)].slice(-30),
          historyFuture: tab.historyFuture.slice(1),
          isDirty: true,
        };
      }),
    })),

  recalculateNow: () =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId ? { ...t, sheets: recalculateAllSheets(t.sheets) } : t
      ),
    })),

  setCellValue: (row, col, raw) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        if (active.isProtected) return tab.sheets;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          const key = cellKey(row, col);
          const existing = nextCells[key];
          if (raw === '' && !existing?.style && !existing?.comment) {
            delete nextCells[key];
          } else {
            nextCells[key] = { ...existing, raw };
          }
          return { ...sh, cells: nextCells };
        });
      })
    ),

  applyStyleToSelection: (stylePatch) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        if (active.isProtected) return tab.sheets;
        const rng = normalizeRange(s.selection);
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          for (let r = rng.startRow; r <= rng.endRow; r++) {
            for (let c = rng.startCol; c <= rng.endCol; c++) {
              const k = cellKey(r, c);
              const prev = nextCells[k] || { raw: '' };
              nextCells[k] = {
                ...prev,
                style: { ...prev.style, ...stylePatch },
              };
            }
          }
          return { ...sh, cells: nextCells };
        });
      })
    ),

  setOuterBordersToSelection: (mode) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        if (active.isProtected) return tab.sheets;
        const rng = normalizeRange(s.selection);
        const line = '1px solid #334155';
        const thick = '2px solid #0f172a';
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          for (let r = rng.startRow; r <= rng.endRow; r++) {
            for (let c = rng.startCol; c <= rng.endCol; c++) {
              const k = cellKey(r, c);
              const prev = nextCells[k] || { raw: '' };
              const nextStyle: CellStyle = { ...prev.style };
              if (mode === 'none') {
                delete nextStyle.borderTop;
                delete nextStyle.borderBottom;
                delete nextStyle.borderLeft;
                delete nextStyle.borderRight;
              } else if (mode === 'all') {
                nextStyle.borderTop = line;
                nextStyle.borderBottom = line;
                nextStyle.borderLeft = line;
                nextStyle.borderRight = line;
              } else if (mode === 'bottom') {
                if (r === rng.endRow) nextStyle.borderBottom = thick;
              } else if (mode === 'box') {
                if (r === rng.startRow) nextStyle.borderTop = line;
                if (r === rng.endRow) nextStyle.borderBottom = line;
                if (c === rng.startCol) nextStyle.borderLeft = line;
                if (c === rng.endCol) nextStyle.borderRight = line;
              }
              nextCells[k] = { ...prev, style: nextStyle };
            }
          }
          return { ...sh, cells: nextCells };
        });
      })
    ),

  clearSelectedRange: (mode) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        if (active.isProtected) return tab.sheets;
        const rng = normalizeRange(s.selection);
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          for (let r = rng.startRow; r <= rng.endRow; r++) {
            for (let c = rng.startCol; c <= rng.endCol; c++) {
              const k = cellKey(r, c);
              const prev = nextCells[k];
              if (!prev) continue;
              if (mode === 'all') {
                delete nextCells[k];
              } else if (mode === 'contents') {
                nextCells[k] = { ...prev, raw: '', value: '' };
              } else if (mode === 'formats') {
                nextCells[k] = { raw: prev.raw, value: prev.value, comment: prev.comment };
              }
            }
          }
          return { ...sh, cells: nextCells };
        });
      })
    ),

  mergeSelectedCells: () =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const rng = normalizeRange(s.selection);
        if (rng.startRow === rng.endRow && rng.startCol === rng.endCol) return tab.sheets;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const cleanMerges = sh.merges.filter(
            (m) =>
              m.endRow < rng.startRow ||
              m.startRow > rng.endRow ||
              m.endCol < rng.startCol ||
              m.startCol > rng.endCol
          );
          return { ...sh, merges: [...cleanMerges, rng] };
        });
      })
    ),

  unmergeSelectedCells: () =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const rng = normalizeRange(s.selection);
        return tab.sheets.map((sh) =>
          sh.id !== active.id
            ? sh
            : {
                ...sh,
                merges: sh.merges.filter(
                  (m) =>
                    m.endRow < rng.startRow ||
                    m.startRow > rng.endRow ||
                    m.endCol < rng.startCol ||
                    m.startCol > rng.endCol
                ),
              }
        );
      })
    ),

  autoFillSelectionTo: (targetEndRow, targetEndCol) =>
    set((s) => {
      const src = normalizeRange(s.selection);
      const updated = mutateWorkbook(s, (active, tab) => {
        if (active.isProtected) return tab.sheets;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          const srcRows = src.endRow - src.startRow + 1;
          const srcCols = src.endCol - src.startCol + 1;

          // Fill Downward
          if (targetEndRow > src.endRow) {
            for (let r = src.endRow + 1; r <= targetEndRow; r++) {
              const step = r - src.startRow;
              const srcR = src.startRow + ((r - src.startRow) % srcRows);
              for (let c = src.startCol; c <= src.endCol; c++) {
                const base = sh.cells[cellKey(srcR, c)];
                if (!base) continue;
                let nextRaw = base.raw;
                if (nextRaw.startsWith('=')) {
                  nextRaw = shiftFormulaReferences(nextRaw, r - srcR, 0);
                } else if (/^-?\d+(\.\d+)?$/.test(nextRaw.trim()) && srcRows >= 2) {
                  const first = parseFloat(sh.cells[cellKey(src.startRow, c)]?.raw || '0');
                  const second = parseFloat(sh.cells[cellKey(src.startRow + 1, c)]?.raw || '0');
                  if (!Number.isNaN(first) && !Number.isNaN(second)) {
                    nextRaw = String(first + (second - first) * step);
                  }
                } else if (/^Q(\d)$/i.test(nextRaw.trim())) {
                  const baseQ = parseInt(nextRaw.trim().slice(1), 10);
                  nextRaw = `Q${((baseQ - 1 + (r - srcR)) % 4) + 1}`;
                }
                nextCells[cellKey(r, c)] = { raw: nextRaw, style: base.style ? { ...base.style } : undefined };
              }
            }
          }

          // Fill Rightward
          if (targetEndCol > src.endCol) {
            for (let c = src.endCol + 1; c <= targetEndCol; c++) {
              const srcC = src.startCol + ((c - src.startCol) % srcCols);
              for (let r = src.startRow; r <= src.endRow; r++) {
                const base = sh.cells[cellKey(r, srcC)];
                if (!base) continue;
                let nextRaw = base.raw;
                if (nextRaw.startsWith('=')) {
                  nextRaw = shiftFormulaReferences(nextRaw, 0, c - srcC);
                }
                nextCells[cellKey(r, c)] = { raw: nextRaw, style: base.style ? { ...base.style } : undefined };
              }
            }
          }

          return { ...sh, cells: nextCells };
        });
      });

      return {
        ...updated,
        selection: {
          startRow: src.startRow,
          startCol: src.startCol,
          endRow: Math.max(src.endRow, targetEndRow),
          endCol: Math.max(src.endCol, targetEndCol),
        },
      };
    }),

  copySelection: () =>
    set((s) => {
      const wb = s.tabs.find((t) => t.id === s.activeTabId);
      const sheet = wb?.sheets.find((sh) => sh.id === wb.activeSheetId);
      if (!sheet) return {};
      const rng = normalizeRange(s.selection);
      const data: Record<string, SheetCell> = {};
      for (let r = rng.startRow; r <= rng.endRow; r++) {
        for (let c = rng.startCol; c <= rng.endCol; c++) {
          const cell = sheet.cells[cellKey(r, c)];
          if (cell) {
            data[cellKey(r - rng.startRow, c - rng.startCol)] = JSON.parse(JSON.stringify(cell));
          }
        }
      }
      return {
        clipboardRange: {
          rows: rng.endRow - rng.startRow + 1,
          cols: rng.endCol - rng.startCol + 1,
          data,
        },
      };
    }),

  pasteAtActiveCell: () =>
    set((s) => {
      if (!s.clipboardRange) return {};
      const { rows, cols, data } = s.clipboardRange;
      const baseR = s.activeCell.row;
      const baseC = s.activeCell.col;
      return mutateWorkbook(s, (active, tab) => {
        if (active.isProtected) return tab.sheets;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          for (let dr = 0; dr < rows; dr++) {
            for (let dc = 0; dc < cols; dc++) {
              const copied = data[cellKey(dr, dc)];
              if (copied) {
                nextCells[cellKey(baseR + dr, baseC + dc)] = JSON.parse(JSON.stringify(copied));
              }
            }
          }
          return { ...sh, cells: nextCells };
        });
      });
    }),

  applyAutoSum: (fnName) => {
    const state = get();
    const wb = state.tabs.find((t) => t.id === state.activeTabId);
    const sheet = wb?.sheets.find((sh) => sh.id === wb.activeSheetId);
    if (!sheet) return;

    const { row, col } = state.activeCell;
    // Scan upwards for contiguous numeric cells
    let topR = row - 1;
    while (topR >= 0) {
      const c = sheet.cells[cellKey(topR, col)];
      if (!c || (typeof c.value !== 'number' && !/^-?\d+(\.\d+)?$/.test((c.raw || '').trim()))) {
        break;
      }
      topR--;
    }
    topR++;

    let formula = '';
    if (topR < row) {
      formula = `=${fnName}(${coordsToA1(topR, col)}:${coordsToA1(row - 1, col)})`;
    } else {
      // Scan leftwards if nothing directly above
      let leftC = col - 1;
      while (leftC >= 0) {
        const c = sheet.cells[cellKey(row, leftC)];
        if (!c || (typeof c.value !== 'number' && !/^-?\d+(\.\d+)?$/.test((c.raw || '').trim()))) {
          break;
        }
        leftC--;
      }
      leftC++;
      if (leftC < col) {
        formula = `=${fnName}(${coordsToA1(row, leftC)}:${coordsToA1(row, col - 1)})`;
      } else {
        formula = `=${fnName}(A1:A5)`;
      }
    }

    state.setCellValue(row, col, formula);
    set({ draftInput: formula });
  },

  setCellComment: (row, col, comment) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) =>
        tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const key = cellKey(row, col);
          const prev = sh.cells[key] || { raw: '' };
          return {
            ...sh,
            cells: {
              ...sh.cells,
              [key]: { ...prev, comment: comment.trim() || undefined },
            },
          };
        })
      )
    ),

  insertRow: (above = true) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const pivot = above ? s.activeCell.row : s.activeCell.row + 1;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells: Record<string, SheetCell> = {};
          Object.entries(sh.cells).forEach(([k, val]) => {
            const { row, col } = parseCellKey(k);
            nextCells[cellKey(row >= pivot ? row + 1 : row, col)] = val;
          });
          return { ...sh, rowCount: sh.rowCount + 1, cells: nextCells };
        });
      })
    ),

  deleteRow: () =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const target = s.activeCell.row;
        if (active.rowCount <= 10) return tab.sheets;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells: Record<string, SheetCell> = {};
          Object.entries(sh.cells).forEach(([k, val]) => {
            const { row, col } = parseCellKey(k);
            if (row === target) return;
            nextCells[cellKey(row > target ? row - 1 : row, col)] = val;
          });
          return { ...sh, rowCount: sh.rowCount - 1, cells: nextCells };
        });
      })
    ),

  insertCol: (left = true) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const pivot = left ? s.activeCell.col : s.activeCell.col + 1;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells: Record<string, SheetCell> = {};
          Object.entries(sh.cells).forEach(([k, val]) => {
            const { row, col } = parseCellKey(k);
            nextCells[cellKey(row, col >= pivot ? col + 1 : col)] = val;
          });
          return { ...sh, colCount: sh.colCount + 1, cells: nextCells };
        });
      })
    ),

  deleteCol: () =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const target = s.activeCell.col;
        if (active.colCount <= 6) return tab.sheets;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells: Record<string, SheetCell> = {};
          Object.entries(sh.cells).forEach(([k, val]) => {
            const { row, col } = parseCellKey(k);
            if (col === target) return;
            nextCells[cellKey(row, col > target ? col - 1 : col)] = val;
          });
          return { ...sh, colCount: sh.colCount - 1, cells: nextCells };
        });
      })
    ),

  setColWidth: (col, width) =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) =>
            sh.id !== active.id
              ? sh
              : { ...sh, colWidths: { ...sh.colWidths, [col]: Math.max(48, Math.min(480, width)) } }
          ),
        false
      )
    ),

  setRowHeight: (row, height) =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) =>
            sh.id !== active.id
              ? sh
              : { ...sh, rowHeights: { ...sh.rowHeights, [row]: Math.max(20, Math.min(200, height)) } }
          ),
        false
      )
    ),

  setFreezePane: (freezeRow, freezeCol) =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) => (sh.id !== active.id ? sh : { ...sh, freezeRow, freezeCol })),
        false
      )
    ),

  sortColumn: (asc) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) => {
        const sortCol = s.activeCell.col;
        return tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const rng = normalizeRange(s.selection);
          const startR = rng.endRow > rng.startRow ? rng.startRow : 1; // Keep row 0 header unless multi-row selected
          let maxR = startR;
          let maxC = sh.colCount - 1;
          Object.keys(sh.cells).forEach((k) => {
            const { row, col } = parseCellKey(k);
            if (row > maxR) maxR = row;
            if (col > maxC) maxC = col;
          });

          const rowBuckets: Array<Record<number, SheetCell>> = [];
          for (let r = startR; r <= maxR; r++) {
            const rowData: Record<number, SheetCell> = {};
            let hasAny = false;
            for (let c = 0; c <= maxC; c++) {
              const cell = sh.cells[cellKey(r, c)];
              if (cell && cell.raw !== '') {
                rowData[c] = cell;
                hasAny = true;
              }
            }
            if (hasAny) rowBuckets.push(rowData);
          }

          rowBuckets.sort((ra, rb) => {
            const va = ra[sortCol]?.value ?? ra[sortCol]?.raw ?? '';
            const vb = rb[sortCol]?.value ?? rb[sortCol]?.raw ?? '';
            const na = Number(va);
            const nb = Number(vb);
            if (!Number.isNaN(na) && !Number.isNaN(nb) && va !== '' && vb !== '') {
              return asc ? na - nb : nb - na;
            }
            return asc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
          });

          const nextCells: Record<string, SheetCell> = {};
          // Preserve rows before startR
          Object.entries(sh.cells).forEach(([k, val]) => {
            const { row } = parseCellKey(k);
            if (row < startR) nextCells[k] = val;
          });
          rowBuckets.forEach((rowData, idx) => {
            Object.entries(rowData).forEach(([colStr, cell]) => {
              nextCells[cellKey(startR + idx, Number(colStr))] = cell;
            });
          });
          return { ...sh, cells: nextCells };
        });
      })
    ),

  toggleFilter: () =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) =>
            sh.id !== active.id
              ? sh
              : {
                  ...sh,
                  filterEnabled: !sh.filterEnabled,
                  activeFilters: !sh.filterEnabled ? sh.activeFilters : {},
                }
          ),
        false
      )
    ),

  setColumnFilter: (col, query) =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) => {
            if (sh.id !== active.id) return sh;
            const next = { ...sh.activeFilters };
            if (!query.trim()) delete next[col];
            else next[col] = query;
            return { ...sh, activeFilters: next };
          }),
        false
      )
    ),

  toggleProtectSheet: () =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) => (sh.id !== active.id ? sh : { ...sh, isProtected: !sh.isProtected })),
        false
      )
    ),

  removeDuplicatesInCol: () => {
    const state = get();
    const targetCol = state.activeCell.col;
    let removed = 0;
    set((s) =>
      mutateWorkbook(s, (active, tab) =>
        tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const seen = new Set<string>();
          const nextCells = { ...sh.cells };
          for (let r = 0; r < sh.rowCount; r++) {
            const k = cellKey(r, targetCol);
            const cell = nextCells[k];
            if (!cell || !cell.raw.trim()) continue;
            const norm = String(cell.value ?? cell.raw).trim().toLowerCase();
            if (seen.has(norm)) {
              delete nextCells[k];
              removed++;
            } else {
              seen.add(norm);
            }
          }
          return { ...sh, cells: nextCells };
        })
      )
    );
    return removed;
  },

  addChart: (chart) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) =>
        tab.sheets.map((sh) =>
          sh.id !== active.id
            ? sh
            : { ...sh, charts: [...sh.charts, { ...chart, id: genSheetId('cht') }] }
        )
      )
    ),

  updateChart: (chartId, patch) =>
    set((s) =>
      mutateWorkbook(
        s,
        (active, tab) =>
          tab.sheets.map((sh) =>
            sh.id !== active.id
              ? sh
              : { ...sh, charts: sh.charts.map((c) => (c.id === chartId ? { ...c, ...patch } : c)) }
          ),
        false
      )
    ),

  deleteChart: (chartId) =>
    set((s) =>
      mutateWorkbook(s, (active, tab) =>
        tab.sheets.map((sh) =>
          sh.id !== active.id
            ? sh
            : { ...sh, charts: sh.charts.filter((c) => c.id !== chartId) }
        )
      )
    ),

  findAndReplaceAll: (findText, replaceWith) => {
    const query = findText.trim();
    if (!query) return 0;
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let hits = 0;
    set((s) =>
      mutateWorkbook(s, (active, tab) =>
        tab.sheets.map((sh) => {
          if (sh.id !== active.id) return sh;
          const nextCells = { ...sh.cells };
          Object.entries(nextCells).forEach(([k, cell]) => {
            if (!cell.raw) return;
            const m = cell.raw.match(regex);
            if (m) {
              hits += m.length;
              nextCells[k] = { ...cell, raw: cell.raw.replace(regex, replaceWith) };
            }
          });
          return { ...sh, cells: nextCells };
        })
      )
    );
    return hits;
  },
}));
