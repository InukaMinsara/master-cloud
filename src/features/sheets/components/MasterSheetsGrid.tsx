import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  X,
  BarChart3,
  TrendingUp,
  PieChart,
  GripHorizontal,
  Filter as FilterIcon,
  Lock,
} from 'lucide-react';
import { useMasterSheetsStore } from '../stores/useMasterSheetsStore';
import {
  cellKey,
  colIndexToLabel,
  parseRangeA1,
  FormulaEvaluator,
} from '../formulaEngine';
import { SheetChartWidget } from '../types';

const DEFAULT_COL_W = 104;
const DEFAULT_ROW_H = 26;
const CHART_COLORS = ['#107c41', '#2563eb', '#f59e0b', '#d24726', '#7c3aed', '#06b6d4'];

const isLightBackgroundHex = (hex?: string): boolean => {
  if (!hex || !hex.startsWith('#')) return false;
  const clean = hex.slice(1);
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
};

export const MasterSheetsGrid: React.FC = () => {
  const {
    tabs,
    activeTabId,
    activeCell,
    selection,
    editingCell,
    draftInput,
    setDraftInput,
    selectCell,
    setSelectionRange,
    startEditing,
    commitEditing,
    cancelEditing,
    setCellValue,
    autoFillSelectionTo,
    setColWidth,
    setRowHeight,
    setActiveSheetId,
    addSheet,
    renameSheet,
    deleteSheet,
    duplicateSheet,
    setColumnFilter,
    updateChart,
    deleteChart,
    showGridlines,
    showHeadings,
    showFormulasMode,
    zoomLevel,
    setZoomLevel,
  } = useMasterSheetsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSheet = currentTab?.sheets.find((s) => s.id === currentTab.activeSheetId);

  const gridScrollRef = useRef<HTMLDivElement>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [autoFillTarget, setAutoFillTarget] = useState<{ row: number; col: number } | null>(null);
  const [resizingCol, setResizingCol] = useState<{ col: number; startX: number; origW: number } | null>(null);
  const [resizingRow, setResizingRow] = useState<{ row: number; startY: number; origH: number } | null>(null);
  const [draggingChart, setDraggingChart] = useState<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [sheetNameDraft, setSheetNameDraft] = useState('');

  // Normalized selection bounds
  const selNorm = {
    startRow: Math.min(selection.startRow, selection.endRow),
    endRow: Math.max(selection.startRow, selection.endRow),
    startCol: Math.min(selection.startCol, selection.endCol),
    endCol: Math.max(selection.startCol, selection.endCol),
  };

  // Global mouseup stops range selection / resize / autofill / chart drag
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (resizingCol && currentSheet) {
        const delta = e.clientX - resizingCol.startX;
        setColWidth(resizingCol.col, resizingCol.origW + delta);
      } else if (resizingRow && currentSheet) {
        const delta = e.clientY - resizingRow.startY;
        setRowHeight(resizingRow.row, resizingRow.origH + delta);
      } else if (draggingChart) {
        const dx = e.clientX - draggingChart.startX;
        const dy = e.clientY - draggingChart.startY;
        updateChart(draggingChart.id, {
          x: Math.max(8, draggingChart.origX + dx),
          y: Math.max(8, draggingChart.origY + dy),
        });
      }
    };

    const onMouseUp = () => {
      if (autoFillTarget) {
        autoFillSelectionTo(autoFillTarget.row, autoFillTarget.col);
        setAutoFillTarget(null);
      }
      setIsSelecting(false);
      setResizingCol(null);
      setResizingRow(null);
      setDraggingChart(null);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [resizingCol, resizingRow, draggingChart, autoFillTarget, currentSheet, setColWidth, setRowHeight, updateChart, autoFillSelectionTo]);

  // Live Selection Aggregator (Sum, Average, Count)
  const selectionStats = useMemo(() => {
    if (!currentSheet) return { count: 0, sum: 0, avg: 0, numericCount: 0 };
    let count = 0;
    let numericCount = 0;
    let sum = 0;
    for (let r = selNorm.startRow; r <= selNorm.endRow; r++) {
      for (let c = selNorm.startCol; c <= selNorm.endCol; c++) {
        const cell = currentSheet.cells[cellKey(r, c)];
        if (!cell || (cell.raw === '' && cell.value === undefined)) continue;
        count++;
        if (typeof cell.value === 'number' && !Number.isNaN(cell.value)) {
          numericCount++;
          sum += cell.value;
        }
      }
    }
    return {
      count,
      numericCount,
      sum,
      avg: numericCount > 0 ? sum / numericCount : 0,
    };
  }, [currentSheet, selNorm.startRow, selNorm.endRow, selNorm.startCol, selNorm.endCol]);

  // Merge lookup map
  const mergeLookup = useMemo(() => {
    const anchors = new Map<string, { rowSpan: number; colSpan: number }>();
    const skipped = new Set<string>();
    if (!currentSheet) return { anchors, skipped };
    currentSheet.merges.forEach((m) => {
      anchors.set(cellKey(m.startRow, m.startCol), {
        rowSpan: m.endRow - m.startRow + 1,
        colSpan: m.endCol - m.startCol + 1,
      });
      for (let r = m.startRow; r <= m.endRow; r++) {
        for (let c = m.startCol; c <= m.endCol; c++) {
          if (r === m.startRow && c === m.startCol) continue;
          skipped.add(cellKey(r, c));
        }
      }
    });
    return { anchors, skipped };
  }, [currentSheet]);

  if (!currentTab || !currentSheet) return null;

  const colCount = currentSheet.colCount;
  const rowCount = currentSheet.rowCount;
  const scaleFactor = zoomLevel / 100;

  // Row filter matching
  const activeFilterEntries = Object.entries(currentSheet.activeFilters);
  const rowVisible = (r: number): boolean => {
    if (!currentSheet.filterEnabled || activeFilterEntries.length === 0 || r === 0) return true;
    return activeFilterEntries.every(([colStr, query]) => {
      const c = parseInt(colStr, 10);
      const cell = currentSheet.cells[cellKey(r, c)];
      const txt = FormulaEvaluator.formatDisplayValue(cell).toLowerCase();
      return txt.includes(query.toLowerCase());
    });
  };

  // Resolve chart series dynamically from referenced grid range
  const getChartPoints = (chart: SheetChartWidget) => {
    const rng = parseRangeA1(chart.dataRange);
    if (!rng) return [];
    const pts: Array<{ label: string; value: number; color: string }> = [];
    let idx = 0;

    const findColumnHeader = (startR: number, colIdx: number): string | undefined => {
      for (let rr = startR - 1; rr >= 0; rr--) {
        const candidate = currentSheet.cells[cellKey(rr, colIdx)];
        if (
          candidate &&
          typeof candidate.value === 'string' &&
          candidate.value.trim() !== '' &&
          Number.isNaN(Number(candidate.value.trim()))
        ) {
          return candidate.value.trim();
        }
      }
      return undefined;
    };

    const findRowLabel = (rowIdx: number, startC: number): string | undefined => {
      for (let cc = startC - 1; cc >= 0; cc--) {
        const candidate = currentSheet.cells[cellKey(rowIdx, cc)];
        if (
          candidate &&
          typeof candidate.value === 'string' &&
          candidate.value.trim() !== '' &&
          Number.isNaN(Number(candidate.value.trim()))
        ) {
          return candidate.value.trim();
        }
      }
      return undefined;
    };

    for (let r = rng.startRow; r <= rng.endRow; r++) {
      for (let c = rng.startCol; c <= rng.endCol; c++) {
        const valCell = currentSheet.cells[cellKey(r, c)];
        const val = typeof valCell?.value === 'number' ? valCell.value : parseFloat(String(valCell?.value || '0')) || 0;
        const lbl =
          rng.startRow === rng.endRow
            ? findColumnHeader(rng.startRow, c) || colIndexToLabel(c)
            : findRowLabel(r, rng.startCol) || `${colIndexToLabel(c)}${r + 1}`;
        pts.push({
          label: lbl.slice(0, 12),
          value: val,
          color: CHART_COLORS[idx % CHART_COLORS.length],
        });
        idx++;
      }
    }
    return pts;
  };

  // Grid keyboard handler (typing directly starts cell edit, Enter/Tab/Arrows navigate smoothly)
  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    if (editingCell) return;
    if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'z', 'y', 's', 'b', 'i', 'u', 'f'].includes(e.key.toLowerCase())) {
      return; // handled globally
    }

    if (e.key === 'F2') {
      e.preventDefault();
      startEditing(activeCell.row, activeCell.col);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      selectCell(activeCell.row + 1, activeCell.col);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      selectCell(activeCell.row, activeCell.col + (e.shiftKey ? -1 : 1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectCell(activeCell.row + 1, activeCell.col, e.shiftKey);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectCell(activeCell.row - 1, activeCell.col, e.shiftKey);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectCell(activeCell.row, activeCell.col + 1, e.shiftKey);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectCell(activeCell.row, activeCell.col - 1, e.shiftKey);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      setCellValue(activeCell.row, activeCell.col, '');
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      startEditing(activeCell.row, activeCell.col, e.key);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-background relative select-none">
      {/* Scrollable Spreadsheet Grid Container */}
      <div
        ref={gridScrollRef}
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
        className="flex-1 overflow-auto relative outline-none bg-card pb-16"
      >
        <div
          style={{
            transform: scaleFactor !== 1 ? `scale(${scaleFactor})` : undefined,
            transformOrigin: 'top left',
            width: scaleFactor !== 1 ? `${100 / scaleFactor}%` : undefined,
          }}
          className="relative inline-block min-w-full"
        >
          <table className="border-collapse table-fixed text-xs">
            {/* Column Headers Row (A, B, C...) */}
            {showHeadings && (
              <thead className="sticky top-0 z-20">
                <tr className="bg-secondary/90 backdrop-blur-xs">
                  {/* Top-Left Select-All Corner */}
                  <th
                    onClick={() =>
                      setSelectionRange({
                        startRow: 0,
                        startCol: 0,
                        endRow: rowCount - 1,
                        endCol: colCount - 1,
                      })
                    }
                    className="w-11 h-6 border-b border-r border-border bg-secondary text-muted-foreground text-[10px] font-mono cursor-pointer sticky left-0 z-30 hover:bg-muted"
                    title="Select All Cells"
                  >
                    {currentSheet.isProtected && <Lock className="h-3 w-3 mx-auto text-amber-500" />}
                  </th>

                  {Array.from({ length: colCount }, (_, c) => {
                    const width = currentSheet.colWidths[c] || DEFAULT_COL_W;
                    const isColSelected = c >= selNorm.startCol && c <= selNorm.endCol;
                    return (
                      <th
                        key={c}
                        style={{ width: `${width}px`, minWidth: `${width}px` }}
                        onClick={() =>
                          setSelectionRange({
                            startRow: 0,
                            startCol: c,
                            endRow: rowCount - 1,
                            endCol: c,
                          })
                        }
                        className={`relative h-6 border-b border-r border-border font-semibold text-[11px] font-mono text-center cursor-pointer transition-colors ${
                          isColSelected
                            ? 'bg-[#107c41]/15 text-[#107c41] dark:text-emerald-400 border-b-2 border-b-[#107c41]'
                            : 'text-muted-foreground hover:bg-muted/80'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 px-1">
                          <span>{colIndexToLabel(c)}</span>
                          {currentSheet.filterEnabled && (
                            <input
                              value={currentSheet.activeFilters[c] || ''}
                              onChange={(e) => setColumnFilter(c, e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              placeholder="filter"
                              className="w-12 h-4 px-1 text-[9px] rounded border border-border bg-background font-sans font-normal outline-none focus:border-[#107c41]"
                            />
                          )}
                        </div>
                        {/* Column Resize Handle */}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setResizingCol({ col: c, startX: e.clientX, origW: width });
                          }}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-[#107c41]"
                          title="Drag to resize column"
                        />
                      </th>
                    );
                  })}
                </tr>
              </thead>
            )}

            {/* Data Rows */}
            <tbody>
              {Array.from({ length: rowCount }, (_, r) => {
                if (!rowVisible(r)) return null;
                const rowH = currentSheet.rowHeights[r] || DEFAULT_ROW_H;
                const isRowSelected = r >= selNorm.startRow && r <= selNorm.endRow;
                const isRowFrozen = currentSheet.freezeRow > 0 && r < currentSheet.freezeRow;
                let frozenTopPx: number | undefined;
                if (isRowFrozen) {
                  let acc = showHeadings ? 24 : 0;
                  for (let pr = 0; pr < r; pr++) {
                    acc += currentSheet.rowHeights[pr] || DEFAULT_ROW_H;
                  }
                  frozenTopPx = acc;
                }

                return (
                  <tr
                    key={r}
                    style={{
                      height: `${rowH}px`,
                      top: frozenTopPx !== undefined ? `${frozenTopPx}px` : undefined,
                    }}
                    className={isRowFrozen ? 'sticky z-10 shadow-2xs' : ''}
                  >
                    {/* Row Index Header */}
                    {showHeadings && (
                      <td
                        onClick={() =>
                          setSelectionRange({
                            startRow: r,
                            startCol: 0,
                            endRow: r,
                            endCol: colCount - 1,
                          })
                        }
                        className={`relative w-11 border-b border-r border-border text-center font-mono text-[10.5px] cursor-pointer sticky left-0 z-10 ${
                          isRowSelected
                            ? 'bg-[#107c41]/15 text-[#107c41] dark:text-emerald-400 font-bold'
                            : 'bg-secondary/80 text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {r + 1}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setResizingRow({ row: r, startY: e.clientY, origH: rowH });
                          }}
                          className="absolute left-0 right-0 bottom-0 h-1 cursor-row-resize hover:bg-[#107c41]"
                        />
                      </td>
                    )}

                    {/* Cells */}
                    {Array.from({ length: colCount }, (_, c) => {
                      const k = cellKey(r, c);
                      if (mergeLookup.skipped.has(k)) return null;

                      const mergeSpan = mergeLookup.anchors.get(k);
                      const cell = currentSheet.cells[k];
                      const style = cell?.style || {};
                      const isActiveCell = activeCell.row === r && activeCell.col === c;
                      const isEditingHere = editingCell?.row === r && editingCell?.col === c;
                      const inSelection =
                        r >= selNorm.startRow &&
                        r <= selNorm.endRow &&
                        c >= selNorm.startCol &&
                        c <= selNorm.endCol;
                      const inAutoFill =
                        autoFillTarget !== null &&
                        r >= selNorm.startRow &&
                        r <= Math.max(selNorm.endRow, autoFillTarget.row) &&
                        c >= selNorm.startCol &&
                        c <= Math.max(selNorm.endCol, autoFillTarget.col) &&
                        !inSelection;
                      const isBottomRightOfSelection = r === selNorm.endRow && c === selNorm.endCol;
                      const isColFrozen = currentSheet.freezeCol > 0 && c < currentSheet.freezeCol;

                      const displayVal = showFormulasMode
                        ? cell?.raw || ''
                        : FormulaEvaluator.formatDisplayValue(cell);

                      const defaultAlign =
                        typeof cell?.value === 'number' ? 'right' : 'left';

                      return (
                        <td
                          key={k}
                          rowSpan={mergeSpan?.rowSpan}
                          colSpan={mergeSpan?.colSpan}
                          onMouseDown={(e) => {
                            if (e.button !== 0) return;
                            if (isEditingHere) return;
                            if (editingCell) commitEditing();
                            selectCell(r, c, e.shiftKey);
                            setIsSelecting(true);
                          }}
                          onMouseEnter={() => {
                            if (autoFillTarget !== null) {
                              setAutoFillTarget({
                                row: Math.max(selNorm.endRow, r),
                                col: Math.max(selNorm.endCol, c),
                              });
                            } else if (isSelecting) {
                              setSelectionRange({
                                startRow: selection.startRow,
                                startCol: selection.startCol,
                                endRow: r,
                                endCol: c,
                              });
                            }
                          }}
                          onDoubleClick={() => startEditing(r, c)}
                          style={{
                            width: `${currentSheet.colWidths[c] || DEFAULT_COL_W}px`,
                            backgroundColor:
                              style.backgroundColor ||
                              (inSelection && !isActiveCell
                                ? 'rgba(16, 124, 65, 0.08)'
                                : isRowFrozen
                                ? 'hsl(var(--card))'
                                : undefined),
                            color: cell?.formulaError
                              ? '#dc2626'
                              : style.color ||
                                (isLightBackgroundHex(style.backgroundColor) ? '#0f172a' : undefined),
                            fontFamily: style.fontFamily,
                            fontSize: style.fontSize ? `${style.fontSize}px` : undefined,
                            fontWeight: style.bold ? 700 : undefined,
                            fontStyle: style.italic ? 'italic' : undefined,
                            textDecoration: [
                              style.underline ? 'underline' : '',
                              style.strikethrough ? 'line-through' : '',
                            ]
                              .filter(Boolean)
                              .join(' ') || undefined,
                            textAlign: style.textAlign || defaultAlign,
                            borderTop: style.borderTop,
                            borderBottom: style.borderBottom,
                            borderLeft: style.borderLeft,
                            borderRight: style.borderRight,
                          }}
                          title={cell?.comment ? `Note: ${cell.comment}` : undefined}
                          className={`relative px-1.5 py-0.5 align-middle transition-none ${
                            showGridlines
                              ? 'border-b border-r border-border/60'
                              : 'border-b border-r border-transparent'
                          } ${style.wrapText ? 'whitespace-pre-wrap' : 'whitespace-nowrap overflow-hidden text-ellipsis'} ${
                            isActiveCell
                              ? 'outline outline-2 outline-[#107c41] -outline-offset-2 z-10'
                              : inSelection
                              ? 'ring-1 ring-inset ring-[#107c41]/30'
                              : ''
                          } ${inAutoFill ? 'bg-emerald-500/15 ring-1 ring-dashed ring-[#107c41]' : ''} ${
                            isColFrozen ? 'sticky left-11 z-10' : ''
                          }`}
                        >
                          {isEditingHere ? (
                            <input
                              autoFocus
                              value={draftInput}
                              onChange={(e) => setDraftInput(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitEditing();
                                  selectCell(r + 1, c);
                                } else if (e.key === 'Tab') {
                                  e.preventDefault();
                                  commitEditing();
                                  selectCell(r, c + 1);
                                } else if (e.key === 'Escape') {
                                  cancelEditing();
                                }
                              }}
                              onBlur={commitEditing}
                              className="w-full h-full bg-background text-foreground outline-none font-mono text-xs px-0.5"
                            />
                          ) : (
                            <span>{displayVal}</span>
                          )}

                          {/* Cell Comment Triangle Indicator */}
                          {cell?.comment && (
                            <span className="absolute top-0 right-0 w-0 h-0 border-t-[6px] border-t-amber-500 border-l-[6px] border-l-transparent pointer-events-none" />
                          )}

                          {/* Excel Bottom-Right Green AutoFill Handle */}
                          {isBottomRightOfSelection && !editingCell && !currentSheet.isProtected && (
                            <div
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setAutoFillTarget({ row: selNorm.endRow, col: selNorm.endCol });
                              }}
                              className="absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-[#107c41] border border-white rounded-[1px] cursor-crosshair z-20"
                              title="Drag down or right to AutoFill series or formulas"
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Embedded Floating Live-Data Charts inside Sheet Canvas */}
          {currentSheet.charts.map((chart) => {
            const pts = getChartPoints(chart);
            const maxVal = Math.max(1, ...pts.map((p) => p.value));
            const totalVal = Math.max(1, pts.reduce((a, b) => a + Math.max(0, b.value), 0));

            return (
              <div
                key={chart.id}
                style={{
                  left: `${chart.x}px`,
                  top: `${chart.y}px`,
                  width: `${chart.width}px`,
                  height: `${chart.height}px`,
                }}
                className="absolute z-15 rounded-xl border border-border bg-card/95 backdrop-blur-md shadow-xl flex flex-col overflow-hidden"
              >
                {/* Draggable Chart Title Header */}
                <div
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setDraggingChart({
                      id: chart.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: chart.x,
                      origY: chart.y,
                    });
                  }}
                  className="px-3 py-1.5 bg-secondary/70 border-b border-border/60 flex items-center justify-between cursor-move text-xs"
                >
                  <div className="flex items-center gap-1.5 font-bold truncate">
                    <GripHorizontal className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{chart.title}</span>
                    <span className="text-[10px] font-mono text-[#107c41] bg-[#107c41]/10 px-1.5 rounded">
                      {chart.dataRange}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => updateChart(chart.id, { kind: 'bar' })}
                      className={`p-1 rounded cursor-pointer ${chart.kind === 'bar' ? 'bg-[#107c41] text-white' : 'hover:bg-secondary'}`}
                      title="Bar Chart"
                    >
                      <BarChart3 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateChart(chart.id, { kind: 'line' })}
                      className={`p-1 rounded cursor-pointer ${chart.kind === 'line' ? 'bg-[#107c41] text-white' : 'hover:bg-secondary'}`}
                      title="Line Chart"
                    >
                      <TrendingUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateChart(chart.id, { kind: 'donut' })}
                      className={`p-1 rounded cursor-pointer ${chart.kind === 'donut' ? 'bg-[#107c41] text-white' : 'hover:bg-secondary'}`}
                      title="Donut Chart"
                    >
                      <PieChart className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteChart(chart.id)}
                      className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer ml-1"
                      title="Remove Chart"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Live Chart SVG Plot */}
                <div className="flex-1 p-3 flex items-center justify-center min-h-0">
                  {pts.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No numeric cells in {chart.dataRange}</span>
                  ) : chart.kind === 'donut' ? (
                    <div className="flex items-center justify-around w-full gap-3">
                      <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0">
                        {(() => {
                          let off = 0;
                          const r = 40;
                          const circ = 2 * Math.PI * r;
                          return pts.map((p, i) => {
                            const seg = (Math.max(0, p.value) / totalVal) * circ;
                            const el = (
                              <circle
                                key={i}
                                cx="60"
                                cy="60"
                                r={r}
                                fill="transparent"
                                stroke={p.color}
                                strokeWidth="20"
                                strokeDasharray={`${seg} ${circ}`}
                                strokeDashoffset={-off}
                                transform="rotate(-90 60 60)"
                              />
                            );
                            off += seg;
                            return el;
                          });
                        })()}
                      </svg>
                      <div className="space-y-1 text-[11px] min-w-0">
                        {pts.slice(0, 5).map((p, i) => (
                          <div key={i} className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: p.color }} />
                            <span className="truncate">{p.label}</span>
                            <span className="font-mono font-semibold ml-auto">
                              {Math.round((p.value / totalVal) * 100)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : chart.kind === 'line' ? (
                    <svg viewBox="0 0 360 165" className="w-full h-full">
                      <polyline
                        fill="none"
                        stroke="#107c41"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={pts
                          .map((p, i) => {
                            const px = 36 + (i * 288) / Math.max(1, pts.length - 1);
                            const py = 120 - (p.value / maxVal) * 86;
                            return `${px},${py}`;
                          })
                          .join(' ')}
                      />
                      {pts.map((p, i) => {
                        const px = 36 + (i * 288) / Math.max(1, pts.length - 1);
                        const py = 120 - (p.value / maxVal) * 86;
                        const labelVal = p.value >= 1000 ? `${Math.round(p.value / 1000)}k` : String(p.value);
                        return (
                          <g key={i}>
                            <circle cx={px} cy={py} r="5" fill={p.color} stroke="#fff" strokeWidth="1.5" />
                            <text x={px} y={py - 10} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor" opacity="0.85">
                              {labelVal}
                            </text>
                            <text x={px} y="148" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.75">
                              {p.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  ) : (
                    <div className="flex items-end justify-around gap-3 w-full h-full pt-3">
                      {pts.map((p, i) => {
                        const pct = Math.max(8, Math.round((p.value / maxVal) * 100));
                        return (
                          <div key={i} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                            <span className="text-[10px] font-mono font-bold truncate max-w-full">
                              {p.value >= 1000 ? `${(p.value / 1000).toFixed(0)}k` : p.value}
                            </span>
                            <div
                              className="w-full max-w-[38px] rounded-t-md transition-all"
                              style={{ height: `${pct}%`, backgroundColor: p.color }}
                            />
                            <span className="text-[10px] text-muted-foreground truncate max-w-full">{p.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Multi-Sheet Bottom Tab Bar */}
      <div className="mb-7 h-8 px-2.5 bg-secondary/40 border-t border-border/70 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {currentTab.sheets.map((sh) => {
            const isActive = sh.id === currentTab.activeSheetId;
            return (
              <div
                key={sh.id}
                onClick={() => setActiveSheetId(sh.id)}
                onDoubleClick={() => {
                  setRenamingSheetId(sh.id);
                  setSheetNameDraft(sh.name);
                }}
                style={{
                  borderBottomColor: isActive ? sh.tabColor || '#107c41' : 'transparent',
                }}
                className={`group flex items-center gap-1.5 h-7 px-3 rounded-t-md border-b-2 cursor-pointer transition-all shrink-0 ${
                  isActive
                    ? 'bg-card text-[#107c41] dark:text-emerald-400 font-bold shadow-2xs'
                    : 'text-muted-foreground hover:bg-card/60 hover:text-foreground'
                }`}
              >
                {renamingSheetId === sh.id ? (
                  <input
                    autoFocus
                    value={sheetNameDraft}
                    onChange={(e) => setSheetNameDraft(e.target.value)}
                    onBlur={() => {
                      renameSheet(sh.id, sheetNameDraft);
                      setRenamingSheetId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameSheet(sh.id, sheetNameDraft);
                        setRenamingSheetId(null);
                      }
                    }}
                    className="w-24 bg-transparent outline-none text-xs border-b border-[#107c41]"
                  />
                ) : (
                  <span title="Double-click to rename worksheet">{sh.name}</span>
                )}
                {isActive && (
                  <div className="hidden group-hover:flex items-center gap-0.5 ml-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => duplicateSheet(sh.id)}
                      className="p-0.5 rounded hover:bg-secondary cursor-pointer"
                      title="Duplicate Sheet"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    {currentTab.sheets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteSheet(sh.id)}
                        className="p-0.5 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                        title="Delete Sheet"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={addSheet}
            className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-[#107c41] cursor-pointer ml-1 shrink-0"
            title="Add New Worksheet"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-[10.5px] text-muted-foreground sm:pr-56">
          {currentSheet.filterEnabled && (
            <span className="flex items-center gap-1 text-amber-600 font-semibold">
              <FilterIcon className="h-3 w-3" /> AutoFilter Active
            </span>
          )}
        </div>
      </div>

      {/* WPS Spreadsheets Bottom Status Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 h-7 bg-card/95 backdrop-blur-md border-t border-border/80 px-3 sm:px-4 flex items-center justify-between text-[11px] text-muted-foreground select-none">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-[#107c41] dark:text-emerald-400">
            {editingCell ? 'Edit' : 'Ready'}
          </span>
          {currentSheet.freezeRow > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-600 font-medium">
              Frozen Top {currentSheet.freezeRow}
            </span>
          )}
          {currentSheet.isProtected && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 font-medium">
              Read-Only
            </span>
          )}
        </div>

        {/* Live Selection Aggregator & Zoom Slider */}
        <div className="flex items-center gap-3">
          {selectionStats.count > 0 && (
            <div className="hidden md:flex items-center gap-2.5 text-[11px] font-mono">
              <span>
                Count: <strong className="text-foreground">{selectionStats.count}</strong>
              </span>
              {selectionStats.numericCount > 0 && (
                <>
                  <span>
                    Average:{' '}
                    <strong className="text-foreground">
                      {selectionStats.avg.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </strong>
                  </span>
                  <span>
                    Sum:{' '}
                    <strong className="text-[#107c41] dark:text-emerald-400">
                      {selectionStats.sum.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoomLevel(zoomLevel - 10)}
              className="h-4 w-4 rounded-sm hover:bg-secondary text-xs cursor-pointer"
            >
              -
            </button>
            <input
              type="range"
              min="60"
              max="160"
              step="5"
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseInt(e.target.value, 10))}
              className="w-16 sm:w-20 h-1 bg-border rounded-lg appearance-none cursor-pointer accent-[#107c41]"
            />
            <button
              type="button"
              onClick={() => setZoomLevel(zoomLevel + 10)}
              className="h-4 w-4 rounded-sm hover:bg-secondary text-xs cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel(100)}
              className="font-mono text-[11px] w-9 text-right hover:text-foreground cursor-pointer"
              title="Reset zoom to 100%"
            >
              {zoomLevel}%
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
