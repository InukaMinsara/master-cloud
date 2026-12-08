import React, { useState } from 'react';
import {
  Copy,
  ClipboardPaste,
  Eraser,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  PaintBucket,
  AlignLeft,
  AlignCenter,
  AlignRight,
  WrapText,
  Merge,
  DollarSign,
  Percent,
  Hash,
  Sigma,
  ArrowUpAZ,
  ArrowDownZA,
  Filter,
  Search,
  BarChart3,
  Plus,
  Trash2,
  FunctionSquare,
  Eye,
  RefreshCw,
  MessageSquarePlus,
  Lock,
  Unlock,
  Snowflake,
  Grid,
  ChevronUp,
  ChevronDown,
  Table2,
  CopyCheck,
} from 'lucide-react';
import { useMasterSheetsStore } from '../stores/useMasterSheetsStore';
import { SheetsRibbonTab, CellNumberFormat } from '../types';
import { cellKey } from '../formulaEngine';
import { toast } from 'sonner';

const FILL_SWATCHES = [
  '#ffffff',
  '#f1f5f9',
  '#dcfce7',
  '#dbeafe',
  '#fef9c3',
  '#fee2e2',
  '#fce7f3',
  '#ede9fe',
  '#107c41',
  '#0f172a',
  '#2563eb',
  '#d24726',
];

const TEXT_SWATCHES = [
  '#0f172a',
  '#334155',
  '#64748b',
  '#ffffff',
  '#107c41',
  '#059669',
  '#2563eb',
  '#7c3aed',
  '#dc2626',
  '#d97706',
  '#db2777',
  '#0891b2',
];

const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col justify-between h-[84px] px-2.5 border-r border-border/50 last:border-r-0 shrink-0">
    <div className="flex items-center gap-1 flex-1 min-h-0">{children}</div>
    <div className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground/80 text-center pb-0.5 select-none">
      {label}
    </div>
  </div>
);

const RibbonIconBtn: React.FC<{
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, active, disabled, children }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    title={title}
    className={`h-7 px-1.5 rounded flex items-center justify-center gap-1 text-xs transition-all cursor-pointer disabled:opacity-35 ${
      active
        ? 'bg-[#107c41]/15 text-[#107c41] dark:text-emerald-400 font-bold ring-1 ring-[#107c41]/40'
        : 'text-foreground/85 hover:bg-secondary'
    }`}
  >
    {children}
  </button>
);

const RibbonLargeBtn: React.FC<{
  onClick: () => void;
  title: string;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, label, active, children }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`flex flex-col items-center justify-center px-2 py-1 rounded-md h-[62px] min-w-[46px] text-[10.5px] leading-tight gap-1 transition-all cursor-pointer shrink-0 ${
      active
        ? 'bg-[#107c41]/15 text-[#107c41] dark:text-emerald-400 font-bold ring-1 ring-[#107c41]/40'
        : 'text-foreground/90 hover:bg-secondary'
    }`}
  >
    {children}
    <span className="whitespace-nowrap">{label}</span>
  </button>
);

