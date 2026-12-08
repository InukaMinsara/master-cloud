import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronUp,
  ChevronDown,
  Scissors,
  Copy,
  Clipboard,
  Trash2,
  Square,
  Diamond,
  Circle,
  Database,
  Cloud,
  Hexagon,
  StickyNote,
  Type,
  BoxSelect,
  ArrowUpRight,
  Pencil,
  Sparkles,
  Grid3X3,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpToLine,
  ArrowDownToLine,
  Group,
  Ungroup,
  FilePlus2,
  Layers,
  PanelLeft,
  PanelRight,
  Map as MapIcon,
  Maximize2,
  MonitorPlay,
  FileText,
  Presentation,
  Image as ImageIcon,
} from 'lucide-react';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import { DrawConverters } from '../drawConverters';
import { DRAW_THEMES } from '../drawTemplates';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { useMasterSlidesStore } from '@/features/slides/stores/useMasterSlidesStore';
import { ConnectorMarker, ConnectorRouting, DrawBackgroundStyle, DrawRibbonTab } from '../types';
import { toast } from 'sonner';

const RIBBON_TABS: Array<{ id: DrawRibbonTab; label: string }> = [
  { id: 'file', label: 'File' },
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'diagram', label: 'Diagram' },
  { id: 'page', label: 'Page' },
  { id: 'view', label: 'View' },
];

