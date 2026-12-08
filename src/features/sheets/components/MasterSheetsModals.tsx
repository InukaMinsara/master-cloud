import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  BarChart3,
  FunctionSquare,
  MessageSquarePlus,
  Keyboard,
  Sigma,
  Snowflake,
  Filter,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSheetsStore } from '../stores/useMasterSheetsStore';
import { coordsToA1, cellKey } from '../formulaEngine';
import { toast } from 'sonner';

const FORMULA_CATALOG = [
  { name: 'SUM', syntax: '=SUM(B4:E4)', desc: 'Adds all numeric cells in range or list.' },
  { name: 'AVERAGE', syntax: '=AVERAGE(B4:E4)', desc: 'Computes arithmetic mean of numeric cells.' },
  { name: 'COUNT', syntax: '=COUNT(B4:E4)', desc: 'Counts cells containing numbers.' },
  { name: 'COUNTA', syntax: '=COUNTA(A1:A10)', desc: 'Counts all non-empty cells in range.' },
  { name: 'MIN', syntax: '=MIN(B4:E4)', desc: 'Returns smallest numeric value in range.' },
  { name: 'MAX', syntax: '=MAX(B4:E4)', desc: 'Returns largest numeric value in range.' },
  { name: 'MEDIAN', syntax: '=MEDIAN(B4:E4)', desc: 'Finds the middle value in a numeric set.' },
  { name: 'IF', syntax: '=IF(F4>100000,"Target Met","Below")', desc: 'Conditional logical branch test.' },
  { name: 'SUMIF', syntax: '=SUMIF(A2:A10,"Cloud",B2:B10)', desc: 'Sums matching rows satisfying condition.' },
  { name: 'COUNTIF', syntax: '=COUNTIF(G4:G12,"Strong")', desc: 'Counts cells matching criteria.' },
  { name: 'VLOOKUP', syntax: '=VLOOKUP(A4,Sheet2!A2:B10,2)', desc: 'Vertical table key lookup across ranges or sheets.' },
  { name: 'ROUND', syntax: '=ROUND(B12,2)', desc: 'Rounds number to specified decimal digits.' },
  { name: 'CONCAT', syntax: '=CONCAT(A4," - ",G4)', desc: 'Joins multiple strings or cell values cleanly.' },
  { name: 'TODAY', syntax: '=TODAY()', desc: 'Returns current localized calendar date.' },
];

