import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Search,
  Sparkles,
  Download,
  FileCode2,
  FileImage,
  Printer,
  FileText,
  Presentation,
  Keyboard,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import { DrawConverters } from '../drawConverters';
import { DRAW_TEMPLATES } from '../drawTemplates';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { useMasterSlidesStore } from '@/features/slides/stores/useMasterSlidesStore';
import { toast } from 'sonner';

const DEFAULT_SYNTAX = `Client[Web Browser] -->|HTTPS| GW{{API Gateway}}
GW -->|Auth Token| Auth[Zero-Trust Auth]
GW -->|Route| Core[Master Sync API]
Auth --> DB[(PostgreSQL)]
Core --> DB`;

export const MasterDrawModals: React.FC = () => {
  const navigate = useNavigate();
  const {
    tabs,
    activeTabId,
    isExportModalOpen,
    setIsExportModalOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isQuickFlowModalOpen,
    setIsQuickFlowModalOpen,
    isPresentationOpen,
    setIsPresentationOpen,
    insertFlowchartSyntax,
    openNewDocument,
    setActiveTool,
    switchPage,
    saveDocument,
    updatePageSettings,
  } = useMasterDrawStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);
  const openImportedDeck = useMasterSlidesStore((s) => s.openImportedDeck);

  const [cmdQuery, setCmdQuery] = useState('');
  const [flowSyntax, setFlowSyntax] = useState(DEFAULT_SYNTAX);
  const [exportBg, setExportBg] = useState(true);
  const [pngScale, setPngScale] = useState(2);
  const [presZoom, setPresZoom] = useState(1);

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];

  if (!currentTab || !activePage) return null;

  const paletteActions = [
    { label: 'Export High-Res PNG', group: 'Export', run: () => setIsExportModalOpen(true) },
    { label: 'Generate Flowchart from Text Syntax', group: 'Generate', run: () => setIsQuickFlowModalOpen(true) },
    {
      label: `Switch Engine Mode (${activePage.renderStyle === 'crisp' ? 'Sketch' : 'Crisp'})`,
      group: 'Style',
      run: () => updatePageSettings({ renderStyle: activePage.renderStyle === 'crisp' ? 'sketch' : 'crisp' }),
    },
    { label: 'Tool: Smart Anchor Connector (C)', group: 'Tool', run: () => setActiveTool('connector') },
    { label: 'Tool: Decision Diamond (D)', group: 'Tool', run: () => setActiveTool('diamond') },
    { label: 'Tool: Sketch Ink Pen (P)', group: 'Tool', run: () => setActiveTool('freehand') },
    { label: 'Tool: Sticky Note (N)', group: 'Tool', run: () => setActiveTool('sticky') },
    {
      label: 'Insert Diagram into Master Docs',
      group: 'Bridge',
      run: () => {
        const html = DrawConverters.buildDocsEmbedHtml(activePage, currentTab.title);
        openNewDoc(`${currentTab.title} Spec`, html);
        navigate('/canvas/docs');
      },
    },
    {
      label: 'Send Diagram to Master Slides',
      group: 'Bridge',
      run: () => {
        const slides = DrawConverters.buildSlidesDeckPayload(activePage, currentTab.title);
        openImportedDeck(`${currentTab.title} Deck`, slides, null, 'swiss-light');
        navigate('/canvas/slides');
      },
    },
    { label: 'Present Diagram Fullscreen', group: 'View', run: () => setIsPresentationOpen(true) },
    ...DRAW_TEMPLATES.map((tpl) => ({
      label: `Template: ${tpl.name}`,
      group: 'Template',
      run: () => openNewDocument(tpl.id),
    })),
  ].filter((a) => !cmdQuery.trim() || a.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  const presSvg = isPresentationOpen
    ? DrawConverters.exportSvgString(activePage, currentTab.title, { includeBackground: true, padding: 48 })
    : '';
  const activePageIdx = currentTab.pages.findIndex((p) => p.id === activePage.id);

  return (
    <>
      {/* 1. Quick Text-to-Flowchart Generator Modal */}
      {isQuickFlowModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-secondary/20">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Sparkles className="h-4 w-4 text-[#ec4899]" />
                <span>Quick Flowchart from Text Syntax</span>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickFlowModalOpen(false)}
                className="p-1 rounded hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-muted-foreground">
                Write edges using <code className="px-1 rounded bg-secondary">A[Box]</code>,{' '}
                <code className="px-1 rounded bg-secondary">B{'{Decision}'}</code>,{' '}
                <code className="px-1 rounded bg-secondary">C[(Database)]</code>,{' '}
                <code className="px-1 rounded bg-secondary">D((Circle))</code> connected by{' '}
                <code className="px-1 rounded bg-secondary">--&gt;|Label|</code>. Master Draw automatically builds and links native interactive shapes.
              </p>
              <textarea
                value={flowSyntax}
                onChange={(e) => setFlowSyntax(e.target.value)}
                rows={8}
                className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="outline" size="sm" onClick={() => setIsQuickFlowModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="bg-[#db2777] hover:bg-[#be185d] text-white gap-1.5"
                  onClick={() => {
                    const count = insertFlowchartSyntax(flowSyntax);
                    if (count > 0) {
                      toast.success(`Generated ${count} connected diagram items`);
                      setIsQuickFlowModalOpen(false);
                    } else {
                      toast.error('No valid nodes or arrows found');
                    }
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate Diagram</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Export & Bridge Dialog */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-secondary/20">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Download className="h-4 w-4 text-[#ec4899]" />
                <span>Export "{currentTab.title}"</span>
              </div>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="p-1 rounded hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">Include Paper Background</span>
                <input
                  type="checkbox"
                  checked={exportBg}
                  onChange={(e) => setExportBg(e.target.checked)}
                  className="accent-pink-600"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium">PNG Resolution Scale</span>
                <div className="flex gap-1">
                  {[1, 2, 3].map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setPngScale(sc)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                        pngScale === sc ? 'border-primary bg-primary/10 font-bold text-primary' : 'border-border'
                      }`}
                    >
                      {sc}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => {
                    const svg = DrawConverters.exportSvgString(activePage, currentTab.title, {
                      includeBackground: exportBg,
                    });
                    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${currentTab.title}.svg`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success('Exported .svg');
                  }}
                >
                  <FileCode2 className="h-4 w-4 text-[#ec4899]" /> Vector SVG
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={async () => {
                    const blob = await DrawConverters.exportPngBlob(activePage, currentTab.title, {
                      scale: pngScale,
                      includeBackground: exportBg,
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${currentTab.title}.png`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success(`Exported ${pngScale}x PNG`);
                  }}
                >
                  <FileImage className="h-4 w-4 text-sky-500" /> PNG ({pngScale}x)
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => {
                    const blob = DrawConverters.exportMdrawBlob(currentTab);
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${currentTab.title}.mdraw`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success('Downloaded .mdraw');
                  }}
                >
                  <Download className="h-4 w-4 text-violet-500" /> Source .mdraw
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => DrawConverters.printDiagram(activePage, currentTab.title)}
                >
                  <Printer className="h-4 w-4" /> Print / PDF
                </Button>
              </div>

              <div className="border-t border-border pt-3 grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                  onClick={() => {
                    const html = DrawConverters.buildDocsEmbedHtml(activePage, currentTab.title);
                    openNewDoc(`${currentTab.title} Spec`, html);
                    setIsExportModalOpen(false);
                    navigate('/canvas/docs');
                  }}
                >
                  <FileText className="h-3.5 w-3.5" /> Embed in Docs
                </Button>
                <Button
                  size="sm"
                  className="bg-[#d24726] hover:bg-[#b5371a] text-white gap-1.5"
                  onClick={() => {
                    const slides = DrawConverters.buildSlidesDeckPayload(activePage, currentTab.title);
                    openImportedDeck(`${currentTab.title} Deck`, slides, null, 'swiss-light');
                    setIsExportModalOpen(false);
                    navigate('/canvas/slides');
                  }}
                >
                  <Presentation className="h-3.5 w-3.5" /> Send to Slides
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Command Palette */}
      {isCommandPaletteOpen && (
        <div
          onClick={() => setIsCommandPaletteOpen(false)}
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type a diagram command, tool, or template..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-secondary">Esc</kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {paletteActions.map((act, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setIsCommandPaletteOpen(false);
                    setCmdQuery('');
                    act.run();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-secondary text-xs text-left cursor-pointer"
                >
                  <span className="font-medium">{act.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                    {act.group}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Keyboard Shortcuts Modal */}
      {isShortcutsOpen && (
        <div
          onClick={() => setIsShortcutsOpen(false)}
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Keyboard className="h-4 w-4 text-[#ec4899]" />
                <span>Master Draw Shortcuts</span>
              </div>
              <button type="button" onClick={() => setIsShortcutsOpen(false)} className="p-1 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {[
                ['V', 'Select / Move'],
                ['H / Space', 'Pan Canvas'],
                ['R / U', 'Rect / Rounded'],
                ['D / O', 'Diamond / Oval'],
                ['B / L', 'Database / Cloud'],
                ['C', 'Smart Connector'],
                ['P / E', 'Ink Pen / Eraser'],
                ['N / T / F', 'Sticky / Text / Frame'],
                ['Ctrl+Z / Y', 'Undo / Redo'],
                ['Ctrl+C / V', 'Copy / Paste'],
                ['Ctrl+D', 'Duplicate Selected'],
                ['Ctrl+G', 'Group Selected'],
                ['Ctrl+S', 'Save Diagram'],
                ['Ctrl+Wheel', 'Zoom to Cursor'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-secondary font-mono text-[10px]">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Fullscreen Presentation View */}
      {isPresentationOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/95 text-white flex flex-col">
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="font-bold text-sm">{currentTab.title}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white/10">{activePage.name}</span>
            </div>
            <div className="flex items-center gap-2">
              {currentTab.pages.length > 1 && (
                <div className="flex items-center gap-1 mr-2">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-white hover:bg-white/10"
                    disabled={activePageIdx <= 0}
                    onClick={() => switchPage(currentTab.pages[activePageIdx - 1].id)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs font-mono">
                    {activePageIdx + 1}/{currentTab.pages.length}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-white hover:bg-white/10"
                    disabled={activePageIdx >= currentTab.pages.length - 1}
                    onClick={() => switchPage(currentTab.pages[activePageIdx + 1].id)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" onClick={() => setPresZoom((z) => Math.max(0.4, z - 0.15))}>
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" onClick={() => setPresZoom((z) => Math.min(2.2, z + 0.15))}>
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  saveDocument();
                  setIsPresentationOpen(false);
                }}
              >
                Exit (Esc)
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-auto flex items-center justify-center p-8">
            <div
              style={{ transform: `scale(${presZoom})`, transformOrigin: 'center' }}
              className="rounded-2xl shadow-2xl overflow-hidden bg-white max-w-full transition-transform"
              dangerouslySetInnerHTML={{ __html: presSvg }}
            />
          </div>
        </div>
      )}
    </>
  );
};