export const MasterDrawRibbon: React.FC = () => {
  const navigate = useNavigate();
  const imgInputRef = useRef<HTMLInputElement>(null);

  const {
    activeRibbonTab,
    setActiveRibbonTab,
    isRibbonCollapsed,
    toggleRibbonCollapsed,
    tabs,
    activeTabId,
    selectedIds,
    activeTool,
    setActiveTool,
    copySelected,
    cutSelected,
    pasteClipboard,
    deleteSelected,
    createShapeAt,
    addElement,
    panX,
    panY,
    zoom,
    defaultStyle,
    defaultRouting,
    defaultEndMarker,
    setDefaultStyle,
    setDefaultRouting,
    setDefaultEndMarker,
    updateSelectedStyle,
    updateSelectedConnector,
    updatePageSettings,
    applyTheme,
    alignSelected,
    distributeSelected,
    bringToFront,
    sendToBack,
    groupSelected,
    ungroupSelected,
    addPage,
    duplicatePage,
    showShapesSidebar,
    toggleShapesSidebar,
    inspectorTab,
    setInspectorTab,
    showMinimap,
    toggleMinimap,
    zoomToFit,
    setIsQuickFlowModalOpen,
    setIsPresentationOpen,
  } = useMasterDrawStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);
  const openImportedDeck = useMasterSlidesStore((s) => s.openImportedDeck);

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];
  if (!currentTab || !activePage) return null;

  const dropCentered = (type: Parameters<typeof createShapeAt>[0]) => {
    const wx = Math.round((460 - panX) / zoom);
    const wy = Math.round((260 - panY) / zoom);
    createShapeAt(type, wx, wy);
    setActiveTool('select');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const wx = Math.round((460 - panX) / zoom);
        const wy = Math.round((260 - panY) / zoom);
        addElement({
          type: 'image',
          name: file.name,
          x: wx - 140,
          y: wy - 95,
          width: 280,
          height: 190,
          rotation: 0,
          text: '',
          imageSrc: reader.result,
          style: { ...defaultStyle, shadow: true },
        });
        toast.success(`Inserted image "${file.name}"`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSendToDocs = () => {
    const html = DrawConverters.buildDocsEmbedHtml(activePage, currentTab.title);
    openNewDoc(`${currentTab.title} Diagram`, html);
    toast.success('Diagram inserted into Master Docs');
    navigate('/canvas/docs');
  };

  const handleSendToSlides = () => {
    const slides = DrawConverters.buildSlidesDeckPayload(activePage, currentTab.title);
    openImportedDeck(`${currentTab.title} Deck`, slides, null, 'swiss-light');
    toast.success('Diagram inserted into Master Slides');
    navigate('/canvas/slides');
  };

  return (
    <div className="border-b border-border/70 bg-card/95 backdrop-blur-md select-none">
      {/* Tab Strip */}
      <div className="flex items-center justify-between px-3 h-8 border-b border-border/40 bg-secondary/20">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {RIBBON_TABS.map((tab) => {
            const isFile = tab.id === 'file';
            const isActive = activeRibbonTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRibbonTab(tab.id)}
                className={`px-3 py-1 rounded-t-md text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                  isFile
                    ? 'bg-[#db2777] text-white font-semibold hover:bg-[#be185d] mr-1 rounded-md'
                    : isActive
                    ? 'bg-card text-[#db2777] font-semibold border-t-2 border-t-[#db2777] shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleRibbonCollapsed}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
          title={isRibbonCollapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
        >
          {isRibbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Ribbon Content */}
      {!isRibbonCollapsed && (
        <div className="px-3 py-1.5 flex items-center gap-3 overflow-x-auto no-scrollbar min-h-[60px] text-xs">
          {activeRibbonTab === 'home' && (
            <>
              {/* Clipboard Group */}
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button type="button" onClick={pasteClipboard} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer" title="Paste (Ctrl+V)">
                  <Clipboard className="h-4 w-4 text-[#ec4899]" />
                  <span className="text-[10px]">Paste</span>
                </button>
                <div className="flex flex-col gap-0.5">
                  <button type="button" onClick={cutSelected} className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-secondary text-[11px] cursor-pointer">
                    <Scissors className="h-3 w-3" /> Cut
                  </button>
                  <button type="button" onClick={copySelected} className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-secondary text-[11px] cursor-pointer">
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <button type="button" onClick={deleteSelected} disabled={selectedIds.length === 0} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-rose-500/10 text-rose-500 disabled:opacity-35 cursor-pointer" title="Delete Selected (Del)">
                  <Trash2 className="h-4 w-4" />
                  <span className="text-[10px]">Delete</span>
                </button>
              </div>

              {/* Quick Shapes & Connector */}
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button type="button" onClick={() => dropCentered('rounded-rect')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Square className="h-4 w-4 text-[#ec4899]" />
                  <span className="text-[10px]">Box</span>
                </button>
                <button type="button" onClick={() => dropCentered('diamond')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Diamond className="h-4 w-4 text-amber-500" />
                  <span className="text-[10px]">Decision</span>
                </button>
                <button type="button" onClick={() => dropCentered('cylinder')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Database className="h-4 w-4 text-emerald-500" />
                  <span className="text-[10px]">Database</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('connector')}
                  className={`flex flex-col items-center px-2 py-1 rounded-lg cursor-pointer ${
                    activeTool === 'connector' ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'
                  }`}
                >
                  <ArrowUpRight className="h-4 w-4" />
                  <span className="text-[10px]">Connect</span>
                </button>
                <button type="button" onClick={() => dropCentered('sticky')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <StickyNote className="h-4 w-4 text-yellow-500" />
                  <span className="text-[10px]">Sticky</span>
                </button>
              </div>

              {/* Fill, Stroke & Typography */}
              <div className="flex items-center gap-2 pr-3 border-r border-border/60 shrink-0">
                <label className="flex flex-col items-center gap-0.5 cursor-pointer" title="Fill Color">
                  <input
                    type="color"
                    value={defaultStyle.fill.startsWith('#') ? defaultStyle.fill : '#fdf2f8'}
                    onChange={(e) => {
                      setDefaultStyle({ fill: e.target.value });
                      updateSelectedStyle({ fill: e.target.value });
                    }}
                    className="h-6 w-8 rounded border border-border cursor-pointer bg-transparent"
                  />
                  <span className="text-[9px] text-muted-foreground">Fill</span>
                </label>
                <label className="flex flex-col items-center gap-0.5 cursor-pointer" title="Stroke Color">
                  <input
                    type="color"
                    value={defaultStyle.stroke.startsWith('#') ? defaultStyle.stroke : '#db2777'}
                    onChange={(e) => {
                      setDefaultStyle({ stroke: e.target.value });
                      updateSelectedStyle({ stroke: e.target.value });
                    }}
                    className="h-6 w-8 rounded border border-border cursor-pointer bg-transparent"
                  />
                  <span className="text-[9px] text-muted-foreground">Stroke</span>
                </label>
                <select
                  value={defaultStyle.fontSize}
                  onChange={(e) => {
                    const sz = Number(e.target.value);
                    setDefaultStyle({ fontSize: sz });
                    updateSelectedStyle({ fontSize: sz });
                  }}
                  className="h-7 rounded-md border border-border bg-background px-1.5 text-xs"
                  title="Font Size"
                >
                  {[10, 11, 12, 13, 14, 16, 18, 22, 28].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}px
                    </option>
                  ))}
                </select>
              </div>

              {/* Style Mode & Quick Align */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    updatePageSettings({
                      renderStyle: activePage.renderStyle === 'crisp' ? 'sketch' : 'crisp',
                    })
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    activePage.renderStyle === 'sketch'
                      ? 'bg-pink-500/15 border-pink-500/40 text-[#db2777]'
                      : 'border-border hover:bg-secondary'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{activePage.renderStyle === 'sketch' ? 'Sketch Mode On' : 'Excalidraw Sketch'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsQuickFlowModalOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#db2777]/10 hover:bg-[#db2777]/20 text-[#db2777] border border-[#db2777]/25 font-semibold cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Text → Flowchart</span>
                </button>
              </div>
            </>
          )}

          {activeRibbonTab === 'insert' && (
            <>
              <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                {[
                  { t: 'rect' as const, label: 'Rect', icon: <Square className="h-4 w-4" /> },
                  { t: 'rounded-rect' as const, label: 'Card', icon: <Square className="h-4 w-4 rounded-sm" /> },
                  { t: 'diamond' as const, label: 'Diamond', icon: <Diamond className="h-4 w-4 text-amber-500" /> },
                  { t: 'ellipse' as const, label: 'Oval', icon: <Circle className="h-4 w-4 text-emerald-500" /> },
                  { t: 'hexagon' as const, label: 'Gateway', icon: <Hexagon className="h-4 w-4 text-purple-500" /> },
                  { t: 'cylinder' as const, label: 'Database', icon: <Database className="h-4 w-4 text-blue-500" /> },
                  { t: 'cloud' as const, label: 'Cloud', icon: <Cloud className="h-4 w-4 text-[#ec4899]" /> },
                ].map((item) => (
                  <button
                    key={item.t}
                    type="button"
                    onClick={() => dropCentered(item.t)}
                    className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer"
                  >
                    {item.icon}
                    <span className="text-[10px]">{item.label}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button type="button" onClick={() => dropCentered('frame')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <BoxSelect className="h-4 w-4" />
                  <span className="text-[10px]">VPC Frame</span>
                </button>
                <button type="button" onClick={() => dropCentered('sticky')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <StickyNote className="h-4 w-4 text-yellow-500" />
                  <span className="text-[10px]">Sticky Note</span>
                </button>
                <button type="button" onClick={() => dropCentered('text')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Type className="h-4 w-4" />
                  <span className="text-[10px]">Text Label</span>
                </button>
                <button type="button" onClick={() => imgInputRef.current?.click()} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <ImageIcon className="h-4 w-4 text-sky-500" />
                  <span className="text-[10px]">Image</span>
                </button>
                <button type="button" onClick={() => setActiveTool('freehand')} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Pencil className="h-4 w-4 text-[#ec4899]" />
                  <span className="text-[10px]">Ink Pen</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickFlowModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#db2777] text-white font-semibold shadow-xs hover:bg-[#be185d] cursor-pointer shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                <span>Generate Flowchart from Text</span>
              </button>
            </>
          )}

          {activeRibbonTab === 'diagram' && (
            <>
              {/* Connector Routing */}
              <div className="flex items-center gap-1.5 pr-3 border-r border-border/60 shrink-0">
                <span className="text-[10px] font-semibold text-muted-foreground">Routing:</span>
                {(['orthogonal', 'curved', 'straight'] as ConnectorRouting[]).map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => {
                      setDefaultRouting(rt);
                      updateSelectedConnector({ routing: rt });
                    }}
                    className={`px-2 py-1 rounded-lg border capitalize cursor-pointer ${
                      defaultRouting === rt ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {rt === 'orthogonal' ? 'Elbow' : rt}
                  </button>
                ))}
                <select
                  value={defaultEndMarker}
                  onChange={(e) => {
                    const m = e.target.value as ConnectorMarker;
                    setDefaultEndMarker(m);
                    updateSelectedConnector({ endMarker: m });
                  }}
                  className="h-7 rounded border border-border bg-background px-1.5 text-xs"
                  title="Arrowhead Style"
                >
                  <option value="arrow">Filled Arrow</option>
                  <option value="open-arrow">Open Arrow</option>
                  <option value="diamond">Diamond</option>
                  <option value="dot">Circle Dot</option>
                  <option value="none">No Head</option>
                </select>
              </div>

              {/* Alignment & Grouping */}
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button type="button" onClick={() => alignSelected('left')} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Align Left">
                  <AlignLeft className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => alignSelected('center')} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Align Center">
                  <AlignCenter className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => alignSelected('right')} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Align Right">
                  <AlignRight className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => distributeSelected('horizontal')} className="px-2 py-1 rounded hover:bg-secondary text-[11px] cursor-pointer">
                  Dist H
                </button>
                <button type="button" onClick={groupSelected} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Group (Ctrl+G)">
                  <Group className="h-4 w-4" />
                </button>
                <button type="button" onClick={ungroupSelected} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Ungroup">
                  <Ungroup className="h-4 w-4" />
                </button>
                <button type="button" onClick={bringToFront} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Bring to Front">
                  <ArrowUpToLine className="h-4 w-4" />
                </button>
                <button type="button" onClick={sendToBack} className="p-1.5 rounded hover:bg-secondary cursor-pointer" title="Send to Back">
                  <ArrowDownToLine className="h-4 w-4" />
                </button>
              </div>

              {/* Theme Swatches */}
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                {DRAW_THEMES.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTheme(t.id, true)}
                    className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                      currentTab.activeThemeId === t.id ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {t.name.split(' ')[0]}
                  </button>
                ))}
              </div>

              {/* Suite Cross-Bridge */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={handleSendToDocs} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-500/20 cursor-pointer">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Send to Docs</span>
                </button>
                <button type="button" onClick={handleSendToSlides} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-orange-500/30 bg-orange-500/10 text-[#d24726] font-semibold hover:bg-orange-500/20 cursor-pointer">
                  <Presentation className="h-3.5 w-3.5" />
                  <span>Send to Slides</span>
                </button>
              </div>
            </>
          )}

          {activeRibbonTab === 'page' && (
            <>
              <div className="flex items-center gap-1.5 pr-3 border-r border-border/60 shrink-0">
                <Grid3X3 className="h-4 w-4 text-muted-foreground" />
                {(
                  [
                    { id: 'dots', label: 'Dotted' },
                    { id: 'grid', label: 'Grid' },
                    { id: 'blueprint', label: 'Blueprint' },
                    { id: 'lined', label: 'Ruled' },
                    { id: 'blank', label: 'Blank' },
                  ] as Array<{ id: DrawBackgroundStyle; label: string }>
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => updatePageSettings({ backgroundStyle: bg.id })}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                      activePage.backgroundStyle === bg.id
                        ? 'border-primary bg-primary/10 text-primary font-semibold'
                        : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 pr-3 border-r border-border/60 shrink-0">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activePage.snapToGrid}
                    onChange={(e) => updatePageSettings({ snapToGrid: e.target.checked })}
                    className="accent-pink-600"
                  />
                  <span>Snap to Grid</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activePage.snapToObjects}
                    onChange={(e) => updatePageSettings({ snapToObjects: e.target.checked })}
                    className="accent-pink-600"
                  />
                  <span>Alignment Guides</span>
                </label>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => addPage()} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer">
                  <FilePlus2 className="h-3.5 w-3.5 text-[#ec4899]" />
                  <span>Add Page</span>
                </button>
                <button type="button" onClick={() => duplicatePage()} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer">
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate Page</span>
                </button>
              </div>
            </>
          )}

          {activeRibbonTab === 'view' && (
            <>
              <div className="flex items-center gap-1.5 pr-3 border-r border-border/60 shrink-0">
                <button
                  type="button"
                  onClick={toggleShapesSidebar}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                    showShapesSidebar ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                  <span>Shapes Panel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab(inspectorTab === 'none' ? 'style' : 'none')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                    inspectorTab !== 'none' ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <PanelRight className="h-3.5 w-3.5" />
                  <span>Style Inspector</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('layers')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                    inspectorTab === 'layers' ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Layers</span>
                </button>
                <button
                  type="button"
                  onClick={toggleMinimap}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                    showMinimap ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>Minimap</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => zoomToFit(window.innerWidth - 480, window.innerHeight - 170)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Fit Diagram</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPresentationOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#db2777] text-white font-semibold hover:bg-[#be185d] cursor-pointer"
                >
                  <MonitorPlay className="h-3.5 w-3.5" />
                  <span>Present Diagram</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
