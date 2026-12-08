import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save,
  Undo2,
  Redo2,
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
  Presentation,
  FileSpreadsheet,
  CheckSquare,
  Search,
  Keyboard,
  MonitorPlay,
  FileImage,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import { DrawConverters } from '../drawConverters';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { useMasterSlidesStore } from '@/features/slides/stores/useMasterSlidesStore';
import { toast } from 'sonner';

export const MasterDrawNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewDocument,
    openImportedDocument,
    closeTab,
    updateTitle,
    saveDocument,
    isSaving,
    undo,
    redo,
    openBackstage,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
    setIsExportModalOpen,
    setIsPresentationOpen,
    uiSkin,
    setUiSkin,
  } = useMasterDrawStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);
  const openImportedDeck = useMasterSlidesStore((s) => s.openImportedDeck);

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage =
    currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  useEffect(() => {
    setTempTitle(currentTab?.title || '');
  }, [currentTab?.id, currentTab?.title]);

  const handleTitleCommit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) {
      updateTitle(tempTitle.trim());
    } else {
      setTempTitle(currentTab?.title || 'Untitled Diagram');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    try {
      const text = await file.text();
      if (ext === 'svg') {
        const elements = DrawConverters.importSvgToElements(text);
        openImportedDocument(
          { elements, title: file.name.replace(/\.svg$/i, '') },
          null,
          file.name.replace(/\.svg$/i, '')
        );
        toast.success(`Imported ${elements.length} vector element(s) from SVG`);
      } else {
        const data = JSON.parse(text);
        openImportedDocument(data, null, file.name.replace(/\.[^/.]+$/, ''));
        toast.success(`Opened "${data.title || file.name}"`);
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleDownloadSvg = () => {
    if (!currentTab || !activePage) return;
    const svg = DrawConverters.exportSvgString(activePage, currentTab.title);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Diagram'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Vector SVG (.svg)');
  };

  const handleDownloadPng = async () => {
    if (!currentTab || !activePage) return;
    try {
      const blob = await DrawConverters.exportPngBlob(activePage, currentTab.title, { scale: 2 });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentTab.title.trim() || 'Diagram'}.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported 2x Retina PNG (.png)');
    } catch (err: any) {
      toast.error(err.message || 'PNG export failed');
    }
  };

  const handleDownloadMdraw = () => {
    if (!currentTab) return;
    const blob = DrawConverters.exportMdrawBlob(currentTab);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.title.trim() || 'Diagram'}.mdraw`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Downloaded Master Draw (.mdraw)');
  };

  const handleSendToDocs = () => {
    if (!currentTab || !activePage) return;
    const html = DrawConverters.buildDocsEmbedHtml(activePage, currentTab.title);
    openNewDoc(`${currentTab.title} Spec`, html);
    toast.success('Diagram embedded into Master Docs');
    navigate('/canvas/docs');
  };

  const handleSendToSlides = () => {
    if (!currentTab || !activePage) return;
    const slides = DrawConverters.buildSlidesDeckPayload(activePage, currentTab.title);
    openImportedDeck(`${currentTab.title} Deck`, slides, null, 'swiss-light');
    toast.success('Diagram sent to Master Slides');
    navigate('/canvas/slides');
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="wps-draw-header flex items-center justify-between px-2 h-11 bg-secondary/30 border-b border-border/40 gap-2">
        {/* Left: Brand App Tile + QAT */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#db2777] via-[#ec4899] to-[#be185d] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="Master Draw Menu"
              >
                <span className="h-4 w-4 rounded-sm bg-white/20 flex items-center justify-center font-serif font-black text-[11px]">
                  D
                </span>
                <span className="hidden sm:inline">Master Draw</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-60">
              <DropdownMenuItem onClick={() => openBackstage('info')}>
                <Palette className="h-4 w-4 text-[#ec4899]" />
                <span>Diagram Info & Backstage</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewDocument('cloud-architecture')}>
                <Plus className="h-4 w-4 text-[#ec4899]" />
                <span>New Architecture Blueprint</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewDocument('blank-canvas', 'Untitled Diagram')}>
                <Sparkles className="h-4 w-4 text-pink-500" />
                <span>New Blank Whiteboard</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4 text-emerald-500" />
                <span>Open Local (.mdraw, .svg)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleDownloadPng}>
                <FileImage className="h-4 w-4 text-sky-500" />
                <span>Export High-Res PNG</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownloadSvg}>
                <FileCode2 className="h-4 w-4 text-[#ec4899]" />
                <span>Export Vector SVG (.svg)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownloadMdraw}>
                <Download className="h-4 w-4 text-violet-500" />
                <span>Download Master Draw (.mdraw)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => currentTab && activePage && DrawConverters.printDiagram(activePage, currentTab.title)}>
                <Printer className="h-4 w-4 text-muted-foreground" />
                <span>Print / Save as PDF</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSendToDocs}>
                <FileText className="h-4 w-4 text-blue-500" />
                <span>Insert into Master Docs</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleSendToSlides}>
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <span>Insert into Master Slides</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/sheets')}>
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>Open Master Sheets</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/forms')}>
                <CheckSquare className="h-4 w-4 text-[#7c3aed]" />
                <span>Open Master Forms</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas')}>
                <ArrowLeft className="h-4 w-4 text-muted-foreground" />
                <span>Back to Canvas Hub</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <input
            ref={fileInputRef}
            type="file"
            accept=".mdraw,.svg,.json"
            className="hidden"
            onChange={handleImportFile}
          />

          {/* Quick Access Toolbar */}
          <div className="hidden md:flex items-center gap-0.5 pl-1 border-l border-border/50">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="Save Diagram (Ctrl+S)"
              onClick={() => {
                saveDocument();
                toast.success('Diagram saved to Master Cloud');
              }}
            >
              <Save className={`h-3.5 w-3.5 ${currentTab?.isDirty ? 'text-[#ec4899]' : ''}`} />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Undo (Ctrl+Z)" onClick={undo}>
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Redo (Ctrl+Y)" onClick={redo}>
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="Present Diagram"
              onClick={() => setIsPresentationOpen(true)}
            >
              <MonitorPlay className="h-3.5 w-3.5 text-[#ec4899]" />
            </Button>
          </div>
        </div>

        {/* Center: Multi-File Workbook Tabs + Title */}
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
          <div className="hidden lg:flex items-center gap-1 max-w-md overflow-x-auto no-scrollbar">
            {tabs.map((t) => {
              const active = t.id === currentTab?.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setActiveTabId(t.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] cursor-pointer transition-all max-w-44 ${
                    active
                      ? 'bg-background text-foreground font-semibold shadow-xs border border-border/70'
                      : 'text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-[#ec4899] shrink-0" />
                  <span className="truncate">{t.title}</span>
                  {t.isDirty && <span className="text-[#ec4899] font-bold">•</span>}
                  {tabs.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(t.id);
                      }}
                      className="hover:text-rose-500 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => openNewDocument('blank-canvas', 'Untitled Diagram')}
              className="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              title="New Diagram Tab"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {isEditingTitle ? (
            <input
              autoFocus
              value={tempTitle}
              onChange={(e) => setTempTitle(e.target.value)}
              onBlur={handleTitleCommit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleTitleCommit();
                if (e.key === 'Escape') {
                  setTempTitle(currentTab?.title || '');
                  setIsEditingTitle(false);
                }
              }}
              className="px-2.5 py-0.5 text-xs font-semibold rounded border border-primary bg-background text-foreground w-48 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingTitle(true)}
              className="px-2.5 py-0.5 rounded-md hover:bg-secondary/80 text-xs font-semibold truncate max-w-52 text-foreground cursor-pointer"
              title="Click to rename diagram"
            >
              {currentTab?.title || 'Untitled Diagram'}
            </button>
          )}
        </div>

        {/* Right: Quick Search, Skin Switcher, Export & Save */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hidden sm:flex"
            onClick={() => setIsCommandPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
          >
            <Search className="h-3.5 w-3.5" />
            <kbd className="text-[10px] px-1 rounded bg-secondary">Ctrl+K</kbd>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button size="icon" variant="ghost" className="h-7 w-7" title="Studio Theme Skin">
                <Palette className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-48">
              {[
                { id: 'wps-rose' as const, label: 'WPS Rose Studio' },
                { id: 'wps-light' as const, label: 'WPS Classic Light' },
                { id: 'wps-dark' as const, label: 'Obsidian Dark Studio' },
                { id: 'app' as const, label: 'Master Cloud Native' },
              ].map((sk) => (
                <DropdownMenuItem key={sk.id} onClick={() => setUiSkin(sk.id)}>
                  <Check className={`h-3.5 w-3.5 mr-2 ${uiSkin === sk.id ? 'opacity-100 text-[#ec4899]' : 'opacity-0'}`} />
                  <span>{sk.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hidden sm:flex"
            title="Keyboard Shortcuts (?)"
            onClick={() => setIsShortcutsOpen(true)}
          >
            <Keyboard className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs gap-1.5"
            onClick={() => setIsExportModalOpen(true)}
          >
            <Download className="h-3.5 w-3.5 text-[#ec4899]" />
            <span className="hidden sm:inline">Export</span>
          </Button>

          <Button
            size="sm"
            onClick={() => {
              saveDocument();
              toast.success('Saved diagram to Master Cloud');
            }}
            disabled={isSaving}
            className="h-7 px-3 text-xs bg-[#db2777] hover:bg-[#be185d] text-white gap-1.5 shadow-xs"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save'}</span>
          </Button>
        </div>
      </div>
    </header>
  );
};
