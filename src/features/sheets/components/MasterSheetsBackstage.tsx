import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileSpreadsheet,
  FilePlus2,
  FolderOpen,
  Download,
  Info,
  Printer,
  FileCode,
  FileText,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSheetsStore } from '../stores/useMasterSheetsStore';
import { SHEETS_TEMPLATES } from '../sheetsTemplates';
import { SheetsConverters } from '../sheetsConverters';
import { toast } from 'sonner';

export const MasterSheetsBackstage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    isBackstageOpen,
    closeBackstage,
    backstageSection,
    openBackstage,
    tabs,
    activeTabId,
    openNewWorkbook,
    openImportedWorkbook,
    saveWorkbook,
  } = useMasterSheetsStore();

  if (!isBackstageOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSheet = currentTab?.sheets.find((s) => s.id === currentTab.activeSheetId);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
        const sheets = await SheetsConverters.importSpreadsheet(file, file.name);
        openImportedWorkbook(file.name.replace(/\.[^/.]+$/, ''), sheets);
        toast.success(`Imported ${sheets.length} worksheet(s)`);
      } else {
        const json = JSON.parse(await file.text());
        if (Array.isArray(json.sheets)) {
          openImportedWorkbook(json.title || file.name, json.sheets);
          toast.success('Opened workbook');
        }
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  const totalCells = currentTab
    ? currentTab.sheets.reduce((sum, s) => sum + Object.keys(s.cells).length, 0)
    : 0;
  const formulaCount = currentTab
    ? currentTab.sheets.reduce(
        (sum, s) => sum + Object.values(s.cells).filter((c) => c.raw.startsWith('=')).length,
        0
      )
    : 0;

  return (
    <div className="fixed inset-0 z-[90] flex bg-background text-foreground animate-in fade-in duration-150">
      {/* Left Sidebar (WPS Spreadsheets Emerald Green) */}
      <div className="w-60 bg-gradient-to-b from-[#0b5e30] via-[#107c41] to-[#064e28] text-white flex flex-col justify-between p-4 shrink-0 shadow-2xl">
        <div className="space-y-6">
          <button
            type="button"
            onClick={closeBackstage}
            className="flex items-center gap-2.5 text-white/90 hover:text-white font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back to Sheet</span>
          </button>

          <div className="flex items-center gap-2.5 px-2">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center font-serif font-black text-lg">
              X
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Master Sheets</div>
              <div className="text-[10px] text-white/75">WPS Spreadsheets Studio</div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {[
              { id: 'info' as const, label: 'Workbook Info', icon: Info },
              { id: 'new' as const, label: 'New from Template', icon: FilePlus2 },
              { id: 'open' as const, label: 'Open / Import (.xlsx)', icon: FolderOpen },
              { id: 'export' as const, label: 'Export & Print', icon: Download },
            ].map((item) => {
              const Icon = item.icon;
              const active = backstageSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openBackstage(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
                    active ? 'bg-white text-[#0b5e30] font-bold shadow-sm' : 'text-white/90 hover:bg-white/15'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-white/20 pt-3 text-xs">
          <button
            type="button"
            onClick={() => navigate('/canvas/docs')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            <span>Open Master Docs</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/canvas/slides')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <Presentation className="h-4 w-4" />
            <span>Open Master Slides</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/canvas')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Master Canvas Hub</span>
          </button>
        </div>
      </div>

      {/* Right Content Panel */}
      <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-card">
        {backstageSection === 'info' && currentTab && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">{currentTab.title}</h2>
              <p className="text-xs text-muted-foreground mt-1">Workbook calculation stats &amp; worksheet count</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Worksheets</div>
                <div className="text-2xl font-bold mt-1">{currentTab.sheets.length}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Populated Cells</div>
                <div className="text-2xl font-bold mt-1">{totalCells}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Live Formulas</div>
                <div className="text-2xl font-bold mt-1 text-[#107c41]">{formulaCount}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Active Charts</div>
                <div className="text-2xl font-bold mt-1">
                  {currentTab.sheets.reduce((sum, s) => sum + s.charts.length, 0)}
                </div>
              </div>
            </div>
            <div className="flex gap-3">
              <Button
                onClick={async () => {
                  await saveWorkbook();
                  toast.success('Workbook saved');
                }}
                className="bg-[#107c41] hover:bg-[#0c6132] text-white"
              >
                Save Current Workbook
              </Button>
              <Button variant="outline" onClick={closeBackstage}>
                Return to Grid
              </Button>
            </div>
          </div>
        )}

        {backstageSection === 'new' && (
          <div className="max-w-4xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Sparkles className="h-6 w-6 text-[#107c41]" /> Financial &amp; Operations Templates
              </h2>
              <p className="text-xs text-muted-foreground mt-1">Start cleanly with formula-driven models</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SHEETS_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    openNewWorkbook(tpl.id);
                    toast.success(`Created workbook "${tpl.name}"`);
                  }}
                  className="p-5 rounded-2xl border border-border bg-secondary/20 hover:border-[#107c41] hover:bg-emerald-500/5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: tpl.accent }}>
                      {tpl.category}
                    </span>
                    <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <h3 className="font-bold text-base">{tpl.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'open' && (
          <div className="max-w-2xl space-y-5">
            <h2 className="text-2xl font-bold">Import Excel / CSV / Master Sheets</h2>
            <p className="text-xs text-muted-foreground">
              Open multi-tab <code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>, or native <code>.msheet</code> files directly into Master Sheets.
            </p>
            <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv,.msheet,.json" className="hidden" onChange={handleImport} />
            <Button onClick={() => fileInputRef.current?.click()} className="bg-[#107c41] hover:bg-[#0c6132] text-white gap-2">
              <FolderOpen className="h-4 w-4" /> Browse Spreadsheet File
            </Button>
          </div>
        )}

        {backstageSection === 'export' && currentTab && currentSheet && (
          <div className="max-w-2xl space-y-4">
            <h2 className="text-2xl font-bold">Export Workbook</h2>
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => {
                  const blob = SheetsConverters.exportXlsxBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.xlsx`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported .xlsx workbook');
                }}
                className="p-4 rounded-xl border border-border hover:border-[#107c41] flex items-center gap-3 text-left cursor-pointer"
              >
                <FileSpreadsheet className="h-6 w-6 text-[#107c41]" />
                <div>
                  <div className="font-bold text-sm">Microsoft Excel Workbook (.xlsx)</div>
                  <div className="text-xs text-muted-foreground">Exports all worksheets and Excel formulas</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => SheetsConverters.printSheet(currentTab, currentSheet)}
                className="p-4 rounded-xl border border-border hover:border-rose-500 flex items-center gap-3 text-left cursor-pointer"
              >
                <Printer className="h-6 w-6 text-rose-500" />
                <div>
                  <div className="font-bold text-sm">PDF / Landscape Print Table</div>
                  <div className="text-xs text-muted-foreground">Clean formatted spreadsheet printout</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(currentTab, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.msheet`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported .msheet archive');
                }}
                className="p-4 rounded-xl border border-border hover:border-purple-500 flex items-center gap-3 text-left cursor-pointer"
              >
                <FileCode className="h-6 w-6 text-purple-500" />
                <div>
                  <div className="font-bold text-sm">Master Sheets Backup (.msheet)</div>
                  <div className="text-xs text-muted-foreground">Preserves charts, styling, merges, and formulas</div>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
