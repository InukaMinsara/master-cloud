import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Save,
  Undo2,
  Redo2,
  Download,
  Upload,
  Plus,
  X,
  ChevronDown,
  Palette,
  Sparkles,
  Sliders,
  Layers,
  PenTool,
  Wand2,
  LayoutTemplate,
  Keyboard,
  Search,
  Columns,
  FileText,
  Presentation,
  FileSpreadsheet,
  CheckSquare,
  Globe,
  Film,
  ArrowLeft,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import { parsePicsProjectJson } from '../picsEngine';
import { useMasterPicsStore } from '../stores/useMasterPicsStore';
import { PicsWorkspaceMode } from '../types';
import { sharedPicsImageCache } from './MasterPicsCanvasStage';
import { toast } from 'sonner';

const WORKSPACE_MODES: Array<{ id: PicsWorkspaceMode; label: string; icon: React.ReactNode }> = [
  { id: 'photoshop', label: 'Photoshop', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'lightroom', label: 'Lightroom', icon: <Sliders className="h-3.5 w-3.5" /> },
  { id: 'illustrator', label: 'Illustrator', icon: <PenTool className="h-3.5 w-3.5" /> },
  { id: 'photos-ai', label: 'Photos AI', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'designer', label: 'Designer', icon: <Wand2 className="h-3.5 w-3.5" /> },
];

