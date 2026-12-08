import React, { useState, useRef, useEffect } from 'react';
import {
  Scissors,
  Copy,
  Replace,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Table as TableIcon,
  Image as ImageIcon,
  Link2,
  FileText,
  Search,
  Eye,
  Type,
  Maximize2,
  Minimize2,
  Columns,
  Grid,
  Palette,
  Minus,
  Plus,
  Calendar,
  Sparkles,
  Info,
  Heading1,
  Heading2,
  Heading3,
  Quote,
  Code,
  FilePlus,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  SplitSquareVertical,
  Paintbrush,
  RemoveFormatting,
  Shapes,
  Sigma,
  PieChart,
  BookOpen,
  MessageSquare,
  History,
  CheckCheck,
  Check,
  ShieldAlert,
  Mail,
  BookMarked,
  LayoutTemplate,
  Sliders,
  Footprints,
  Layers,
  FileSpreadsheet,
  Volume2,
  VolumeX,
  HelpCircle,
  Keyboard,
  PenTool,
  Highlighter,
  Eraser,
  CaseSensitive,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  Play,
  Square,
  Bookmark,
  Globe,
  Clipboard,
  ArrowDownRight,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Trash2,
  X,
  BarChart2,
  PaintBucket,
  RotateCw,
  FlipHorizontal,
  Languages,
  Frame,
  Merge,
  Split,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import {
  RibbonTab,
  FONT_FAMILIES,
  FONT_SIZES,
  PAGE_DIMENSIONS,
  MARGIN_PRESETS,
  DOCUMENT_THEMES,
  PageSize,
  PageOrientation,
  DocumentTheme,
  DocumentColumnCount,
  DocumentViewMode,
} from '../types';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';
import { FontService } from '../services/fontService';
import { FormatConverters } from '../formatConverters';
import { toast } from 'sonner';

export const MasterDocsRibbon: React.FC = () => {
  const {
    activeRibbonTab,
    setActiveRibbonTab,
    zoomLevel,
    setZoomLevel,
    showRuler,
    toggleRuler,
    paperTheme,
    setPaperTheme,
    viewMode,
    setViewMode,
    showNavigationPane,
    toggleNavigationPane,
    showCommentsSidebar,
    toggleCommentsSidebar,
    showFormattingMarks,
    toggleFormattingMarks,
    showGridlines,
    toggleGridlines,
    trackChangesEnabled,
    toggleTrackChanges,
    setFindReplace,
    setIsInsertImageOpen,
    setIsInsertLinkOpen,
    setIsPropertiesOpen,
    setIsSymbolsOpen,
    setIsEquationsOpen,
    setIsChartOpen,
    setIsShapesOpen,
    setIsMailMergeOpen,
    setIsCitationsOpen,
    setIsWatermarkOpen,
    setIsProtectOpen,
    setIsSpellingOpen,
    setIsWordCountOpen,
    setIsAboutOpen,
    setIsKeyboardShortcutsOpen,
    ribbonMode,
    toggleRibbonMode,
    isFontModalOpen,
    setIsFontModalOpen,
    activeFontFamily,
    setActiveFontFamily,
    activeFontSize,
    setActiveFontSize,
    openBackstage,
    drawTool,
    setDrawTool,
    isReadingAloud,
    setIsReadingAloud,
    mailMerge,
    toggleMailMergePreview,
    nextMailMergeRecord,
    prevMailMergeRecord,
    tabs,
    activeTabId,
    setPageSize,
    setOrientation,
    setMargins,
    setColumns,
    setHeaderFooter,
    setTheme,
    saveDocument,
    openNewDocument,
    addComment,
    acceptAllChanges,
    rejectAllChanges,
    activeTable,
    setActiveTable,
    activeImage,
    setActiveImage,
    activeFormatting,
    setPendingCommentSelection,
    setEditingHeaderOrFooterTarget,
    setIsBookmarkModalOpen,
    setIsFootnoteModalOpen,
    setIsPageBorderOpen,
    setIsCoverPageOpen,
    setIsTextToTableOpen,
    setIsParagraphModalOpen,
    setIsTranslateOpen,
    clearInkStrokes,
    isHeaderFooterEditing,
    setIsHeaderFooterEditing,
    isRibbonCollapsed,
    toggleRibbonCollapse,
    updateContent,
  } = useMasterDocsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);

  // Table grid hover state
  const [tableGridHover, setTableGridHover] = useState<{ rows: number; cols: number }>({ rows: 1, cols: 1 });
  const [showTablePicker, setShowTablePicker] = useState(false);
  const tablePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (tablePickerRef.current && !tablePickerRef.current.contains(e.target as Node)) {
        setShowTablePicker(false);
      }
    };
    if (showTablePicker) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showTablePicker]);

  // Ctrl+F1 to toggle ribbon collapse (standard Office / WPS shortcut)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'F1') {
        e.preventDefault();
        toggleRibbonCollapse();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [toggleRibbonCollapse]);

  // Color picker states
  const [textColor, setTextColor] = useState('#000000');
  const [highlightColor, setHighlightColor] = useState('#fef08a');
  const [isPainterActive, setIsPainterActive] = useState(false);
  const [fontFilterText, setFontFilterText] = useState('');

  const FONT_COLOR_PALETTE = [
    '#000000', '#374151', '#6b7280', '#1e3a8a', '#2563eb',
    '#059669', '#d97706', '#dc2626', '#7c3aed', '#db2777'
  ];

  const HIGHLIGHT_PALETTE = [
    '#fef08a', '#bbf7d0', '#bae6fd', '#fed7aa', '#fbcfe8', '#ddd6fe', 'transparent'
  ];

  const handleApplyColor = (color: string) => {
    setTextColor(color);
    EditorEngine.execCommand('foreColor', color);
  };

  const handleApplyHighlight = (color: string) => {
    setHighlightColor(color);
    EditorEngine.execCommand('hiliteColor', color);
  };

  const handleFormatPainter = () => {
    if (!isPainterActive) {
      const ok = EditorEngine.copyFormat();
      if (ok) {
        setIsPainterActive(true);
        toast.info('Format copied. Select text to apply.');
      }
    } else {
      EditorEngine.applyFormat();
      setIsPainterActive(false);
      toast.success('Format applied');
    }
  };

  const [customFonts, setCustomFonts] = useState<any[]>([]);

  React.useEffect(() => {
    setCustomFonts(FontService.getCustomFonts());
  }, [isFontModalOpen]);

  const handleSelectFont = (fontName: string, isGoogle: boolean = false) => {
    if (isGoogle) {
      FontService.loadGoogleFont(fontName);
    }
    setActiveFontFamily(fontName);
    EditorEngine.applyFontFamily(fontName);
    toast.success(`Applied font "${fontName}"`);
  };

  const handleSelectFontSize = (sizeStr: string) => {
    const formatted = sizeStr.includes('pt') ? sizeStr : `${sizeStr} pt`;
    setActiveFontSize(formatted);
    EditorEngine.applyFontSize(formatted);
  };

  const PT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

  const handleGrowFontSize = () => {
    const currentNum = parseInt(activeFontSize || '11', 10) || 11;
    const next = PT_SIZES.find((s) => s > currentNum) || Math.min(72, currentNum + 2);
    handleSelectFontSize(String(next));
  };

  const handleShrinkFontSize = () => {
    const currentNum = parseInt(activeFontSize || '11', 10) || 11;
    const reversed = [...PT_SIZES].reverse();
    const prev = reversed.find((s) => s < currentNum) || Math.max(8, currentNum - 2);
    handleSelectFontSize(String(prev));
  };

  const handleInsertTableClick = (rows: number, cols: number) => {
    EditorEngine.insertTable(rows, cols);
    setShowTablePicker(false);
    toast.success(`Inserted ${rows}×${cols} Table`);
  };

  const handleInsertTOC = () => {
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    EditorEngine.generateTableOfContents(editor, false);
    if (editor) updateContent(editor.innerHTML);
    toast.success('Generated Table of Contents from headings');
  };

  const handleUpdateTOC = () => {
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    EditorEngine.generateTableOfContents(editor, true);
    if (editor) updateContent(editor.innerHTML);
    toast.success('Updated Table of Contents page numbers');
  };

  const handleInsertFootnote = () => {
    EditorEngine.saveSelection();
    setIsFootnoteModalOpen(true);
  };

  const handleAddCommentQuick = () => {
    const sel = window.getSelection()?.toString()?.trim() || 'Selected text';
    setPendingCommentSelection(sel);
    if (!showCommentsSidebar) toggleCommentsSidebar();
  };

  const syncEditorToStore = () => {
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
    if (editor) updateContent(editor.innerHTML);
  };

  const handleToggleReadAloud = () => {
    if (isReadingAloud) {
      EditorEngine.stopReadAloud();
      setIsReadingAloud(false);
      toast.info('Read aloud stopped');
    } else {
      if (!currentTab?.content) return;
      setIsReadingAloud(true);
      toast.success('Reading document aloud...');
      EditorEngine.readAloud(currentTab.content, () => {
        setIsReadingAloud(false);
      });
    }
  };

  // Word Styles Gallery Carousel definitions
  const WORD_STYLES = [
    { id: 'Normal', name: 'Normal', sample: 'AaBbCcDc', tag: 'p', font: '11pt', desc: 'Standard font' },
    { id: 'NoSpacing', name: 'No Spacing', sample: 'AaBbCcDc', tag: 'p', font: '11pt', desc: 'Tight spacing' },
    { id: 'Heading1', name: 'Heading 1', sample: 'AaBbCcDc', tag: 'h1', font: '16pt Bold', desc: 'Primary heading' },
    { id: 'Heading2', name: 'Heading 2', sample: 'AaBbCcDc', tag: 'h2', font: '13pt SemiBold', desc: 'Sub heading' },
    { id: 'Heading3', name: 'Heading 3', sample: 'AaBbCcDc', tag: 'h3', font: '12pt SemiBold', desc: 'Section heading' },
    { id: 'Title', name: 'Title', sample: 'AaBbCcDc', tag: 'h1', font: '26pt Light', desc: 'Document title' },
    { id: 'Subtitle', name: 'Subtitle', sample: 'AaBbCcDc', tag: 'p', font: '12pt Italic', desc: 'Document subtitle' },
    { id: 'Quote', name: 'Quote', sample: 'AaBbCcDc', tag: 'blockquote', font: 'Italic', desc: 'Indented quote' },
    { id: 'Code', name: 'Code', sample: 'AaBbCcDc', tag: 'pre', font: 'Monospace', desc: 'Code block' },
  ];

  const ribbonTabs: { id: RibbonTab; label: string; isFile?: boolean }[] = [
    { id: 'file', label: 'Menu', isFile: true },
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'draw', label: 'Draw' },
    { id: 'layout', label: 'Page Layout' },
    { id: 'references', label: 'References' },
    { id: 'mailings', label: 'Mailings' },
    { id: 'review', label: 'Review' },
    { id: 'view', label: 'View' },
    { id: 'help', label: 'Tools' },
  ];

  return (
    <div className="flex flex-col border-b border-border bg-card/85 backdrop-blur-md select-none relative z-30 overflow-visible">
      {/* Ribbon Tab Bar (WPS Writer & Modern Office Tab Bar) */}
      <div className="flex items-center justify-between px-2 border-b border-border/40 bg-secondary/15 h-8">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {ribbonTabs.map((tab) => {
            if (tab.isFile) {
              return (
                <button
                  key={tab.id}
                  onClick={() => openBackstage('info')}
                  className="px-3.5 py-1 text-xs font-bold rounded-t-md bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-90 transition-all shadow-xs mr-1 cursor-pointer"
                  title="WPS Menu / Backstage View (Ctrl+O / Alt+F)"
                >
                  Menu
                </button>
              );
            }

            const isActive = activeRibbonTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveRibbonTab(tab.id);
                  if (isRibbonCollapsed) toggleRibbonCollapse();
                }}
                onDoubleClick={toggleRibbonCollapse}
                className={`px-3 py-1 text-xs font-medium rounded-t-md transition-all relative cursor-pointer ${
                  isActive
                    ? 'bg-card text-blue-600 dark:text-blue-400 font-bold border-b-2 border-blue-600 dark:border-blue-400 shadow-2xs'
                    : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                }`}
                title={`${tab.label} (Double-click to collapse/pin ribbon)`}
              >
                {tab.label}
              </button>
            );
          })}

          {/* WPS Contextual Table Tools Tab Pills */}
          {activeTable.tableElement && (
            <div className="flex items-center gap-1 ml-2 pl-2 border-l border-border/60">
              <button
                type="button"
                onClick={() => setActiveRibbonTab('table-design')}
                className={`px-2.5 py-1 text-xs font-bold rounded-t-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeRibbonTab === 'table-design'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-b-2 border-amber-500 shadow-2xs'
                    : 'text-amber-600/80 hover:bg-amber-500/10 hover:text-amber-600'
                }`}
                title="WPS Contextual Table Design Tools"
              >
                <TableIcon className="h-3.5 w-3.5 text-amber-500" />
                <span>Table Design</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveRibbonTab('table-layout')}
                className={`px-2.5 py-1 text-xs font-bold rounded-t-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeRibbonTab === 'table-layout'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-b-2 border-amber-500 shadow-2xs'
                    : 'text-amber-600/80 hover:bg-amber-500/10 hover:text-amber-600'
                }`}
                title="WPS Contextual Table Layout Tools"
              >
                <TableIcon className="h-3.5 w-3.5 text-amber-500" />
                <span>Table Layout</span>
              </button>
            </div>
          )}

          {/* WPS Contextual Picture Tools Tab Pill */}
          {activeImage.imgElement && (
            <div className="flex items-center gap-1 ml-2 pl-2 border-l border-border/60">
              <button
                type="button"
                onClick={() => setActiveRibbonTab('picture-tools')}
                className={`px-2.5 py-1 text-xs font-bold rounded-t-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeRibbonTab === 'picture-tools'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-b-2 border-emerald-600 shadow-2xs'
                    : 'text-emerald-600/80 hover:bg-emerald-500/10 hover:text-emerald-600'
                }`}
                title="WPS Contextual Picture Tools"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                <span>Picture Tools</span>
              </button>
            </div>
          )}

          {/* WPS Contextual Header & Footer Tools Tab Pill */}
          {isHeaderFooterEditing && (
            <div className="flex items-center gap-1 ml-2 pl-2 border-l border-border/60">
              <button
                type="button"
                onClick={() => setActiveRibbonTab('header-footer')}
                className={`px-2.5 py-1 text-xs font-bold rounded-t-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeRibbonTab === 'header-footer'
                    ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-b-2 border-blue-600 shadow-2xs'
                    : 'text-blue-600/80 hover:bg-blue-500/10 hover:text-blue-600'
                }`}
                title="WPS Contextual Header & Footer Tools"
              >
                <FileText className="h-3.5 w-3.5 text-blue-600" />
                <span>Header & Footer</span>
              </button>
            </div>
          )}
        </div>

        {/* Right side: WPS Ribbon Mode Switch & Quick Eye Comfort pill */}
        <div className="flex items-center gap-2 pr-1 shrink-0">
          {/* WPS Eye Comfort quick toggle */}
          <button
            type="button"
            onClick={() => setPaperTheme(paperTheme === 'eye-protection' ? 'light' : 'eye-protection')}
            className={`hidden md:flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-all cursor-pointer ${
              paperTheme === 'eye-protection'
                ? 'bg-emerald-600 text-white font-bold shadow-2xs'
                : 'hover:bg-secondary text-muted-foreground hover:text-foreground'
            }`}
            title="WPS Eye Protection Mode (Soft Green Paper)"
          >
            <span>👁️</span>
            <span>Eye Comfort</span>
          </button>

          {/* Ribbon Display Mode: Classic vs Simplified */}
          <button
            type="button"
            onClick={toggleRibbonMode}
            className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
            title="Switch between Classic Groups and Compact Simplified Ribbon (WPS / Office style)"
          >
            <span>{ribbonMode === 'classic' ? 'Classic Ribbon' : 'Simplified'}</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {/* Ribbon Pin / Auto-Hide Collapse Toggle */}
          <button
            type="button"
            onClick={toggleRibbonCollapse}
            className="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
            title={isRibbonCollapsed ? 'Pin / Expand Ribbon (Ctrl+F1)' : 'Collapse Ribbon (Ctrl+F1)'}
          >
            {isRibbonCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Ribbon Command Strip */}
      {!isRibbonCollapsed && (
        <div
          className={`flex items-center gap-2 px-3 py-1 overflow-visible relative z-30 animate-in fade-in-50 duration-100 ${
            ribbonMode === 'simplified' ? 'min-h-[44px]' : 'min-h-[88px]'
          }`}
        onMouseDown={(e) => {
          const tag = (e.target as HTMLElement).tagName;
          if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
            e.preventDefault();
          }
        }}
      >
        {/* ── 1. HOME TAB (SIMPLIFIED WPS / OFFICE MODE) ── */}
        {activeRibbonTab === 'home' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            {/* Format Painter */}
            <Button
              variant={isPainterActive ? 'default' : 'ghost'}
              size="sm"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleFormatPainter}
              className={`h-7 px-2 text-xs gap-1 ${isPainterActive ? 'bg-amber-600 text-white' : ''}`}
              title="Format Painter"
            >
              <Paintbrush className="h-3.5 w-3.5 text-amber-500" />
            </Button>

            <div className="h-5 w-px bg-border/60 mx-0.5" />

            {/* Font Family Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex items-center justify-between w-32 h-7 px-2 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer select-none"
                >
                  <span className="truncate">{activeFontFamily || 'Aptos'}</span>
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-60 ml-1" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64 max-h-80 overflow-y-auto text-xs p-1">
                {/* Search Bar inside Font Dropdown */}
                <div className="p-1 sticky top-0 bg-popover z-10 border-b border-border/60 mb-1">
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-secondary/60 border border-border/60">
                    <Search className="h-3 w-3 text-muted-foreground shrink-0" />
                    <input
                      type="text"
                      placeholder="Search 3,000+ fonts..."
                      value={fontFilterText}
                      onChange={(e) => setFontFilterText(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="bg-transparent border-none text-[11px] text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden w-full"
                    />
                    {fontFilterText && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFontFilterText('');
                        }}
                        className="text-muted-foreground hover:text-foreground text-[10px]"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                {customFonts.length > 0 && (
                  <>
                    <div className="px-2 py-1 text-[10px] font-bold text-blue-600 uppercase tracking-wider bg-blue-50 dark:bg-blue-950/40 rounded-xs mb-1">
                      Uploaded Fonts
                    </div>
                    {customFonts.map((f) => (
                      <DropdownMenuItem key={f.id} onClick={() => handleSelectFont(f.name, false)} className="justify-between py-1.5 cursor-pointer">
                        <span style={{ fontFamily: `"${f.name}", sans-serif` }}>{f.name}</span>
                        <span className="text-[9px] px-1 bg-blue-100 text-blue-700 rounded-xs">Custom</span>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                  </>
                )}
                <div className="px-2 py-1 text-[10px] font-bold text-amber-600 uppercase tracking-wider bg-amber-50 dark:bg-amber-950/40 rounded-xs mb-1">
                  Sinhala Fonts (සිංහල)
                </div>
                {['Iskoola Pota', 'Abhaya Libre', 'Noto Sans Sinhala', 'Noto Serif Sinhala', 'Gemunu Libre', 'FMAbhaya'].map((sf) => (
                  <DropdownMenuItem key={sf} onClick={() => handleSelectFont(sf, ['Abhaya Libre', 'Noto Sans Sinhala', 'Noto Serif Sinhala', 'Gemunu Libre'].includes(sf))} className="cursor-pointer">
                    <span style={{ fontFamily: sf }}>{sf}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setIsFontModalOpen(true)} className="py-2 text-primary font-semibold flex items-center gap-2 bg-primary/10 cursor-pointer">
                  <Globe className="h-4 w-4 text-blue-600 animate-pulse" />
                  <span>Browse 3,000+ Fonts across 34 Languages...</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Font Size Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex items-center justify-between w-14 h-7 px-2 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer"
                >
                  <span>{activeFontSize ? activeFontSize.replace(' pt', '') : '11'}</span>
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-60 ml-0.5" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-16 max-h-56 overflow-y-auto text-xs">
                {['8', '9', '10', '11', '12', '14', '16', '18', '20', '22', '24', '26', '28', '36', '48', '72'].map((sz) => (
                  <DropdownMenuItem key={sz} onClick={() => handleSelectFontSize(sz)}>{sz}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Grow / Shrink Font */}
            <button onMouseDown={(e) => e.preventDefault()} onClick={handleGrowFontSize} className="h-7 w-6 rounded hover:bg-secondary text-xs font-bold" title="Increase Font Size">A^</button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={handleShrinkFontSize} className="h-7 w-6 rounded hover:bg-secondary text-xs font-bold" title="Decrease Font Size">Av</button>

            <div className="h-5 w-px bg-border/60 mx-0.5" />

            {/* Bold, Italic, Underline, Strike */}
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('bold')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center font-bold" title="Bold (Ctrl+B)"><Bold className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('italic')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center italic" title="Italic (Ctrl+I)"><Italic className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('underline')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center underline" title="Underline (Ctrl+U)"><Underline className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('strikeThrough')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Strikethrough"><Strikethrough className="h-3.5 w-3.5" /></button>

            {/* Text Color & Highlight */}
            <div className="flex items-center gap-0.5">
              <DropdownMenu>
                <DropdownMenuTrigger>
                  <button onMouseDown={(e) => e.preventDefault()} className="flex flex-col items-center justify-center h-7 w-7 rounded hover:bg-secondary" title="Font Color">
                    <span className="text-xs font-bold font-serif leading-none">A</span>
                    <div className="h-0.5 w-3.5 rounded-full mt-0.5" style={{ backgroundColor: textColor }} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="p-2 w-44">
                  <div className="grid grid-cols-5 gap-1.5">{FONT_COLOR_PALETTE.map((c) => (<button key={c} onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyColor(c)} className="h-5 w-5 rounded border border-border" style={{ backgroundColor: c }} />))}</div>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger>
                  <button onMouseDown={(e) => e.preventDefault()} className="flex flex-col items-center justify-center h-7 w-7 rounded hover:bg-secondary" title="Highlight Color">
                    <Palette className="h-3.5 w-3.5 text-muted-foreground" />
                    <div className="h-0.5 w-3.5 rounded-full mt-0.5" style={{ backgroundColor: highlightColor }} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="p-2 w-44">
                  <div className="grid grid-cols-4 gap-1.5">{HIGHLIGHT_PALETTE.map((c) => (<button key={c} onMouseDown={(e) => e.preventDefault()} onClick={() => handleApplyHighlight(c)} className="h-5 w-5 rounded border border-border flex items-center justify-center text-[9px]" style={{ backgroundColor: c === 'transparent' ? '#ffffff' : c }}>{c === 'transparent' && '✕'}</button>))}</div>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="h-5 w-px bg-border/60 mx-0.5" />

            {/* Alignment: Left, Center, Right, Justify */}
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('justifyLeft')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Align Left"><AlignLeft className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('justifyCenter')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Align Center"><AlignCenter className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('justifyRight')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Align Right"><AlignRight className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('justifyFull')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Justify"><AlignJustify className="h-3.5 w-3.5" /></button>

            <div className="h-5 w-px bg-border/60 mx-0.5" />

            {/* Bullets & Numbers */}
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('insertUnorderedList')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Bullets"><List className="h-3.5 w-3.5" /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('insertOrderedList')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center" title="Numbered List"><ListOrdered className="h-3.5 w-3.5" /></button>

            <div className="h-5 w-px bg-border/60 mx-0.5" />

            {/* Quick Styles dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <button onMouseDown={(e) => e.preventDefault()} className="flex items-center gap-1 px-2 h-7 rounded text-xs bg-secondary/50 hover:bg-secondary border border-border/60" title="Styles">
                  <Type className="h-3.5 w-3.5" />
                  <span>Styles</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-48 text-xs p-1">
                {WORD_STYLES.map((st) => (
                  <DropdownMenuItem key={st.id} onClick={() => EditorEngine.setBlockStyle(st.tag)} className="justify-between py-1.5">
                    <span>{st.name}</span>
                    <span className="text-[10px] text-muted-foreground">{st.font}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Clear Formatting */}
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => EditorEngine.execCommand('removeFormat')} className="h-7 w-7 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground" title="Clear Formatting"><RemoveFormatting className="h-3.5 w-3.5" /></button>
          </div>
        )}

        {/* ── 1. HOME TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'home' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Clipboard */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={async () => {
                    try {
                      const text = await navigator.clipboard.readText();
                      if (text) {
                        EditorEngine.execCommand('insertText', text);
                        toast.success('Pasted from clipboard');
                      }
                    } catch {
                      EditorEngine.execCommand('paste');
                    }
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all hover:scale-105 active:scale-95"
                  title="Paste (Ctrl+V)"
                >
                  <Clipboard className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Paste</span>
                </button>

                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        EditorEngine.execCommand('cut');
                        toast.success('Cut to clipboard');
                      }}
                      className="h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Cut (Ctrl+X)"
                    >
                      <Scissors className="h-3 w-3" />
                      <span className="hidden xl:inline">Cut</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        EditorEngine.execCommand('copy');
                        toast.success('Copied to clipboard');
                      }}
                      className="h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Copy (Ctrl+C)"
                    >
                      <Copy className="h-3 w-3" />
                      <span className="hidden xl:inline">Copy</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleFormatPainter}
                      className={`h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1 text-[11px] transition-colors cursor-pointer ${
                        isPainterActive ? 'bg-amber-600 text-white font-bold' : 'text-muted-foreground hover:text-foreground'
                      }`}
                      title="Format Painter"
                    >
                      <Paintbrush className="h-3 w-3 text-amber-500" />
                      <span className="hidden xl:inline">Painter</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => EditorEngine.execCommand('removeFormat')}
                      className="h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Clear All Formatting"
                    >
                      <RemoveFormatting className="h-3 w-3" />
                      <span className="hidden xl:inline">Clear</span>
                    </button>
                  </div>
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Clipboard</span>
            </div>

            {/* Group 2: Font */}
            <div className="flex flex-col justify-between px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex flex-col justify-center gap-1">
                {/* Top Row: Font Family, 3000+ Fonts & Upload, Size, Grow/Shrink, Case */}
                <div className="flex items-center gap-1">
                  {/* Font Family Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center justify-between w-36 h-6 px-2 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary hover:border-primary/40 transition-colors cursor-pointer select-none"
                        title="Font Family (Active Font)"
                      >
                        <span className="truncate font-medium">{activeFontFamily || 'Aptos'}</span>
                        <ChevronDown className="h-3 w-3 shrink-0 opacity-60 ml-1" />
                      </div>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-64 max-h-80 overflow-y-auto text-xs p-1">
                      {/* Search Bar inside Font Dropdown */}
                      <div className="p-1 sticky top-0 bg-popover z-10 border-b border-border/60 mb-1">
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-secondary/60 border border-border/60">
                          <Search className="h-3 w-3 text-muted-foreground shrink-0" />
                          <input
                            type="text"
                            placeholder="Search 3,000+ fonts..."
                            value={fontFilterText}
                            onChange={(e) => setFontFilterText(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-transparent border-none text-[11px] text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden w-full"
                          />
                          {fontFilterText && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFontFilterText('');
                              }}
                              className="text-muted-foreground hover:text-foreground text-[10px]"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                      {/* Uploaded custom fonts if any */}
                      {customFonts.length > 0 && (
                        <>
                          <div className="px-2 py-1 text-[10px] font-bold text-blue-600 uppercase tracking-wider bg-blue-50 dark:bg-blue-950/40 rounded-xs mb-1">
                            Uploaded Fonts (ඔබ Upload කළ ෆොන්ට්)
                          </div>
                          {customFonts.map((f) => (
                            <DropdownMenuItem
                              key={f.id}
                              onClick={() => handleSelectFont(f.name, false)}
                              className="flex items-center justify-between py-1.5 cursor-pointer"
                            >
                              <span style={{ fontFamily: `"${f.name}", sans-serif` }} className="text-sm font-medium truncate">
                                {f.name}
                              </span>
                              <span className="text-[9px] px-1 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200 rounded-xs">
                                Custom
                              </span>
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                        </>
                      )}

                      {/* Sinhala Fonts (සිංහල ෆොන්ට්) */}
                      <div className="px-2 py-1 text-[10px] font-bold text-amber-600 uppercase tracking-wider bg-amber-50 dark:bg-amber-950/40 rounded-xs mb-1">
                        Sinhala Fonts (සිංහල ෆොන්ට්)
                      </div>
                      {[
                        { name: 'Iskoola Pota', family: 'Iskoola Pota, "Noto Sans Sinhala", sans-serif', isGoogle: false },
                        { name: 'Abhaya Libre', family: 'Abhaya Libre', isGoogle: true },
                        { name: 'Noto Sans Sinhala', family: 'Noto Sans Sinhala', isGoogle: true },
                        { name: 'Noto Serif Sinhala', family: 'Noto Serif Sinhala', isGoogle: true },
                        { name: 'Gemunu Libre', family: 'Gemunu Libre', isGoogle: true },
                        { name: 'FMAbhaya', family: 'FMAbhaya, "Abhaya Libre", serif', isGoogle: false },
                      ].map((sf) => (
                        <DropdownMenuItem
                          key={sf.name}
                          onClick={() => handleSelectFont(sf.name, sf.isGoogle)}
                          className="flex items-center justify-between py-1.5 cursor-pointer"
                        >
                          <span style={{ fontFamily: sf.family }} className="text-sm truncate">
                            {sf.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground ml-2 font-sinhala">සිංහල</span>
                        </DropdownMenuItem>
                      ))}

                      <DropdownMenuSeparator />

                      {/* Tamil Fonts */}
                      <div className="px-2 py-1 text-[10px] font-bold text-emerald-600 uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/40 rounded-xs mb-1">
                        Tamil Fonts (தமிழ்)
                      </div>
                      {[
                        { name: 'Noto Sans Tamil', isGoogle: true },
                        { name: 'Noto Serif Tamil', isGoogle: true },
                        { name: 'Mukta Malar', isGoogle: true },
                        { name: 'Catamaran', isGoogle: true },
                        { name: 'Baloo Thambi 2', isGoogle: true },
                      ].map((tf) => (
                        <DropdownMenuItem
                          key={tf.name}
                          onClick={() => handleSelectFont(tf.name, tf.isGoogle)}
                          className="flex items-center justify-between py-1.5 cursor-pointer"
                        >
                          <span style={{ fontFamily: tf.name }} className="text-sm truncate">
                            {tf.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground ml-2">தமிழ்</span>
                        </DropdownMenuItem>
                      ))}

                      <DropdownMenuSeparator />

                      {/* Standard Office Fonts */}
                      <div className="px-2 py-1 text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                        Office & Latin Fonts
                      </div>
                      {[
                        'Aptos', 'Calibri', 'Arial', 'Times New Roman', 'Segoe UI',
                        'Georgia', 'Roboto', 'Inter', 'Montserrat', 'Poppins', 'Verdana'
                      ].map((of) => (
                        <DropdownMenuItem
                          key={of}
                          onClick={() => handleSelectFont(of, ['Roboto', 'Inter', 'Montserrat', 'Poppins'].includes(of))}
                          className="py-1 cursor-pointer"
                        >
                          <span style={{ fontFamily: of }}>{of}</span>
                        </DropdownMenuItem>
                      ))}

                      <DropdownMenuSeparator />

                      {/* Bottom Action: Browse 3000+ Fonts & Upload */}
                      <DropdownMenuItem
                        onClick={() => setIsFontModalOpen(true)}
                        className="py-2 text-primary font-semibold flex items-center gap-2 bg-primary/10 hover:bg-primary/20 cursor-pointer"
                      >
                        <Globe className="h-4 w-4 text-blue-600 animate-pulse" />
                        <div className="flex flex-col">
                          <span className="text-xs">Browse 3,000+ Fonts across 34 Languages...</span>
                          <span className="text-[10px] text-muted-foreground">Upload custom .ttf, .otf, .woff files</span>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Font Size Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center justify-between w-16 h-6 px-2 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer"
                        title="Font Size"
                      >
                        <span>{activeFontSize ? activeFontSize.replace(' pt', '') : '11'}</span>
                        <ChevronDown className="h-3 w-3 shrink-0 opacity-60 ml-1" />
                      </div>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-20 max-h-56 overflow-y-auto text-xs">
                      {['8', '9', '10', '11', '12', '14', '16', '18', '20', '22', '24', '26', '28', '36', '48', '72'].map((sz) => (
                        <DropdownMenuItem
                          key={sz}
                          onClick={() => handleSelectFontSize(sz)}
                          className="cursor-pointer justify-center"
                        >
                          {sz}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Increase & Decrease Font buttons */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleGrowFontSize}
                    className="flex items-center justify-center h-6 w-6 rounded-md hover:bg-secondary text-xs font-bold transition-colors"
                    title="Increase Font Size (Ctrl+Shift+>)"
                  >
                    <span className="text-xs font-bold">A</span>
                    <span className="text-[9px] -mt-1 font-bold">^</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleShrinkFontSize}
                    className="flex items-center justify-center h-6 w-6 rounded-md hover:bg-secondary text-xs font-bold transition-colors"
                    title="Decrease Font Size (Ctrl+Shift+<)"
                  >
                    <span className="text-xs font-bold">A</span>
                    <span className="text-[9px] mt-1 font-bold">v</span>
                  </button>

                  {/* Change Case Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center justify-center h-6 w-6 rounded-md hover:bg-secondary text-xs font-bold transition-colors"
                        title="Change Case (Sentence case, lowercase, UPPERCASE, Capitalize Each Word)"
                      >
                        <CaseSensitive className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-40 text-xs">
                      <DropdownMenuItem onClick={() => EditorEngine.changeCase('sentence')}>Sentence case</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.changeCase('lower')}>lowercase</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.changeCase('upper')}>UPPERCASE</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.changeCase('title')}>Capitalize Each Word</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Bottom Row: Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Colors */}
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('bold')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors font-bold text-xs cursor-pointer ${
                      activeFormatting.bold
                        ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Bold (Ctrl+B)"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('italic')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors italic text-xs cursor-pointer ${
                      activeFormatting.italic
                        ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Italic (Ctrl+I)"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('underline')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors underline text-xs cursor-pointer ${
                      activeFormatting.underline
                        ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Underline (Ctrl+U)"
                  >
                    <Underline className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('strikeThrough')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors text-xs cursor-pointer ${
                      activeFormatting.strike
                        ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Strikethrough"
                  >
                    <Strikethrough className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('subscript')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors text-xs cursor-pointer ${
                      activeFormatting.subscript
                        ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Subscript (x₂)"
                  >
                    <SubscriptIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('superscript')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors text-xs cursor-pointer ${
                      activeFormatting.superscript
                        ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Superscript (x²)"
                  >
                    <SuperscriptIcon className="h-3.5 w-3.5" />
                  </button>

                  <div className="h-4 w-px bg-border/60 mx-0.5" />

                  {/* Text Highlight Color (Highlighter Pen Icon) */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex flex-col items-center justify-center h-6 w-6 rounded-md hover:bg-secondary transition-colors cursor-pointer"
                        title="Text Highlight Color"
                      >
                        <Highlighter className="h-3.5 w-3.5 text-amber-500" />
                        <div className="h-0.5 w-3.5 rounded-full mt-0.5" style={{ backgroundColor: highlightColor === 'transparent' ? '#cbd5e1' : highlightColor }} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="p-2.5 w-44">
                      <div className="text-[10px] font-semibold text-muted-foreground mb-1.5">Highlight Color</div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {HIGHLIGHT_PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleApplyHighlight(c)}
                            className="h-5 w-5 rounded-md border border-border hover:scale-110 transition-transform flex items-center justify-center text-[9px] cursor-pointer"
                            style={{ backgroundColor: c === 'transparent' ? '#ffffff' : c }}
                          >
                            {c === 'transparent' && '✕'}
                          </button>
                        ))}
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Font Color (Theme + Standard + Custom Hex) */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex flex-col items-center justify-center h-6 w-6 rounded-md hover:bg-secondary transition-colors cursor-pointer"
                        title="Font Color"
                      >
                        <span className="text-xs font-bold font-serif leading-none">A</span>
                        <div className="h-0.5 w-3.5 rounded-full mt-0.5" style={{ backgroundColor: textColor }} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="p-2.5 w-48 space-y-2">
                      <div className="text-[10px] font-semibold text-muted-foreground">Theme &amp; Standard Colors</div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {[
                          ...FONT_COLOR_PALETTE,
                          '#0f172a', '#1e40af', '#047857', '#b45309', '#991b1b',
                          '#93c5fd', '#6ee7b7', '#fde68a', '#fca5a5', '#c4b5fd',
                        ].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleApplyColor(c)}
                            className="h-5 w-5 rounded-md border border-border hover:scale-110 transition-transform cursor-pointer"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="pt-1 border-t border-border/60 flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Custom Color:</span>
                        <input
                          type="color"
                          value={textColor}
                          onChange={(e) => handleApplyColor(e.target.value)}
                          className="h-5 w-8 cursor-pointer bg-transparent border-0"
                        />
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none px-1">
                <span>Font</span>
                <button
                  type="button"
                  onClick={() => setIsFontModalOpen(true)}
                  className="hover:text-foreground hover:bg-secondary rounded p-0.5 cursor-pointer"
                  title="Open Font Manager (3,000+ fonts across 34 languages & custom TTF/OTF upload)"
                >
                  <ArrowDownRight className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            {/* Group 3: Paragraph */}
            <div className="flex flex-col justify-between px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex flex-col justify-center gap-1">
                {/* Top Row: Bullets Picker, Numbering Picker, Indents, Spacing, Shading, Borders, Show ¶ */}
                <div className="flex items-center gap-0.5">
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className={`h-6 px-1 rounded-md flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                          activeFormatting.unorderedList ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-foreground'
                        }`}
                        title="Bulleted List Styles"
                      >
                        <List className="h-3.5 w-3.5" />
                        <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-36 text-xs">
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ul', 'disc')}>• Solid Circle</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ul', 'circle')}>○ Hollow Circle</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ul', 'square')}>▪ Solid Square</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className={`h-6 px-1 rounded-md flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                          activeFormatting.orderedList ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-foreground'
                        }`}
                        title="Numbered List Formats"
                      >
                        <ListOrdered className="h-3.5 w-3.5" />
                        <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-36 text-xs">
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ol', 'decimal')}>1, 2, 3...</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ol', 'upper-alpha')}>A, B, C...</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ol', 'lower-alpha')}>a, b, c...</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ol', 'upper-roman')}>I, II, III...</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.applyListStyle('ol', 'lower-roman')}>i, ii, iii...</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('outdent')}
                    className="h-6 w-6 rounded-md hover:bg-secondary flex items-center justify-center transition-colors cursor-pointer"
                    title="Decrease Indent (Shift+Tab)"
                  >
                    <Outdent className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('indent')}
                    className="h-6 w-6 rounded-md hover:bg-secondary flex items-center justify-center transition-colors cursor-pointer"
                    title="Increase Indent (Tab)"
                  >
                    <Indent className="h-3.5 w-3.5" />
                  </button>

                  <div className="h-4 w-px bg-border/60 mx-0.5" />

                  {/* Line Spacing */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center justify-center h-6 w-6 rounded-md hover:bg-secondary transition-colors cursor-pointer"
                        title="Line and Paragraph Spacing"
                      >
                        <SplitSquareVertical className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-48 text-xs">
                      <DropdownMenuItem onClick={() => EditorEngine.setLineHeight('1.0')}>1.0 (Single)</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setLineHeight('1.15')}>1.15</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setLineHeight('1.5')}>1.5 Lines</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setLineHeight('2.0')}>2.0 (Double)</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphSpacing('before')}>Add Space Before Paragraph</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphSpacing('after')}>Add Space After Paragraph</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setIsParagraphModalOpen(true)}>Line Spacing Options...</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Paragraph Shading Paint Bucket */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center justify-center h-6 w-6 rounded-md hover:bg-secondary transition-colors cursor-pointer"
                        title="Paragraph Shading Fill"
                      >
                        <PaintBucket className="h-3.5 w-3.5 text-blue-500" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="p-2 w-40">
                      <div className="text-[10px] font-semibold text-muted-foreground mb-1.5">Paragraph Shading</div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {['transparent', '#f8fafc', '#eff6ff', '#f0fdf4', '#fefce8', '#fef2f2', '#f3e8ff', '#e2e8f0', '#dbeafe', '#fde68a'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              EditorEngine.setParagraphBackground(c);
                              syncEditorToStore();
                            }}
                            className="h-5 w-5 rounded border border-border flex items-center justify-center text-[9px] cursor-pointer"
                            style={{ backgroundColor: c === 'transparent' ? '#ffffff' : c }}
                          >
                            {c === 'transparent' && '✕'}
                          </button>
                        ))}
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Borders */}
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center justify-center h-6 w-6 rounded-md hover:bg-secondary transition-colors cursor-pointer"
                        title="Paragraph Borders"
                      >
                        <Grid className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-40 text-xs">
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphBorder('all')}>All Borders</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphBorder('outside')}>Outside Borders</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphBorder('top')}>Top Border</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphBorder('bottom')}>Bottom Border</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => EditorEngine.setParagraphBorder('none')}>No Border</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Bottom Row: Align Left, Center, Right, Justify + Show/Hide Marks */}
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('justifyLeft')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      activeFormatting.align === 'left' ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Align Left (Ctrl+L)"
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('justifyCenter')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      activeFormatting.align === 'center' ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Align Center (Ctrl+E)"
                  >
                    <AlignCenter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('justifyRight')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      activeFormatting.align === 'right' ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Align Right (Ctrl+R)"
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => EditorEngine.execCommand('justifyFull')}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      activeFormatting.align === 'justify' ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-foreground'
                    }`}
                    title="Justify (Ctrl+J)"
                  >
                    <AlignJustify className="h-3.5 w-3.5" />
                  </button>

                  <div className="h-4 w-px bg-border/60 mx-1" />

                  <button
                    type="button"
                    onClick={toggleFormattingMarks}
                    className={`h-6 w-6 rounded-md flex items-center justify-center font-mono text-xs font-bold transition-colors cursor-pointer ${
                      showFormattingMarks ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40' : 'hover:bg-secondary text-muted-foreground'
                    }`}
                    title="Show / Hide Formatting Marks (¶)"
                  >
                    ¶
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none px-1">
                <span>Paragraph</span>
                <button
                  type="button"
                  onClick={() => setIsParagraphModalOpen(true)}
                  className="hover:text-foreground hover:bg-secondary rounded p-0.5 cursor-pointer"
                  title="Paragraph Spacing & Indentation Settings"
                >
                  <ArrowDownRight className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            {/* Group 4: Compact Responsive Styles Gallery + More Popover (Zero Clipping!) */}
            <div className="flex flex-col justify-between px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1 px-1 py-0.5 bg-secondary/30 rounded-lg border border-border/50">
                {WORD_STYLES.slice(0, 4).map((style) => {
                  const isStyleActive =
                    (style.id === 'Normal' && activeFormatting.blockTag === 'p') ||
                    (style.id === 'Heading1' && activeFormatting.blockTag === 'h1') ||
                    (style.id === 'Heading2' && activeFormatting.blockTag === 'h2') ||
                    (style.id === 'Heading3' && activeFormatting.blockTag === 'h3');
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => EditorEngine.setBlockStyle(style.tag)}
                      className={`flex flex-col items-center justify-center px-1.5 py-1 rounded-md border transition-all shrink-0 w-[54px] text-left group cursor-pointer ${
                        isStyleActive
                          ? 'bg-card border-blue-600 ring-1 ring-blue-500/40 shadow-xs'
                          : 'bg-card border-border hover:border-blue-500 hover:shadow-xs'
                      }`}
                      title={`${style.name} (${style.desc})`}
                    >
                      <span
                        className={`text-[11px] font-serif leading-none truncate ${
                          style.name.includes('Heading 1')
                            ? 'text-blue-600 font-bold'
                            : style.name.includes('Heading 2')
                            ? 'text-blue-500 font-semibold'
                            : 'text-foreground'
                        }`}
                      >
                        {style.sample}
                      </span>
                      <span className="text-[9px] text-muted-foreground group-hover:text-foreground mt-0.5 truncate max-w-[48px]">
                        {style.name}
                      </span>
                    </button>
                  );
                })}

                {/* More Styles Expandable Gallery Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      className="h-11 px-1.5 rounded-md border border-border/60 bg-card hover:bg-secondary flex flex-col items-center justify-center text-[9px] text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Expand All Document Styles"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>More</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-72 p-2 grid grid-cols-2 gap-1.5">
                    {WORD_STYLES.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => EditorEngine.setBlockStyle(style.tag)}
                        className="p-2 rounded-lg border border-border/70 bg-secondary/20 hover:border-blue-500 hover:bg-blue-500/5 text-left transition-colors cursor-pointer"
                      >
                        <div className={`text-xs font-serif ${style.tag === 'h1' ? 'font-bold text-blue-600' : style.tag === 'blockquote' ? 'italic text-amber-600' : ''}`}>
                          {style.name}
                        </div>
                        <div className="text-[10px] text-muted-foreground">{style.desc} &bull; {style.font}</div>
                      </button>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none text-center">Styles</span>
            </div>

            {/* Group 5: Editing (100% Visible on 1280px & 1440px!) */}
            <div className="flex flex-col justify-between px-1.5 shrink-0">
              <div className="flex-1 flex flex-col justify-center gap-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setFindReplace({ isOpen: true })}
                  className="h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  title="Find text in document (Ctrl+F)"
                >
                  <Search className="h-3 w-3 text-blue-500" />
                  <span>Find</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setFindReplace({ isOpen: true })}
                  className="h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  title="Replace text in document (Ctrl+H)"
                >
                  <Replace className="h-3 w-3 text-emerald-500" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement;
                    if (editor) {
                      const range = document.createRange();
                      range.selectNodeContents(editor);
                      const sel = window.getSelection();
                      sel?.removeAllRanges();
                      sel?.addRange(range);
                      toast.info('Selected all document content');
                    }
                  }}
                  className="h-6 px-1.5 rounded hover:bg-secondary flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  title="Select All (Ctrl+A)"
                >
                  <Check className="h-3 w-3 text-purple-500" />
                  <span>Select All</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none text-center">Editing</span>
            </div>
          </div>
        )}



        {/* ── 2. INSERT TAB (SIMPLIFIED MODE) ── */}
        {activeRibbonTab === 'insert' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            {/* Table Dropdown with Grid Picker */}
            <div ref={tablePickerRef} className="relative">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowTablePicker(!showTablePicker)}
                className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
              >
                <TableIcon className="h-3.5 w-3.5 text-primary" />
                <span>Table</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>

              {showTablePicker && (
                <div className="absolute top-9 left-0 z-50 w-44 min-w-[176px] p-3 rounded-xl bg-card border border-border shadow-2xl space-y-2 animate-in fade-in-50 zoom-in-95 duration-100">
                  <div className="text-[11px] font-semibold text-foreground">
                    Insert Table: {tableGridHover.rows} × {tableGridHover.cols}
                  </div>
                  <div className="grid grid-cols-6 gap-1 p-1 bg-secondary/30 rounded-lg">
                    {Array.from({ length: 6 }).map((_, r) =>
                      Array.from({ length: 6 }).map((__, c) => {
                        const isHovered = r < tableGridHover.rows && c < tableGridHover.cols;
                        return (
                          <div
                            key={`${r}-${c}`}
                            onMouseEnter={() => setTableGridHover({ rows: r + 1, cols: c + 1 })}
                            onClick={() => handleInsertTableClick(r + 1, c + 1)}
                            className={`h-4 w-4 rounded-xs border cursor-pointer transition-colors ${
                              isHovered
                                ? 'bg-blue-500 border-blue-600'
                                : 'bg-card border-border hover:border-blue-400'
                            }`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsInsertImageOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
              <span>Pictures</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsShapesOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Shapes className="h-3.5 w-3.5 text-indigo-500" />
              <span>Shapes</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsChartOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <PieChart className="h-3.5 w-3.5 text-amber-500" />
              <span>Chart</span>
            </Button>

            <div className="h-4 w-px bg-border/60 mx-0.5" />

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsInsertLinkOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Link2 className="h-3.5 w-3.5 text-blue-500" />
              <span>Link</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => EditorEngine.insertPageBreak()}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <SplitSquareVertical className="h-3.5 w-3.5 text-slate-500" />
              <span>Page Break</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                EditorEngine.insertTextBox();
                toast.success('Inserted Text Box');
              }}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Type className="h-3.5 w-3.5 text-blue-500" />
              <span>Text Box</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                EditorEngine.insertWordArt('Stylized WordArt Title');
                toast.success('Inserted WordArt');
              }}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>WordArt</span>
            </Button>

            <div className="h-4 w-px bg-border/60 mx-0.5" />

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingHeaderOrFooterTarget('header');
                toast.info('Editing Document Header');
              }}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Sliders className="h-3.5 w-3.5 text-indigo-500" />
              <span>Header</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingHeaderOrFooterTarget('footer');
                toast.info('Editing Document Footer');
              }}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Sliders className="h-3.5 w-3.5 text-indigo-400 rotate-180" />
              <span>Footer</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                EditorEngine.insertPageNumber();
                syncEditorToStore();
                toast.success('Inserted dynamic Page Number marker');
              }}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <span className="font-mono text-xs font-bold text-amber-500">[#]</span>
              <span>Page No.</span>
            </Button>

            <div className="h-4 w-px bg-border/60 mx-0.5" />

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsEquationsOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Sigma className="h-3.5 w-3.5 text-purple-500" />
              <span>Equation</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsSymbolsOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <span className="font-serif font-bold text-xs text-rose-500">Ω</span>
              <span>Symbol</span>
            </Button>
          </div>
        )}

        {/* ── 2. INSERT TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'insert' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Pages */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsCoverPageOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Styled Cover Page"
                >
                  <FilePlus className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Cover Page</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.insertPageBreak();
                    syncEditorToStore();
                    toast.success('Inserted Page Break');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Page Break (Ctrl+Enter)"
                >
                  <SplitSquareVertical className="h-5 w-5 text-indigo-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Page Break</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Pages</span>
            </div>

            {/* Group 2: Tables */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <div ref={tablePickerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setShowTablePicker(!showTablePicker)}
                    className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                    title="Insert Table Grid"
                  >
                    <TableIcon className="h-5 w-5 text-blue-600 mb-0.5" />
                    <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                      Table <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </span>
                  </button>

                  {showTablePicker && (
                    <div className="absolute top-14 left-0 z-50 w-44 min-w-[176px] p-3 rounded-xl bg-card border border-border shadow-2xl space-y-2 animate-in fade-in-50 zoom-in-95 duration-100">
                      <div className="text-[11px] font-semibold text-foreground">
                        Insert Table: {tableGridHover.rows} × {tableGridHover.cols}
                      </div>
                      <div className="grid grid-cols-6 gap-1 p-1 bg-secondary/30 rounded-lg">
                        {Array.from({ length: 6 }).map((_, r) =>
                          Array.from({ length: 6 }).map((__, c) => {
                            const isHovered = r < tableGridHover.rows && c < tableGridHover.cols;
                            return (
                              <div
                                key={`${r}-${c}`}
                                onMouseEnter={() => setTableGridHover({ rows: r + 1, cols: c + 1 })}
                                onClick={() => handleInsertTableClick(r + 1, c + 1)}
                                className={`h-4 w-4 rounded-xs border cursor-pointer transition-colors ${
                                  isHovered
                                    ? 'bg-blue-500 border-blue-600'
                                    : 'bg-card border-border hover:border-blue-400'
                                }`}
                              />
                            );
                          })
                        )}
                      </div>
                      <div className="pt-1 border-t border-border/50">
                        <button
                          type="button"
                          onClick={() => {
                            setShowTablePicker(false);
                            setIsTextToTableOpen(true);
                          }}
                          className="w-full text-left text-[11px] px-2 py-1 rounded hover:bg-secondary text-blue-600 font-medium cursor-pointer"
                        >
                          Convert Text to Table...
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Tables</span>
            </div>

            {/* Group 3: Illustrations */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsInsertImageOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Pictures from disk or URL"
                >
                  <ImageIcon className="h-5 w-5 text-emerald-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Pictures</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsShapesOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Vector Shapes"
                >
                  <Shapes className="h-5 w-5 text-indigo-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Shapes</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsChartOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Visual Charts"
                >
                  <PieChart className="h-5 w-5 text-amber-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Chart</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Illustrations</span>
            </div>

            {/* Group 4: Links */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsInsertLinkOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Hyperlink (Ctrl+K)"
                >
                  <Link2 className="h-5 w-5 text-sky-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.saveSelection();
                    setIsBookmarkModalOpen(true);
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Manage Document Bookmarks"
                >
                  <Bookmark className="h-5 w-5 text-rose-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Bookmark</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Links</span>
            </div>

            {/* Group 5: Header & Footer */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingHeaderOrFooterTarget('header');
                    toast.info('Editing Document Header');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Edit Document Header"
                >
                  <Sliders className="h-5 w-5 text-indigo-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Header</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingHeaderOrFooterTarget('footer');
                    toast.info('Editing Document Footer');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Edit Document Footer"
                >
                  <Sliders className="h-5 w-5 text-indigo-400 rotate-180 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Footer</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.insertPageNumber();
                    syncEditorToStore();
                    toast.success('Inserted dynamic Page Number marker');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Page Number"
                >
                  <span className="font-mono text-base font-bold text-amber-500 leading-none mb-0.5">[#]</span>
                  <span className="text-[11px] font-medium leading-none">Page No.</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Header &amp; Footer</span>
            </div>

            {/* Group 6: Text */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.insertTextBox();
                    syncEditorToStore();
                    toast.success('Inserted Text Box');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Callout Text Box"
                >
                  <Type className="h-5 w-5 text-blue-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Text Box</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.insertWordArt('Stylized WordArt Title');
                    syncEditorToStore();
                    toast.success('Inserted WordArt');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert WordArt Heading"
                >
                  <Sparkles className="h-5 w-5 text-amber-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">WordArt</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.insertHorizontalRule();
                    syncEditorToStore();
                    toast.success('Inserted Horizontal Line');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Horizontal Divider Line"
                >
                  <Minus className="h-5 w-5 text-slate-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Line</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Text</span>
            </div>

            {/* Group 7: Symbols */}
            <div className="flex flex-col justify-between items-center px-1.5 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsEquationsOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Math Equation"
                >
                  <Sigma className="h-5 w-5 text-purple-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Equation</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsSymbolsOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Special Symbol"
                >
                  <span className="font-serif font-bold text-base leading-none text-rose-500 mb-0.5">Ω</span>
                  <span className="text-[11px] font-medium leading-none">Symbol</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Symbols</span>
            </div>
          </div>
        )}



        {/* ── 3. DRAW TAB (CLASSIC INK LAYER) ── */}
        {activeRibbonTab === 'draw' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Drawing Tools */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDrawTool({ tool: 'select' })}
                  className={`flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md text-xs cursor-pointer transition-colors ${
                    drawTool.tool === 'select' ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40 font-semibold' : 'hover:bg-secondary text-foreground'
                  }`}
                  title="Return to Normal Text Selection"
                >
                  <Type className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] leading-none">Text Cursor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawTool({ tool: 'pen', size: 3 })}
                  className={`flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md text-xs cursor-pointer transition-colors ${
                    drawTool.tool === 'pen' ? 'bg-blue-600/15 text-blue-600 ring-1 ring-blue-500/40 font-semibold' : 'hover:bg-secondary text-foreground'
                  }`}
                  title="Freehand Pen Ink"
                >
                  <PenTool className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] leading-none">Ink Pen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawTool({ tool: 'highlighter', color: '#facc15', size: 14 })}
                  className={`flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md text-xs cursor-pointer transition-colors ${
                    drawTool.tool === 'highlighter' ? 'bg-amber-500/20 text-amber-600 ring-1 ring-amber-500/40 font-semibold' : 'hover:bg-secondary text-foreground'
                  }`}
                  title="Freehand Highlighter Marker"
                >
                  <Highlighter className="h-5 w-5 text-amber-500 mb-0.5" />
                  <span className="text-[11px] leading-none">Highlighter</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawTool({ tool: 'eraser' })}
                  className={`flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md text-xs cursor-pointer transition-colors ${
                    drawTool.tool === 'eraser' ? 'bg-rose-500/15 text-rose-600 ring-1 ring-rose-500/40 font-semibold' : 'hover:bg-secondary text-rose-500'
                  }`}
                  title="Click Any Stroke to Erase"
                >
                  <Eraser className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] leading-none">Stroke Eraser</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Ink Tools</span>
            </div>

            {/* Group 2: Colors & Thickness */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex flex-col justify-center gap-1.5">
                <div className="flex items-center gap-1.5">
                  {['#0f172a', '#2563eb', '#dc2626', '#059669', '#facc15', '#7c3aed'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setDrawTool({ color: col })}
                      className={`h-5 w-5 rounded-full border border-border transition-transform cursor-pointer ${
                        drawTool.color === col ? 'scale-125 ring-2 ring-blue-500' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: col }}
                      title={`Ink Color ${col}`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-center gap-1 text-[10px]">
                  {[2, 4, 7].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setDrawTool({ size: sz })}
                      className={`px-2 py-0.5 rounded border cursor-pointer ${
                        drawTool.size === sz ? 'bg-blue-600 text-white border-blue-600' : 'bg-secondary/40 border-border text-muted-foreground'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Color &amp; Nib</span>
            </div>

            {/* Group 3: Canvas Actions */}
            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center">
                <button
                  type="button"
                  onClick={clearInkStrokes}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-rose-500/10 text-xs text-rose-500 transition-colors cursor-pointer"
                  title="Clear All Freehand Ink Drawings"
                >
                  <Trash2 className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Clear Ink</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Manage Ink</span>
            </div>
          </div>
        )}



        {/* ── 4. DESIGN TAB ── */}
        {activeRibbonTab === 'design' && (
          <div className="flex items-center gap-2">
            {/* Themes Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div className="flex items-center gap-1.5 px-2.5 h-8 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer">
                  <Palette className="h-4 w-4 text-primary" />
                  <span>Document Themes</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-48">
                {DOCUMENT_THEMES.map((thm) => (
                  <DropdownMenuItem key={thm.id} onClick={() => setTheme(thm)}>
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: thm.primaryColor }} />
                      <span>{thm.name}</span>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Watermark Dialog Trigger */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsWatermarkOpen(true)}
              className="h-8 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <span className="font-bold text-xs uppercase text-amber-500">Watermark</span>
            </Button>

            {/* Page Color */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div className="flex items-center gap-1.5 px-2.5 h-8 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer">
                  <span>Page Color</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="p-2 w-48 text-xs">
                <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Page Theme (WPS & Office)
                </div>
                <div className="space-y-1">
                  {[
                    { id: 'light' as const, label: 'Standard White', color: '#ffffff' },
                    { id: 'eye-protection' as const, label: 'WPS Eye Protection (Green)', color: '#c7edcc' },
                    { id: 'sepia' as const, label: 'Parchment / Sepia', color: '#fbf0d9' },
                    { id: 'dark' as const, label: 'Night Dark Mode', color: '#18181b' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPaperTheme(t.id)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-secondary text-left transition-colors cursor-pointer"
                    >
                      <div
                        className="h-4 w-4 rounded-full border border-border/80 shrink-0"
                        style={{ backgroundColor: t.color }}
                      />
                      <span className="text-xs truncate">{t.label}</span>
                    </button>
                  ))}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        {/* ── 5. LAYOUT TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'layout' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Page Setup */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1.5">
                {/* Margins */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer">
                      <Sliders className="h-5 w-5 text-indigo-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        Margins <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-52">
                    <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.normal)}>
                      <div className="flex flex-col">
                        <span className="font-semibold">Normal</span>
                        <span className="text-[10px] text-muted-foreground">Top/Bottom: 25.4mm &bull; Left/Right: 25.4mm</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.narrow)}>
                      <div className="flex flex-col">
                        <span className="font-semibold">Narrow</span>
                        <span className="text-[10px] text-muted-foreground">Top/Bottom: 12.7mm &bull; Left/Right: 12.7mm</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.moderate)}>
                      <div className="flex flex-col">
                        <span className="font-semibold">Moderate</span>
                        <span className="text-[10px] text-muted-foreground">Top/Bottom: 25.4mm &bull; Left/Right: 19.1mm</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.wide)}>
                      <div className="flex flex-col">
                        <span className="font-semibold">Wide</span>
                        <span className="text-[10px] text-muted-foreground">Top/Bottom: 25.4mm &bull; Left/Right: 50.8mm</span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Orientation */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer capitalize">
                      <FileText className="h-5 w-5 text-blue-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        {currentTab?.metadata.orientation} <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-32">
                    <DropdownMenuItem onClick={() => setOrientation('portrait')}>Portrait</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setOrientation('landscape')}>Landscape</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Size */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer">
                      <FilePlus className="h-5 w-5 text-emerald-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        {currentTab?.metadata.pageSize} <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-48">
                    {Object.entries(PAGE_DIMENSIONS).map(([k, dim]) => (
                      <DropdownMenuItem key={k} onClick={() => setPageSize(k as PageSize)}>
                        {dim.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Columns */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer">
                      <Columns className="h-5 w-5 text-amber-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        {currentTab?.metadata.columns || 1} Col <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-32">
                    <DropdownMenuItem onClick={() => setColumns(1)}>One Column</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setColumns(2)}>Two Columns</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setColumns(3)}>Three Columns</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Breaks Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer">
                      <SplitSquareVertical className="h-5 w-5 text-sky-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        Breaks <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-44 text-xs">
                    <DropdownMenuItem
                      onClick={() => {
                        EditorEngine.insertPageBreak();
                        syncEditorToStore();
                        toast.success('Inserted Page Break');
                      }}
                    >
                      Page Break
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        EditorEngine.insertColumnBreak();
                        syncEditorToStore();
                        toast.success('Inserted Column Break');
                      }}
                    >
                      Column Break
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        EditorEngine.insertSectionBreak();
                        syncEditorToStore();
                        toast.success('Inserted Section Break');
                      }}
                    >
                      Section Break (Next)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Page Setup</span>
            </div>

            {/* Group 2: Page Background */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsWatermarkOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="Document Watermark"
                >
                  <Layers className="h-5 w-5 text-amber-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Watermark</span>
                </button>

                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer">
                      <Palette className="h-5 w-5 text-emerald-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        Page Color <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="p-2 w-48 text-xs">
                    {[
                      { id: 'light' as const, label: 'Standard White', color: '#ffffff' },
                      { id: 'eye-protection' as const, label: 'WPS Eye Comfort', color: '#c7edcc' },
                      { id: 'sepia' as const, label: 'Parchment / Sepia', color: '#fbf0d9' },
                      { id: 'dark' as const, label: 'Night Paper', color: '#18181b' },
                    ].map((t) => (
                      <DropdownMenuItem key={t.id} onClick={() => setPaperTheme(t.id)} className="gap-2">
                        <span className="h-3.5 w-3.5 rounded-full border border-border" style={{ backgroundColor: t.color }} />
                        <span>{t.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  onClick={() => setIsPageBorderOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="Page Borders & Frames"
                >
                  <Frame className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Borders</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Background</span>
            </div>

            {/* Group 3: Guides & Spacing */}
            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <Button
                  variant={showRuler ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleRuler}
                  className="h-8 text-xs gap-1"
                >
                  <span>Ruler</span>
                </Button>
                <Button
                  variant={showGridlines ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleGridlines}
                  className="h-8 text-xs gap-1"
                >
                  <span>Gridlines</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsParagraphModalOpen(true)}
                  className="h-8 text-xs gap-1"
                >
                  <Sliders className="h-3.5 w-3.5 text-blue-500" />
                  <span>Spacing</span>
                </Button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Paragraph &amp; Guides</span>
            </div>
          </div>
        )}



        {/* ── 5. LAYOUT TAB (SIMPLIFIED MODE) ── */}
        {activeRibbonTab === 'layout' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            {/* Page Margins */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div className="flex items-center gap-1 px-2 h-7 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer">
                  <span>Margins: {currentTab?.metadata.margins.name}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52">
                <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.normal)}>
                  <div className="flex flex-col">
                    <span className="font-semibold">Normal</span>
                    <span className="text-[10px] text-muted-foreground">Top/Bottom: 25.4mm &bull; Left/Right: 25.4mm</span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.narrow)}>
                  <div className="flex flex-col">
                    <span className="font-semibold">Narrow</span>
                    <span className="text-[10px] text-muted-foreground">Top/Bottom: 12.7mm &bull; Left/Right: 12.7mm</span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.moderate)}>
                  <div className="flex flex-col">
                    <span className="font-semibold">Moderate</span>
                    <span className="text-[10px] text-muted-foreground">Top/Bottom: 25.4mm &bull; Left/Right: 19.1mm</span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setMargins(MARGIN_PRESETS.wide)}>
                  <div className="flex flex-col">
                    <span className="font-semibold">Wide</span>
                    <span className="text-[10px] text-muted-foreground">Top/Bottom: 25.4mm &bull; Left/Right: 50.8mm</span>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Page Orientation */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div className="flex items-center gap-1 px-2 h-7 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer capitalize">
                  <span>{currentTab?.metadata.orientation}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-32">
                <DropdownMenuItem onClick={() => setOrientation('portrait')}>Portrait</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setOrientation('landscape')}>Landscape</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Page Size */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div className="flex items-center gap-1 px-2 h-7 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer">
                  <span>Size: {currentTab?.metadata.pageSize}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-48">
                {Object.entries(PAGE_DIMENSIONS).map(([k, dim]) => (
                  <DropdownMenuItem key={k} onClick={() => setPageSize(k as PageSize)}>
                    {dim.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Columns */}
            <DropdownMenu>
              <DropdownMenuTrigger>
                <div className="flex items-center gap-1 px-2 h-7 text-xs rounded-md bg-secondary/50 border border-border/60 hover:bg-secondary cursor-pointer">
                  <Columns className="h-3 w-3" />
                  <span>Columns: {currentTab?.metadata.columns || 1}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-32">
                <DropdownMenuItem onClick={() => setColumns(1)}>One Column</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setColumns(2)}>Two Columns</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setColumns(3)}>Three Columns</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        {/* ── 6. REFERENCES TAB (SIMPLIFIED MODE) ── */}
        {activeRibbonTab === 'references' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            <Button variant="ghost" size="sm" onClick={handleInsertTOC} className="h-7 px-2 text-xs gap-1.5 text-blue-600 dark:text-blue-400 font-medium">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Table of Contents</span>
            </Button>
            <div className="h-5 w-px bg-border/60 mx-0.5" />
            <Button variant="ghost" size="sm" onClick={handleInsertFootnote} className="h-7 px-2 text-xs gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
              <Footprints className="h-3.5 w-3.5" />
              <span>Insert Footnote</span>
            </Button>
            <div className="h-5 w-px bg-border/60 mx-0.5" />
            <Button variant="ghost" size="sm" onClick={() => setIsCitationsOpen(true)} className="h-7 px-2 text-xs gap-1.5 text-purple-600 dark:text-purple-400 font-medium">
              <BookMarked className="h-3.5 w-3.5" />
              <span>Citations &amp; Bibliography</span>
            </Button>
          </div>
        )}

        {/* ── 6. REFERENCES TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'references' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Table of Contents */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleInsertTOC}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Table of Contents from headings"
                >
                  <BookOpen className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Insert TOC</span>
                </button>
                <button
                  type="button"
                  onClick={handleUpdateTOC}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Update Existing Table of Contents Page Numbers"
                >
                  <History className="h-5 w-5 text-sky-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Update TOC</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Table of Contents</span>
            </div>

            {/* Group 2: Footnotes & Endnotes */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleInsertFootnote}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert Footnote or Endnote (Ctrl+Alt+F)"
                >
                  <Footprints className="h-5 w-5 text-emerald-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Footnote / Endnote</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Notes</span>
            </div>

            {/* Group 3: Citations & Bibliography */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsCitationsOpen(true)}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Manage Citations & Bibliography"
                >
                  <BookMarked className="h-5 w-5 text-purple-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Citations &amp; Bib</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Citations</span>
            </div>

            {/* Group 4: Bookmarks */}
            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    EditorEngine.saveSelection();
                    setIsBookmarkModalOpen(true);
                  }}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Insert & Jump to Cross-Reference Bookmarks"
                >
                  <Bookmark className="h-5 w-5 text-rose-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Bookmarks</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Navigation</span>
            </div>
          </div>
        )}

        {/* ── 7. MAILINGS TAB (CLASSIC GROUPS) ── */}
        {activeRibbonTab === 'mailings' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center">
                <button
                  type="button"
                  onClick={() => setIsMailMergeOpen(true)}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer"
                >
                  <Mail className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] leading-none">Mail Merge Wizard</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Start Mail Merge</span>
            </div>

            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <Button variant="outline" size="sm" className="h-8 text-xs gap-1">
                      <span>Insert Merge Field</span>
                      <ChevronDown className="h-3 w-3 opacity-60" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-44 text-xs">
                    <DropdownMenuItem onClick={() => EditorEngine.execCommand('insertText', '{{FirstName}}')}>
                      {'{{FirstName}}'}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => EditorEngine.execCommand('insertText', '{{LastName}}')}>
                      {'{{LastName}}'}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => EditorEngine.execCommand('insertText', '{{Company}}')}>
                      {'{{Company}}'}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => EditorEngine.execCommand('insertText', '{{Email}}')}>
                      {'{{Email}}'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Write &amp; Insert Fields</span>
            </div>

            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center gap-1.5">
                <Button
                  variant={mailMerge.active ? 'default' : 'ghost'}
                  size="sm"
                  onClick={toggleMailMergePreview}
                  className={`h-8 px-2 text-xs gap-1.5 ${mailMerge.active ? 'bg-indigo-600 text-white' : ''}`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview Results</span>
                </Button>

                {mailMerge.active && (
                  <div className="flex items-center gap-1 bg-secondary/40 border border-border/60 rounded-md p-0.5 text-xs">
                    <Button variant="ghost" size="sm" onClick={prevMailMergeRecord} className="h-7 w-7 p-0">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="font-mono px-2 text-[11px]">
                      {mailMerge.currentRecordIndex + 1} / {mailMerge.recipients.length}
                    </span>
                    <Button variant="ghost" size="sm" onClick={nextMailMergeRecord} className="h-7 w-7 p-0">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Preview Results</span>
            </div>
          </div>
        )}

        {/* ── 8. REVIEW TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'review' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Proofing */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsSpellingOpen(true)}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="Check Spelling & Grammar"
                >
                  <Check className="h-5 w-5 text-emerald-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Spelling</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsWordCountOpen(true)}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="Word Count & Statistics"
                >
                  <FileText className="h-5 w-5 text-indigo-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Word Count</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleReadAloud}
                  className={`flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer ${isReadingAloud ? 'bg-rose-500/10 text-rose-600' : ''}`}
                  title="Read Aloud"
                >
                  {isReadingAloud ? <VolumeX className="h-5 w-5 text-rose-600 mb-0.5 animate-pulse" /> : <Volume2 className="h-5 w-5 text-emerald-500 mb-0.5" />}
                  <span className="text-[11px] font-medium leading-none">{isReadingAloud ? 'Stop' : 'Read Aloud'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsTranslateOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="WPS Smart Translator"
                >
                  <Languages className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Translate</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Proofing &amp; Language</span>
            </div>

            {/* Group 2: Comments */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleAddCommentQuick}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="New Comment"
                >
                  <MessageSquare className="h-5 w-5 text-blue-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">New Comment</span>
                </button>

                <button
                  type="button"
                  onClick={toggleCommentsSidebar}
                  className={`flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer ${showCommentsSidebar ? 'bg-secondary' : ''}`}
                  title="Show/Hide Comments Pane"
                >
                  <MessageSquare className="h-5 w-5 text-muted-foreground mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Show Pane</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Comments</span>
            </div>

            {/* Group 3: Tracking & Protection */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleTrackChanges}
                  className={`flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer ${trackChangesEnabled ? 'bg-emerald-600 text-white hover:bg-emerald-700' : ''}`}
                  title="Toggle Track Changes"
                >
                  <History className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Track Changes</span>
                </button>

                <button
                  type="button"
                  onClick={acceptAllChanges}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-emerald-600 cursor-pointer"
                  title="Accept All Revisions"
                >
                  <CheckCheck className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Accept All</span>
                </button>

                <button
                  type="button"
                  onClick={rejectAllChanges}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-rose-500/10 text-xs text-rose-500 cursor-pointer"
                  title="Reject All Logged Revisions"
                >
                  <X className="h-5 w-5 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Reject All</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsProtectOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground cursor-pointer"
                  title="Protect Document with Password"
                >
                  <ShieldAlert className="h-5 w-5 text-amber-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Protect</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Tracking &amp; Protect</span>
            </div>
          </div>
        )}



        {/* ── 8. REVIEW TAB (SIMPLIFIED MODE) ── */}
        {activeRibbonTab === 'review' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsSpellingOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span>Spelling</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsWordCountOpen(true)}
              className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
            >
              <FileText className="h-3.5 w-3.5 text-indigo-500" />
              <span>Word Count</span>
            </Button>

            <Button
              variant={isReadingAloud ? 'default' : 'ghost'}
              size="sm"
              onClick={handleToggleReadAloud}
              className={`h-7 px-2 text-xs gap-1 ${isReadingAloud ? 'bg-rose-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {isReadingAloud ? <VolumeX className="h-3.5 w-3.5 animate-pulse" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-500" />}
              <span>{isReadingAloud ? 'Stop' : 'Read Aloud'}</span>
            </Button>

            <div className="h-4 w-px bg-border/60 mx-0.5" />

            <Button variant="ghost" size="sm" onClick={handleAddCommentQuick} className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground">
              <MessageSquare className="h-3.5 w-3.5 text-blue-500" />
              <span>Comment</span>
            </Button>

            <Button
              variant={trackChangesEnabled ? 'default' : 'ghost'}
              size="sm"
              onClick={toggleTrackChanges}
              className={`h-7 px-2 text-xs gap-1 ${trackChangesEnabled ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Tracking</span>
            </Button>

            <Button variant="ghost" size="sm" onClick={() => setIsProtectOpen(true)} className="h-7 px-2 text-xs gap-1 text-amber-600 hover:bg-amber-500/10">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Protect</span>
            </Button>
          </div>
        )}

        {/* ── 9. VIEW TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'view' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: Document Views */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <Button
                  variant={viewMode === 'print' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('print')}
                  className="h-12 flex-col px-2.5 text-xs gap-1"
                >
                  <FileText className="h-4 w-4 text-blue-600" />
                  <span>Print Layout</span>
                </Button>
                <Button
                  variant={viewMode === 'read' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('read')}
                  className="h-12 flex-col px-2.5 text-xs gap-1"
                >
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                  <span>Read Mode</span>
                </Button>
                <Button
                  variant={viewMode === 'web' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('web')}
                  className="h-12 flex-col px-2.5 text-xs gap-1"
                >
                  <Globe className="h-4 w-4 text-purple-600" />
                  <span>Web Layout</span>
                </Button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Views</span>
            </div>

            {/* Group 2: Show */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <Button
                  variant={showRuler ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleRuler}
                  className="h-8 text-xs gap-1"
                >
                  <span>Ruler</span>
                </Button>

                <Button
                  variant={showGridlines ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleGridlines}
                  className="h-8 text-xs gap-1"
                >
                  <span>Gridlines</span>
                </Button>

                <Button
                  variant={showNavigationPane ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleNavigationPane}
                  className="h-8 text-xs gap-1"
                >
                  <span>Navigation</span>
                </Button>

                <Button
                  variant={showCommentsSidebar ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleCommentsSidebar}
                  className="h-8 text-xs gap-1"
                >
                  <span>Comments</span>
                </Button>

                <Button
                  variant={showFormattingMarks ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={toggleFormattingMarks}
                  className="h-8 text-xs font-mono font-bold"
                  title="Show formatting marks (¶)"
                >
                  ¶
                </Button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Show / Hide</span>
            </div>

            {/* Group 3: Zoom */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1.5">
                <div className="flex items-center gap-1 bg-secondary/40 border border-border/60 rounded-md p-0.5">
                  <Button variant="ghost" size="sm" onClick={() => setZoomLevel(Math.max(50, zoomLevel - 15))} className="h-7 w-7 p-0">
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs font-semibold px-2 min-w-[46px] text-center">{zoomLevel}%</span>
                  <Button variant="ghost" size="sm" onClick={() => setZoomLevel(Math.min(200, zoomLevel + 15))} className="h-7 w-7 p-0">
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <Button variant="outline" size="sm" onClick={() => setZoomLevel(100)} className="h-8 text-xs">
                  100%
                </Button>

                <Button
                  variant={paperTheme === 'eye-protection' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    const nextTheme = paperTheme === 'eye-protection' ? 'light' : 'eye-protection';
                    setPaperTheme(nextTheme);
                    toast.success(nextTheme === 'eye-protection' ? 'WPS Eye Comfort mode enabled' : 'Standard paper restored');
                  }}
                  className={`h-8 text-xs gap-1 ${paperTheme === 'eye-protection' ? 'bg-[#c7edcc] text-emerald-950 font-medium' : ''}`}
                >
                  <span>👁️ Eye Comfort</span>
                </Button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Zoom &amp; Display</span>
            </div>
          </div>
        )}



        {/* ── 9. VIEW TAB (SIMPLIFIED MODE) ── */}
        {activeRibbonTab === 'view' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            <div className="flex items-center gap-0.5 bg-secondary/40 border border-border/60 rounded-md p-0.5">
              <Button
                variant={viewMode === 'print' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('print')}
                className="h-6 text-xs px-2"
              >
                Print
              </Button>
              <Button
                variant={viewMode === 'read' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('read')}
                className="h-6 text-xs px-2"
              >
                Read
              </Button>
              <Button
                variant={viewMode === 'web' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('web')}
                className="h-6 text-xs px-2"
              >
                Web
              </Button>
            </div>

            <div className="h-4 w-px bg-border/60 mx-0.5" />

            <Button
              variant={showNavigationPane ? 'secondary' : 'ghost'}
              size="sm"
              onClick={toggleNavigationPane}
              className="h-7 text-xs px-2"
            >
              Navigation
            </Button>

            <Button
              variant={showRuler ? 'secondary' : 'ghost'}
              size="sm"
              onClick={toggleRuler}
              className="h-7 text-xs px-2"
            >
              Ruler
            </Button>

            <Button
              variant={showGridlines ? 'secondary' : 'ghost'}
              size="sm"
              onClick={toggleGridlines}
              className="h-7 text-xs px-2"
            >
              Gridlines
            </Button>

            <Button
              variant={showFormattingMarks ? 'secondary' : 'ghost'}
              size="sm"
              onClick={toggleFormattingMarks}
              className="h-7 text-xs font-mono font-bold px-2"
              title="Show formatting marks (¶)"
            >
              ¶
            </Button>

            <div className="h-4 w-px bg-border/60 mx-0.5" />

            <div className="flex items-center gap-1 bg-secondary/40 border border-border/60 rounded-md p-0.5">
              <Button variant="ghost" size="sm" onClick={() => setZoomLevel(Math.max(50, zoomLevel - 15))} className="h-6 w-6 p-0">
                <Minus className="h-3 w-3" />
              </Button>
              <span className="text-[11px] font-semibold px-1 min-w-[38px] text-center">{zoomLevel}%</span>
              <Button variant="ghost" size="sm" onClick={() => setZoomLevel(Math.min(200, zoomLevel + 15))} className="h-6 w-6 p-0">
                <Plus className="h-3 w-3" />
              </Button>
            </div>

            <Button
              variant={paperTheme === 'eye-protection' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => {
                const nextTheme = paperTheme === 'eye-protection' ? 'light' : 'eye-protection';
                setPaperTheme(nextTheme);
                toast.success(nextTheme === 'eye-protection' ? 'WPS Eye Comfort mode enabled' : 'Standard paper restored');
              }}
              className={`h-7 text-xs px-2 ${paperTheme === 'eye-protection' ? 'bg-[#c7edcc] text-emerald-950 font-medium' : ''}`}
            >
              <span>👁️ Eye Comfort</span>
            </Button>
          </div>
        )}

        {/* ── 10. DEVELOPER TAB ── */}
        {activeRibbonTab === 'developer' && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => EditorEngine.insertFormControl('text', 'Plain Text Field')}
              className="h-8 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <span>+ Plain Text Control</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => EditorEngine.insertFormControl('dropdown', 'Dropdown Select')}
              className="h-8 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <span>+ Dropdown Control</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => EditorEngine.insertFormControl('checkbox', 'Checkbox Field')}
              className="h-8 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <span>+ Checkbox Control</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => EditorEngine.insertFormControl('date')}
              className="h-8 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <span>+ Date Picker</span>
            </Button>
          </div>
        )}

        {/* ── 11. TOOLS TAB (SIMPLIFIED MODE) ── */}
        {activeRibbonTab === 'help' && ribbonMode === 'simplified' && (
          <div className="flex items-center gap-1.5 shrink-0 py-0.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (currentTab) FormatConverters.exportPdf(currentTab.content, currentTab.metadata);
              }}
              className="h-7 px-2 text-xs gap-1.5 text-rose-600 dark:text-rose-400 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
              title="Export to Adobe PDF"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </Button>
            <div className="h-5 w-px bg-border/60 mx-0.5" />
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (!currentTab) return;
                try {
                  toast.loading('Generating DOCX...');
                  const blob = await FormatConverters.exportDocx(currentTab.content, currentTab.metadata);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title.trim() || 'Document'}.docx`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.dismiss();
                  toast.success('Exported Word document (.docx)');
                } catch (err: any) {
                  toast.dismiss();
                  toast.error(`Export failed: ${err.message}`);
                }
              }}
              className="h-7 px-2 text-xs gap-1.5 text-blue-600 font-medium"
              title="Export Microsoft Word (.docx)"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Word (.docx)</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (!currentTab) return;
                const md = FormatConverters.exportMarkdown(currentTab.content);
                const blob = new Blob([md], { type: 'text/markdown' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${currentTab.title.trim() || 'Document'}.md`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success('Exported Markdown (.md)');
              }}
              className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              title="Export Markdown"
            >
              <span>Markdown (.md)</span>
            </Button>
            <div className="h-5 w-px bg-border/60 mx-0.5" />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsWordCountOpen(true)}
              className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              title="Word Count & Statistics"
            >
              <BarChart2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>Word Count</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsSpellingOpen(true)}
              className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              title="Spelling & Grammar Assistant"
            >
              <CheckCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>Spelling</span>
            </Button>
            <div className="h-5 w-px bg-border/60 mx-0.5" />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsProtectOpen(true)}
              className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              title="Protect Document (Read-Only Mode)"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
              <span>Protect</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsWatermarkOpen(true)}
              className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              title="Document Watermark"
            >
              <span>Watermark</span>
            </Button>
            <div className="h-5 w-px bg-border/60 mx-0.5" />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsKeyboardShortcutsOpen(true)}
              className="h-7 px-2 text-xs gap-1.5 text-blue-600 dark:text-blue-400 font-semibold"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Shortcuts</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsAboutOpen(true)}
              className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <HelpCircle className="h-3.5 w-3.5 text-sky-500" />
              <span>About</span>
            </Button>
          </div>
        )}

        {/* ── 11. TOOLS TAB (CLASSIC GROUPS MODE) ── */}
        {activeRibbonTab === 'help' && ribbonMode === 'classic' && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5">
            {/* Group 1: PDF Suite */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (currentTab) FormatConverters.exportPdf(currentTab.content, currentTab.metadata);
                  }}
                  className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs text-rose-600 dark:text-rose-400 font-semibold transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  title="Export to Adobe PDF"
                >
                  <Printer className="h-5 w-5 text-rose-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Export PDF</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">PDF Suite</span>
            </div>

            {/* Group 2: Document Export */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (!currentTab) return;
                    try {
                      toast.loading('Generating DOCX...');
                      const blob = await FormatConverters.exportDocx(currentTab.content, currentTab.metadata);
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${currentTab.title.trim() || 'Document'}.docx`;
                      a.click();
                      URL.revokeObjectURL(url);
                      toast.dismiss();
                      toast.success('Exported Word document (.docx)');
                    } catch (err: any) {
                      toast.dismiss();
                      toast.error(`Export failed: ${err.message}`);
                    }
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  title="Export Microsoft Word (.docx)"
                >
                  <FileText className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Word (.docx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!currentTab) return;
                    const md = FormatConverters.exportMarkdown(currentTab.content);
                    const blob = new Blob([md], { type: 'text/markdown' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${currentTab.title.trim() || 'Document'}.md`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success('Exported Markdown (.md)');
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  title="Export Markdown (.md)"
                >
                  <Download className="h-5 w-5 text-indigo-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Markdown</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Export Formats</span>
            </div>

            {/* Group 3: Proofing & Linguistics */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsWordCountOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Word Count & Statistics"
                >
                  <BarChart2 className="h-5 w-5 text-emerald-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Word Count</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSpellingOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Spelling & Grammar Assistant"
                >
                  <CheckCheck className="h-5 w-5 text-emerald-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Spelling</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTranslateOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="WPS Bilingual Translator"
                >
                  <Languages className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Translate</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTextToTableOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Convert Delimited Text to Formatted Table"
                >
                  <TableIcon className="h-5 w-5 text-indigo-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Text to Table</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">WPS Power Tools</span>
            </div>

            {/* Group 4: Document Security */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsProtectOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Protect Document (Read-Only Mode)"
                >
                  <ShieldAlert className="h-5 w-5 text-amber-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Protect</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsWatermarkOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Document Watermark"
                >
                  <Layers className="h-5 w-5 text-slate-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Watermark</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPageBorderOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all cursor-pointer"
                  title="Page Borders"
                >
                  <Frame className="h-5 w-5 text-blue-600 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Page Borders</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Security &amp; Frames</span>
            </div>

            {/* Group 5: Help & Shortcuts */}
            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsKeyboardShortcutsOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  title="Keyboard Shortcuts Reference"
                >
                  <Keyboard className="h-5 w-5 text-blue-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">Shortcuts</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAboutOpen(true)}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary text-xs text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  title="About Master Docs"
                >
                  <HelpCircle className="h-5 w-5 text-sky-500 mb-0.5" />
                  <span className="text-[11px] font-medium leading-none">About</span>
                </button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Help</span>
            </div>
          </div>
        )}



        {/* ── 12. CONTEXTUAL: TABLE DESIGN TAB ── */}
        {activeRibbonTab === 'table-design' && activeTable.tableElement && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5 text-xs">
            {/* Group 1: Table Style Presets */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1.5">
                {[
                  { name: 'Plain Grid', bg: '#ffffff', headerBg: '#f1f5f9', border: '#cbd5e1' },
                  { name: 'Corporate Blue', bg: '#f0f7ff', headerBg: '#1e40af', headerColor: '#ffffff', border: '#93c5fd' },
                  { name: 'Emerald Teal', bg: '#f0fdf4', headerBg: '#065f46', headerColor: '#ffffff', border: '#86efac' },
                  { name: 'Executive Dark', bg: '#fafafa', headerBg: '#18181b', headerColor: '#ffffff', border: '#d4d4d8' },
                  { name: 'Warm Amber', bg: '#fffbeb', headerBg: '#b45309', headerColor: '#ffffff', border: '#fcd34d' },
                ].map((style) => (
                  <button
                    key={style.name}
                    type="button"
                    onClick={() => {
                      if (activeTable.tableElement) {
                        activeTable.tableElement.style.borderCollapse = 'collapse';
                        activeTable.tableElement.style.width = '100%';
                        const rows = activeTable.tableElement.rows;
                        for (let r = 0; r < rows.length; r++) {
                          const isHeader = r === 0;
                          for (let c = 0; c < rows[r].cells.length; c++) {
                            const cell = rows[r].cells[c];
                            cell.style.border = `1px solid ${style.border}`;
                            cell.style.padding = '8px 12px';
                            if (isHeader) {
                              cell.style.backgroundColor = style.headerBg;
                              cell.style.color = style.headerColor || '#0f172a';
                              cell.style.fontWeight = 'bold';
                            } else {
                              cell.style.backgroundColor = r % 2 === 0 ? style.bg : '#ffffff';
                              cell.style.color = '#0f172a';
                            }
                          }
                        }
                        syncEditorToStore();
                        toast.success(`Applied "${style.name}" table style`);
                      }
                    }}
                    className="px-2 py-1.5 rounded-md border border-border/80 bg-secondary/40 hover:bg-secondary text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <div className="w-3 h-3 rounded-xs border border-border shrink-0" style={{ backgroundColor: style.headerBg }} />
                    <span>{style.name}</span>
                  </button>
                ))}
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Table Styles</span>
            </div>

            {/* Group 2: Shading & Borders */}
            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button
                      type="button"
                      className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs cursor-pointer"
                      title="Cell Shading Color"
                    >
                      <PaintBucket className="h-5 w-5 text-amber-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        Shading <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="p-2 w-48 text-xs">
                    <div className="text-[10px] font-semibold text-muted-foreground mb-1.5">Cell Shading Color</div>
                    <div className="grid grid-cols-5 gap-1.5 mb-2">
                      {['#ffffff', '#f1f5f9', '#fee2e2', '#fef3c7', '#dcfce7', '#dbeafe', '#ede9fe', '#fae8ff', '#f3f4f6', '#1e293b'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            if (activeTable.selectedCell) {
                              activeTable.selectedCell.style.backgroundColor = c;
                              if (c === '#1e293b') activeTable.selectedCell.style.color = '#ffffff';
                              else activeTable.selectedCell.style.color = 'inherit';
                              syncEditorToStore();
                              toast.success('Applied cell background');
                            }
                          }}
                          className="h-6 w-6 rounded border border-border hover:scale-110 transition-transform cursor-pointer"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        if (activeTable.selectedCell) {
                          activeTable.selectedCell.style.backgroundColor = 'transparent';
                          activeTable.selectedCell.style.color = 'inherit';
                          syncEditorToStore();
                        }
                      }}
                      className="cursor-pointer"
                    >
                      No Color (Transparent)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button
                      type="button"
                      className="flex flex-col items-center justify-center px-2.5 py-1 h-12 rounded-md hover:bg-secondary text-xs cursor-pointer"
                      title="Table Borders"
                    >
                      <Grid className="h-5 w-5 text-blue-500 mb-0.5" />
                      <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                        Borders <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-40 text-xs">
                    <DropdownMenuItem
                      onClick={() => {
                        if (activeTable.tableElement) {
                          const cells = activeTable.tableElement.querySelectorAll('td, th');
                          cells.forEach((c) => ((c as HTMLElement).style.border = '1px solid #cbd5e1'));
                          syncEditorToStore();
                          toast.success('Applied all borders');
                        }
                      }}
                    >
                      All Borders
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        if (activeTable.tableElement) {
                          activeTable.tableElement.style.border = '2px solid #334155';
                          syncEditorToStore();
                          toast.success('Applied outside border');
                        }
                      }}
                    >
                      Outside Borders
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        if (activeTable.tableElement) {
                          const cells = activeTable.tableElement.querySelectorAll('td, th');
                          cells.forEach((c) => ((c as HTMLElement).style.border = 'none'));
                          activeTable.tableElement.style.border = 'none';
                          syncEditorToStore();
                          toast.success('Removed borders');
                        }
                      }}
                    >
                      No Borders
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Shading &amp; Borders</span>
            </div>
          </div>
        )}

        {/* ── 13. CONTEXTUAL: TABLE LAYOUT TAB ── */}
        {activeRibbonTab === 'table-layout' && activeTable.tableElement && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5 text-xs">
            {/* Group 1: Rows & Columns */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex flex-col justify-center gap-0.5">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.addTableRowAbove(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Inserted row above');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                  >
                    <ArrowUp className="h-3 w-3 text-emerald-500" />
                    <span>+Row Above</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.addTableRowBelow(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Inserted row below');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                  >
                    <ArrowDown className="h-3 w-3 text-emerald-500" />
                    <span>+Row Below</span>
                  </Button>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.addTableColumnLeft(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Inserted column left');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                  >
                    <ArrowLeft className="h-3 w-3 text-blue-500" />
                    <span>+Col Left</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.addTableColumnRight(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Inserted column right');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                  >
                    <ArrowRight className="h-3 w-3 text-blue-500" />
                    <span>+Col Right</span>
                  </Button>
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Rows &amp; Columns</span>
            </div>

            {/* Group 2: Merge & Size */}
            <div className="flex flex-col justify-between items-center px-1.5 border-r border-border/50 shrink-0">
              <div className="flex-1 flex flex-col justify-center gap-0.5">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.mergeCellRight(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Merged with right cell');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                    title="Merge Current Cell Right"
                  >
                    <Merge className="h-3 w-3 text-indigo-500" />
                    <span>Merge Right</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.mergeCellDown(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Merged with cell below');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                    title="Merge Current Cell Down"
                  >
                    <ArrowDown className="h-3 w-3 text-indigo-500" />
                    <span>Merge Down</span>
                  </Button>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.selectedCell) {
                        EditorEngine.splitCell(activeTable.selectedCell);
                        syncEditorToStore();
                        toast.success('Split cell');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                    title="Split Merged Cell"
                  >
                    <Split className="h-3 w-3 text-amber-500" />
                    <span>Split Cell</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (activeTable.tableElement) {
                        EditorEngine.distributeTableColumns(activeTable.tableElement);
                        syncEditorToStore();
                        toast.success('Distributed columns equally');
                      }
                    }}
                    className="h-6 px-1.5 text-[11px] gap-1"
                    title="Distribute Column Widths Equally"
                  >
                    <Columns className="h-3 w-3 text-blue-500" />
                    <span>Distribute</span>
                  </Button>
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Merge &amp; Size</span>
            </div>

            {/* Group 3: 9-Way Cell Alignment Grid */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center">
                <div className="grid grid-cols-3 gap-0.5 p-1 rounded-md bg-secondary/40 border border-border/60">
                  {(['top', 'middle', 'bottom'] as const).map((v) =>
                    (['left', 'center', 'right'] as const).map((h) => (
                      <button
                        key={`${v}-${h}`}
                        type="button"
                        onClick={() => {
                          if (activeTable.selectedCell) {
                            EditorEngine.setCellAlignment(activeTable.selectedCell, h, v);
                            syncEditorToStore();
                            toast.success(`Aligned ${v}-${h}`);
                          }
                        }}
                        className="h-4 w-4 rounded-2xs hover:bg-blue-500 hover:text-white flex items-center justify-center border border-border/40 bg-card cursor-pointer transition-colors"
                        title={`Align ${v} ${h}`}
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                      </button>
                    ))
                  )}
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Alignment</span>
            </div>

            {/* Group 4: Delete */}
            <div className="flex flex-col justify-between items-center px-1.5 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (activeTable.selectedCell) {
                      EditorEngine.deleteTableRow(activeTable.selectedCell);
                      syncEditorToStore();
                      toast.success('Deleted row');
                    }
                  }}
                  className="h-7 px-2 text-xs gap-1 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Row</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (activeTable.selectedCell) {
                      EditorEngine.deleteTableColumn(activeTable.selectedCell);
                      syncEditorToStore();
                      toast.success('Deleted column');
                    }
                  }}
                  className="h-7 px-2 text-xs gap-1 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Column</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (activeTable.tableElement) {
                      activeTable.tableElement.remove();
                      setActiveTable({
                        tableElement: null,
                        selectedCell: null,
                        rowIndex: -1,
                        colIndex: -1,
                        totalRows: 0,
                        totalCols: 0,
                      });
                      syncEditorToStore();
                      setActiveRibbonTab('home');
                      toast.success('Deleted table');
                    }
                  }}
                  className="h-7 px-2 text-xs gap-1 text-rose-600 hover:bg-rose-500/10 font-semibold"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Table</span>
                </Button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Delete</span>
            </div>
          </div>
        )}

        {/* ── 14. CONTEXTUAL: PICTURE TOOLS TAB ── */}
        {activeRibbonTab === 'picture-tools' && activeImage.imgElement && (
          <div className="flex items-stretch gap-1 shrink-0 h-[84px] py-0.5 text-xs">
            {/* Group 1: Size Presets */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      EditorEngine.applyImageStyle(activeImage.imgElement, activeImage.figureElement, { widthPct: pct });
                      setActiveImage({ ...activeImage, widthPct: pct });
                      syncEditorToStore();
                    }}
                    className={`px-2 py-1 h-8 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                      Math.abs(activeImage.widthPct - pct) < 6
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'bg-secondary/40 border-border hover:bg-secondary'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Image Width</span>
            </div>

            {/* Group 2: Align & Arrange */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => {
                      EditorEngine.applyImageStyle(activeImage.imgElement, activeImage.figureElement, { align: al });
                      setActiveImage({ ...activeImage, align: al });
                      syncEditorToStore();
                    }}
                    className={`h-8 w-8 rounded border flex items-center justify-center cursor-pointer ${
                      activeImage.align === al ? 'bg-blue-600/15 text-blue-600 border-blue-500/40' : 'border-border/60 hover:bg-secondary'
                    }`}
                    title={`Align ${al}`}
                  >
                    {al === 'left' ? <AlignLeft className="h-4 w-4" /> : al === 'center' ? <AlignCenter className="h-4 w-4" /> : <AlignRight className="h-4 w-4" />}
                  </button>
                ))}
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Align</span>
            </div>

            {/* Group 3: Transform & Frame */}
            <div className="flex flex-col justify-between items-center px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextRot = (activeImage.rotation + 90) % 360;
                    EditorEngine.applyImageStyle(activeImage.imgElement, activeImage.figureElement, { rotation: nextRot });
                    setActiveImage({ ...activeImage, rotation: nextRot });
                    syncEditorToStore();
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary cursor-pointer"
                  title="Rotate 90° Clockwise"
                >
                  <RotateCw className="h-4 w-4 text-blue-500 mb-0.5" />
                  <span className="text-[10px]">Rotate 90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextFlip = !activeImage.flipH;
                    EditorEngine.applyImageStyle(activeImage.imgElement, activeImage.figureElement, { flipH: nextFlip });
                    setActiveImage({ ...activeImage, flipH: nextFlip });
                    syncEditorToStore();
                  }}
                  className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary cursor-pointer"
                  title="Flip Horizontal"
                >
                  <FlipHorizontal className="h-4 w-4 text-indigo-500 mb-0.5" />
                  <span className="text-[10px]">Flip H</span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <button type="button" className="flex flex-col items-center justify-center px-2 py-1 h-12 rounded-md hover:bg-secondary cursor-pointer">
                      <Frame className="h-4 w-4 text-emerald-500 mb-0.5" />
                      <span className="text-[10px] flex items-center gap-0.5">Frame <ChevronDown className="h-2.5 w-2.5" /></span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-36 text-xs">
                    {(['none', 'rounded', 'shadow', 'border'] as const).map((fs) => (
                      <DropdownMenuItem
                        key={fs}
                        onClick={() => {
                          EditorEngine.applyImageStyle(activeImage.imgElement, activeImage.figureElement, { frameStyle: fs });
                          setActiveImage({ ...activeImage, frameStyle: fs });
                          syncEditorToStore();
                        }}
                        className="capitalize"
                      >
                        {fs} Frame
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Transform &amp; Frame</span>
            </div>

            {/* Group 4: Actions */}
            <div className="flex flex-col justify-between items-center px-2 shrink-0">
              <div className="flex-1 flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const target = activeImage.figureElement || activeImage.imgElement;
                    target?.remove();
                    setActiveImage({
                      figureElement: null,
                      imgElement: null,
                      widthPct: 80,
                      align: 'center',
                      rotation: 0,
                      flipH: false,
                      frameStyle: 'rounded',
                    });
                    syncEditorToStore();
                    setActiveRibbonTab('home');
                    toast.info('Removed image');
                  }}
                  className="h-8 px-2 text-xs text-rose-500 hover:bg-rose-500/10 gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Image</span>
                </Button>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none">Image</span>
            </div>
          </div>
        )}

        {/* ── 15. CONTEXTUAL: HEADER & FOOTER TOOLS TAB ── */}
        {activeRibbonTab === 'header-footer' && (
          <div className="flex items-stretch gap-2 shrink-0 h-[84px] py-0.5 text-xs w-full">
            <div className="flex flex-col justify-between px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Header:</span>
                  <input
                    type="text"
                    value={currentTab?.metadata.headerFooter.headerText || ''}
                    onChange={(e) => setHeaderFooter({ headerText: e.target.value })}
                    placeholder="Type header text..."
                    className="h-7 px-2 text-xs rounded-md bg-secondary/50 border border-border/60 text-foreground w-36 focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Footer:</span>
                  <input
                    type="text"
                    value={currentTab?.metadata.headerFooter.footerText || ''}
                    onChange={(e) => setHeaderFooter({ footerText: e.target.value })}
                    placeholder="Type footer text..."
                    className="h-7 px-2 text-xs rounded-md bg-secondary/50 border border-border/60 text-foreground w-36 focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none text-center">Header &amp; Footer Content</span>
            </div>

            <div className="flex flex-col justify-between px-2 border-r border-border/50 shrink-0">
              <div className="flex-1 flex items-center gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={Boolean(currentTab?.metadata.headerFooter.showPageNumbers)}
                    onChange={(e) => setHeaderFooter({ showPageNumbers: e.target.checked })}
                    className="rounded border-border text-primary accent-primary"
                  />
                  <span>Page Numbers</span>
                </label>

                <select
                  value={currentTab?.metadata.headerFooter.pageNumberFormat || 'page-x-of-y'}
                  onChange={(e: any) => setHeaderFooter({ pageNumberFormat: e.target.value, showPageNumbers: true })}
                  className="h-7 px-1.5 rounded border border-border bg-secondary/40 text-xs"
                >
                  <option value="page-x-of-y">Page X of Y</option>
                  <option value="page-x">Page X</option>
                  <option value="x-slash-y">X / Y</option>
                  <option value="number-only">1, 2, 3</option>
                </select>

                <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={Boolean(currentTab?.metadata.headerFooter.differentFirstPage)}
                    onChange={(e) => setHeaderFooter({ differentFirstPage: e.target.checked })}
                    className="rounded border-border text-primary accent-primary"
                  />
                  <span>Different First Page</span>
                </label>
              </div>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold select-none text-center">Page Numbers &amp; Options</span>
            </div>

            <div className="flex items-center ml-auto pr-1">
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  setIsHeaderFooterEditing(false);
                  setActiveRibbonTab('home');
                }}
                className="h-8 px-3 text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-xs cursor-pointer"
                title="Close Header and Footer (Return to Document)"
              >
                <X className="h-4 w-4" />
                <span>Close Header &amp; Footer</span>
              </Button>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
