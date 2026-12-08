import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Presentation,
  FilePlus2,
  FolderOpen,
  Download,
  Palette,
  Info,
  Printer,
  FileCode,
  FileText,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import { SLIDE_TEMPLATES, SLIDE_THEMES } from '../slidesThemes';
import { SlidesConverters } from '../slidesConverters';
import { toast } from 'sonner';

export const MasterSlidesBackstage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    isBackstageOpen,
    closeBackstage,
    backstageSection,
    openBackstage,
    tabs,
    activeTabId,
    openNewDeck,
    openImportedDeck,
    applyThemeToAll,
    saveDeck,
  } = useMasterSlidesStore();

  if (!isBackstageOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTabId);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.pptx')) {
        const parsed = await SlidesConverters.importPptx(file);
        openImportedDeck(file.name.replace(/\.pptx$/i, ''), parsed.slides);
        toast.success(`Imported ${parsed.slides.length} slides`);
      } else {
        const json = JSON.parse(await file.text());
        if (Array.isArray(json.slides)) {
          openImportedDeck(json.title || file.name, json.slides, null, json.themeId);
          toast.success('Opened presentation deck');
        }
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-[90] flex bg-background text-foreground animate-in fade-in duration-150">
      {/* Left Sidebar (WPS Presentation Orange/Coral signature) */}
      <div className="w-60 bg-gradient-to-b from-[#b83618] via-[#d24726] to-[#9a2b12] text-white flex flex-col justify-between p-4 shrink-0 shadow-2xl">
        <div className="space-y-6">
          <button
            type="button"
            onClick={closeBackstage}
            className="flex items-center gap-2.5 text-white/90 hover:text-white font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back to Editor</span>
          </button>

          <div className="flex items-center gap-2.5 px-2">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center font-serif font-black text-lg">
              P
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Master Slides</div>
              <div className="text-[10px] text-white/75">WPS Presentation Studio</div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {[
              { id: 'info' as const, label: 'Presentation Info', icon: Info },
              { id: 'new' as const, label: 'New from Template', icon: FilePlus2 },
              { id: 'open' as const, label: 'Open / Import (.pptx)', icon: FolderOpen },
              { id: 'themes' as const, label: 'Themes Gallery', icon: Palette },
              { id: 'export' as const, label: 'Export & Share', icon: Download },
            ].map((item) => {
              const Icon = item.icon;
              const active = backstageSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openBackstage(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
                    active ? 'bg-white text-[#b83618] font-bold shadow-sm' : 'text-white/90 hover:bg-white/15'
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
            onClick={() => navigate('/canvas')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Master Canvas Hub</span>
          </button>
        </div>
      </div>

      {/* Right Content Workspace */}
      <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-card">
        {backstageSection === 'info' && currentTab && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">{currentTab.title}</h2>
              <p className="text-xs text-muted-foreground mt-1">Deck telemetry, dimensions, and cloud status</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Total Slides</div>
                <div className="text-2xl font-bold mt-1">{currentTab.slides.length}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Aspect Ratio</div>
                <div className="text-2xl font-bold mt-1">{currentTab.aspectRatio}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Total Objects</div>
                <div className="text-2xl font-bold mt-1">
                  {currentTab.slides.reduce((acc, s) => acc + s.elements.length, 0)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Comments</div>
                <div className="text-2xl font-bold mt-1">{currentTab.comments.length}</div>
              </div>
            </div>
            <div className="flex gap-3">
              <Button
                onClick={async () => {
                  await saveDeck();
                  toast.success('Presentation saved cleanly');
                }}
                className="bg-[#d24726] hover:bg-[#b83618] text-white"
              >
                Save Current Presentation
              </Button>
              <Button variant="outline" onClick={closeBackstage}>
                Return to Slide Canvas
              </Button>
            </div>
          </div>
        )}

        {backstageSection === 'new' && (
          <div className="max-w-4xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Sparkles className="h-6 w-6 text-[#d24726]" /> Curated Presentation Templates
              </h2>
              <p className="text-xs text-muted-foreground mt-1">Launch a ready-to-present multi-slide deck in one click</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SLIDE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    openNewDeck(tpl.id);
                    toast.success(`Created deck from "${tpl.name}"`);
                  }}
                  className="p-5 rounded-2xl border border-border bg-secondary/20 hover:border-[#d24726] hover:bg-orange-500/5 text-left transition-all cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: tpl.accent }}
                      >
                        {tpl.category}
                      </span>
                      <Presentation className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <h3 className="font-bold text-base">{tpl.name}</h3>
                    <p className="text-xs text-muted-foreground mt-1">{tpl.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'open' && (
          <div className="max-w-2xl space-y-5">
            <h2 className="text-2xl font-bold">Open or Import Presentation</h2>
            <p className="text-xs text-muted-foreground">
              Import Microsoft PowerPoint / WPS Presentation (<code>.pptx</code>) or native <code>.mslide</code> files directly into the vector stage.
            </p>
            <input ref={fileInputRef} type="file" accept=".pptx,.mslide,.json" className="hidden" onChange={handleImport} />
            <Button onClick={() => fileInputRef.current?.click()} className="bg-[#d24726] hover:bg-[#b83618] text-white gap-2">
              <FolderOpen className="h-4 w-4" /> Browse Local File (.pptx, .mslide)
            </Button>
          </div>
        )}

        {backstageSection === 'themes' && (
          <div className="max-w-4xl space-y-6">
            <h2 className="text-2xl font-bold">Apply Design Theme to Deck</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {SLIDE_THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => {
                    applyThemeToAll(th.id);
                    closeBackstage();
                    toast.success(`Applied "${th.name}"`);
                  }}
                  style={{ background: th.bgGradient || th.bgColor }}
                  className="h-36 rounded-2xl border border-border p-4 flex flex-col justify-between text-left hover:ring-2 hover:ring-[#d24726] transition-all cursor-pointer shadow-md"
                >
                  <div className="flex justify-between items-center">
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: th.accentColor }} />
                    <span className="text-[10px] font-mono opacity-75" style={{ color: th.mutedColor }}>
                      {th.isDark ? 'Dark' : 'Light'}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-base" style={{ color: th.titleColor }}>
                      {th.name}
                    </div>
                    <div className="text-xs opacity-80" style={{ color: th.bodyColor }}>
                      Click to apply across all slides
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'export' && currentTab && (
          <div className="max-w-2xl space-y-4">
            <h2 className="text-2xl font-bold">Export Presentation</h2>
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={async () => {
                  const blob = await SlidesConverters.exportPptxBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.pptx`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported PowerPoint (.pptx)');
                }}
                className="p-4 rounded-xl border border-border hover:border-[#d24726] flex items-center gap-3 text-left cursor-pointer"
              >
                <Presentation className="h-6 w-6 text-[#d24726]" />
                <div>
                  <div className="font-bold text-sm">Microsoft PowerPoint (.pptx)</div>
                  <div className="text-xs text-muted-foreground">Industry-standard OpenXML presentation archive</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => SlidesConverters.printSlidesDeck(currentTab)}
                className="p-4 rounded-xl border border-border hover:border-rose-500 flex items-center gap-3 text-left cursor-pointer"
              >
                <Printer className="h-6 w-6 text-rose-500" />
                <div>
                  <div className="font-bold text-sm">PDF / Landscape Print Handouts</div>
                  <div className="text-xs text-muted-foreground">Vector print layout for every unhidden slide</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(currentTab, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.mslide`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported .mslide file');
                }}
                className="p-4 rounded-xl border border-border hover:border-purple-500 flex items-center gap-3 text-left cursor-pointer"
              >
                <FileCode className="h-6 w-6 text-purple-500" />
                <div>
                  <div className="font-bold text-sm">Master Slides Source (.mslide)</div>
                  <div className="text-xs text-muted-foreground">Lossless presentation backup with notes and animations</div>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
