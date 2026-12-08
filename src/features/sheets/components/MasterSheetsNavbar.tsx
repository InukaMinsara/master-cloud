import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet,
  Save,
  Undo2,
  Redo2,
  Sigma,
  Search,
  Download,
  Upload,
  Check,
  Plus,
  X,
  ChevronDown,
  ArrowLeft,
  Palette,
  Printer,
  FileCode,
  FileText,
  Presentation,
  CheckSquare,
  Keyboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import { useMasterSheetsStore } from '../stores/useMasterSheetsStore';
import { SheetsConverters } from '../sheetsConverters';
import { toast } from 'sonner';

export const MasterSheetsNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewWorkbook,
    openImportedWorkbook,
    closeTab,
    updateWorkbookTitle,
    saveWorkbook,
    isSaving,
    undo,
    redo,
    applyAutoSum,
    openBackstage,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
    uiSkin,
    setUiSkin,
  } = useMasterSheetsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSheet = currentTab?.sheets.find((s) => s.id === currentTab.activeSheetId);
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  useEffect(() => {
    setTempTitle(currentTab?.title || '');
  }, [currentTab?.id, currentTab?.title]);

  const handleTitleCommit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) updateWorkbookTitle(tempTitle.trim());
    else setTempTitle(currentTab?.title || 'Untitled Workbook');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    try {
      if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
        const toastId = toast.loading(`Importing ${file.name}...`);
        const sheets = await SheetsConverters.importSpreadsheet(file, file.name.replace(/\.[^/.]+$/, ''));
        openImportedWorkbook(file.name.replace(/\.[^/.]+$/, ''), sheets);
        toast.dismiss(toastId);
        toast.success(`Imported ${sheets.length} worksheet(s)`);
      } else if (ext === 'msheet' || ext === 'json') {
        const data = JSON.parse(await file.text());
        if (Array.isArray(data.sheets)) {
          openImportedWorkbook(data.title || file.name.replace(/\.[^/.]+$/, ''), data.sheets);
          toast.success(`Opened "${data.title || file.name}"`);
        }
      } else {
        toast.error('Supported formats: .xlsx, .xls, .csv, .msheet');
      }
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleExportXlsx = () => {
    if (!currentTab) return;
    const blob = SheetsConverters.exportXlsxBlob(currentTab);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Workbook'}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Excel Workbook (.xlsx)');
  };

  const handleExportCsv = () => {
    if (!currentSheet || !currentTab) return;
    const csv = SheetsConverters.exportCsv(currentSheet);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim()}_${currentSheet.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported active sheet as .csv');
  };

  const handleExportMsheet = () => {
    if (!currentTab) return;
    const blob = new Blob(
      [JSON.stringify({ format: 'msheet', version: '1.0', title: currentTab.title, sheets: currentTab.sheets }, null, 2)],
      { type: 'application/x-master-sheet' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Workbook'}.msheet`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Master Sheets (.msheet)');
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="wps-sheets-header flex items-center justify-between px-2 h-11 bg-secondary/30 border-b border-border/40 gap-2">
        {/* Left: WPS Spreadsheets Brand Badge + QAT */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#0e6b38] via-[#107c41] to-[#059669] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="WPS Spreadsheets Menu / Master Sheets Home"
              >
                <div className="h-4 w-4 rounded-xs bg-white/20 flex items-center justify-center font-serif text-[11px] font-black">
                  X
                </div>
                <span className="hidden sm:inline font-bold tracking-tight">Master Sheets</span>
                <ChevronDown className="h-3 w-3 opacity-75" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={() => openBackstage('info')} className="gap-2 font-medium">
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>File Backstage View</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewWorkbook('operating-model')} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-emerald-500" />
                <span>New Financial Model</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewWorkbook('blank-workbook')} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-blue-500" />
                <span>New Blank Workbook</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="gap-2 font-medium">
                <Upload className="h-4 w-4 text-purple-500" />
                <span>Import (.xlsx, .csv, .msheet)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={saveWorkbook} className="gap-2 font-medium">
                <Save className="h-4 w-4 text-amber-500" />
                <span>Save Workbook (Ctrl+S)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/docs')} className="gap-2 font-medium">
                <FileText className="h-4 w-4 text-blue-500" />
                <span>Switch to Master Docs</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/slides')} className="gap-2 font-medium">
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <span>Switch to Master Slides</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/forms')} className="gap-2 font-medium">
                <CheckSquare className="h-4 w-4 text-[#7c3aed]" />
                <span>Switch to Master Forms</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas')} className="gap-2 font-medium">
                <ArrowLeft className="h-4 w-4 text-muted-foreground" />
                <span>Back to Master Canvas</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* QAT: Save, Undo, Redo, AutoSum */}
          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-secondary/50 border border-border/50">
            <button
              type="button"
              onClick={saveWorkbook}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-[#107c41] dark:text-emerald-400 cursor-pointer"
              title="Save Workbook (Ctrl+S)"
            >
              <Save className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={undo}
              disabled={!currentTab || currentTab.historyPast.length === 0}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-35 cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!currentTab || currentTab.historyFuture.length === 0}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-35 cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyAutoSum('SUM')}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-[#107c41] dark:text-emerald-400 font-bold cursor-pointer"
              title="AutoSum Active Cell (Alt+=)"
            >
              <Sigma className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Multi-Workbook Tab Strip */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar max-w-xl">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                onDoubleClick={() => isActive && setIsEditingTitle(true)}
                className={`group flex items-center gap-1.5 h-8 px-3 rounded-t-lg text-xs font-medium cursor-pointer border-t border-x transition-all min-w-[130px] max-w-[220px] shrink-0 ${
                  isActive
                    ? 'bg-card border-border/80 text-foreground font-semibold shadow-xs translate-y-[1px]'
                    : 'bg-secondary/40 border-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
                }`}
              >
                <FileSpreadsheet className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#107c41]' : 'text-muted-foreground'}`} />
                {isActive && isEditingTitle ? (
                  <input
                    autoFocus
                    value={tempTitle}
                    onChange={(e) => setTempTitle(e.target.value)}
                    onBlur={handleTitleCommit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleTitleCommit();
                      if (e.key === 'Escape') {
                        setIsEditingTitle(false);
                        setTempTitle(currentTab?.title || '');
                      }
                    }}
                    className="w-full bg-transparent outline-none text-xs font-bold border-b border-emerald-500 text-foreground"
                  />
                ) : (
                  <span className="truncate flex-1" title="Double-click to rename workbook">
                    {tab.title}
                  </span>
                )}
                {tab.isDirty && (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 hover:bg-destructive/15 hover:text-destructive rounded p-0.5 transition-opacity"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => openNewWorkbook('blank-workbook')}
            className="h-7 w-7 rounded-md hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
            title="New Blank Workbook"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Command Palette Search */}
        <div
          onClick={() => setIsCommandPaletteOpen(true)}
          className="hidden md:flex items-center gap-2 h-7 px-3 rounded-full bg-background/70 border border-border/70 text-[11px] text-muted-foreground hover:text-foreground hover:border-emerald-500/40 cursor-pointer w-48 lg:w-60 transition-all shadow-2xs"
        >
          <Search className="h-3 w-3 text-[#107c41] shrink-0" />
          <span className="truncate">Tell me what to do (Alt+Q)</span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="h-7 px-2 rounded-md hover:bg-secondary/80 flex items-center gap-1 text-xs font-medium cursor-pointer"
                title="WPS Spreadsheets Skin Center"
              >
                <Palette className="h-3.5 w-3.5 text-[#107c41]" />
                <span className="hidden xl:inline text-[11px]">Skin</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-52 text-xs !bg-card !text-foreground">
              <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">
                Spreadsheet Skins
              </div>
              {[
                { id: 'wps-emerald' as const, label: 'WPS Emerald Green', swatch: '#107c41' },
                { id: 'wps-light' as const, label: 'WPS Classic Light', swatch: '#ffffff' },
                { id: 'wps-dark' as const, label: 'WPS Night Obsidian', swatch: '#1e2433' },
                { id: 'app' as const, label: 'Follow Master Cloud', swatch: '#64748b' },
              ].map((sk) => (
                <DropdownMenuItem
                  key={sk.id}
                  onClick={() => {
                    setUiSkin(sk.id);
                    toast.success(`Switched skin to ${sk.label}`);
                  }}
                  className="justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full border border-border shrink-0" style={{ backgroundColor: sk.swatch }} />
                    <span>{sk.label}</span>
                  </div>
                  {uiSkin === sk.id && <Check className="h-3.5 w-3.5 text-[#107c41]" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={() => setIsShortcutsOpen(true)}
            className="hidden lg:flex h-7 w-7 rounded-md items-center justify-center hover:bg-secondary/80 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Keyboard Shortcuts"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          <div className="hidden xl:flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-secondary/50 text-muted-foreground">
            {isSaving ? (
              <span className="text-[10px]">Saving...</span>
            ) : currentTab?.isDirty ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                <span className="text-[10px]">Draft</span>
              </>
            ) : (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                <span className="text-[10px]">Synced</span>
              </>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button variant="outline" size="sm" className="h-7 px-2 text-xs gap-1 font-semibold border-border/80">
                <Download className="h-3.5 w-3.5 text-[#107c41]" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={handleExportXlsx} className="gap-2 cursor-pointer">
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <div className="flex flex-col">
                  <span className="font-semibold">Excel Workbook (.xlsx)</span>
                  <span className="text-[10px] text-muted-foreground">All worksheets &amp; formulas</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportCsv} className="gap-2 cursor-pointer">
                <FileText className="h-4 w-4 text-blue-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">CSV (Comma Delimited)</span>
                  <span className="text-[10px] text-muted-foreground">Active sheet table export</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportMsheet} className="gap-2 cursor-pointer">
                <FileCode className="h-4 w-4 text-purple-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">Master Sheets (.msheet)</span>
                  <span className="text-[10px] text-muted-foreground">Full styled workbook archive</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => currentTab && currentSheet && SheetsConverters.printSheet(currentTab, currentSheet)}
                className="gap-2 cursor-pointer"
              >
                <Printer className="h-4 w-4 text-rose-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">Print / Save PDF</span>
                  <span className="text-[10px] text-muted-foreground">Landscape grid sheet</span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button size="sm" variant="outline" onClick={() => navigate('/canvas')} className="h-7 w-7 p-0" title="Exit to Master Canvas">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>

        <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv,.msheet,.json" className="hidden" onChange={handleImportFile} />
      </div>
    </header>
  );
};