export const MasterSheetsModals: React.FC = () => {
  const {
    tabs,
    activeTabId,
    activeCell,
    selection,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isFindReplaceOpen,
    setIsFindReplaceOpen,
    isInsertChartOpen,
    setIsInsertChartOpen,
    isInsertFunctionOpen,
    setIsInsertFunctionOpen,
    isCommentModalOpen,
    setIsCommentModalOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    applyAutoSum,
    addChart,
    findAndReplaceAll,
    setCellValue,
    setCellComment,
    setFreezePane,
    toggleFilter,
  } = useMasterSheetsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSheet = currentTab?.sheets.find((s) => s.id === currentTab.activeSheetId);

  const [cmdQuery, setCmdQuery] = useState('');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  const [chartKind, setChartKind] = useState<'bar' | 'line' | 'donut'>('bar');
  const [chartTitle, setChartTitle] = useState('Quarterly Performance');
  const [chartRange, setChartRange] = useState('B6:E6');

  const [fnFilter, setFnFilter] = useState('');
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    const selectedRangeStr = `${coordsToA1(
      Math.min(selection.startRow, selection.endRow),
      Math.min(selection.startCol, selection.endCol)
    )}:${coordsToA1(
      Math.max(selection.startRow, selection.endRow),
      Math.max(selection.startCol, selection.endCol)
    )}`;
    if (selection.startRow !== selection.endRow || selection.startCol !== selection.endCol) {
      setChartRange(selectedRangeStr);
    }
  }, [selection]);

  useEffect(() => {
    if (isCommentModalOpen && currentSheet) {
      setCommentText(currentSheet.cells[cellKey(activeCell.row, activeCell.col)]?.comment || '');
    }
  }, [isCommentModalOpen, activeCell, currentSheet]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setIsCommandPaletteOpen(!isCommandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCommandPaletteOpen, setIsCommandPaletteOpen]);

  const commands = [
    { label: 'AutoSum Active Cell (Alt+=)', icon: Sigma, action: () => applyAutoSum('SUM') },
    { label: 'Insert Dynamic Chart', icon: BarChart3, action: () => setIsInsertChartOpen(true) },
    { label: 'Insert Formula Function (fx)', icon: FunctionSquare, action: () => setIsInsertFunctionOpen(true) },
    { label: 'Freeze Top Header Row', icon: Snowflake, action: () => setFreezePane(1, 0) },
    { label: 'Toggle Column AutoFilter', icon: Filter, action: toggleFilter },
    { label: 'Add Comment Note to Cell', icon: MessageSquarePlus, action: () => setIsCommentModalOpen(true) },
    { label: 'Find & Replace in Sheet', icon: Search, action: () => setIsFindReplaceOpen(true) },
  ];

  return (
    <>
      {/* 1. COMMAND PALETTE (Alt+Q) */}
      {isCommandPaletteOpen && (
        <div
          onClick={() => setIsCommandPaletteOpen(false)}
          className="fixed inset-0 z-[100] flex items-start justify-center pt-20 bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl overflow-hidden text-foreground"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border/60">
              <Search className="h-4 w-4 text-[#107c41]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Tell Master Sheets what to do..."
                className="flex-1 bg-transparent text-sm outline-none"
              />
              <button onClick={() => setIsCommandPaletteOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {commands
                .filter((c) => c.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                .map((cmd, i) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setIsCommandPaletteOpen(false);
                        cmd.action();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-secondary text-left text-xs font-medium cursor-pointer"
                    >
                      <Icon className="h-4 w-4 text-[#107c41]" />
                      <span>{cmd.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* 2. FIND & REPLACE */}
      {isFindReplaceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Search className="h-4 w-4 text-[#107c41]" /> Find &amp; Replace in Active Sheet
              </h3>
              <button onClick={() => setIsFindReplaceOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Find Text</label>
                <input
                  value={findText}
                  onChange={(e) => setFindText(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background outline-none focus:border-[#107c41]"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Replace With</label>
                <input
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background outline-none focus:border-[#107c41]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsFindReplaceOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const hits = findAndReplaceAll(findText, replaceText);
                  toast.success(`Replaced ${hits} match(es)`);
                  setIsFindReplaceOpen(false);
                }}
                className="bg-[#107c41] hover:bg-[#0c6132] text-white"
              >
                Replace All
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 3. INSERT LIVE RANGE CHART */}
      {isInsertChartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#107c41]" /> Embed Live Spreadsheet Chart
              </h3>
              <button onClick={() => setIsInsertChartOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                {(['bar', 'line', 'donut'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setChartKind(k)}
                    className={`py-2 rounded-lg border capitalize font-semibold cursor-pointer ${
                      chartKind === k ? 'border-[#107c41] bg-[#107c41]/10 text-[#107c41]' : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {k} Chart
                  </button>
                ))}
              </div>
              <div>
                <label className="font-semibold block mb-1">Chart Title</label>
                <input
                  value={chartTitle}
                  onChange={(e) => setChartTitle(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Data Cell Range (e.g. B6:E6)</label>
                <input
                  value={chartRange}
                  onChange={(e) => setChartRange(e.target.value.toUpperCase())}
                  className="w-full h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsInsertChartOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  addChart({
                    kind: chartKind,
                    title: chartTitle.trim() || 'Data Chart',
                    dataRange: chartRange.trim() || 'B6:E6',
                    x: 120,
                    y: 220,
                    width: 440,
                    height: 230,
                  });
                  setIsInsertChartOpen(false);
                  toast.success('Inserted live-linked chart');
                }}
                className="bg-[#107c41] hover:bg-[#0c6132] text-white"
              >
                Insert Chart
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 4. INSERT FORMULA FUNCTION (fx) WIZARD */}
      {isInsertFunctionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FunctionSquare className="h-4 w-4 text-[#107c41]" /> Insert Function into{' '}
                {coordsToA1(activeCell.row, activeCell.col)}
              </h3>
              <button onClick={() => setIsInsertFunctionOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              autoFocus
              value={fnFilter}
              onChange={(e) => setFnFilter(e.target.value)}
              placeholder="Search Excel function (e.g. SUM, VLOOKUP, IF, SUMIF)..."
              className="w-full h-8 px-3 rounded-lg border border-border bg-background text-xs outline-none focus:border-[#107c41]"
            />
            <div className="max-h-72 overflow-y-auto divide-y divide-border/50 text-xs">
              {FORMULA_CATALOG.filter(
                (f) =>
                  f.name.toLowerCase().includes(fnFilter.toLowerCase()) ||
                  f.desc.toLowerCase().includes(fnFilter.toLowerCase())
              ).map((fn) => (
                <button
                  key={fn.name}
                  type="button"
                  onClick={() => {
                    setCellValue(activeCell.row, activeCell.col, fn.syntax);
                    setIsInsertFunctionOpen(false);
                    toast.success(`Inserted ${fn.syntax}`);
                  }}
                  className="w-full text-left p-2.5 hover:bg-secondary/60 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-[#107c41] font-mono">{fn.name}</div>
                    <div className="text-[11px] text-muted-foreground">{fn.desc}</div>
                  </div>
                  <code className="text-[10.5px] px-2 py-0.5 rounded bg-secondary shrink-0">{fn.syntax}</code>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. CELL COMMENT NOTE MODAL */}
      {isCommentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-amber-500" /> Cell Note ({coordsToA1(activeCell.row, activeCell.col)})
              </h3>
              <button onClick={() => setIsCommentModalOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              autoFocus
              rows={3}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write annotation note for this cell..."
              className="w-full p-2.5 rounded-lg border border-border bg-background text-xs outline-none focus:border-[#107c41]"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsCommentModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setCellComment(activeCell.row, activeCell.col, commentText);
                  setIsCommentModalOpen(false);
                  toast.success('Updated cell note');
                }}
                className="bg-[#107c41] hover:bg-[#0c6132] text-white"
              >
                Save Note
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 6. KEYBOARD SHORTCUTS MODAL */}
      {isShortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#107c41]" /> Master Sheets Shortcuts
              </h3>
              <button onClick={() => setIsShortcutsOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Enter / Tab / Arrows', 'Navigate Grid & Commit Cell Edit'],
                ['F2 / Double-Click', 'Edit Active Cell Formula or Text'],
                ['Ctrl + B / I / U', 'Bold / Italic / Underline Selection'],
                ['Ctrl + C / Ctrl + V', 'Copy & Paste Cell Ranges'],
                ['Alt + =', 'AutoSum Contiguous Numeric Column/Row'],
                ['Ctrl + Z / Ctrl + Y', 'Undo / Redo Workbook Action'],
                ['Ctrl + F / Alt + Q', 'Find & Replace / Command Palette'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-border/40 last:border-0">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-secondary font-mono font-bold text-[10.5px]">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
