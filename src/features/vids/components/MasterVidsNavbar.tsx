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
  Video,
  Film,
  Keyboard,
  Search,
  CircleDot,
  Globe,
  FileText,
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
import { useMasterVidsStore } from '../stores/useMasterVidsStore';
import { toast } from 'sonner';

export const MasterVidsNavbar: React.FC = () => {
  const navigate = useNavigate();
  const projectFileRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    openNewProject,
    openImportedProject,
    closeTab,
    updateTitle,
    saveProject,
    isSaving,
    undo,
    redo,
    openBackstage,
    setIsExportModalOpen,
    setIsRecorderOpen,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
    uiSkin,
    setUiSkin,
  } = useMasterVidsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  useEffect(() => {
    setTempTitle(currentTab?.title || '');
  }, [currentTab?.id, currentTab?.title]);

  const handleTitleCommit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) updateTitle(tempTitle.trim());
    else setTempTitle(currentTab?.title || 'Untitled Project');
  };

  const handleOpenProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      openImportedProject(json, null, file.name.replace(/\.[^/.]+$/, ''));
      toast.success(`Opened project "${json.title || file.name}"`);
    } catch (err: any) {
      toast.error(`Invalid .mvid file: ${err.message}`);
    }
    e.target.value = '';
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="capcut-vids-header flex items-center justify-between px-2.5 h-11 bg-secondary/40 gap-2">
        {/* Left: CapCut Pro Vids Brand Tile + Undo/Redo */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#06b6d4] via-[#0ea5e9] to-[#2563eb] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all shrink-0 cursor-pointer"
                title="Master Vids Menu"
              >
                <span className="h-4 w-4 rounded-sm bg-black/25 flex items-center justify-center font-black text-[10px]">
                  <Film className="h-3 w-3" />
                </span>
                <span className="hidden sm:inline">Master Vids</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-56">
              <DropdownMenuItem onClick={() => openBackstage('info')}>
                <Film className="h-4 w-4 text-[#06b6d4]" />
                <span>Project Info & Backstage</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewProject('saas-promo')}>
                <Plus className="h-4 w-4 text-[#06b6d4]" />
                <span>New Promo Edit (16:9)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewProject('shorts-viral')}>
                <Video className="h-4 w-4 text-pink-500" />
                <span>New TikTok / Shorts (9:16)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewProject('blank-timeline', 'Untitled Project')}>
                <Plus className="h-4 w-4 text-muted-foreground" />
                <span>New Blank Timeline</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => projectFileRef.current?.click()}>
                <Upload className="h-4 w-4 text-emerald-500" />
                <span>Open Project (.mvid)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setIsExportModalOpen(true)}>
                <Download className="h-4 w-4 text-[#06b6d4]" />
                <span>Export Rendered Video (.webm)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/docs')}>
                <FileText className="h-4 w-4 text-blue-500" />
                <span>Open Master Docs</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/slides')}>
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <span>Open Master Slides</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/sheets')}>
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>Open Master Sheets</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/forms')}>
                <CheckSquare className="h-4 w-4 text-[#7c3aed]" />
                <span>Open Master Forms</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/draw')}>
                <Palette className="h-4 w-4 text-[#ec4899]" />
                <span>Open Master Draw</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/sites')}>
                <Globe className="h-4 w-4 text-[#0891b2]" />
                <span>Open Master Sites</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas')}>
                <ArrowLeft className="h-4 w-4 text-muted-foreground" />
                <span>Back to Canvas Hub</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <input ref={projectFileRef} type="file" accept=".mvid,.json" className="hidden" onChange={handleOpenProject} />

          <div className="hidden md:flex items-center gap-0.5 pl-1 border-l border-border/50">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="Save Project (.mvid) (Ctrl+S)"
              onClick={() => {
                saveProject();
                toast.success('Video project saved to Master Cloud');
              }}
            >
              <Save className={`h-3.5 w-3.5 ${currentTab?.isDirty ? 'text-[#06b6d4]' : ''}`} />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Undo (Ctrl+Z)" onClick={undo}>
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Redo (Ctrl+Y)" onClick={redo}>
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Center: Multi-Project Tabs + Editable Title */}
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
          <div className="hidden lg:flex items-center gap-1 max-w-sm overflow-x-auto no-scrollbar">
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
                  <span className="h-2 w-2 rounded-full bg-[#06b6d4] shrink-0" />
                  <span className="truncate">{t.title}</span>
                  {t.isDirty && <span className="text-[#06b6d4] font-bold">•</span>}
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
              onClick={() => openNewProject('blank-timeline', 'Untitled Project')}
              className="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              title="New Video Project"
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
              className="px-2.5 py-0.5 rounded-md hover:bg-secondary/80 text-xs font-semibold truncate max-w-48 text-foreground cursor-pointer"
              title="Click to rename project"
            >
              {currentTab?.title}
            </button>
          )}
        </div>

        {/* Right: Record, Shortcuts, Skin Switcher, Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs gap-1.5 hidden sm:flex border-rose-500/40 text-rose-500 hover:bg-rose-500/10"
            onClick={() => setIsRecorderOpen(true)}
            title="Record Screen or Camera straight into Timeline"
          >
            <CircleDot className="h-3.5 w-3.5" />
            <span>Record</span>
          </Button>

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
                { id: 'capcut-dark' as const, label: 'CapCut Obsidian Pro' },
                { id: 'capcut-teal' as const, label: 'CapCut Cyber Neon' },
                { id: 'wps-light' as const, label: 'Clean Daylight Studio' },
                { id: 'app' as const, label: 'Master Cloud Native' },
              ].map((sk) => (
                <DropdownMenuItem key={sk.id} onClick={() => setUiSkin(sk.id)}>
                  <Check className={`h-3.5 w-3.5 mr-2 ${uiSkin === sk.id ? 'opacity-100 text-[#06b6d4]' : 'opacity-0'}`} />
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
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs gap-1 hidden sm:flex"
            disabled={isSaving}
            onClick={() => {
              saveProject();
              toast.success('Saved .mvid project');
            }}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving' : 'Save'}</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setIsExportModalOpen(true)}
            className="h-7 px-3.5 text-xs bg-gradient-to-r from-[#06b6d4] to-[#0891b2] hover:opacity-95 text-slate-950 font-extrabold gap-1.5 shadow-md cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </Button>
        </div>
      </div>
    </header>
  );
};
