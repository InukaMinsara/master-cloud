import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Info,
  FilePlus2,
  FolderOpen,
  Palette,
  Download,
  FileText,
  Presentation,
  FileCode2,
  FileImage,
  Printer,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import { DRAW_TEMPLATES, DRAW_THEMES } from '../drawTemplates';
import { DrawConverters } from '../drawConverters';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { useMasterSlidesStore } from '@/features/slides/stores/useMasterSlidesStore';
import { toast } from 'sonner';

export const MasterDrawBackstage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    isBackstageOpen,
    closeBackstage,
    backstageSection,
    openBackstage,
    tabs,
    activeTabId,
    openNewDocument,
    openImportedDocument,
    applyTheme,
    saveDocument,
  } = useMasterDrawStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);
  const openImportedDeck = useMasterSlidesStore((s) => s.openImportedDeck);

  if (!isBackstageOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.svg')) {
        const elements = DrawConverters.importSvgToElements(text);
        openImportedDocument({ title: file.name.replace(/\.svg$/i, ''), elements }, null);
        toast.success(`Imported ${elements.length} vector nodes from SVG`);
      } else {
        const json = JSON.parse(text);
        openImportedDocument(json, null, file.name.replace(/\.[^/.]+$/, ''));
        toast.success('Opened Master Draw workbook');
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-[90] flex bg-background text-foreground animate-in fade-in duration-150">
      {/* Left WPS Rose/Pink Backstage Sidebar */}
      <div className="w-60 bg-gradient-to-b from-[#9d174d] via-[#be185d] to-[#831843] text-white flex flex-col justify-between p-4 shrink-0 shadow-2xl">
        <div className="space-y-6">
          <button
            type="button"
            onClick={closeBackstage}
            className="flex items-center gap-2.5 text-white/90 hover:text-white font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back to Canvas</span>
          </button>

          <div className="flex items-center gap-2.5 px-2">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center font-serif font-black text-lg">
              D
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Master Draw</div>
              <div className="text-[10px] text-white/75">Vector & Diagram Studio</div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {[
              { id: 'info' as const, label: 'Diagram Info', icon: Info },
              { id: 'new' as const, label: 'New from Template', icon: FilePlus2 },
              { id: 'open' as const, label: 'Open / Import (.mdraw, .svg)', icon: FolderOpen },
              { id: 'themes' as const, label: 'Themes Gallery', icon: Palette },
              { id: 'export' as const, label: 'Export & Suite Bridge', icon: Download },
            ].map((item) => {
              const Icon = item.icon;
              const active = backstageSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openBackstage(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
                    active ? 'bg-white text-[#9d174d] font-bold shadow-sm' : 'text-white/90 hover:bg-white/15'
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
            onClick={() => {
              closeBackstage();
              navigate('/canvas/docs');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            <span>Open Master Docs</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeBackstage();
              navigate('/canvas/slides');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <Presentation className="h-4 w-4" />
            <span>Open Master Slides</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeBackstage();
              navigate('/canvas');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Master Canvas Hub</span>
          </button>
        </div>
      </div>

      {/* Right Workspace */}
      <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-card">
        {backstageSection === 'info' && currentTab && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">{currentTab.title}</h2>
              <p className="text-sm text-muted-foreground mt-1">
                {currentTab.pages.length} diagram page(s) · Active Page: {activePage?.name} ({activePage?.elements.length || 0} vector objects)
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Pages</div>
                <div className="text-xl font-bold mt-1">{currentTab.pages.length}</div>
              </div>
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Elements</div>
                <div className="text-xl font-bold mt-1">
                  {currentTab.pages.reduce((acc, p) => acc + p.elements.length, 0)}
                </div>
              </div>
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Render Engine</div>
                <div className="text-xl font-bold mt-1 capitalize">{activePage?.renderStyle}</div>
              </div>
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Format</div>
                <div className="text-xl font-bold mt-1">.mdraw</div>
              </div>
            </div>
            <Button
              onClick={() => {
                saveDocument();
                toast.success('Diagram synced to Master Cloud');
                closeBackstage();
              }}
              className="bg-[#db2777] hover:bg-[#be185d] text-white"
            >
              Save Changes to Master Cloud
            </Button>
          </div>
        )}

        {backstageSection === 'new' && (
          <div className="max-w-5xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">New Diagram from Template</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Architecture blueprints, smart decision flowcharts, Excalidraw mind maps, and wireframes.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {DRAW_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => openNewDocument(tpl.id)}
                  className="rounded-2xl border border-border p-4 bg-background hover:border-[#ec4899] hover:shadow-lg transition-all cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                      style={{ backgroundColor: tpl.accent }}
                    >
                      {tpl.category}
                    </span>
                    <span className="text-[10px] text-muted-foreground uppercase">{tpl.renderStyle}</span>
                  </div>
                  <h3 className="font-bold text-sm">{tpl.name}</h3>
                  <p className="text-xs text-muted-foreground">{tpl.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'open' && (
          <div className="max-w-2xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Open or Import Diagram</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Load Master Draw workbooks (<code className="font-mono">.mdraw</code>, <code className="font-mono">.json</code>) or import editable vector primitives from <code className="font-mono">.svg</code> files.
              </p>
            </div>
            <input ref={fileInputRef} type="file" accept=".mdraw,.svg,.json" className="hidden" onChange={handleImport} />
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-border hover:border-[#ec4899] rounded-2xl p-10 text-center cursor-pointer transition-colors bg-background"
            >
              <Upload className="h-10 w-10 text-[#ec4899] mx-auto mb-3" />
              <div className="font-semibold text-sm">Click to Browse Local Files (.mdraw / .svg)</div>
              <div className="text-xs text-muted-foreground mt-1">Parsed vectors open cleanly on the infinite canvas</div>
            </div>
          </div>
        )}

        {backstageSection === 'themes' && (
          <div className="max-w-4xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Diagram Palette Themes</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Recolor canvas paper, nodes, and smart connectors consistently in one click.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {DRAW_THEMES.map((t) => (
                <div
                  key={t.id}
                  onClick={() => {
                    applyTheme(t.id, true);
                    closeBackstage();
                    toast.success(`Applied theme "${t.name}"`);
                  }}
                  className="rounded-2xl border border-border p-4 cursor-pointer hover:border-[#ec4899] transition-all space-y-3"
                  style={{ backgroundColor: t.canvasBg, color: t.textColor }}
                >
                  <div className="font-bold text-sm">{t.name}</div>
                  <div className="flex items-center gap-2">
                    <div className="h-8 flex-1 rounded-lg border-2 flex items-center justify-center text-[10px] font-semibold" style={{ backgroundColor: t.primaryFill, borderColor: t.primaryStroke }}>
                      Node A
                    </div>
                    <div className="h-8 flex-1 rounded-lg border-2 flex items-center justify-center text-[10px] font-semibold" style={{ backgroundColor: t.secondaryFill, borderColor: t.secondaryStroke }}>
                      Node B
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'export' && currentTab && activePage && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Export & Suite Integration</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Download vector SVG, 2x PNG, `.mdraw` source, print PDF, or embed directly into Master Docs / Slides.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => {
                  const svg = DrawConverters.exportSvgString(activePage, currentTab.title);
                  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.svg`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported Vector SVG');
                }}
              >
                <FileCode2 className="h-5 w-5 text-[#ec4899]" />
                <div className="text-left">
                  <div className="font-semibold">Download Scalable Vector (.svg)</div>
                  <div className="text-[11px] text-muted-foreground">Crisp infinite vector graphics</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={async () => {
                  const blob = await DrawConverters.exportPngBlob(activePage, currentTab.title, { scale: 2 });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.png`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported High-Res 2x PNG');
                }}
              >
                <FileImage className="h-5 w-5 text-sky-500" />
                <div className="text-left">
                  <div className="font-semibold">Download 2x Retina PNG (.png)</div>
                  <div className="text-[11px] text-muted-foreground">Ready for docs, decks, and sharing</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => {
                  const html = DrawConverters.buildDocsEmbedHtml(activePage, currentTab.title);
                  openNewDoc(`${currentTab.title} Spec`, html);
                  closeBackstage();
                  navigate('/canvas/docs');
                }}
              >
                <FileText className="h-5 w-5 text-blue-500" />
                <div className="text-left">
                  <div className="font-semibold">Embed into Master Docs</div>
                  <div className="text-[11px] text-muted-foreground">Creates a rich technical spec document</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => {
                  const slides = DrawConverters.buildSlidesDeckPayload(activePage, currentTab.title);
                  openImportedDeck(`${currentTab.title} Deck`, slides, null, 'swiss-light');
                  closeBackstage();
                  navigate('/canvas/slides');
                }}
              >
                <Presentation className="h-5 w-5 text-[#d24726]" />
                <div className="text-left">
                  <div className="font-semibold">Send to Master Slides</div>
                  <div className="text-[11px] text-muted-foreground">Creates a presentation slide deck</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => DrawConverters.printDiagram(activePage, currentTab.title)}
              >
                <Printer className="h-5 w-5 text-muted-foreground" />
                <div className="text-left">
                  <div className="font-semibold">Print / Save as PDF</div>
                  <div className="text-[11px] text-muted-foreground">Vector-crisp print sheet</div>
                </div>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