export const MasterSheetsRibbon: React.FC = () => {
  const {
    tabs,
    activeTabId,
    activeCell,
    selection,
    activeRibbonTab,
    setActiveRibbonTab,
    isRibbonCollapsed,
    toggleRibbonCollapsed,
    applyStyleToSelection,
    setOuterBordersToSelection,
    clearSelectedRange,
    mergeSelectedCells,
    unmergeSelectedCells,
    copySelection,
    pasteAtActiveCell,
    applyAutoSum,
    insertRow,
    deleteRow,
    insertCol,
    deleteCol,
    addSheet,
    sortColumn,
    toggleFilter,
    removeDuplicatesInCol,
    setFreezePane,
    showGridlines,
    toggleGridlines,
    showFormulaBar,
    toggleFormulaBar,
    showHeadings,
    toggleHeadings,
    showFormulasMode,
    toggleShowFormulasMode,
    recalculateNow,
    toggleProtectSheet,
    setIsInsertChartOpen,
    setIsInsertFunctionOpen,
    setIsFindReplaceOpen,
    setIsCommentModalOpen,
    setCellValue,
  } = useMasterSheetsStore();

  const [colorPopover, setColorPopover] = useState<'fill' | 'text' | 'border' | null>(null);

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSheet = currentTab?.sheets.find((s) => s.id === currentTab.activeSheetId);
  const activeStyle = currentSheet?.cells[cellKey(activeCell.row, activeCell.col)]?.style || {};

  const isMergedActive = currentSheet?.merges.some(
    (m) =>
      activeCell.row >= m.startRow &&
      activeCell.row <= m.endRow &&
      activeCell.col >= m.startCol &&
      activeCell.col <= m.endCol
  );

  const RIBBON_TABS: Array<{ id: SheetsRibbonTab; label: string }> = [
    { id: 'menu', label: 'Menu' },
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'formulas', label: 'Formulas' },
    { id: 'data', label: 'Data' },
    { id: 'review', label: 'Review' },
    { id: 'view', label: 'View' },
  ];

  const insertPresetFn = (tpl: string) => {
    setCellValue(activeCell.row, activeCell.col, tpl);
    toast.success(`Inserted formula ${tpl}`);
  };

  return (
    <div className="relative bg-card border-b border-border/80 select-none">
      {/* Tab Strip */}
      <div className="flex items-center justify-between px-3 h-8 border-b border-border/50 bg-secondary/20">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {RIBBON_TABS.map((tab) => {
            const isActive = activeRibbonTab === tab.id;
            const isMenu = tab.id === 'menu';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRibbonTab(tab.id)}
                className={`px-3 h-7 text-[11.5px] rounded-t-md transition-all cursor-pointer shrink-0 ${
                  isMenu
                    ? 'bg-[#107c41] text-white font-bold hover:bg-[#0c6132] mr-1 rounded-md h-6 my-0.5'
                    : isActive
                    ? 'bg-card text-[#107c41] dark:text-emerald-400 font-bold border-t border-x border-border/80 translate-y-[1px]'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60 font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleRibbonCollapsed}
          className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground cursor-pointer"
          title={isRibbonCollapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
        >
          {isRibbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Ribbon Content */}
      {!isRibbonCollapsed && (
        <div className="h-[88px] px-2 flex items-center overflow-x-auto no-scrollbar bg-card">
          {/* ── 1. HOME ── */}
          {activeRibbonTab === 'home' && (
            <>
              <RibbonGroup label="Clipboard">
                <RibbonLargeBtn
                  onClick={() => {
                    pasteAtActiveCell();
                    toast.success('Pasted cells');
                  }}
                  title="Paste Selection (Ctrl+V)"
                  label="Paste"
                >
                  <ClipboardPaste className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
                <div className="flex flex-col gap-0.5">
                  <RibbonIconBtn
                    onClick={() => {
                      copySelection();
                      toast.success('Copied selection');
                    }}
                    title="Copy Selected Cells (Ctrl+C)"
                  >
                    <Copy className="h-3.5 w-3.5 text-blue-600" />
                    <span className="text-[11px]">Copy</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn
                    onClick={() => clearSelectedRange('all')}
                    title="Clear All Contents & Formats"
                  >
                    <Eraser className="h-3.5 w-3.5 text-rose-500" />
                    <span className="text-[11px]">Clear</span>
                  </RibbonIconBtn>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Font & Borders">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <select
                      value={activeStyle.fontFamily || 'Inter, system-ui, sans-serif'}
                      onChange={(e) => applyStyleToSelection({ fontFamily: e.target.value })}
                      className="h-6 text-[11px] rounded border border-border/80 bg-background px-1.5 w-24 outline-none"
                    >
                      <option value="Inter, system-ui, sans-serif">Inter</option>
                      <option value="Calibri, Inter, sans-serif">Calibri</option>
                      <option value="JetBrains Mono, monospace">JetBrains Mono</option>
                      <option value="Georgia, serif">Georgia</option>
                    </select>
                    <select
                      value={activeStyle.fontSize || 12}
                      onChange={(e) => applyStyleToSelection({ fontSize: parseInt(e.target.value, 10) })}
                      className="h-6 text-[11px] rounded border border-border/80 bg-background px-1 w-12 outline-none"
                    >
                      {[9, 10, 11, 12, 13, 14, 16, 18, 22].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-0.5 relative">
                    <RibbonIconBtn
                      active={!!activeStyle.bold}
                      onClick={() => applyStyleToSelection({ bold: !activeStyle.bold })}
                      title="Bold (Ctrl+B)"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={!!activeStyle.italic}
                      onClick={() => applyStyleToSelection({ italic: !activeStyle.italic })}
                      title="Italic (Ctrl+I)"
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={!!activeStyle.underline}
                      onClick={() => applyStyleToSelection({ underline: !activeStyle.underline })}
                      title="Underline (Ctrl+U)"
                    >
                      <Underline className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={!!activeStyle.strikethrough}
                      onClick={() => applyStyleToSelection({ strikethrough: !activeStyle.strikethrough })}
                      title="Strikethrough"
                    >
                      <Strikethrough className="h-3.5 w-3.5" />
                    </RibbonIconBtn>

                    {/* Borders Popover */}
                    <div className="relative">
                      <RibbonIconBtn
                        onClick={() => setColorPopover(colorPopover === 'border' ? null : 'border')}
                        title="Cell Borders"
                      >
                        <Table2 className="h-3.5 w-3.5" />
                      </RibbonIconBtn>
                      {colorPopover === 'border' && (
                        <div
                          onMouseLeave={() => setColorPopover(null)}
                          className="fixed z-50 mt-1 p-1.5 rounded-xl border border-border bg-card shadow-2xl w-36 space-y-1 text-[11px]"
                        >
                          {[
                            { mode: 'all' as const, label: 'All Borders' },
                            { mode: 'box' as const, label: 'Outside Borders' },
                            { mode: 'bottom' as const, label: 'Bottom Thick' },
                            { mode: 'none' as const, label: 'No Border' },
                          ].map((b) => (
                            <button
                              key={b.mode}
                              type="button"
                              onClick={() => {
                                setOuterBordersToSelection(b.mode);
                                setColorPopover(null);
                              }}
                              className="w-full text-left px-2 py-1 rounded hover:bg-secondary cursor-pointer"
                            >
                              {b.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Fill Color */}
                    <div className="relative">
                      <RibbonIconBtn
                        onClick={() => setColorPopover(colorPopover === 'fill' ? null : 'fill')}
                        title="Cell Background Fill Color"
                      >
                        <PaintBucket className="h-3.5 w-3.5 text-amber-500" />
                      </RibbonIconBtn>
                      {colorPopover === 'fill' && (
                        <div
                          onMouseLeave={() => setColorPopover(null)}
                          className="fixed z-50 mt-1 p-2 rounded-xl border border-border bg-card shadow-2xl grid grid-cols-6 gap-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              applyStyleToSelection({ backgroundColor: undefined });
                              setColorPopover(null);
                            }}
                            className="col-span-6 text-[10px] py-1 rounded border border-border hover:bg-secondary cursor-pointer"
                          >
                            No Fill
                          </button>
                          {FILL_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => {
                                applyStyleToSelection({ backgroundColor: hex });
                                setColorPopover(null);
                              }}
                              className="h-5 w-5 rounded border border-border cursor-pointer hover:scale-110"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Text Color */}
                    <div className="relative">
                      <RibbonIconBtn
                        onClick={() => setColorPopover(colorPopover === 'text' ? null : 'text')}
                        title="Font Color"
                      >
                        <div className="flex flex-col items-center">
                          <span className="font-bold text-[11px] leading-none">A</span>
                          <span
                            className="h-1 w-3.5 rounded-xs mt-0.5"
                            style={{ backgroundColor: activeStyle.color || '#0f172a' }}
                          />
                        </div>
                      </RibbonIconBtn>
                      {colorPopover === 'text' && (
                        <div
                          onMouseLeave={() => setColorPopover(null)}
                          className="fixed z-50 mt-1 p-2 rounded-xl border border-border bg-card shadow-2xl grid grid-cols-6 gap-1.5"
                        >
                          {TEXT_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => {
                                applyStyleToSelection({ color: hex });
                                setColorPopover(null);
                              }}
                              className="h-5 w-5 rounded border border-border cursor-pointer hover:scale-110"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Alignment">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      active={activeStyle.textAlign === 'left'}
                      onClick={() => applyStyleToSelection({ textAlign: 'left' })}
                      title="Align Left"
                    >
                      <AlignLeft className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={activeStyle.textAlign === 'center'}
                      onClick={() => applyStyleToSelection({ textAlign: 'center' })}
                      title="Align Center"
                    >
                      <AlignCenter className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={activeStyle.textAlign === 'right'}
                      onClick={() => applyStyleToSelection({ textAlign: 'right' })}
                      title="Align Right"
                    >
                      <AlignRight className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      active={!!activeStyle.wrapText}
                      onClick={() => applyStyleToSelection({ wrapText: !activeStyle.wrapText })}
                      title="Wrap Text"
                    >
                      <WrapText className="h-3.5 w-3.5" />
                      <span className="text-[10.5px]">Wrap</span>
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={!!isMergedActive}
                      onClick={() => {
                        if (isMergedActive) unmergeSelectedCells();
                        else {
                          mergeSelectedCells();
                          applyStyleToSelection({ textAlign: 'center' });
                        }
                      }}
                      title={
                        selection.startRow === selection.endRow && selection.startCol === selection.endCol
                          ? 'Select 2+ cells to Merge & Center'
                          : isMergedActive
                          ? 'Unmerge Cells'
                          : 'Merge & Center Range'
                      }
                    >
                      <Merge className="h-3.5 w-3.5 text-[#107c41]" />
                      <span className="text-[10.5px]">Merge</span>
                    </RibbonIconBtn>
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Number">
                <div className="flex flex-col gap-1">
                  <select
                    value={activeStyle.numberFormat || 'general'}
                    onChange={(e) =>
                      applyStyleToSelection({ numberFormat: e.target.value as CellNumberFormat })
                    }
                    className="h-6 text-[11px] rounded border border-border/80 bg-background px-1.5 w-28 outline-none"
                  >
                    <option value="general">General</option>
                    <option value="currency">$ Currency</option>
                    <option value="percent">% Percentage</option>
                    <option value="number">1,234.56 Number</option>
                    <option value="integer">1,235 Integer</option>
                    <option value="text">Text</option>
                  </select>
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      active={activeStyle.numberFormat === 'currency'}
                      onClick={() => applyStyleToSelection({ numberFormat: 'currency', decimals: 0, textAlign: 'right' })}
                      title="Accounting Currency ($)"
                    >
                      <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={activeStyle.numberFormat === 'percent'}
                      onClick={() => applyStyleToSelection({ numberFormat: 'percent', decimals: 1, textAlign: 'right' })}
                      title="Percent Style (%)"
                    >
                      <Percent className="h-3.5 w-3.5 text-blue-600" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      active={activeStyle.numberFormat === 'number'}
                      onClick={() => applyStyleToSelection({ numberFormat: 'number', decimals: 2, textAlign: 'right' })}
                      title="Comma Style (1,234.56)"
                    >
                      <Hash className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      onClick={() =>
                        applyStyleToSelection({
                          decimals: Math.min(4, (activeStyle.decimals ?? 2) + 1),
                        })
                      }
                      title="Increase Decimal"
                    >
                      <span className="text-[10px] font-mono font-bold">.0+</span>
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      onClick={() =>
                        applyStyleToSelection({
                          decimals: Math.max(0, (activeStyle.decimals ?? 2) - 1),
                        })
                      }
                      title="Decrease Decimal"
                    >
                      <span className="text-[10px] font-mono font-bold">.0-</span>
                    </RibbonIconBtn>
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Editing & Sum">
                <RibbonLargeBtn
                  onClick={() => applyAutoSum('SUM')}
                  title="Insert =SUM(...) automatically"
                  label="AutoSum"
                >
                  <Sigma className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
                <div className="flex flex-col gap-0.5">
                  <RibbonIconBtn onClick={() => sortColumn(true)} title="Sort Column A-Z / Low-High">
                    <ArrowUpAZ className="h-3.5 w-3.5 text-blue-600" />
                    <span className="text-[11px]">Sort A-Z</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn onClick={() => setIsFindReplaceOpen(true)} title="Find & Replace (Ctrl+F)">
                    <Search className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
                    <span className="text-[11px]">Find</span>
                  </RibbonIconBtn>
                </div>
              </RibbonGroup>
            </>
          )}

          {/* ── 2. INSERT ── */}
          {activeRibbonTab === 'insert' && (
            <>
              <RibbonGroup label="Charts & Visuals">
                <RibbonLargeBtn
                  onClick={() => setIsInsertChartOpen(true)}
                  title="Embed Floating Dynamic Bar / Line / Donut Chart"
                  label="Insert Chart"
                >
                  <BarChart3 className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Rows & Columns">
                <div className="flex items-center gap-1">
                  <RibbonLargeBtn onClick={() => insertRow(true)} title="Insert Row Above" label="Add Row">
                    <Plus className="h-5 w-5 text-blue-600" />
                  </RibbonLargeBtn>
                  <RibbonLargeBtn onClick={() => insertCol(true)} title="Insert Column Left" label="Add Col">
                    <Plus className="h-5 w-5 text-emerald-600" />
                  </RibbonLargeBtn>
                  <RibbonLargeBtn onClick={deleteRow} title="Delete Active Row" label="Del Row">
                    <Trash2 className="h-5 w-5 text-rose-500" />
                  </RibbonLargeBtn>
                  <RibbonLargeBtn onClick={deleteCol} title="Delete Active Column" label="Del Col">
                    <Trash2 className="h-5 w-5 text-rose-500" />
                  </RibbonLargeBtn>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Workbook">
                <RibbonLargeBtn
                  onClick={() => {
                    addSheet();
                    toast.success('Added new worksheet tab');
                  }}
                  title="Append New Sheet Tab"
                  label="New Sheet"
                >
                  <Plus className="h-5 w-5 text-purple-500" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 3. FORMULAS ── */}
          {activeRibbonTab === 'formulas' && (
            <>
              <RibbonGroup label="Function Library">
                <RibbonLargeBtn
                  onClick={() => setIsInsertFunctionOpen(true)}
                  title="Open Formula Function Wizard"
                  label="Insert fx"
                >
                  <FunctionSquare className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
                <div className="grid grid-cols-3 gap-1">
                  <RibbonIconBtn onClick={() => applyAutoSum('SUM')} title="SUM">
                    <span className="font-mono text-[10.5px]">SUM</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn onClick={() => applyAutoSum('AVERAGE')} title="AVERAGE">
                    <span className="font-mono text-[10.5px]">AVG</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn onClick={() => applyAutoSum('COUNT')} title="COUNT">
                    <span className="font-mono text-[10.5px]">COUNT</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn onClick={() => insertPresetFn('=IF(A1>0,"Yes","No")')} title="IF Condition">
                    <span className="font-mono text-[10.5px]">IF</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn onClick={() => insertPresetFn('=VLOOKUP(A2,A2:D10,2)')} title="VLOOKUP">
                    <span className="font-mono text-[10.5px]">VLOOKUP</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn onClick={() => insertPresetFn('=TODAY()')} title="TODAY">
                    <span className="font-mono text-[10.5px]">TODAY</span>
                  </RibbonIconBtn>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Formula Auditing">
                <RibbonLargeBtn
                  active={showFormulasMode}
                  onClick={toggleShowFormulasMode}
                  title="Display formulas in cells instead of calculated results"
                  label="Show Formulas"
                >
                  <Eye className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  onClick={() => {
                    recalculateNow();
                    toast.success('All workbook formulas recalculated');
                  }}
                  title="Recalculate Workbook Now (F9)"
                  label="Calculate"
                >
                  <RefreshCw className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 4. DATA ── */}
          {activeRibbonTab === 'data' && (
            <>
              <RibbonGroup label="Sort & Filter">
                <RibbonLargeBtn onClick={() => sortColumn(true)} title="Sort Ascending" label="Sort A-Z">
                  <ArrowUpAZ className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => sortColumn(false)} title="Sort Descending" label="Sort Z-A">
                  <ArrowDownZA className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={!!currentSheet?.filterEnabled}
                  onClick={toggleFilter}
                  title="Toggle Column Header Auto-Filters"
                  label="Filter"
                >
                  <Filter className="h-5 w-5 text-amber-500" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Data Tools">
                <RibbonLargeBtn
                  onClick={() => {
                    const count = removeDuplicatesInCol();
                    toast.success(`Removed ${count} duplicate value(s) in column`);
                  }}
                  title="Remove Duplicate Values in Active Column"
                  label="Deduplicate"
                >
                  <CopyCheck className="h-5 w-5 text-purple-500" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 5. REVIEW ── */}
          {activeRibbonTab === 'review' && (
            <>
              <RibbonGroup label="Comments">
                <RibbonLargeBtn
                  onClick={() => setIsCommentModalOpen(true)}
                  title="Add or Edit Comment Note on Active Cell"
                  label="Cell Note"
                >
                  <MessageSquarePlus className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Protect">
                <RibbonLargeBtn
                  active={!!currentSheet?.isProtected}
                  onClick={() => {
                    toggleProtectSheet();
                    toast.success(currentSheet?.isProtected ? 'Sheet unlocked for editing' : 'Sheet locked (Read-Only)');
                  }}
                  title="Lock or Unlock Current Worksheet"
                  label={currentSheet?.isProtected ? 'Unprotect' : 'Protect'}
                >
                  {currentSheet?.isProtected ? (
                    <Unlock className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <Lock className="h-5 w-5 text-amber-500" />
                  )}
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 6. VIEW ── */}
          {activeRibbonTab === 'view' && (
            <>
              <RibbonGroup label="Freeze Panes">
                <RibbonLargeBtn
                  active={currentSheet?.freezeRow === 1}
                  onClick={() => setFreezePane(currentSheet?.freezeRow === 1 ? 0 : 1, currentSheet?.freezeCol || 0)}
                  title="Freeze Top Header Row (Row 1)"
                  label="Freeze Top"
                >
                  <Snowflake className="h-5 w-5 text-cyan-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={currentSheet?.freezeCol === 1}
                  onClick={() => setFreezePane(currentSheet?.freezeRow || 0, currentSheet?.freezeCol === 1 ? 0 : 1)}
                  title="Freeze First Column (Col A)"
                  label="Freeze Col A"
                >
                  <Snowflake className="h-5 w-5 text-blue-500" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Show">
                <RibbonLargeBtn
                  active={showGridlines}
                  onClick={toggleGridlines}
                  title="Show / Hide Cell Gridlines"
                  label="Gridlines"
                >
                  <Grid className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={showFormulaBar}
                  onClick={toggleFormulaBar}
                  title="Show / Hide Formula Bar"
                  label="Formula Bar"
                >
                  <FunctionSquare className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={showHeadings}
                  onClick={toggleHeadings}
                  title="Show / Hide Row & Column Headings (A, B, 1, 2)"
                  label="Headings"
                >
                  <Table2 className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}
        </div>
      )}
    </div>
  );
};
