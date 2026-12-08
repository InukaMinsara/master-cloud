import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Table as TableIcon,
  BarChart3,
  Image as ImageIcon,
  Keyboard,
  Play,
  Plus,
  Copy,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import { SlideChartKind } from '../types';
import { getSlideThemeById } from '../slidesThemes';
import { toast } from 'sonner';

const CHART_PALETTE = ['#d24726', '#2563eb', '#10b981', '#f59e0b', '#7c3aed', '#06b6d4'];

export const MasterSlidesModals: React.FC = () => {
  const {
    tabs,
    activeTabId,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isFindReplaceOpen,
    setIsFindReplaceOpen,
    isInsertTableOpen,
    setIsInsertTableOpen,
    isInsertChartOpen,
    setIsInsertChartOpen,
    isInsertImageOpen,
    setIsInsertImageOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    addSlide,
    duplicateSlide,
    addElement,
    startSlideshow,
    setActiveRibbonTab,
    setViewMode,
    replaceTextInDeck,
  } = useMasterSlidesStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const theme = getSlideThemeById(currentTab?.themeId);

  // Command Palette state
  const [cmdQuery, setCmdQuery] = useState('');

  // Find & Replace state
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  // Insert Table state
  const [tblRows, setTblRows] = useState(4);
  const [tblCols, setTblCols] = useState(3);

  // Insert Chart state
  const [chartKind, setChartKind] = useState<SlideChartKind>('bar');
  const [chartTitle, setChartTitle] = useState('Quarterly Performance ($M)');
  const [chartRows, setChartRows] = useState([
    { label: 'Q1', value: 28 },
    { label: 'Q2', value: 44 },
    { label: 'Q3', value: 67 },
    { label: 'Q4', value: 92 },
  ]);

  // Insert Image state
  const [imgUrl, setImgUrl] = useState('');
  const [imgAlt, setImgAlt] = useState('Slide Illustration');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setIsCommandPaletteOpen(!isCommandPaletteOpen);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsFindReplaceOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCommandPaletteOpen, setIsCommandPaletteOpen, setIsFindReplaceOpen]);

  const commands = [
    { label: 'Start Slide Show (F5)', icon: Play, action: () => startSlideshow(false, false) },
    { label: 'Start Presenter View', icon: Play, action: () => startSlideshow(true, true) },
    { label: 'New Content Slide', icon: Plus, action: () => addSlide('title-content', true) },
    { label: 'New KPI Showcase Slide', icon: Plus, action: () => addSlide('kpi-showcase', true) },
    { label: 'Duplicate Current Slide', icon: Copy, action: () => duplicateSlide() },
    { label: 'Insert Table', icon: TableIcon, action: () => setIsInsertTableOpen(true) },
    { label: 'Insert Chart (Bar / Line / Donut)', icon: BarChart3, action: () => setIsInsertChartOpen(true) },
    { label: 'Insert Image', icon: ImageIcon, action: () => setIsInsertImageOpen(true) },
    { label: 'Open Design Themes', icon: Search, action: () => setActiveRibbonTab('design') },
    { label: 'Open Slide Sorter View', icon: Search, action: () => setViewMode('sorter') },
    { label: 'Find & Replace Text', icon: Search, action: () => setIsFindReplaceOpen(true) },
  ];

  const handleFindReplaceAll = () => {
    if (!currentTab || !findText.trim()) return;
    const count = replaceTextInDeck(findText, replaceText);
    toast.success(`Replaced ${count} occurrence(s) across deck`);
    setIsFindReplaceOpen(false);
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        addElement({
          type: 'image',
          imageSrc: reader.result,
          imageAlt: file.name,
          x: 240,
          y: 120,
          width: 440,
          height: 300,
          style: { borderRadius: 10 },
        });
        setIsInsertImageOpen(false);
        toast.success(`Inserted "${file.name}"`);
      }
    };
    reader.readAsDataURL(file);
  };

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
              <Search className="h-4 w-4 text-[#d24726]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Tell Master Slides what to do..."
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
                      <Icon className="h-4 w-4 text-[#d24726]" />
                      <span>{cmd.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* 2. FIND & REPLACE ACROSS DECK */}
      {isFindReplaceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Search className="h-4 w-4 text-[#d24726]" /> Find &amp; Replace in Presentation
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
                  placeholder="Enter text to search..."
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background outline-none focus:border-[#d24726]"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Replace With</label>
                <input
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  placeholder="Replacement text..."
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background outline-none focus:border-[#d24726]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsFindReplaceOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleFindReplaceAll} className="bg-[#d24726] hover:bg-[#b83a1c] text-white">
                Replace All Slides
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 3. INSERT TABLE MODAL */}
      {isInsertTableOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <TableIcon className="h-4 w-4 text-emerald-600" /> Insert Slide Table
              </h3>
              <button onClick={() => setIsInsertTableOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Rows (2–8)</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={tblRows}
                  onChange={(e) => setTblRows(Math.max(2, Math.min(8, Number(e.target.value) || 2)))}
                  className="w-full h-9 px-2.5 rounded-lg border border-border bg-background"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Columns (2–6)</span>
                <input
                  type="number"
                  min={2}
                  max={6}
                  value={tblCols}
                  onChange={(e) => setTblCols(Math.max(2, Math.min(6, Number(e.target.value) || 2)))}
                  className="w-full h-9 px-2.5 rounded-lg border border-border bg-background"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsInsertTableOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const data = Array.from({ length: tblRows }, (_, r) =>
                    Array.from({ length: tblCols }, (_, c) => (r === 0 ? `Header ${c + 1}` : `Cell ${r}.${c + 1}`))
                  );
                  addElement({
                    type: 'table',
                    tableData: data,
                    tableHeaderBg: theme.accentColor,
                    x: 160,
                    y: 150,
                    width: 620,
                    height: 60 + tblRows * 38,
                    style: {
                      backgroundColor: theme.surfaceColor,
                      color: theme.bodyColor,
                      borderColor: theme.mutedColor,
                      borderWidth: 1,
                      borderRadius: 10,
                      fontSize: 13,
                    },
                  });
                  setIsInsertTableOpen(false);
                }}
                className="bg-[#d24726] hover:bg-[#b83a1c] text-white"
              >
                Insert Table
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 4. INSERT VECTOR CHART MODAL */}
      {isInsertChartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#d24726]" /> Insert Vector KPI Chart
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
                      chartKind === k
                        ? 'border-[#d24726] bg-[#d24726]/10 text-[#d24726]'
                        : 'border-border hover:bg-secondary'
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

              <div className="space-y-1.5">
                <label className="font-semibold block">Data Series</label>
                {chartRows.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      value={row.label}
                      onChange={(e) =>
                        setChartRows((r) => r.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)))
                      }
                      className="flex-1 h-7 px-2 rounded border border-border bg-background"
                    />
                    <input
                      type="number"
                      value={row.value}
                      onChange={(e) =>
                        setChartRows((r) =>
                          r.map((it, i) => (i === idx ? { ...it, value: Number(e.target.value) || 0 } : it))
                        )
                      }
                      className="w-24 h-7 px-2 rounded border border-border bg-background font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsInsertChartOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  addElement({
                    type: 'chart',
                    chartKind,
                    chartTitle,
                    chartData: chartRows.map((r, i) => ({
                      label: r.label,
                      value: r.value,
                      color: CHART_PALETTE[i % CHART_PALETTE.length],
                    })),
                    x: 180,
                    y: 120,
                    width: 480,
                    height: 320,
                    style: {
                      backgroundColor: theme.isDark ? '#18181b' : '#ffffff',
                      color: theme.titleColor,
                      borderColor: theme.mutedColor,
                      borderWidth: 1,
                      borderRadius: 14,
                      padding: 16,
                      shadow: 'md',
                    },
                  });
                  setIsInsertChartOpen(false);
                }}
                className="bg-[#d24726] hover:bg-[#b83a1c] text-white"
              >
                Insert Chart
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 5. INSERT IMAGE MODAL */}
      {isInsertImageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-purple-500" /> Insert Image to Slide
              </h3>
              <button onClick={() => setIsInsertImageOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="flex flex-col items-center justify-center p-5 rounded-xl border-2 border-dashed border-border hover:border-[#d24726] cursor-pointer bg-secondary/20">
                <Upload className="h-6 w-6 text-[#d24726] mb-1.5" />
                <span className="font-semibold">Upload PNG / JPG / SVG from Computer</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleUploadImage} />
              </label>
              <div>
                <label className="font-semibold block mb-1">Or Image URL</label>
                <input
                  value={imgUrl}
                  onChange={(e) => setImgUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-8 px-2.5 rounded-lg border border-border bg-background"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsInsertImageOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!imgUrl.trim()}
                onClick={() => {
                  addElement({
                    type: 'image',
                    imageSrc: imgUrl.trim(),
                    imageAlt: imgAlt,
                    x: 240,
                    y: 120,
                    width: 440,
                    height: 300,
                    style: { borderRadius: 10 },
                  });
                  setIsInsertImageOpen(false);
                }}
                className="bg-[#d24726] hover:bg-[#b83a1c] text-white"
              >
                Insert Image
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 6. KEYBOARD SHORTCUTS GUIDE */}
      {isShortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#d24726]" /> Master Slides Keyboard Shortcuts
              </h3>
              <button onClick={() => setIsShortcutsOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['F5', 'Start Slide Show from Beginning'],
                ['Shift + F5', 'Start from Current Slide'],
                ['Ctrl + D', 'Duplicate Selected Element or Slide'],
                ['Ctrl + Z / Ctrl + Y', 'Undo / Redo Slide Mutation'],
                ['Alt + Q', 'Open Command Search Palette'],
                ['Ctrl + F', 'Find & Replace across Deck'],
                ['Delete / Backspace', 'Remove Selected Slide Object'],
                ['Esc', 'Exit Slide Show / Presenter View'],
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