export const MasterPicsNavbar: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    uiSkin,
    setUiSkin,
    workspaceMode,
    setWorkspaceMode,
    tabs,
    activeTabId,
    setActiveTabId,
    closeTab,
    openNewProject,
    openImportedProject,
    addRasterLayer,
    renameProject,
    undo,
    redo,
    beforeAfterSplit,
    setBeforeAfterSplit,
    setIsExportModalOpen,
    setIsDesignerWizardOpen,
    setIsTemplatesModalOpen,
    setIsShortcutsOpen,
    setIsCommandPaletteOpen,
    saveProject,
    isSaving,
  } = useMasterPicsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [editingTitle, setEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(currentTab?.title || '');

  const handleOpenLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.mpic') || file.name.toLowerCase().endsWith('.json')) {
        const parsed = parsePicsProjectJson(await file.text());
        if (parsed) {
          openImportedProject(parsed, null, file.name.replace(/\.[^/.]+$/, ''));
          toast.success(`Opened layered project "${file.name}"`);
        } else {
          toast.error('Invalid .mpic file');
        }
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const img = new Image();
          img.onload = () => {
            const scale = Math.min(1, currentTab.width / Math.max(1, img.naturalWidth), currentTab.height / Math.max(1, img.naturalHeight));
            const w = Math.round(img.naturalWidth * scale);
            const h = Math.round(img.naturalHeight * scale);
            addRasterLayer(file.name.replace(/\.[^/.]+$/, ''), dataUrl, {
              x: Math.round((currentTab.width - w) / 2),
              y: Math.round((currentTab.height - h) / 2),
              width: w,
              height: h,
            });
            toast.success(`Imported "${file.name}" as editable Photoshop layer`);
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Import failed');
    }
    e.target.value = '';
  };

  return (
    <header className="flex flex-col border-b border-border/60 bg-card/95 backdrop-blur-md select-none sticky top-0 z-40">
      <div className="pics-studio-header flex items-center justify-between px-2.5 h-11 bg-secondary/40 gap-2">
        {/* Left: Brand Dropdown & Undo/Redo */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#06b6d4] via-[#6366f1] to-[#ec4899] text-white font-bold text-xs shadow-xs hover:opacity-95 transition-all cursor-pointer"
              >
                <span className="h-4 w-4 rounded-sm bg-black/25 flex items-center justify-center">
                  <Camera className="h-3 w-3" />
                </span>
                <span className="hidden sm:inline">Master Pics</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="left" className="w-60">
              <DropdownMenuItem onClick={() => setIsTemplatesModalOpen(true)}>
                <LayoutTemplate className="h-4 w-4 text-[#06b6d4]" />
                <span>Templates (Designer / RAW / YT)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openNewProject('photoshop-blank-hd', 'Untitled Canvas')}>
                <Plus className="h-4 w-4 text-primary" />
                <span>New Blank HD Canvas (1920×1080)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4 text-emerald-500" />
                <span>Import Photo / Open .mpic</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setIsDesignerWizardOpen(true)}>
                <Wand2 className="h-4 w-4 text-violet-400" />
                <span>AI Poster Designer Wizard</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setIsExportModalOpen(true)}>
                <Download className="h-4 w-4 text-[#06b6d4]" />
                <span>Export (PNG / JPG / SVG / .mpic)</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/canvas/docs')}>
                <FileText className="h-4 w-4 text-blue-500" />
                <span>Master Docs</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/slides')}>
                <Presentation className="h-4 w-4 text-[#d24726]" />
                <span>Master Slides</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/sheets')}>
                <FileSpreadsheet className="h-4 w-4 text-[#107c41]" />
                <span>Master Sheets</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/forms')}>
                <CheckSquare className="h-4 w-4 text-[#7c3aed]" />
                <span>Master Forms</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/draw')}>
                <Palette className="h-4 w-4 text-[#ec4899]" />
                <span>Master Draw</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/sites')}>
                <Globe className="h-4 w-4 text-[#0891b2]" />
                <span>Master Sites</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/canvas/vids')}>
                <Film className="h-4 w-4 text-[#06b6d4]" />
                <span>Master Vids</span>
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
            accept="image/*,.mpic,.json"
            className="hidden"
            onChange={handleOpenLocalFile}
          />

          <div className="hidden md:flex items-center gap-0.5 pl-1 border-l border-border/50">
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Undo (Ctrl+Z)" onClick={undo}>
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Redo (Ctrl+Y)" onClick={redo}>
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px] gap-1"
              onClick={() => fileInputRef.current?.click()}
              title="Import photo into layer stack"
            >
              <Upload className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden xl:inline">Import Photo</span>
            </Button>
          </div>
        </div>

        {/* Center: Multi-Suite Workspace Switcher + Tabs */}
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
          <div className="hidden xl:flex items-center rounded-lg border border-border/60 bg-background/60 p-0.5 gap-0.5">
            {WORKSPACE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`pics-mode-${m.id}`}
                onClick={() => setWorkspaceMode(m.id)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  workspaceMode === m.id
                    ? 'bg-gradient-to-r from-[#06b6d4] to-[#6366f1] text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 max-w-[260px] overflow-x-auto no-scrollbar">
            {tabs.map((t) => {
              const active = t.id === currentTab?.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setActiveTabId(t.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] cursor-pointer max-w-36 shrink-0 ${
                    active
                      ? 'bg-background text-foreground font-semibold border border-border/70 shadow-xs'
                      : 'text-muted-foreground hover:bg-secondary/60'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-[#06b6d4] shrink-0" />
                  <span className="truncate">{t.title}</span>
                  {t.isDirty && <span className="text-[#06b6d4]">•</span>}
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
              onClick={() => setIsTemplatesModalOpen(true)}
              className="p-1 rounded-md hover:bg-secondary text-muted-foreground cursor-pointer"
              title="New Canvas / Template"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {editingTitle ? (
            <input
              autoFocus
              value={tempTitle}
              onChange={(e) => setTempTitle(e.target.value)}
              onBlur={() => {
                renameProject(tempTitle);
                setEditingTitle(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  renameProject(tempTitle);
                  setEditingTitle(false);
                }
              }}
              className="hidden sm:block px-2 py-0.5 text-xs font-semibold rounded border border-primary bg-background w-36 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTempTitle(currentTab?.title || '');
                setEditingTitle(true);
              }}
              className="hidden sm:block px-2 py-0.5 rounded hover:bg-secondary/70 text-xs font-semibold truncate max-w-36 cursor-pointer"
              title="Rename Design"
            >
              {currentTab?.title}
            </button>
          )}
        </div>

        {/* Right: Before/After, Designer AI Wizard, Skin, Save, Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="pics-before-after-btn"
            onClick={() => setBeforeAfterSplit(beforeAfterSplit === null ? 0.5 : null)}
            className={`hidden md:flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
              beforeAfterSplit !== null
                ? 'border-[#06b6d4] bg-[#06b6d4]/20 text-[#22d3ee]'
                : 'border-border/70 hover:bg-secondary text-muted-foreground'
            }`}
            title="Lightroom Before / After RAW Split Comparison"
          >
            <Columns className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Before/After</span>
          </button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs gap-1 hidden sm:flex border-violet-500/40 text-violet-400 hover:bg-violet-500/10"
            onClick={() => setIsDesignerWizardOpen(true)}
            title="Microsoft Designer One-Prompt Poster Generator"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>AI Poster</span>
          </Button>

          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hidden lg:flex"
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
            <DropdownMenuContent align="right" className="w-52">
              {[
                { id: 'photoshop-pro' as const, label: 'Photoshop Obsidian Dark' },
                { id: 'lightroom-slate' as const, label: 'Lightroom Classic Slate' },
                { id: 'designer-glass' as const, label: 'Microsoft Designer Aurora' },
                { id: 'wps-light' as const, label: 'Clean Daylight Studio' },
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
            className="h-7 w-7 hidden xl:flex"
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
              saveProject('mpic', sharedPicsImageCache);
              toast.success('Saved .mpic layered project to Master Cloud');
            }}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving' : 'Save'}</span>
          </Button>

          <Button
            size="sm"
            data-testid="pics-export-btn"
            onClick={() => setIsExportModalOpen(true)}
            className="h-7 px-3.5 text-xs bg-gradient-to-r from-[#06b6d4] to-[#6366f1] hover:opacity-95 text-white font-extrabold gap-1.5 shadow-md cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </Button>
        </div>
      </div>
    </header>
  );
};
