import React, { useState } from 'react';
import {
  Plus,
  Copy,
  Trash2,
  LayoutTemplate,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Type,
  Square,
  Circle,
  Triangle,
  ArrowRight,
  Star,
  MessageSquare,
  Image as ImageIcon,
  BarChart3,
  Table as TableIcon,
  Code2,
  Layers,
  BringToFront,
  SendToBack,
  Play,
  MonitorPlay,
  Sparkles,
  Wand2,
  Palette,
  EyeOff,
  Ruler,
  Grid,
  Magnet,
  StickyNote,
  Search,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Maximize2,
  PaintBucket,
  List,
  Minus,
} from 'lucide-react';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import {
  SLIDE_THEMES,
  SLIDE_LAYOUT_CATALOG,
  getSlideThemeById,
} from '../slidesThemes';
import {
  SlidesRibbonTab,
  SlideTransitionType,
  ElementAnimationType,
  SlideShapeKind,
} from '../types';
import { toast } from 'sonner';

const COLOR_SWATCHES = [
  '#0f172a',
  '#334155',
  '#ffffff',
  '#d24726',
  '#ea580c',
  '#2563eb',
  '#4f46e5',
  '#7c3aed',
  '#059669',
  '#eab308',
  '#ec4899',
  '#06b6d4',
];

const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col justify-between h-[84px] px-2.5 border-r border-border/50 last:border-r-0 shrink-0">
    <div className="flex items-center gap-1 flex-1 min-h-0">{children}</div>
    <div className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground/80 text-center pb-0.5 select-none">
      {label}
    </div>
  </div>
);

const RibbonIconBtn: React.FC<{
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, active, disabled, danger, children }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    title={title}
    className={`h-7 px-1.5 rounded flex items-center justify-center gap-1 text-xs transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#d24726]/15 text-[#d24726] dark:text-orange-400 font-bold ring-1 ring-[#d24726]/40'
        : danger
        ? 'text-rose-500 hover:bg-rose-500/10'
        : 'text-foreground/85 hover:bg-secondary'
    }`}
  >
    {children}
  </button>
);

const RibbonLargeBtn: React.FC<{
  onClick: () => void;
  title: string;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, label, active, children }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`flex flex-col items-center justify-center px-2 py-1 rounded-md h-[62px] min-w-[46px] text-[10.5px] leading-tight gap-1 transition-all cursor-pointer shrink-0 ${
      active
        ? 'bg-[#d24726]/15 text-[#d24726] dark:text-orange-400 font-bold ring-1 ring-[#d24726]/40'
        : 'text-foreground/90 hover:bg-secondary'
    }`}
  >
    {children}
    <span className="whitespace-nowrap">{label}</span>
  </button>
);

