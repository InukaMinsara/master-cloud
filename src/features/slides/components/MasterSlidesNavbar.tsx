import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Presentation,
  Save,
  Undo2,
  Redo2,
  Play,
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
  FileText,
  FileSpreadsheet,
  CheckSquare,
  FileCode,
  Sparkles,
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
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import { SlidesConverters } from '../slidesConverters';
import { toast } from 'sonner';

export const MasterSlidesNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewDeck,
    openImportedDeck,
    closeTab,
    updateDeckTitle,
    saveDeck,
    isSaving,
    undo,
    redo,
    startSlideshow,
    openBackstage,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
    uiSkin,
    setUiSkin,
  } = useMasterSlidesStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  useEffect(() => {
    setTempTitle(currentTab?.title || '');
  }, [currentTab?.id, currentTab?.title]);

  const handleTitleCommit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) {
      updateDeckTitle(tempTitle.trim());
    } else {
      setTempTitle(currentTab?.title || 'Untitled Presentation');
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    try {
      if (ext === 'pptx') {
        const toastId = toast.loading(`Importing PowerPoint (${file.name})...`);
        const parsed = await SlidesConverters.importPptx(file);
        openImportedDeck(file.name.replace(/\.pptx$/i, ''), parsed.slides);
        toast.dismiss(toastId);
        toast.success(`Imported ${parsed.slides.length} slide(s) from .pptx`);
      } else if (ext === 'mslide' || ext === 'json') {
        const text = await file.text();
        const data = JSON.parse(text);
        if (Array.isArray(data.slides)) {
          openImportedDeck(
            data.title || file.name.replace(/\.[^/.]+$/, ''),
            data.slides,
            null,
            data.themeId || 'swiss-light'
          );
          toast.success(`Opened "${data.title || file.name}"`);
        } else {
          toast.error('Invalid .mslide presentation file');
        }
      } else {
        toast.error('Supported formats: .pptx, .mslide');
      }
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Failed to import presentation: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleExportPptx = async () => {
    if (!currentTab) return;
    const toastId = toast.loading('Generating OpenXML PowerPoint (.pptx)...');
    try {
      const blob = await SlidesConverters.exportPptxBlob(currentTab);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentTab.title.trim() || 'Presentation'}.pptx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.dismiss(toastId);
      toast.success('Exported PowerPoint (.pptx)');
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(`PPTX export failed: ${err.message}`);
    }
  };

  const handleExportMslide = () => {
    if (!currentTab) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: 'mslide',
            version: '1.0',
            title: currentTab.title,
            themeId: currentTab.themeId,
            aspectRatio: currentTab.aspectRatio,
            slides: currentTab.slides,
            comments: currentTab.comments,
          },
          null,
          2
        ),
      ],
      { type: 'application/x-master-slide' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Presentation'}.mslide`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Master Slides (.mslide)');
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="wps-slides-header flex items-center justify-between px-2 h-11 bg-secondary/30 border-b border-border/40 gap-2">
        {/* Left: WPS Presentation Brand Badge + Quick Access Toolbar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#c93e1d] via-[#d24726] to-[#ea580c] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="WPS Presentation Menu / Master Slides Home"
              >
                <div className="h-4 w-4 rounded-xs bg-white/20 flex items-center justify-center font-serif text-[11px] font-black">
                  P
                </div>
                <span className="hidden sm:inline font-bold tracking-tight">Master Slides</span>
                <ChevronDown className="h-3 w-3 opacity-75" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={() => openBackstage('info')} className="gap-2 font-medium">
                <Presentation className="h-4 w-4 text-orange-500" />
                <span>File Backstage View</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewDeck('series-a-pitch')} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-emerald-500" />
                <span>New Pitch Presentation</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewDeck('blank-deck')} className="gap-2 font-medium">
                <Plus className="h-4 w-4 text-blue-500" />
                <span>New Blank Presentation</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="gap-2 font-medium">
                <Upload className="h-4 w-4 text-purple-500" />
                <span>Import (.pptx, .mslide)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={saveDeck} className="gap-2 font-medium">
                <Save className="h-4 w-4 text-amber-500" />
                <span>Save Deck (Ctrl+S)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/docs')} className="gap-2 font-medium">
                <FileText className="h-4 w-4 text-blue-500" />
                <span>Switch to Master Docs</span>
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

          {/* QAT: Save, Undo, Redo, Play F5 */}
          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-secondary/50 border border-border/50">
            <button
              type="button"
              onClick={saveDeck}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-orange-600 transition-colors cursor-pointer"
              title="Save Deck (Ctrl+S)"
            >
              <Save className="h-3.5 w-3.5 text-[#d24726] dark:text-orange-400" />
            </button>
            <button
              type="button"
              onClick={undo}
              disabled={!currentTab || currentTab.historyPast.length === 0}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-35 transition-colors cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!currentTab || currentTab.historyFuture.length === 0}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-35 transition-colors cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => startSlideshow(false, false)}
              className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-[#d24726] dark:text-orange-400 transition-colors cursor-pointer"
              title="Start Slide Show from Beginning (F5)"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>
        </div>

        {/* Multi-Deck Tab Strip */}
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
                <Presentation className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#d24726]' : 'text-muted-foreground'}`} />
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
                    className="w-full bg-transparent outline-none text-xs font-bold border-b border-orange-500 text-foreground"
                  />
                ) : (
                  <span className="truncate flex-1" title="Double-click to rename presentation">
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
                  title="Close Tab"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => openNewDeck('blank-deck')}
            className="h-7 w-7 rounded-md hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
            title="New Blank Presentation"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Tell Me Command Search */}
        <div
          onClick={() => setIsCommandPaletteOpen(true)}
          className="hidden md:flex items-center gap-2 h-7 px-3 rounded-full bg-background/70 border border-border/70 text-[11px] text-muted-foreground hover:text-foreground hover:border-orange-500/40 cursor-pointer w-48 lg:w-60 transition-all shadow-2xs"
          title="Search Slide Commands & Actions (Alt+Q)"
        >
          <Search className="h-3 w-3 text-[#d24726] shrink-0" />
          <span className="truncate">Tell me what to do (Alt+Q)</span>
        </div>

        {/* Right: Skin Switcher, Sync, Shortcuts, Present F5, Export, Save */}
        <div className="flex items-center gap-1 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="h-7 px-2 rounded-md hover:bg-secondary/80 flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer"
                title="WPS Presentation Skin Center"
              >
                <Palette className="h-3.5 w-3.5 text-[#d24726]" />
                <span className="hidden xl:inline text-[11px]">Skin</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-52 text-xs !bg-card !text-foreground">
              <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">
                Presentation Skins
              </div>
              {[
                { id: 'wps-presentation' as const, label: 'WPS Coral Signature', swatch: '#d24726' },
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
                    <span
                      className="h-3 w-3 rounded-full border border-border shrink-0"
                      style={{ backgroundColor: sk.swatch }}
                    />
                    <span>{sk.label}</span>
                  </div>
                  {uiSkin === sk.id && <Check className="h-3.5 w-3.5 text-[#d24726]" />}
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

          <Button
            size="sm"
            onClick={() => startSlideshow(false, false)}
            className="h-7 px-2.5 text-xs gap-1 font-semibold bg-[#d24726] hover:bg-[#b7391c] text-white shadow-xs"
            title="Start Slide Show (F5)"
          >
            <Play className="h-3 w-3 fill-white" />
            <span className="hidden sm:inline">Present</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button variant="outline" size="sm" className="h-7 px-2 text-xs gap-1 font-semibold border-border/80">
                <Download className="h-3.5 w-3.5 text-[#d24726]" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-56 text-xs !bg-card !text-foreground">
              <DropdownMenuItem onClick={handleExportPptx} className="gap-2 cursor-pointer">
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <div className="flex flex-col">
                  <span className="font-semibold">PowerPoint (.pptx)</span>
                  <span className="text-[10px] text-muted-foreground">OpenXML Presentation</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportMslide} className="gap-2 cursor-pointer">
                <FileCode className="h-4 w-4 text-purple-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">Master Slides (.mslide)</span>
                  <span className="text-[10px] text-muted-foreground">Full Editable Source Deck</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => currentTab && SlidesConverters.printSlidesDeck(currentTab)}
                className="gap-2 cursor-pointer"
              >
                <Printer className="h-4 w-4 text-rose-500" />
                <div className="flex flex-col">
                  <span className="font-semibold">PDF / Print Handout</span>
                  <span className="text-[10px] text-muted-foreground">Print Landscape Slides</span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/canvas')}
            className="h-7 w-7 p-0"
            title="Exit to Master Canvas"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pptx,.mslide,.json"
          className="hidden"
          onChange={handleFileImport}
        />
      </div>
    </header>
  );
};
