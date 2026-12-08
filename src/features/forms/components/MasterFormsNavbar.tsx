import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckSquare,
  Save,
  Undo2,
  Redo2,
  Eye,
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
  FileSpreadsheet,
  Presentation,
  Share2,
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
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { FormsConverters } from '../formsConverters';
import { toast } from 'sonner';

export const MasterFormsNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewForm,
    openImportedForm,
    closeTab,
    updateFormMeta,
    saveForm,
    isSaving,
    undo,
    redo,
    modeView,
    setModeView,
    openBackstage,
    setIsShareModalOpen,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
    uiSkin,
    setUiSkin,
  } = useMasterFormsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  useEffect(() => {
    setTempTitle(currentTab?.title || '');
  }, [currentTab?.id, currentTab?.title]);

  const handleTitleCommit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) updateFormMeta(tempTitle.trim(), undefined);
    else setTempTitle(currentTab?.title || 'Untitled Form');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.fields)) {
        openImportedForm(data, null);
        toast.success(`Opened form "${data.title || file.name}"`);
      } else {
        toast.error('Invalid .mform JSON structure');
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleExportXlsx = () => {
    if (!currentTab) return;
    const blob = FormsConverters.exportResponsesXlsxBlob(currentTab);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Form'}_Responses.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Responses (.xlsx)');
  };

  const handleExportCsv = () => {
    if (!currentTab) return;
    const csv = FormsConverters.exportResponsesCsv(currentTab);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Form'}_Responses.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Responses (.csv)');
  };

  const handleExportMform = () => {
    if (!currentTab) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: 'mform',
            version: '1.0',
            title: currentTab.title,
            description: currentTab.description,
            fields: currentTab.fields,
            responses: currentTab.responses,
            theme: currentTab.theme,
            settings: currentTab.settings,
          },
          null,
          2
        ),
      ],
      { type: 'application/x-master-form' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Form'}.mform`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Master Form (.mform)');
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="wps-forms-header flex items-center justify-between px-2 h-11 bg-secondary/30 border-b border-border/40 gap-2">
        {/* Left: Master Forms Brand Tile + QAT */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#4f46e5] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="Master Forms Menu"
              >
                <div className="h-4 w-4 rounded-xs bg-white/20 flex items-center justify-center font-serif text-[11px] font-black">
                  F
                </div>
                <span className="hidden sm:inline font-bold tracking-tight">Master Forms</span>
                <ChevronDown className="h-3 w-3 opacity-75" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={() => openBackstage('info')} className="gap-2 font-medium">
                <CheckSquare className="h-4 w-4 text-violet-600" />
                <span>Form Backstage View</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewForm('product-feedback')} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-violet-500" />
                <span>New Feedback Survey</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewForm('blank-form')} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-blue-500" />
                <span>New Blank Form</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="gap-2 font-medium">
                <Upload className="h-4 w-4 text-emerald-500" />
                <span>Import (.mform, .json)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={saveForm} className="gap-2 font-medium">
                <Save className="h-4 w-4 text-amber-500" />
                <span>Save Form (Ctrl+S)</span>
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
              <DropdownMenuItem onClick={() => navigate('/canvas/sheets')} className="gap-2 font-medium">
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>Switch to Master Sheets</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas')} className="gap-2 font-medium">
                <ArrowLeft className="h-4 w-4 text-muted-foreground" />
                <span>Back to Master Canvas</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* QAT */}
          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-secondary/50 border border-border/50">
            <button
              type="button"
              onClick={saveForm}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-[#7c3aed] dark:text-violet-400 cursor-pointer"
              title="Save Form (Ctrl+S)"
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
              onClick={() => setModeView(modeView === 'preview' ? 'builder' : 'preview')}
              className={`h-6 w-6 rounded hover:bg-secondary flex items-center justify-center cursor-pointer ${
                modeView === 'preview' ? 'text-[#7c3aed] bg-[#7c3aed]/15' : 'text-[#7c3aed] dark:text-violet-400'
              }`}
              title="Toggle Live Fillable Preview"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Multi-Form Document Tab Strip */}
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
                <CheckSquare className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#7c3aed]' : 'text-muted-foreground'}`} />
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
                    className="w-full bg-transparent outline-none text-xs font-bold border-b border-violet-500 text-foreground"
                  />
                ) : (
                  <span className="truncate flex-1" title="Double-click to rename form">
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
            onClick={() => openNewForm('blank-form')}
            className="h-7 w-7 rounded-md hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
            title="New Blank Form"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Command Palette Search */}
        <div
          onClick={() => setIsCommandPaletteOpen(true)}
          className="hidden md:flex items-center gap-2 h-7 px-3 rounded-full bg-background/70 border border-border/70 text-[11px] text-muted-foreground hover:text-foreground hover:border-violet-500/40 cursor-pointer w-44 lg:w-56 transition-all shadow-2xs"
        >
          <Search className="h-3 w-3 text-[#7c3aed] shrink-0" />
          <span className="truncate">Tell me what to do (Alt+Q)</span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="h-7 px-2 rounded-md hover:bg-secondary/80 flex items-center gap-1 text-xs font-medium cursor-pointer"
                title="Master Forms Skin Center"
              >
                <Palette className="h-3.5 w-3.5 text-[#7c3aed]" />
                <span className="hidden xl:inline text-[11px]">Skin</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-52 text-xs !bg-card !text-foreground">
              <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">
                Form Studio Skins
              </div>
              {[
                { id: 'wps-violet' as const, label: 'WPS Royal Violet', swatch: '#7c3aed' },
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
                  {uiSkin === sk.id && <Check className="h-3.5 w-3.5 text-[#7c3aed]" />}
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

          <Button
            size="sm"
            variant={modeView === 'preview' ? 'default' : 'outline'}
            onClick={() => setModeView(modeView === 'preview' ? 'builder' : 'preview')}
            className={`h-7 px-2.5 text-xs gap-1 font-semibold ${
              modeView === 'preview' ? 'bg-[#7c3aed] text-white' : ''
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{modeView === 'preview' ? 'Exit Preview' : 'Preview'}</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setIsShareModalOpen(true)}
            className="h-7 px-2.5 text-xs gap-1 font-semibold bg-[#7c3aed] hover:bg-[#6d28d9] text-white shadow-xs"
          >
            <Share2 className="h-3 w-3" />
            <span className="hidden sm:inline">Collect</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button variant="outline" size="sm" className="h-7 px-2 text-xs gap-1 font-semibold border-border/80">
                <Download className="h-3.5 w-3.5 text-[#7c3aed]" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={handleExportXlsx} className="gap-2 cursor-pointer">
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <div className="flex flex-col">
                  <span className="font-semibold">Excel Responses (.xlsx)</span>
                  <span className="text-[10px] text-muted-foreground">Open in Excel or Master Sheets</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportCsv} className="gap-2 cursor-pointer">
                <FileText className="h-4 w-4 text-blue-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">CSV Table (.csv)</span>
                  <span className="text-[10px] text-muted-foreground">Tabular comma-delimited data</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportMform} className="gap-2 cursor-pointer">
                <FileCode className="h-4 w-4 text-[#7c3aed]" />
                <div className="flex flex-col">
                  <span className="font-semibold">Master Form (.mform)</span>
                  <span className="text-[10px] text-muted-foreground">Full form questions + answers</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => currentTab && FormsConverters.printFormSummary(currentTab)}
                className="gap-2 cursor-pointer"
              >
                <Printer className="h-4 w-4 text-rose-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">Print Questionnaire PDF</span>
                  <span className="text-[10px] text-muted-foreground">Clean printable paper survey</span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button size="sm" variant="outline" onClick={() => navigate('/canvas')} className="h-7 w-7 p-0" title="Exit to Master Canvas">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>

        <input ref={fileInputRef} type="file" accept=".mform,.json" className="hidden" onChange={handleImport} />
      </div>
    </header>
  );
};
