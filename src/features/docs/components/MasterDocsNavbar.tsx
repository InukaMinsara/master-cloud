import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Save,
  Undo2,
  Redo2,
  Printer,
  Search,
  Download,
  Upload,
  BarChart2,
  Cloud,
  Check,
  AlertCircle,
  Plus,
  X,
  ChevronDown,
  ArrowLeft,
  Share2,
  FileCode,
  FileCheck,
  Maximize2,
  Palette,
  Presentation,
  FileSpreadsheet,
  CheckSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { FormatConverters } from '../formatConverters';
import { toast } from 'sonner';

export const MasterDocsNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewDocument,
    closeTab,
    updateTitle,
    saveDocument,
    isSaving,
    undo,
    redo,
    setFindReplace,
    setIsPropertiesOpen,
    openExistingDocument,
    openBackstage,
    setIsWordCountOpen,
    setIsKeyboardShortcutsOpen,
    setIsCommandPaletteOpen,
    autosaveEnabled,
    uiSkin,
    setUiSkin,
  } = useMasterDocsStore();

  // Global Alt+Q keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'q' || e.key === 'Q')) {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setIsCommandPaletteOpen]);

  const currentTab = tabs.find((t) => t.id === activeTabId);

  // Handle file import (.docx, .txt, .md, .mdoc)
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'docx') {
        toast.loading('Importing Word (.docx) document...');
        const imported = await FormatConverters.importDocx(file);
        openNewDocument(imported.title || file.name.replace(/\.docx$/i, ''), imported.html);
        toast.dismiss();
        toast.success('Successfully imported DOCX!');
      } else if (ext === 'md' || ext === 'txt') {
        const text = await file.text();
        const html = text
          .split('\n\n')
          .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
          .join('');
        openNewDocument(file.name.replace(/\.[^/.]+$/, ''), html);
        toast.success(`Imported ${file.name}`);
      } else if (ext === 'mdoc' || ext === 'json') {
        const text = await file.text();
        openExistingDocument('local_' + Date.now(), file.name, text);
        toast.success('Imported Master Document');
      } else {
        toast.error('Unsupported file format. Please upload .docx, .md, .txt, or .mdoc');
      }
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Import failed: ${err.message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Export handlers
  const handleExportDocx = async () => {
    if (!currentTab) return;
    try {
      toast.loading('Generating Microsoft Word (.docx)...');
      const blob = await FormatConverters.exportDocx(currentTab.content, currentTab.metadata);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentTab.title.trim() || 'Document'}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.dismiss();
      toast.success('Exported Word document (.docx)');
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Export failed: ${err.message}`);
    }
  };

  const handleExportPdf = () => {
    if (!currentTab) return;
    FormatConverters.exportPdf(currentTab.content, currentTab.metadata);
  };

  const handleExportMarkdown = () => {
    if (!currentTab) return;
    const md = FormatConverters.exportMarkdown(currentTab.content);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Document'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Markdown (.md)');
  };

  const handleExportText = () => {
    if (!currentTab) return;
    const txt = FormatConverters.exportPlainText(currentTab.content);
    const blob = new Blob([txt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Document'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Plain Text (.txt)');
  };

  const handleExportMdoc = () => {
    if (!currentTab) return;
    const mdocData = JSON.stringify({
      version: '1.0',
      title: currentTab.title,
      metadata: currentTab.metadata,
      htmlContent: currentTab.content,
      exportedAt: new Date().toISOString(),
    }, null, 2);
    const blob = new Blob([mdocData], { type: 'application/x-master-doc' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Document'}.mdoc`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Master Doc (.mdoc)');
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      {/* WPS Office Integrated Title & Document Tab Strip */}
      <div className="wps-title-header flex items-center justify-between px-2 h-11 bg-secondary/30 border-b border-border/40 gap-2">
        {/* Left: WPS Brand Badge & Quick Access Toolbar (Save, Undo, Redo, Print) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* WPS Brand / Master Docs Launcher Tile */}
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="WPS Menu / Master Docs Home"
              >
                <div className="h-4 w-4 rounded-xs bg-white/20 flex items-center justify-center font-serif text-[11px] font-black">
                  W
                </div>
                <span className="hidden sm:inline font-bold tracking-tight">Master Docs</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={() => openBackstage('info')} className="gap-2 font-medium">
                <FileText className="h-4 w-4 text-blue-500" />
                <span>File Backstage View</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewDocument()} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-emerald-500" />
                <span>New Blank Document</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="gap-2 font-medium">
                <Upload className="h-4 w-4 text-purple-500" />
                <span>Open / Import (.docx, .txt, .md)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={saveDocument} className="gap-2 font-medium">
                <Save className="h-4 w-4 text-amber-500" />
                <span>Save (Ctrl+S)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/slides')} className="gap-2 font-medium">
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <span>Switch to Master Slides</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/sheets')} className="gap-2 font-medium">
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>Switch to Master Sheets</span>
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

          {/* Quick Access Toolbar (QAT) - Authentic WPS Placement beside Logo */}
          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-secondary/50 border border-border/50">
            <button
              type="button"
              onClick={saveDocument}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-blue-600 transition-colors cursor-pointer"
              title="Save Document (Ctrl+S)"
            >
              <Save className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            </button>
            <button
              type="button"
              onClick={undo}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-rose-600 transition-colors cursor-pointer"
              title="Quick Print / Export PDF"
            >
              <Printer className="h-3.5 w-3.5 text-rose-500" />
            </button>
          </div>
        </div>

        {/* Center: Multi-Document Tabs (WPS Signature Multi-Doc Strip) */}
        <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar py-0.5">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`group flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-t-lg transition-all duration-150 cursor-pointer shrink-0 max-w-[200px] border-t-2 ${
                  isActive
                    ? 'bg-card text-foreground font-semibold border-blue-600 shadow-xs'
                    : 'bg-transparent text-muted-foreground border-transparent hover:bg-secondary/70 hover:text-foreground'
                }`}
                title={tab.title}
              >
                <FileText className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-muted-foreground'}`} />
                
                {isActive && isEditingTitle ? (
                  <input
                    type="text"
                    value={tab.title}
                    onChange={(e) => updateTitle(e.target.value)}
                    onBlur={() => setIsEditingTitle(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setIsEditingTitle(false);
                    }}
                    autoFocus
                    onClick={(e) => e.stopPropagation()}
                    className="h-5 text-xs font-bold bg-secondary/80 text-foreground px-1 rounded outline-hidden ring-1 ring-blue-500 w-24 truncate"
                  />
                ) : (
                  <span
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setIsEditingTitle(true);
                    }}
                    className="truncate text-xs select-none"
                  >
                    {tab.title || 'Untitled'}
                  </span>
                )}

                {tab.isDirty && (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (tabs.length > 1) {
                      closeTab(tab.id);
                    } else {
                      openNewDocument('Untitled Document', '<p>Start typing your document...</p>');
                      toast.info('Reset to new blank document');
                    }
                  }}
                  className={`h-4 w-4 rounded-full flex items-center justify-center hover:bg-muted-foreground/20 text-muted-foreground hover:text-foreground transition-all ml-1 shrink-0 ${
                    isActive ? 'opacity-80 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="Close Tab"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            );
          })}

          {/* WPS + New Tab Button */}
          <button
            type="button"
            onClick={() => openNewDocument()}
            className="h-7 w-7 rounded-md hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
            title="New Document Tab (Ctrl+N)"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Center-Right: WPS Smart Search / Command Palette (Alt+Q) */}
        <div
          onClick={() => setIsCommandPaletteOpen(true)}
          className="hidden md:flex items-center gap-2 px-3 py-1 bg-secondary/50 hover:bg-secondary rounded-full border border-border/60 text-xs text-muted-foreground w-48 lg:w-60 cursor-pointer transition-colors shrink-0 select-none"
          title="Tell me what you want to do / Search commands (Alt+Q)"
        >
          <Search className="h-3.5 w-3.5 text-blue-500 opacity-80" />
          <span className="truncate">Tell me what to do (Alt+Q)</span>
        </div>

        {/* Right: WPS Skin Switcher, Cloud sync, Quick PDF, Export */}
        <div className="flex items-center gap-1 shrink-0">
          {/* WPS Appearance / Skin Switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="h-7 px-2 rounded-md hover:bg-secondary/80 flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer"
                title="WPS Skin Center (Switch Office Theme)"
              >
                <Palette className="h-3.5 w-3.5 text-blue-500" />
                <span className="hidden xl:inline text-[11px]">Skin</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-48 text-xs !bg-card !text-foreground">
              <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">
                WPS Office Skins
              </div>
              {[
                { id: 'wps-light' as const, label: 'WPS Classic Light', swatch: '#ffffff' },
                { id: 'wps-blue' as const, label: 'WPS Royal Blue', swatch: '#2b579a' },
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
                    <span
                      className="h-3 w-3 rounded-full border border-border shrink-0"
                      style={{ backgroundColor: sk.swatch }}
                    />
                    <span>{sk.label}</span>
                  </div>
                  {uiSkin === sk.id && <Check className="h-3.5 w-3.5 text-blue-500" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Cloud Sync Status */}
          <div className="hidden lg:flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-secondary/50 text-muted-foreground">
            {isSaving ? (
              <>
                <div className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-ping" />
                <span className="text-[10px]">Saving...</span>
              </>
            ) : currentTab?.isDirty ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                <span className="text-[10px] text-amber-600 dark:text-amber-400">Unsaved</span>
              </>
            ) : (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                <span className="text-[10px]">Cloud Synced</span>
              </>
            )}
          </div>

          {/* WPS Quick PDF Export */}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleExportPdf}
            className="h-7 px-2 text-xs gap-1 text-rose-600 dark:text-rose-400 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 hidden md:flex"
            title="Export directly to PDF"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">PDF</span>
          </Button>

          {/* Word (.docx) Export Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs gap-1 font-semibold border-border/80"
              >
                <Download className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={handleExportDocx} className="gap-2">
                <FileCheck className="h-4 w-4 text-blue-600" />
                <div className="flex flex-col">
                  <span className="font-semibold">Microsoft Word (.docx)</span>
                  <span className="text-[10px] text-muted-foreground">Standard Office OpenXML</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportPdf} className="gap-2">
                <Printer className="h-4 w-4 text-rose-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">PDF Document (.pdf)</span>
                  <span className="text-[10px] text-muted-foreground">Printer-ready pagination</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleExportMarkdown} className="gap-2">
                <FileCode className="h-4 w-4 text-amber-500" />
                <span>Markdown (.md)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportText} className="gap-2">
                <FileText className="h-4 w-4 text-slate-500" />
                <span>Plain Text (.txt)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportMdoc} className="gap-2">
                <Cloud className="h-4 w-4 text-indigo-500" />
                <span>Master Doc Archive (.mdoc)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Primary Save Button (WPS Gradient) */}
          <Button
            variant="default"
            size="sm"
            onClick={saveDocument}
            disabled={isSaving}
            className="h-7 px-3 text-xs gap-1.5 font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xs"
            title="Save to Master Cloud (Ctrl+S)"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </Button>

          <div className="h-4 w-px bg-border/60 mx-1 hidden sm:block" />

          {/* Desktop Window Controls (WPS Style) */}
          <div className="flex items-center gap-0.5 pl-0.5">
            <button
              type="button"
              onClick={() => {
                if (!document.fullscreenElement) {
                  document.documentElement.requestFullscreen().catch(() => {});
                } else {
                  document.exitFullscreen().catch(() => {});
                }
              }}
              className="h-7 w-7 rounded flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              title="Toggle Full Screen (F11)"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/canvas')}
              className="h-7 w-7 rounded flex items-center justify-center text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 transition-colors"
              title="Exit to Master Cloud Canvas"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Hidden File Input for Import */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.doc,.md,.txt,.mdoc,.json"
            className="hidden"
            onChange={handleFileImport}
          />
        </div>
      </div>
    </header>
  );
};
