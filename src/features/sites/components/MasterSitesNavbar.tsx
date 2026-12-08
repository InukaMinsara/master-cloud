import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Save,
  Undo2,
  Redo2,
  Eye,
  Edit3,
  Monitor,
  Tablet,
  Smartphone,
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
  Rocket,
  FolderArchive,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { SitesConverters } from '../sitesConverters';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { toast } from 'sonner';

export const MasterSitesNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewSite,
    openImportedSite,
    closeTab,
    updateSiteMeta,
    saveSite,
    isSaving,
    undo,
    redo,
    viewportMode,
    setViewportMode,
    modeView,
    setModeView,
    openBackstage,
    setIsPublishModalOpen,
    setIsExportModalOpen,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
    uiSkin,
    setUiSkin,
  } = useMasterSitesStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  useEffect(() => {
    setTempTitle(currentTab?.title || '');
  }, [currentTab?.id, currentTab?.title]);

  const handleTitleCommit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) {
      updateSiteMeta({ title: tempTitle.trim() });
    } else {
      setTempTitle(currentTab?.title || 'Untitled Site');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      openImportedSite(json, null, file.name.replace(/\.[^/.]+$/, ''));
      toast.success(`Opened website "${json.title || file.name}"`);
    } catch (err: any) {
      toast.error(`Invalid .msite file: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleExportHtml = () => {
    if (!currentTab) return;
    const html = SitesConverters.exportStandaloneHtml(currentTab);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.slug || 'site'}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Standalone Responsive HTML');
  };

  const handleExportZip = async () => {
    if (!currentTab) return;
    const blob = await SitesConverters.exportStaticZipBlob(currentTab);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab.slug || 'site'}_bundle.zip`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Deployable Static Site (.zip)');
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="wps-sites-header flex items-center justify-between px-2 h-11 bg-secondary/30 border-b border-border/40 gap-2">
        {/* Left: Brand App Tile + QAT */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#0e7490] via-[#0891b2] to-[#0284c7] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="Master Sites Menu"
              >
                <span className="h-4 w-4 rounded-sm bg-white/20 flex items-center justify-center font-serif font-black text-[11px]">
                  W
                </span>
                <span className="hidden sm:inline">Master Sites</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-60">
              <DropdownMenuItem onClick={() => openBackstage('info')}>
                <Globe className="h-4 w-4 text-[#0891b2]" />
                <span>Site Info & Backstage</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewSite('saas-launch')}>
                <Plus className="h-4 w-4 text-[#0891b2]" />
                <span>New SaaS Product Site</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewSite('blank-site', 'Untitled Site')}>
                <Globe className="h-4 w-4 text-cyan-500" />
                <span>New Blank Website</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4 text-emerald-500" />
                <span>Open Local Site (.msite)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleExportHtml}>
                <Download className="h-4 w-4 text-[#0891b2]" />
                <span>Export Single HTML (.html)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportZip}>
                <FolderArchive className="h-4 w-4 text-sky-500" />
                <span>Export Multi-Page Bundle (.zip)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  if (!currentTab) return;
                  openNewDoc(`${currentTab.title} Copy`, SitesConverters.buildDocsBriefHtml(currentTab));
                  navigate('/canvas/docs');
                }}
              >
                <FileText className="h-4 w-4 text-blue-500" />
                <span>Send Site Copy to Master Docs</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => currentTab && activePage && SitesConverters.printSitePage(currentTab, activePage)}>
                <Printer className="h-4 w-4 text-muted-foreground" />
                <span>Print Page / PDF</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/forms')}>
                <CheckSquare className="h-4 w-4 text-[#7c3aed]" />
                <span>Open Master Forms</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/draw')}>
                <Palette className="h-4 w-4 text-[#ec4899]" />
                <span>Open Master Draw</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/slides')}>
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <span>Open Master Slides</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/sheets')}>
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>Open Master Sheets</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas')}>
                <ArrowLeft className="h-4 w-4 text-muted-foreground" />
                <span>Back to Canvas Hub</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <input ref={fileInputRef} type="file" accept=".msite,.json" className="hidden" onChange={handleImport} />

          {/* QAT */}
          <div className="hidden md:flex items-center gap-0.5 pl-1 border-l border-border/50">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="Save Site (Ctrl+S)"
              onClick={() => {
                saveSite();
                toast.success('Site saved to Master Cloud');
              }}
            >
              <Save className={`h-3.5 w-3.5 ${currentTab?.isDirty ? 'text-[#0891b2]' : ''}`} />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Undo (Ctrl+Z)" onClick={undo}>
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Redo (Ctrl+Y)" onClick={redo}>
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Center: Site Workbook Tabs + Editable Title + Responsive Viewport Switcher */}
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
          <div className="hidden lg:flex items-center gap-1 max-w-sm overflow-x-auto no-scrollbar">
            {tabs.map((t) => {
              const active = t.id === currentTab?.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setActiveTabId(t.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] cursor-pointer transition-all max-w-40 ${
                    active
                      ? 'bg-background text-foreground font-semibold shadow-xs border border-border/70'
                      : 'text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <span className="text-xs">{t.faviconEmoji || '🌐'}</span>
                  <span className="truncate">{t.title}</span>
                  {t.isDirty && <span className="text-[#0891b2] font-bold">•</span>}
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
              onClick={() => openNewSite('blank-site', 'Untitled Site')}
              className="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              title="New Site Tab"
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
              className="px-2.5 py-0.5 text-xs font-semibold rounded border border-primary bg-background text-foreground w-44 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingTitle(true)}
              className="px-2 py-0.5 rounded-md hover:bg-secondary/80 text-xs font-semibold truncate max-w-44 text-foreground cursor-pointer"
              title="Click to rename site"
            >
              {currentTab?.title}
            </button>
          )}

          {/* Responsive Viewport Breakpoint Pill */}
          <div className="hidden sm:flex items-center rounded-lg border border-border/70 bg-background/80 p-0.5 gap-0.5">
            {(
              [
                { id: 'desktop', icon: <Monitor className="h-3.5 w-3.5" />, label: 'Desktop (1160px)' },
                { id: 'tablet', icon: <Tablet className="h-3.5 w-3.5" />, label: 'Tablet (768px)' },
                { id: 'mobile', icon: <Smartphone className="h-3.5 w-3.5" />, label: 'Mobile (390px)' },
              ] as const
            ).map((vp) => (
              <button
                key={vp.id}
                type="button"
                onClick={() => setViewportMode(vp.id)}
                title={vp.label}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  viewportMode === vp.id
                    ? 'bg-[#0891b2] text-white'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                }`}
              >
                {vp.icon}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Quick Command, Skin Switcher, Preview, Export & Publish */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hidden md:flex"
            onClick={() => setIsCommandPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
          >
            <Search className="h-3.5 w-3.5" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button size="icon" variant="ghost" className="h-7 w-7" title="Studio Theme Skin">
                <Palette className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-48">
              {[
                { id: 'wps-teal' as const, label: 'WPS Ocean Teal' },
                { id: 'wps-light' as const, label: 'WPS Classic Light' },
                { id: 'wps-dark' as const, label: 'Obsidian Dark Studio' },
                { id: 'app' as const, label: 'Master Cloud Native' },
              ].map((sk) => (
                <DropdownMenuItem key={sk.id} onClick={() => setUiSkin(sk.id)}>
                  <Check className={`h-3.5 w-3.5 mr-2 ${uiSkin === sk.id ? 'opacity-100 text-[#0891b2]' : 'opacity-0'}`} />
                  <span>{sk.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hidden lg:flex"
            onClick={() => setIsShortcutsOpen(true)}
            title="Keyboard Shortcuts"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant={modeView === 'preview' ? 'default' : 'outline'}
            className={`h-7 px-2.5 text-xs gap-1.5 ${modeView === 'preview' ? 'bg-slate-800 text-white' : ''}`}
            onClick={() => setModeView(modeView === 'preview' ? 'editor' : 'preview')}
          >
            {modeView === 'preview' ? <Edit3 className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5 text-[#0891b2]" />}
            <span className="hidden sm:inline">{modeView === 'preview' ? 'Edit' : 'Preview'}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs gap-1.5 hidden sm:flex"
            onClick={() => setIsExportModalOpen(true)}
          >
            <Download className="h-3.5 w-3.5 text-[#0891b2]" />
            <span>Export</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setIsPublishModalOpen(true)}
            disabled={isSaving}
            className="h-7 px-3 text-xs bg-[#0891b2] hover:bg-[#0e7490] text-white gap-1.5 shadow-xs"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>{currentTab?.isPublished ? 'Published' : 'Publish'}</span>
          </Button>
        </div>
      </div>
    </header>
  );
};