export const MasterSlidesRibbon: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedElementId,
    activeRibbonTab,
    setActiveRibbonTab,
    isRibbonCollapsed,
    toggleRibbonCollapsed,
    viewMode,
    setViewMode,
    inspectorTab,
    setInspectorTab,
    showRuler,
    toggleRuler,
    showGrid,
    toggleGrid,
    showSnapGuides,
    toggleSnapGuides,
    showNotesPane,
    toggleNotesPane,
    addSlide,
    duplicateSlide,
    deleteSlide,
    applyLayoutToSlide,
    toggleHideSlide,
    applyThemeToAll,
    setAspectRatio,
    setSlideTransition,
    setSlideBackground,
    addElement,
    updateElement,
    updateElementStyle,
    deleteElement,
    duplicateElement,
    bringElementForward,
    sendElementBackward,
    alignElementCenter,
    startSlideshow,
    setIsInsertImageOpen,
    setIsInsertChartOpen,
    setIsInsertTableOpen,
    setIsFindReplaceOpen,
  } = useMasterSlidesStore();

  const [newSlideMenuOpen, setNewSlideMenuOpen] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [colorPickerTarget, setColorPickerTarget] = useState<'text' | 'fill' | 'border' | null>(null);

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSlide = currentTab?.slides.find((s) => s.id === currentTab.activeSlideId);
  const selectedElement = currentSlide?.elements.find((e) => e.id === selectedElementId) || null;
  const activeTheme = getSlideThemeById(currentTab?.themeId);

  const handleInsertTextBox = () => {
    addElement({
      type: 'text',
      x: 180,
      y: 180,
      width: 440,
      height: 110,
      text: 'Double-click to edit text',
      style: {
        fontFamily: activeTheme.fontBody,
        fontSize: 22,
        color: activeTheme.titleColor,
        textAlign: 'left',
        padding: 12,
        lineHeight: 1.4,
      },
    });
  };

  const handleInsertShape = (shapeKind: SlideShapeKind, label?: string) => {
    const isLine = shapeKind === 'line';
    addElement({
      type: 'shape',
      shapeKind,
      x: 340,
      y: isLine ? 265 : 190,
      width: isLine ? 280 : shapeKind === 'pill' ? 220 : 180,
      height: isLine ? 6 : shapeKind === 'pill' ? 46 : 130,
      text: isLine ? '' : label || '',
      style: {
        backgroundColor: activeTheme.accentColor,
        color: '#ffffff',
        borderRadius: shapeKind === 'rounded-rect' ? 14 : shapeKind === 'pill' ? 999 : 0,
        fontSize: 16,
        fontWeight: 'semibold',
        textAlign: 'center',
        verticalAlign: 'middle',
        padding: 10,
      },
    });
  };

  const handleInsertCode = () => {
    addElement({
      type: 'code',
      codeLanguage: 'typescript',
      x: 180,
      y: 150,
      width: 560,
      height: 220,
      text: `// Master Cloud Architecture\nexport async function syncDeck(deckId: string) {\n  return await cloud.commit(deckId, { instant: true });\n}`,
      style: {
        backgroundColor: '#0f172a',
        color: '#e2e8f0',
        borderColor: '#334155',
        borderWidth: 1,
        borderRadius: 12,
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 13.5,
        padding: 16,
        lineHeight: 1.55,
      },
    });
  };

  const RIBBON_TABS: Array<{ id: SlidesRibbonTab; label: string; contextual?: boolean }> = [
    { id: 'menu', label: 'Menu' },
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'design', label: 'Design' },
    { id: 'transitions', label: 'Transitions' },
    { id: 'animations', label: 'Animations' },
    { id: 'slideshow', label: 'Slide Show' },
    { id: 'review', label: 'Review' },
    { id: 'view', label: 'View' },
    ...(selectedElement ? [{ id: 'shape-format' as const, label: 'Shape Format', contextual: true }] : []),
  ];

  const transitionList: Array<{ id: SlideTransitionType; label: string }> = [
    { id: 'none', label: 'None' },
    { id: 'fade', label: 'Fade' },
    { id: 'push-left', label: 'Push' },
    { id: 'slide-up', label: 'Slide Up' },
    { id: 'zoom-in', label: 'Zoom' },
    { id: 'flip', label: 'Flip' },
  ];

  const animationList: Array<{ id: ElementAnimationType; label: string }> = [
    { id: 'none', label: 'None' },
    { id: 'appear', label: 'Appear' },
    { id: 'fade-in', label: 'Fade In' },
    { id: 'fly-left', label: 'Fly Left' },
    { id: 'fly-up', label: 'Fly Up' },
    { id: 'zoom-pop', label: 'Zoom Pop' },
    { id: 'bounce', label: 'Bounce' },
  ];

  return (
    <div className="relative bg-card border-b border-border/80 select-none">
      {/* Ribbon Tab Strip */}
      <div className="flex items-center justify-between px-3 h-8 border-b border-border/50 bg-secondary/20">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {RIBBON_TABS.map((tab) => {
            const isActive = activeRibbonTab === tab.id;
            const isMenu = tab.id === 'menu';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRibbonTab(tab.id)}
                className={`px-3 h-7 text-[11.5px] rounded-t-md transition-all cursor-pointer shrink-0 ${
                  isMenu
                    ? 'bg-[#d24726] text-white font-bold hover:bg-[#b83a1c] mr-1 rounded-md h-6 my-0.5'
                    : tab.contextual
                    ? isActive
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold border-b-2 border-amber-500'
                      : 'text-amber-600 dark:text-amber-400 font-semibold hover:bg-amber-500/10'
                    : isActive
                    ? 'bg-card text-[#d24726] dark:text-orange-400 font-bold border-t border-x border-border/80 translate-y-[1px]'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60 font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setInspectorTab(inspectorTab === 'format' ? 'none' : 'format')}
            className={`hidden sm:flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
              inspectorTab === 'format'
                ? 'bg-[#d24726]/15 text-[#d24726] dark:text-orange-400 font-semibold'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
            }`}
            title="Toggle Format Shape / Text Inspector"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>Properties</span>
          </button>
          <button
            type="button"
            onClick={toggleRibbonCollapsed}
            className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground cursor-pointer"
            title={isRibbonCollapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          >
            {isRibbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Ribbon Content Toolbar */}
      {!isRibbonCollapsed && (
        <div className="h-[88px] px-2 flex items-center overflow-x-auto no-scrollbar bg-card">
          {/* ── 1. HOME TAB ── */}
          {activeRibbonTab === 'home' && (
            <>
              <RibbonGroup label="Slides">
                <div className="relative">
                  <RibbonLargeBtn
                    onClick={() => addSlide('title-content', true)}
                    title="Add New Slide (Click icon) or pick Layout"
                    label="New Slide"
                  >
                    <div className="h-7 w-7 rounded-md bg-[#d24726]/10 border border-[#d24726]/30 flex items-center justify-center text-[#d24726]">
                      <Plus className="h-4 w-4" />
                    </div>
                  </RibbonLargeBtn>
                </div>

                <div className="relative">
                  <RibbonLargeBtn
                    onClick={() => {
                      setNewSlideMenuOpen((v) => !v);
                      setLayoutMenuOpen(false);
                    }}
                    title="Choose Slide Layout Template"
                    label="Layouts ▾"
                    active={newSlideMenuOpen}
                  >
                    <LayoutTemplate className="h-5 w-5 text-[#d24726]" />
                  </RibbonLargeBtn>
                  {newSlideMenuOpen && (
                    <div
                      onMouseLeave={() => setNewSlideMenuOpen(false)}
                      className="fixed z-50 mt-1 w-72 rounded-xl border border-border bg-card text-foreground shadow-2xl p-2 grid grid-cols-2 gap-1.5"
                    >
                      <div className="col-span-2 text-[10px] font-bold uppercase text-muted-foreground px-1">
                        Insert New Slide Layout
                      </div>
                      {SLIDE_LAYOUT_CATALOG.map((lay) => (
                        <button
                          key={lay.id}
                          type="button"
                          onClick={() => {
                            addSlide(lay.id, true);
                            setNewSlideMenuOpen(false);
                          }}
                          className="p-2 rounded-lg border border-border/60 hover:border-[#d24726] hover:bg-orange-500/5 text-left transition-all cursor-pointer"
                        >
                          <div className="text-[11px] font-semibold">{lay.label}</div>
                          <div className="text-[9.5px] text-muted-foreground line-clamp-1">{lay.description}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-0.5">
                  <div className="relative">
                    <RibbonIconBtn
                      onClick={() => {
                        setLayoutMenuOpen((v) => !v);
                        setNewSlideMenuOpen(false);
                      }}
                      title="Change Current Slide Layout"
                      active={layoutMenuOpen}
                    >
                      <LayoutTemplate className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-[11px]">Switch Layout</span>
                    </RibbonIconBtn>
                    {layoutMenuOpen && (
                      <div
                        onMouseLeave={() => setLayoutMenuOpen(false)}
                        className="fixed z-50 mt-1 w-64 rounded-xl border border-border bg-card text-foreground shadow-2xl p-2 grid grid-cols-1 gap-1"
                      >
                        <div className="text-[10px] font-bold uppercase text-muted-foreground px-1">
                          Convert Current Slide To
                        </div>
                        {SLIDE_LAYOUT_CATALOG.map((lay) => (
                          <button
                            key={lay.id}
                            type="button"
                            onClick={() => {
                              applyLayoutToSlide(lay.id);
                              setLayoutMenuOpen(false);
                              toast.success(`Applied "${lay.label}" layout`);
                            }}
                            className="px-2 py-1.5 rounded-lg hover:bg-secondary text-left text-[11px] font-medium flex justify-between cursor-pointer"
                          >
                            <span>{lay.label}</span>
                            {currentSlide?.layout === lay.id && <span className="text-[#d24726] font-bold">✓</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn onClick={() => duplicateSlide()} title="Duplicate Slide (Ctrl+D)">
                      <Copy className="h-3.5 w-3.5 text-blue-600" />
                      <span className="text-[11px]">Duplicate</span>
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      danger
                      disabled={!currentTab || currentTab.slides.length <= 1}
                      onClick={() => deleteSlide()}
                      title="Delete Slide"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Font">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <select
                      disabled={!selectedElement}
                      value={selectedElement?.style.fontFamily || 'Inter, system-ui, sans-serif'}
                      onChange={(e) =>
                        selectedElement && updateElementStyle(selectedElement.id, { fontFamily: e.target.value })
                      }
                      className="h-6 text-[11px] rounded border border-border/80 bg-background px-1.5 w-28 outline-none disabled:opacity-45"
                    >
                      <option value="Inter, system-ui, sans-serif">Inter</option>
                      <option value="Poppins, Inter, sans-serif">Poppins</option>
                      <option value="Montserrat, Inter, sans-serif">Montserrat</option>
                      <option value="Georgia, Cambria, serif">Georgia Serif</option>
                      <option value="JetBrains Mono, monospace">JetBrains Mono</option>
                    </select>
                    <select
                      disabled={!selectedElement}
                      value={selectedElement?.style.fontSize || 18}
                      onChange={(e) =>
                        selectedElement &&
                        updateElementStyle(selectedElement.id, { fontSize: parseInt(e.target.value, 10) })
                      }
                      className="h-6 text-[11px] rounded border border-border/80 bg-background px-1 w-14 outline-none disabled:opacity-45"
                    >
                      {[12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 44, 48, 56, 64, 72].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-0.5 relative">
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.fontWeight === 'bold' || selectedElement?.style.fontWeight === 'extrabold'}
                      onClick={() =>
                        selectedElement &&
                        updateElementStyle(selectedElement.id, {
                          fontWeight:
                            selectedElement.style.fontWeight === 'bold' || selectedElement.style.fontWeight === 'extrabold'
                              ? 'normal'
                              : 'bold',
                        })
                      }
                      title="Bold"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.fontStyle === 'italic'}
                      onClick={() =>
                        selectedElement &&
                        updateElementStyle(selectedElement.id, {
                          fontStyle: selectedElement.style.fontStyle === 'italic' ? 'normal' : 'italic',
                        })
                      }
                      title="Italic"
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.textDecoration === 'underline'}
                      onClick={() =>
                        selectedElement &&
                        updateElementStyle(selectedElement.id, {
                          textDecoration: selectedElement.style.textDecoration === 'underline' ? 'none' : 'underline',
                        })
                      }
                      title="Underline"
                    >
                      <Underline className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.textDecoration === 'line-through'}
                      onClick={() =>
                        selectedElement &&
                        updateElementStyle(selectedElement.id, {
                          textDecoration:
                            selectedElement.style.textDecoration === 'line-through' ? 'none' : 'line-through',
                        })
                      }
                      title="Strikethrough"
                    >
                      <Strikethrough className="h-3.5 w-3.5" />
                    </RibbonIconBtn>

                    {/* Text Color Picker */}
                    <div className="relative">
                      <RibbonIconBtn
                        disabled={!selectedElement}
                        onClick={() => setColorPickerTarget(colorPickerTarget === 'text' ? null : 'text')}
                        title="Font Color"
                      >
                        <div className="flex flex-col items-center">
                          <span className="font-bold text-[11px] leading-none">A</span>
                          <span
                            className="h-1 w-3.5 rounded-xs mt-0.5"
                            style={{ backgroundColor: selectedElement?.style.color || '#0f172a' }}
                          />
                        </div>
                      </RibbonIconBtn>
                      {colorPickerTarget === 'text' && selectedElement && (
                        <div
                          onMouseLeave={() => setColorPickerTarget(null)}
                          className="fixed z-50 mt-1 p-2 rounded-xl border border-border bg-card shadow-2xl grid grid-cols-6 gap-1.5"
                        >
                          {COLOR_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => {
                                updateElementStyle(selectedElement.id, { color: hex });
                                setColorPickerTarget(null);
                              }}
                              className="h-5 w-5 rounded border border-border cursor-pointer hover:scale-110 transition-transform"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Paragraph">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.textAlign === 'left'}
                      onClick={() => selectedElement && updateElementStyle(selectedElement.id, { textAlign: 'left' })}
                      title="Align Left"
                    >
                      <AlignLeft className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.textAlign === 'center'}
                      onClick={() => selectedElement && updateElementStyle(selectedElement.id, { textAlign: 'center' })}
                      title="Align Center"
                    >
                      <AlignCenter className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.textAlign === 'right'}
                      onClick={() => selectedElement && updateElementStyle(selectedElement.id, { textAlign: 'right' })}
                      title="Align Right"
                    >
                      <AlignRight className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      active={selectedElement?.style.textAlign === 'justify'}
                      onClick={() => selectedElement && updateElementStyle(selectedElement.id, { textAlign: 'justify' })}
                      title="Justify"
                    >
                      <AlignJustify className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      onClick={() => {
                        if (!selectedElement) return;
                        const lines = (selectedElement.text || '').split('\n');
                        const hasBullets = lines.every((l) => l.trim().startsWith('•'));
                        const next = lines
                          .map((l) => (hasBullets ? l.replace(/^•\s*/, '') : l.trim() ? `• ${l.trim()}` : l))
                          .join('\n');
                        updateElement(selectedElement.id, { text: next });
                      }}
                      title="Toggle Bullets"
                    >
                      <List className="h-3.5 w-3.5" />
                      <span className="text-[10.5px]">Bullets</span>
                    </RibbonIconBtn>
                    {(['top', 'middle', 'bottom'] as const).map((va) => (
                      <RibbonIconBtn
                        key={va}
                        disabled={!selectedElement}
                        active={selectedElement?.style.verticalAlign === va}
                        onClick={() => selectedElement && updateElementStyle(selectedElement.id, { verticalAlign: va })}
                        title={`Vertical Align ${va}`}
                      >
                        <span className="text-[9.5px] uppercase">{va[0]}</span>
                      </RibbonIconBtn>
                    ))}
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Drawing & Objects">
                <RibbonLargeBtn onClick={handleInsertTextBox} title="Insert Text Box" label="Text Box">
                  <Type className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn onClick={() => handleInsertShape('rectangle')} title="Rectangle">
                      <Square className="h-3.5 w-3.5 text-orange-600" />
                    </RibbonIconBtn>
                    <RibbonIconBtn onClick={() => handleInsertShape('circle')} title="Circle / Oval">
                      <Circle className="h-3.5 w-3.5 text-blue-600" />
                    </RibbonIconBtn>
                    <RibbonIconBtn onClick={() => handleInsertShape('arrow-right')} title="Right Arrow">
                      <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
                    </RibbonIconBtn>
                    <RibbonIconBtn onClick={() => handleInsertShape('pill', 'Key Highlight')} title="Pill Callout">
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 text-[9px] font-bold">
                        Pill
                      </span>
                    </RibbonIconBtn>
                  </div>
                  <div className="flex items-center gap-0.5 relative">
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      onClick={() => setColorPickerTarget(colorPickerTarget === 'fill' ? null : 'fill')}
                      title="Shape Fill Color"
                    >
                      <PaintBucket className="h-3.5 w-3.5 text-[#d24726]" />
                      <span className="text-[10.5px]">Fill</span>
                    </RibbonIconBtn>
                    {colorPickerTarget === 'fill' && selectedElement && (
                      <div
                        onMouseLeave={() => setColorPickerTarget(null)}
                        className="fixed z-50 mt-8 p-2 rounded-xl border border-border bg-card shadow-2xl grid grid-cols-6 gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            updateElementStyle(selectedElement.id, { backgroundColor: undefined });
                            setColorPickerTarget(null);
                          }}
                          className="col-span-6 text-[10px] py-1 rounded border border-border hover:bg-secondary cursor-pointer"
                        >
                          No Fill (Transparent)
                        </button>
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              updateElementStyle(selectedElement.id, { backgroundColor: hex });
                              setColorPickerTarget(null);
                            }}
                            className="h-5 w-5 rounded border border-border cursor-pointer hover:scale-110 transition-transform"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    )}
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      onClick={() => selectedElement && bringElementForward(selectedElement.id)}
                      title="Bring to Front"
                    >
                      <BringToFront className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement}
                      onClick={() => selectedElement && sendElementBackward(selectedElement.id)}
                      title="Send to Back"
                    >
                      <SendToBack className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                  </div>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Editing">
                <RibbonLargeBtn onClick={() => setIsFindReplaceOpen(true)} title="Find & Replace across Deck" label="Find">
                  <Search className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 2. INSERT TAB ── */}
          {activeRibbonTab === 'insert' && (
            <>
              <RibbonGroup label="Slides">
                <RibbonLargeBtn onClick={() => addSlide('title-content', true)} title="Insert New Slide" label="New Slide">
                  <Plus className="h-5 w-5 text-[#d24726]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => duplicateSlide()} title="Duplicate Current Slide" label="Duplicate">
                  <Copy className="h-5 w-5 text-blue-500" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Tables & Charts">
                <RibbonLargeBtn onClick={() => setIsInsertTableOpen(true)} title="Insert Editable Table" label="Table">
                  <TableIcon className="h-5 w-5 text-emerald-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => setIsInsertChartOpen(true)} title="Insert Vector KPI Chart" label="Chart">
                  <BarChart3 className="h-5 w-5 text-orange-500" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Images & Code">
                <RibbonLargeBtn onClick={() => setIsInsertImageOpen(true)} title="Insert Image or Illustration" label="Pictures">
                  <ImageIcon className="h-5 w-5 text-purple-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={handleInsertCode} title="Insert Syntax Code Card" label="Code Card">
                  <Code2 className="h-5 w-5 text-cyan-500" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Shapes">
                <RibbonIconBtn onClick={() => handleInsertShape('rectangle')} title="Rectangle">
                  <Square className="h-4 w-4 text-blue-600" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('rounded-rect', 'Card Block')} title="Rounded Card">
                  <div className="h-4 w-4 rounded-sm border-2 border-indigo-500" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('circle')} title="Circle">
                  <Circle className="h-4 w-4 text-rose-500" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('triangle')} title="Triangle">
                  <Triangle className="h-4 w-4 text-amber-500" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('arrow-right')} title="Arrow">
                  <ArrowRight className="h-4 w-4 text-emerald-500" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('star')} title="Star">
                  <Star className="h-4 w-4 text-yellow-500" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('callout', 'Insight Note')} title="Speech Callout">
                  <MessageSquare className="h-4 w-4 text-purple-500" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => handleInsertShape('line')} title="Divider Line">
                  <Minus className="h-4 w-4 text-slate-500" />
                </RibbonIconBtn>
              </RibbonGroup>

              <RibbonGroup label="Text">
                <RibbonLargeBtn onClick={handleInsertTextBox} title="Add Freeform Text Box" label="Text Box">
                  <Type className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 3. DESIGN TAB ── */}
          {activeRibbonTab === 'design' && (
            <>
              <RibbonGroup label="Presentation Themes">
                <div className="flex items-center gap-1.5">
                  {SLIDE_THEMES.map((th) => {
                    const isCurrent = currentTab?.themeId === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => {
                          applyThemeToAll(th.id);
                          toast.success(`Applied "${th.name}" theme`);
                        }}
                        title={th.name}
                        style={{ background: th.bgGradient || th.bgColor }}
                        className={`w-20 h-12 rounded-md border p-1.5 flex flex-col justify-between text-left transition-all cursor-pointer shrink-0 ${
                          isCurrent
                            ? 'ring-2 ring-[#d24726] border-[#d24726] shadow-sm scale-[1.03]'
                            : 'border-border/80 hover:border-foreground/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] font-bold truncate" style={{ color: th.titleColor }}>
                            Aa
                          </span>
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: th.accentColor }} />
                        </div>
                        <span className="text-[8.5px] font-medium truncate opacity-85" style={{ color: th.bodyColor }}>
                          {th.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </RibbonGroup>

              <RibbonGroup label="Slide Size">
                <div className="flex flex-col gap-1">
                  <RibbonIconBtn
                    active={currentTab?.aspectRatio === '16:9'}
                    onClick={() => setAspectRatio('16:9')}
                    title="Widescreen 16:9"
                  >
                    <span className="text-[11px] font-mono">16:9 Wide</span>
                  </RibbonIconBtn>
                  <RibbonIconBtn
                    active={currentTab?.aspectRatio === '4:3'}
                    onClick={() => setAspectRatio('4:3')}
                    title="Standard 4:3"
                  >
                    <span className="text-[11px] font-mono">4:3 Classic</span>
                  </RibbonIconBtn>
                </div>
              </RibbonGroup>

              <RibbonGroup label="Slide Background">
                <div className="flex items-center gap-1">
                  {['#ffffff', '#f8fafc', '#fff7ed', '#0f172a', '#18181b', '#042f2e'].map((bgHex) => (
                    <button
                      key={bgHex}
                      type="button"
                      onClick={() => setSlideBackground({ mode: 'solid', color: bgHex, gradient: undefined }, false)}
                      title={`Set background ${bgHex}`}
                      className="h-6 w-6 rounded border border-border cursor-pointer hover:scale-110 transition-transform"
                      style={{ backgroundColor: bgHex }}
                    />
                  ))}
                  <RibbonIconBtn
                    onClick={() => currentSlide && setSlideBackground(currentSlide.background, true)}
                    title="Apply current slide background to ALL slides"
                  >
                    <span className="text-[10.5px] font-semibold">Apply All</span>
                  </RibbonIconBtn>
                </div>
              </RibbonGroup>
            </>
          )}

          {/* ── 4. TRANSITIONS TAB ── */}
          {activeRibbonTab === 'transitions' && (
            <>
              <RibbonGroup label="Slide Transitions">
                <div className="flex items-center gap-1">
                  {transitionList.map((tr) => {
                    const active = currentSlide?.transition.type === tr.id;
                    return (
                      <RibbonLargeBtn
                        key={tr.id}
                        active={active}
                        onClick={() => setSlideTransition({ type: tr.id })}
                        title={`Set "${tr.label}" slide transition`}
                        label={tr.label}
                      >
                        <Wand2 className={`h-4 w-4 ${active ? 'text-[#d24726]' : 'text-blue-500'}`} />
                      </RibbonLargeBtn>
                    );
                  })}
                </div>
              </RibbonGroup>

              <RibbonGroup label="Timing & Apply">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1 text-[11px]">
                    <span className="text-muted-foreground">Duration:</span>
                    <select
                      value={currentSlide?.transition.durationSec ?? 0.4}
                      onChange={(e) => setSlideTransition({ durationSec: parseFloat(e.target.value) })}
                      className="h-6 rounded border border-border bg-background px-1.5 text-[11px]"
                    >
                      <option value="0.25">0.25s Fast</option>
                      <option value="0.4">0.4s Normal</option>
                      <option value="0.7">0.7s Smooth</option>
                      <option value="1.1">1.1s Slow</option>
                    </select>
                  </div>
                  <RibbonIconBtn
                    onClick={() => {
                      if (currentSlide) {
                        setSlideTransition(currentSlide.transition, true);
                        toast.success('Applied transition to all slides');
                      }
                    }}
                    title="Apply current transition settings to every slide"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#d24726]" />
                    <span className="text-[11px]">Apply to All Slides</span>
                  </RibbonIconBtn>
                </div>
              </RibbonGroup>
            </>
          )}

          {/* ── 5. ANIMATIONS TAB ── */}
          {activeRibbonTab === 'animations' && (
            <>
              <RibbonGroup label="Object Entrance Animation">
                <div className="flex items-center gap-1">
                  {animationList.map((anim) => {
                    const active = selectedElement?.animation === anim.id;
                    return (
                      <RibbonLargeBtn
                        key={anim.id}
                        active={active}
                        onClick={() => {
                          if (!selectedElement) {
                            toast.info('Select an object on the slide first to animate it');
                            return;
                          }
                          updateElement(selectedElement.id, {
                            animation: anim.id,
                            animationOrder:
                              anim.id === 'none'
                                ? undefined
                                : selectedElement.animationOrder ||
                                  (currentSlide?.elements.filter((e) => e.animation && e.animation !== 'none').length || 0) + 1,
                          });
                        }}
                        title={`Animate object: ${anim.label}`}
                        label={anim.label}
                      >
                        <Sparkles className={`h-4 w-4 ${active ? 'text-[#d24726]' : 'text-emerald-500'}`} />
                      </RibbonLargeBtn>
                    );
                  })}
                </div>
              </RibbonGroup>

              <RibbonGroup label="Sequence Order">
                <div className="flex flex-col gap-1">
                  <div className="text-[10.5px] text-muted-foreground">
                    {selectedElement
                      ? `Selected: #${selectedElement.animationOrder || 'None'}`
                      : 'Select any element'}
                  </div>
                  <div className="flex items-center gap-1">
                    <RibbonIconBtn
                      disabled={!selectedElement || !selectedElement.animationOrder}
                      onClick={() =>
                        selectedElement &&
                        updateElement(selectedElement.id, {
                          animationOrder: Math.max(1, (selectedElement.animationOrder || 1) - 1),
                        })
                      }
                      title="Move Earlier in Click Sequence"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span className="text-[10.5px]">Earlier</span>
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!selectedElement || !selectedElement.animationOrder}
                      onClick={() =>
                        selectedElement &&
                        updateElement(selectedElement.id, {
                          animationOrder: (selectedElement.animationOrder || 0) + 1,
                        })
                      }
                      title="Move Later in Click Sequence"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                      <span className="text-[10.5px]">Later</span>
                    </RibbonIconBtn>
                  </div>
                </div>
              </RibbonGroup>
            </>
          )}

          {/* ── 6. SLIDE SHOW TAB ── */}
          {activeRibbonTab === 'slideshow' && (
            <>
              <RibbonGroup label="Start Slide Show">
                <RibbonLargeBtn
                  onClick={() => startSlideshow(false, false)}
                  title="Start from Slide 1 (F5)"
                  label="From Beginning"
                >
                  <Play className="h-5 w-5 text-[#d24726] fill-[#d24726]/20" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  onClick={() => startSlideshow(true, false)}
                  title="Start from Current Slide (Shift+F5)"
                  label="From Current"
                >
                  <MonitorPlay className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  onClick={() => startSlideshow(true, true)}
                  title="Open Dual-Pane Presenter View with Notes & Timer"
                  label="Presenter View"
                >
                  <Layers className="h-5 w-5 text-emerald-600" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Set Up">
                <RibbonLargeBtn
                  active={!!currentSlide?.hidden}
                  onClick={() => toggleHideSlide()}
                  title="Hide/Unhide Selected Slide During Presentation"
                  label={currentSlide?.hidden ? 'Unhide Slide' : 'Hide Slide'}
                >
                  <EyeOff className="h-5 w-5 text-amber-600" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 7. REVIEW TAB ── */}
          {activeRibbonTab === 'review' && (
            <>
              <RibbonGroup label="Comments">
                <RibbonLargeBtn
                  active={inspectorTab === 'comments'}
                  onClick={() => setInspectorTab(inspectorTab === 'comments' ? 'none' : 'comments')}
                  title="Show Slide Comments Sidebar"
                  label="Comments"
                >
                  <MessageSquare className="h-5 w-5 text-[#d24726]" />
                </RibbonLargeBtn>
              </RibbonGroup>
              <RibbonGroup label="Editing & Find">
                <RibbonLargeBtn onClick={() => setIsFindReplaceOpen(true)} title="Find & Replace Deck Text" label="Find/Replace">
                  <Search className="h-5 w-5 text-blue-500" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 8. VIEW TAB ── */}
          {activeRibbonTab === 'view' && (
            <>
              <RibbonGroup label="Presentation Views">
                <RibbonLargeBtn
                  active={viewMode === 'normal'}
                  onClick={() => setViewMode('normal')}
                  title="Normal Editing View"
                  label="Normal"
                >
                  <LayoutTemplate className="h-5 w-5 text-[#d24726]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={viewMode === 'sorter'}
                  onClick={() => setViewMode('sorter')}
                  title="Multi-Column Slide Sorter View"
                  label="Slide Sorter"
                >
                  <Grid className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={viewMode === 'reading'}
                  onClick={() => startSlideshow(true, false)}
                  title="Full Stage Reading View"
                  label="Reading View"
                >
                  <Maximize2 className="h-5 w-5 text-emerald-600" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Show & Guides">
                <RibbonLargeBtn active={showRuler} onClick={toggleRuler} title="Toggle Pixel Rulers" label="Ruler">
                  <Ruler className="h-5 w-5 text-blue-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn active={showGrid} onClick={toggleGrid} title="Toggle Alignment Gridlines" label="Gridlines">
                  <Grid className="h-5 w-5 text-indigo-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn active={showSnapGuides} onClick={toggleSnapGuides} title="Smart Center Snap Guides" label="Smart Guides">
                  <Magnet className="h-5 w-5 text-amber-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn active={showNotesPane} onClick={toggleNotesPane} title="Toggle Speaker Notes Bar" label="Notes">
                  <StickyNote className="h-5 w-5 text-emerald-500" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 9. SHAPE FORMAT (CONTEXTUAL TAB) ── */}
          {activeRibbonTab === 'shape-format' && selectedElement && (
            <>
              <RibbonGroup label="Shape Style">
                <div className="flex items-center gap-1">
                  {COLOR_SWATCHES.slice(0, 8).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateElementStyle(selectedElement.id, { backgroundColor: hex })}
                      className="h-5 w-5 rounded border border-border cursor-pointer hover:scale-110 transition-transform"
                      style={{ backgroundColor: hex }}
                      title={`Fill ${hex}`}
                    />
                  ))}
                </div>
              </RibbonGroup>

              <RibbonGroup label="Arrange & Align">
                <RibbonIconBtn onClick={() => alignElementCenter(selectedElement.id, 'x')} title="Center Horizontally on Slide">
                  <span className="text-[11px]">Center H</span>
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => alignElementCenter(selectedElement.id, 'y')} title="Center Vertically on Slide">
                  <span className="text-[11px]">Center V</span>
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => bringElementForward(selectedElement.id)} title="Bring Forward">
                  <BringToFront className="h-3.5 w-3.5" />
                </RibbonIconBtn>
                <RibbonIconBtn onClick={() => sendElementBackward(selectedElement.id)} title="Send Backward">
                  <SendToBack className="h-3.5 w-3.5" />
                </RibbonIconBtn>
              </RibbonGroup>

              <RibbonGroup label="Size & Geometry">
                <div className="grid grid-cols-2 gap-1 text-[10.5px]">
                  <label className="flex items-center gap-1">
                    <span className="text-muted-foreground w-4">W:</span>
                    <input
                      type="number"
                      value={Math.round(selectedElement.width)}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { width: Math.max(24, Number(e.target.value) || 40) })
                      }
                      className="w-14 h-6 px-1 rounded border border-border bg-background font-mono"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    <span className="text-muted-foreground w-4">H:</span>
                    <input
                      type="number"
                      value={Math.round(selectedElement.height)}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { height: Math.max(12, Number(e.target.value) || 24) })
                      }
                      className="w-14 h-6 px-1 rounded border border-border bg-background font-mono"
                    />
                  </label>
                </div>
                <RibbonIconBtn onClick={() => duplicateElement(selectedElement.id)} title="Duplicate Element">
                  <Copy className="h-3.5 w-3.5 text-blue-500" />
                </RibbonIconBtn>
                <RibbonIconBtn danger onClick={() => deleteElement(selectedElement.id)} title="Delete Selected Element">
                  <Trash2 className="h-3.5 w-3.5" />
                </RibbonIconBtn>
              </RibbonGroup>
            </>
          )}
        </div>
      )}
    </div>
  );
};
