import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';
import { PAGE_DIMENSIONS, InkStroke } from '../types';
import { MasterDocsTableToolbar } from './MasterDocsTableToolbar';
import { MasterDocsHorizontalRuler, MasterDocsVerticalRuler } from './MasterDocsRuler';
import { Lock, CheckCircle2 } from 'lucide-react';

export const MasterDocsPageCanvas: React.FC = () => {
  const editorRef = useRef<HTMLDivElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  const {
    tabs,
    activeTabId,
    updateContent,
    zoomLevel,
    showRuler,
    tabStopType,
    cycleTabStopType,
    paperTheme,
    setPaperTheme,
    viewMode,
    showGridlines,
    showFormattingMarks,
    setHeaderFooter,
    setActiveTable,
    activeImage,
    setActiveImage,
    setActiveFormatting,
    currentPage,
    setCurrentPage,
    cursorCoords,
    setCursorCoords,
    editingHeaderOrFooterTarget,
    setEditingHeaderOrFooterTarget,
    undo,
    redo,
    saveDocument,
    setFindReplace,
    setIsInsertLinkOpen,
    setIsWordCountOpen,
    setIsGoToPageOpen,
    setIsSpellingOpen,
    setZoomLevel,
    setViewMode,
    setActiveFontFamily,
    setActiveFontSize,
    isHeaderFooterEditing,
    setIsHeaderFooterEditing,
    activeRibbonTab,
    setActiveRibbonTab,
    drawTool,
    addInkStroke,
    removeInkStroke,
  } = useMasterDocsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [isHeaderEditing, setIsHeaderEditing] = useState(false);
  const [isFooterEditing, setIsFooterEditing] = useState(false);
  const [dragGuide, setDragGuide] = useState<{ axis: 'x' | 'y'; mm: number; label: string } | null>(null);

  // Interactive Image Resize Box coords relative to paperRef
  const [imageOverlayRect, setImageOverlayRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  // Drawing Stroke state
  const [activeStroke, setActiveStroke] = useState<InkStroke | null>(null);

  // Sync explicit Header / Footer activation triggered by Ribbon buttons
  useEffect(() => {
    if (editingHeaderOrFooterTarget === 'header') {
      setIsHeaderEditing(true);
      setIsFooterEditing(false);
      setIsHeaderFooterEditing(true);
      setActiveRibbonTab('header-footer');
      setEditingHeaderOrFooterTarget(null);
      setTimeout(() => {
        const el = document.getElementById('master-docs-header-input');
        el?.focus();
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    } else if (editingHeaderOrFooterTarget === 'footer') {
      setIsFooterEditing(true);
      setIsHeaderEditing(false);
      setIsHeaderFooterEditing(true);
      setActiveRibbonTab('header-footer');
      setEditingHeaderOrFooterTarget(null);
      setTimeout(() => {
        const el = document.getElementById('master-docs-footer-input');
        el?.focus();
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }, [editingHeaderOrFooterTarget, setEditingHeaderOrFooterTarget, setIsHeaderFooterEditing, setActiveRibbonTab]);

  // Sync contextual header & footer editing close
  useEffect(() => {
    if (!isHeaderFooterEditing) {
      setIsHeaderEditing(false);
      setIsFooterEditing(false);
    }
  }, [isHeaderFooterEditing]);

  // Auto-focus editor on active tab switch
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    setImageOverlayRect(null);
  }, [activeTabId]);

  // Sync content into contentEditable element when switching tabs or external update
  useEffect(() => {
    if (editorRef.current && currentTab) {
      if (editorRef.current.innerHTML !== currentTab.content) {
        editorRef.current.innerHTML = currentTab.content;
      }
    }
  }, [activeTabId, currentTab?.content]);

  // Update Image Selection overlay geometry
  const refreshImageOverlay = useCallback(() => {
    if (!activeImage.imgElement || !paperRef.current || !document.body.contains(activeImage.imgElement)) {
      setImageOverlayRect(null);
      return;
    }
    const imgRect = activeImage.imgElement.getBoundingClientRect();
    const pRect = paperRef.current.getBoundingClientRect();
    const scale = zoomLevel / 100 || 1;
    setImageOverlayRect({
      top: (imgRect.top - pRect.top) / scale,
      left: (imgRect.left - pRect.left) / scale,
      width: imgRect.width / scale,
      height: imgRect.height / scale,
    });
  }, [activeImage.imgElement, zoomLevel]);

  useEffect(() => {
    refreshImageOverlay();
  }, [activeImage, zoomLevel, currentTab?.content, refreshImageOverlay]);

  // Continuously track text selection, active formatting states, line/col, and page number
  useEffect(() => {
    const syncCursorTelemetry = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
      const anchor = sel.anchorNode;
      if (!anchor || !editorRef.current.contains(anchor)) return;

      EditorEngine.saveSelection();

      const parentEl = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor.parentElement;
      if (parentEl) {
        const style = window.getComputedStyle(parentEl);
        if (style.fontFamily) {
          const firstFont = style.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
          if (firstFont) setActiveFontFamily(firstFont);
        }
        if (style.fontSize) {
          const pt = Math.round(parseFloat(style.fontSize) * 0.75);
          if (pt > 0) setActiveFontSize(`${pt} pt`);
        }

        // Track block tag & active rich formatting flags
        const blockEl = parentEl.closest('h1, h2, h3, h4, blockquote, pre, p, li') as HTMLElement | null;
        const tag = blockEl ? blockEl.tagName.toLowerCase() : 'p';

        let align: 'left' | 'center' | 'right' | 'justify' = 'left';
        if (document.queryCommandState('justifyCenter') || style.textAlign === 'center') align = 'center';
        else if (document.queryCommandState('justifyRight') || style.textAlign === 'right') align = 'right';
        else if (document.queryCommandState('justifyFull') || style.textAlign === 'justify') align = 'justify';

        setActiveFormatting({
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          underline: document.queryCommandState('underline'),
          strike: document.queryCommandState('strikeThrough'),
          subscript: document.queryCommandState('subscript'),
          superscript: document.queryCommandState('superscript'),
          align,
          unorderedList: document.queryCommandState('insertUnorderedList'),
          orderedList: document.queryCommandState('insertOrderedList'),
          blockTag: tag,
        });

        // Estimate current page & line/col
        try {
          const range = sel.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          const editorRect = editorRef.current.getBoundingClientRect();
          if (rect.top > 0) {
            const relY = Math.max(0, (rect.top - editorRect.top) / (zoomLevel / 100));
            const approxPageH = 980;
            const estPage = Math.max(1, Math.floor(relY / approxPageH) + 1);
            setCurrentPage(estPage);
          }

          // Cursor Line & Column
          const preRange = range.cloneRange();
          preRange.selectNodeContents(editorRef.current);
          preRange.setEnd(range.endContainer, range.endOffset);
          const preceding = preRange.toString();
          const linesArr = preceding.split(/\r?\n/);
          const lineNum = Math.max(1, linesArr.length);
          const colNum = Math.max(1, (linesArr[linesArr.length - 1] || '').length + 1);
          setCursorCoords({ line: lineNum, col: colNum });
        } catch {}
      }
    };

    document.addEventListener('selectionchange', syncCursorTelemetry);
    return () => {
      document.removeEventListener('selectionchange', syncCursorTelemetry);
    };
  }, [zoomLevel, setActiveFontFamily, setActiveFontSize, setActiveFormatting, setCurrentPage, setCursorCoords]);

  // Also track scroll page indicator
  const handleCanvasScroll = () => {
    if (!canvasScrollRef.current || !currentTab) return;
    const scrollTop = canvasScrollRef.current.scrollTop;
    const dim = PAGE_DIMENSIONS[currentTab.metadata.pageSize] || PAGE_DIMENSIONS.A4;
    const isLandscape = currentTab.metadata.orientation === 'landscape';
    const pageMm = isLandscape ? dim.widthMm : dim.heightMm;
    const scaledPagePx = pageMm * 3.7795 * (zoomLevel / 100);
    const totalEst = EditorEngine.calculateStats(currentTab.content).pagesEstimated;
    const scrolledPage = Math.min(totalEst, Math.max(1, Math.floor((scrollTop + scaledPagePx * 0.35) / scaledPagePx) + 1));
    setCurrentPage(scrolledPage);
  };

  // Handle Input event inside editor
  const handleInput = () => {
    if (editorRef.current) {
      updateContent(editorRef.current.innerHTML);
    }
  };

  // Click / context handling for Tables & Images
  const handleSelectionOrClick = (e: React.MouseEvent<HTMLDivElement>) => {
    EditorEngine.saveSelection();
    const target = e.target as HTMLElement;

    // 1. Check Image Click -> Select Image & Activate Picture Tools
    const clickedImg = target.closest('img') as HTMLImageElement | null;
    if (clickedImg) {
      const fig = clickedImg.closest('figure') as HTMLElement | null;
      const wAttr = Number(fig?.getAttribute('data-width') || parseFloat(clickedImg.style.width) || 80);
      const alignAttr = (fig?.getAttribute('data-align') || 'center') as 'left' | 'center' | 'right';
      const rotAttr = Number(fig?.getAttribute('data-rotation') || 0);
      const flipAttr = fig?.getAttribute('data-flip') === 'true';
      const frameAttr = (fig?.getAttribute('data-frame') || 'rounded') as 'none' | 'rounded' | 'shadow' | 'border';

      setActiveImage({
        figureElement: fig,
        imgElement: clickedImg,
        widthPct: wAttr,
        align: alignAttr,
        rotation: rotAttr,
        flipH: flipAttr,
        frameStyle: frameAttr,
      });
      setActiveRibbonTab('picture-tools');
      setActiveTable({
        tableElement: null,
        selectedCell: null,
        rowIndex: -1,
        colIndex: -1,
        totalRows: 0,
        totalCols: 0,
      });
      return;
    }

    // Clear active image if clicked elsewhere
    if (activeImage.imgElement) {
      setActiveImage({
        figureElement: null,
        imgElement: null,
        widthPct: 80,
        align: 'center',
        rotation: 0,
        flipH: false,
        frameStyle: 'rounded',
      });
      if (activeRibbonTab === 'picture-tools') {
        setActiveRibbonTab('home');
      }
    }

    // 2. Check Table Cell Click -> Contextual Table Tools
    const cell = target.closest('td, th') as HTMLTableCellElement | null;
    const table = target.closest('table') as HTMLTableElement | null;

    if (table && cell) {
      const row = cell.parentElement as HTMLTableRowElement;
      setActiveTable({
        tableElement: table,
        selectedCell: cell,
        rowIndex: row?.rowIndex ?? -1,
        colIndex: cell.cellIndex,
        totalRows: table.rows.length,
        totalCols: row?.cells.length ?? 0,
      });
    } else {
      setActiveTable({
        tableElement: null,
        selectedCell: null,
        rowIndex: -1,
        colIndex: -1,
        totalRows: 0,
        totalCols: 0,
      });
    }
  };

  // Drag Image Corner Handle to Resize Live
  const handleStartImageResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const img = activeImage.imgElement;
    const fig = activeImage.figureElement;
    if (!img || !paperRef.current) return;

    const startX = e.clientX;
    const startW = img.getBoundingClientRect().width;
    const containerW = (fig?.parentElement || paperRef.current).getBoundingClientRect().width || 600;

    const onMove = (moveEvt: MouseEvent) => {
      const dx = moveEvt.clientX - startX;
      const newW = Math.max(40, startW + dx);
      const nextPct = Math.round(Math.max(15, Math.min(100, (newW / containerW) * 100)));
      EditorEngine.applyImageStyle(img, fig, { widthPct: nextPct });
      setActiveImage({ ...activeImage, widthPct: nextPct });
      refreshImageOverlay();
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      handleInput();
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Table Column Divider Drag Support directly inside table cells
  const handleEditorMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const cell = target.closest('td, th') as HTMLTableCellElement | null;
    if (!cell) return;

    const rect = cell.getBoundingClientRect();
    const nearRightEdge = Math.abs(e.clientX - rect.right) <= 6;
    if (!nearRightEdge) return;

    e.preventDefault();
    const startX = e.clientX;
    const startCellW = rect.width;
    const scale = zoomLevel / 100 || 1;
    const table = cell.closest('table');
    const colIdx = cell.cellIndex;

    const onMove = (moveEvt: MouseEvent) => {
      const deltaPx = (moveEvt.clientX - startX) / scale;
      const newW = Math.max(36, Math.round(startCellW / scale + deltaPx));
      if (table) {
        Array.from(table.rows).forEach((r) => {
          const targetCell = r.cells[colIdx];
          if (targetCell) {
            targetCell.style.width = `${newW}px`;
            targetCell.style.minWidth = `${newW}px`;
          }
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      handleInput();
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Keyboard shortcut listener inside editor
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const modifier = isMac ? e.metaKey : e.ctrlKey;

    if (modifier) {
      switch (e.key.toLowerCase()) {
        case 'b':
          e.preventDefault();
          EditorEngine.execCommand('bold');
          handleInput();
          break;
        case 'i':
          e.preventDefault();
          EditorEngine.execCommand('italic');
          handleInput();
          break;
        case 'u':
          e.preventDefault();
          EditorEngine.execCommand('underline');
          handleInput();
          break;
        case 'z':
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
          break;
        case 'y':
          e.preventDefault();
          redo();
          break;
        case 's':
          e.preventDefault();
          saveDocument();
          break;
        case 'f':
          e.preventDefault();
          setFindReplace({ isOpen: true });
          break;
        case 'k':
          e.preventDefault();
          EditorEngine.saveSelection();
          setIsInsertLinkOpen(true);
          break;
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        EditorEngine.execCommand('outdent');
      } else {
        EditorEngine.execCommand('indent');
      }
      handleInput();
    }
  };

  // Ink Drawing handlers when Draw Tab is active
  const isDrawingMode =
    activeRibbonTab === 'draw' && (drawTool.tool === 'pen' || drawTool.tool === 'highlighter' || drawTool.tool === 'eraser');

  const handleInkPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingMode || drawTool.tool === 'eraser') return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const scale = zoomLevel / 100 || 1;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    svg.setPointerCapture(e.pointerId);
    setActiveStroke({
      id: 'ink_' + Date.now(),
      tool: drawTool.tool === 'highlighter' ? 'highlighter' : 'pen',
      color: drawTool.color || '#2563eb',
      width: drawTool.tool === 'highlighter' ? 14 : drawTool.size || 3,
      points: [{ x, y }],
    });
  };

  const handleInkPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeStroke) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = zoomLevel / 100 || 1;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    setActiveStroke((prev) =>
      prev ? { ...prev, points: [...prev.points, { x, y }] } : null
    );
  };

  const handleInkPointerUp = () => {
    if (activeStroke && activeStroke.points.length > 0) {
      addInkStroke(activeStroke);
    }
    setActiveStroke(null);
  };

  if (!currentTab) return null;

  const { metadata } = currentTab;
  const isProtected = Boolean(metadata.isProtected);
  const isLandscape = metadata.orientation === 'landscape';
  const baseDim = PAGE_DIMENSIONS[metadata.pageSize] || PAGE_DIMENSIONS.A4;
  const pageW = isLandscape ? baseDim.heightMm : baseDim.widthMm;
  const pageH = isLandscape ? baseDim.widthMm : baseDim.heightMm;

  const { top, right, bottom, left } = metadata.margins;
  const stats = EditorEngine.calculateStats(currentTab.content);

  const columnStyles: React.CSSProperties =
    metadata.columns > 1
      ? {
          columnCount: metadata.columns,
          columnGap: '32px',
          columnRule: '1px solid rgba(148, 163, 184, 0.25)',
        }
      : {};

  const themeStyles: React.CSSProperties = {
    fontFamily: metadata.theme?.bodyFont || 'Inter, system-ui, sans-serif',
  };

  const getPaperThemeClass = () => {
    switch (paperTheme) {
      case 'dark':
        return 'bg-zinc-900 text-zinc-100 border border-zinc-800 shadow-black/40';
      case 'eye-protection':
        return 'bg-[#c7edcc] text-[#1c3a27] border border-[#a3d9a9] shadow-[0_4px_24px_rgba(30,70,40,0.12)] selection:bg-emerald-600/30';
      case 'sepia':
        return 'bg-[#fbf0d9] text-[#3d2b1f] border border-[#e2cca4] shadow-[0_4px_24px_rgba(70,50,20,0.12)] selection:bg-amber-600/30';
      case 'light':
      default:
        return 'bg-white text-zinc-900 border border-slate-300/80 shadow-[0_4px_24px_rgba(15,23,42,0.1)]';
    }
  };

  const getPageBorderStyles = (): React.CSSProperties => {
    const borderCfg = metadata.pageBorder;
    if (!borderCfg || borderCfg.style === 'none') return {};
    const c = borderCfg.color || '#2563eb';
    if (borderCfg.style === 'double') {
      return { border: `4px double ${c}` };
    }
    if (borderCfg.style === 'dashed') {
      return { border: `2px dashed ${c}` };
    }
    if (borderCfg.style === 'accent') {
      return { border: `3px solid ${c}`, boxShadow: `inset 0 0 0 3px ${c}22` };
    }
    return { border: `1.5px solid ${c}` };
  };

  const gridBackground = showGridlines
    ? 'bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:20px_20px]'
    : '';

  const tabStopSymbol =
    tabStopType === 'left' ? 'L' : tabStopType === 'center' ? '⊥' : tabStopType === 'right' ? '⅃' : '┸';

  const inkStrokes = currentTab.inkStrokes || [];

  return (
    <div
      ref={canvasScrollRef}
      onScroll={handleCanvasScroll}
      className="master-docs-page-canvas flex-1 flex flex-col items-center overflow-y-auto overflow-x-auto bg-background p-4 sm:p-7 select-text relative"
    >
      {/* Inline styling for formatting marks, visual multi-page separator lines, and table col resize */}
      <style>{`
        .master-docs-formatting-marks p::after,
        .master-docs-formatting-marks h1::after,
        .master-docs-formatting-marks h2::after,
        .master-docs-formatting-marks h3::after,
        .master-docs-formatting-marks h4::after {
          content: " ¶";
          color: #60a5fa;
          opacity: 0.7;
          font-weight: normal;
          pointer-events: none;
          user-select: none;
        }
        .master-docs-formatting-marks li::after {
          content: " ↵";
          color: #60a5fa;
          opacity: 0.6;
          font-weight: normal;
          pointer-events: none;
          user-select: none;
        }
        .master-docs-page-canvas table td,
        .master-docs-page-canvas table th {
          position: relative;
        }
        .master-docs-page-canvas table td:hover,
        .master-docs-page-canvas table th:hover {
          box-shadow: inset -2px 0 0 rgba(59, 130, 246, 0.25);
        }
        .master-docs-page-break {
          display: block;
          border: none;
          height: 36px;
          margin-top: 40px;
          margin-bottom: 40px;
          margin-left: calc(-25.4mm - 1px);
          margin-right: calc(-25.4mm - 1px);
          background: hsl(var(--background));
          box-shadow: 0 8px 16px -4px rgba(0,0,0,0.12), inset 0 4px 8px -3px rgba(0,0,0,0.1);
          position: relative;
          cursor: default;
        }
        .master-docs-page-break::after {
          content: "— Page Break —";
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          font-size: 10px;
          font-family: ui-sans-serif, system-ui, sans-serif;
          font-weight: 700;
          color: #64748b;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          background: hsl(var(--background));
          padding: 2px 14px;
          border-radius: 9999px;
          border: 1px solid rgba(148, 163, 184, 0.45);
        }
        .master-docs-find-match {
          background-color: rgba(250, 204, 21, 0.45);
          border-radius: 2px;
        }
        .master-docs-find-active {
          background-color: #f97316;
          color: #ffffff;
          border-radius: 2px;
        }
      `}</style>

      {/* Document Protection Alert */}
      {isProtected && (
        <div className="w-full max-w-4xl mb-3 px-4 py-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs flex items-center justify-between shadow-xs shrink-0">
          <span className="flex items-center gap-2 font-medium">
            <Lock className="h-3.5 w-3.5" /> Document Protected: Read-Only mode is active.
          </span>
          <span className="text-[11px] opacity-80">Unlock in Review ribbon tab</span>
        </div>
      )}

      {/* Floating Table Toolbar */}
      <div className="sticky top-2 z-30 mb-3 shrink-0">
        <MasterDocsTableToolbar />
      </div>

      {/* Scaled Page Container */}
      <div
        style={{
          transform: `scale(${zoomLevel / 100})`,
          transformOrigin: 'top center',
          transition: 'transform 0.15s ease-out',
        }}
        className="w-full flex justify-center pb-20"
      >
        {/* Render based on viewMode */}
        {viewMode === 'web' ? (
          <div
            className={`w-full max-w-5xl p-8 rounded-sm shadow-md transition-colors duration-200 ${getPaperThemeClass()} ${gridBackground}`}
            style={themeStyles}
          >
            <div
              ref={editorRef}
              contentEditable={!isProtected}
              suppressContentEditableWarning
              onInput={handleInput}
              onKeyDown={handleKeyDown}
              onMouseDown={handleEditorMouseDown}
              onClick={handleSelectionOrClick}
              onMouseUp={() => EditorEngine.saveSelection()}
              onFocus={() => EditorEngine.saveSelection()}
              onKeyUp={() => EditorEngine.saveSelection()}
              className={`min-h-[70vh] outline-hidden text-base leading-relaxed selection:bg-blue-500/20 ${
                showFormattingMarks ? 'master-docs-formatting-marks' : ''
              }`}
              style={columnStyles}
            />
          </div>
        ) : viewMode === 'read' ? (
          <div
            className={`w-full max-w-3xl p-10 sm:p-14 rounded-lg shadow-xl transition-colors duration-200 ${
              paperTheme === 'dark'
                ? 'bg-zinc-900 text-zinc-100 border border-zinc-800'
                : 'bg-amber-50/40 text-zinc-900 border border-amber-200/50'
            }`}
            style={{ fontFamily: 'Georgia, serif' }}
          >
            <div
              ref={editorRef}
              contentEditable={!isProtected}
              suppressContentEditableWarning
              onInput={handleInput}
              onKeyDown={handleKeyDown}
              onMouseDown={handleEditorMouseDown}
              onClick={handleSelectionOrClick}
              onMouseUp={() => EditorEngine.saveSelection()}
              onFocus={() => EditorEngine.saveSelection()}
              onKeyUp={() => EditorEngine.saveSelection()}
              className={`min-h-[70vh] outline-hidden text-lg leading-loose selection:bg-blue-500/20 ${
                showFormattingMarks ? 'master-docs-formatting-marks' : ''
              }`}
              style={columnStyles}
            />
          </div>
        ) : (
          /* Default: Print Layout */
          <div className="flex flex-col items-center">
            {/* WPS Top Horizontal Ruler */}
            {showRuler && (
              <div className="flex items-center mb-1 select-none">
                <button
                  type="button"
                  onClick={cycleTabStopType}
                  className="w-5 h-5 bg-card border border-border/90 flex items-center justify-center text-[10px] text-blue-600 dark:text-blue-400 mr-1 rounded-2xs font-mono shadow-2xs select-none shrink-0 hover:bg-secondary cursor-pointer font-bold"
                  title={`Tab Stop: ${tabStopType.toUpperCase()} (Click to cycle)`}
                >
                  {tabStopSymbol}
                </button>
                <MasterDocsHorizontalRuler
                  pageW={pageW}
                  left={left}
                  right={right}
                  onDragGuide={setDragGuide}
                />
              </div>
            )}

            {/* Paper Sheet + Vertical Ruler */}
            <div className="flex items-start relative">
              {showRuler && (
                <div className="mr-1 select-none shrink-0">
                  <MasterDocsVerticalRuler
                    pageH={pageH}
                    top={top}
                    bottom={bottom}
                    onDragGuide={setDragGuide}
                  />
                </div>
              )}

              {/* Physical Document Paper Sheet */}
              <div
                ref={paperRef}
                style={{
                  width: `${pageW}mm`,
                  minHeight: `${pageH}mm`,
                  padding: `${top}mm ${right}mm ${bottom}mm ${left}mm`,
                  ...themeStyles,
                  ...getPageBorderStyles(),
                }}
                className={`relative transition-colors duration-200 rounded-2xs flex flex-col ${getPaperThemeClass()} ${gridBackground}`}
              >
                {/* Live Ruler Drag Guide Overlay */}
                {dragGuide && (
                  <>
                    <div
                      style={
                        dragGuide.axis === 'x'
                          ? { left: `${dragGuide.mm}mm`, top: 0, bottom: 0, width: '1px' }
                          : { top: `${dragGuide.mm}mm`, left: 0, right: 0, height: '1px' }
                      }
                      className="absolute border-blue-500 border-dashed pointer-events-none z-40"
                    >
                      <div
                        className={`w-full h-full ${
                          dragGuide.axis === 'x' ? 'border-l border-dashed border-blue-500' : 'border-t border-dashed border-blue-500'
                        }`}
                      />
                    </div>
                    <div
                      style={
                        dragGuide.axis === 'x'
                          ? { left: `${dragGuide.mm}mm`, top: '6px' }
                          : { top: `${dragGuide.mm}mm`, left: '10px' }
                      }
                      className="absolute z-50 px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-semibold shadow-md pointer-events-none whitespace-nowrap -translate-x-1/2"
                    >
                      {dragGuide.label}
                    </div>
                  </>
                )}

                {/* Visual Multi-Page Gap Lines when document spans multiple pages */}
                {stats.pagesEstimated > 1 &&
                  Array.from({ length: stats.pagesEstimated - 1 }, (_, i) => i + 1).map((pageIdx) => (
                    <div
                      key={pageIdx}
                      style={{ top: `${pageIdx * pageH}mm` }}
                      className="absolute left-0 right-0 pointer-events-none select-none z-20 flex items-center"
                    >
                      <div className="w-full border-t border-dashed border-slate-300 dark:border-zinc-600 relative">
                        <span className="absolute right-2 -top-2.5 text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-500 border border-border/50">
                          Page {pageIdx} / Page {pageIdx + 1}
                        </span>
                      </div>
                    </div>
                  ))}

                {/* WPS Margin Crop Marks */}
                <div
                  className="absolute pointer-events-none select-none border-t border-l border-slate-300 dark:border-zinc-600 w-3 h-3 z-20"
                  style={{ top: `${top}mm`, left: `${left}mm` }}
                />
                <div
                  className="absolute pointer-events-none select-none border-t border-r border-slate-300 dark:border-zinc-600 w-3 h-3 z-20"
                  style={{ top: `${top}mm`, right: `${right}mm` }}
                />
                <div
                  className="absolute pointer-events-none select-none border-b border-l border-slate-300 dark:border-zinc-600 w-3 h-3 z-20"
                  style={{ bottom: `${bottom}mm`, left: `${left}mm` }}
                />
                <div
                  className="absolute pointer-events-none select-none border-b border-r border-slate-300 dark:border-zinc-600 w-3 h-3 z-20"
                  style={{ bottom: `${bottom}mm`, right: `${right}mm` }}
                />

                {/* Watermark Overlay */}
                {metadata.watermark?.enabled && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden z-0">
                    <span
                      style={{
                        transform: `rotate(${metadata.watermark.angle ?? -45}deg)`,
                        color: metadata.watermark.color || '#94a3b8',
                        opacity: metadata.watermark.opacity ?? 0.15,
                        fontSize: '68px',
                        fontWeight: 800,
                        letterSpacing: '0.15em',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {metadata.watermark.text || 'CONFIDENTIAL'}
                    </span>
                  </div>
                )}

                {/* SVG Ink Overlay for Draw Tab */}
                {(inkStrokes.length > 0 || activeStroke || isDrawingMode) && (
                  <svg
                    onPointerDown={handleInkPointerDown}
                    onPointerMove={handleInkPointerMove}
                    onPointerUp={handleInkPointerUp}
                    className={`absolute inset-0 w-full h-full z-30 ${
                      isDrawingMode
                        ? drawTool.tool === 'eraser'
                          ? 'cursor-cell pointer-events-auto'
                          : 'cursor-crosshair pointer-events-auto'
                        : 'pointer-events-none'
                    }`}
                  >
                    {inkStrokes.map((st) => {
                      const d = st.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                      return (
                        <path
                          key={st.id}
                          d={d}
                          fill="none"
                          stroke={st.color}
                          strokeWidth={st.width}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity={st.tool === 'highlighter' ? 0.35 : 0.92}
                          className={drawTool.tool === 'eraser' ? 'cursor-pointer pointer-events-auto hover:opacity-50' : ''}
                          onClick={() => {
                            if (activeRibbonTab === 'draw' && drawTool.tool === 'eraser') {
                              removeInkStroke(st.id);
                            }
                          }}
                        />
                      );
                    })}
                    {activeStroke && (
                      <path
                        d={activeStroke.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                        fill="none"
                        stroke={activeStroke.color}
                        strokeWidth={activeStroke.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeOpacity={activeStroke.tool === 'highlighter' ? 0.35 : 0.92}
                      />
                    )}
                  </svg>
                )}

                {/* Interactive Image Selection Bounding Box & Corner Resize Handles */}
                {imageOverlayRect && activeImage.imgElement && (
                  <div
                    style={{
                      top: `${imageOverlayRect.top}px`,
                      left: `${imageOverlayRect.left}px`,
                      width: `${imageOverlayRect.width}px`,
                      height: `${imageOverlayRect.height}px`,
                    }}
                    className="absolute border-2 border-blue-500 pointer-events-none z-30"
                  >
                    <div className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-semibold shadow-sm whitespace-nowrap">
                      Image &bull; {activeImage.widthPct}% width
                    </div>
                    <div
                      onMouseDown={handleStartImageResize}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-xs cursor-nwse-resize pointer-events-auto shadow-sm"
                      title="Drag to resize image"
                    />
                  </div>
                )}

                {/* Top Document Header Band */}
                {isHeaderEditing || metadata.headerFooter.headerText ? (
                  <div
                    className={`relative z-10 pb-1 mb-4 flex items-center justify-between text-xs select-none transition-all ${
                      isHeaderEditing
                        ? 'border-b border-dashed border-blue-500/80 bg-blue-500/5 px-2 py-1 rounded'
                        : 'border-b border-transparent hover:border-slate-300/60'
                    }`}
                    onClick={() => {
                      if (!isHeaderEditing) {
                        setIsHeaderEditing(true);
                        setIsHeaderFooterEditing(true);
                        setActiveRibbonTab('header-footer');
                      }
                    }}
                    onDoubleClick={() => {
                      setIsHeaderEditing(true);
                      setIsHeaderFooterEditing(true);
                      setActiveRibbonTab('header-footer');
                    }}
                  >
                    {isHeaderEditing ? (
                      <div className="flex items-center gap-2 flex-1">
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-600 text-white">
                          Header
                        </span>
                        <input
                          id="master-docs-header-input"
                          type="text"
                          disabled={isProtected}
                          value={metadata.headerFooter.headerText}
                          onChange={(e) => setHeaderFooter({ headerText: e.target.value })}
                          autoFocus
                          placeholder="Type document header text..."
                          className="bg-transparent border-none text-[11px] text-slate-800 dark:text-slate-100 focus:outline-hidden flex-1 truncate"
                        />
                      </div>
                    ) : (
                      <div
                        className="text-[11px] text-slate-500 cursor-pointer flex-1 truncate"
                        title="Click or Double-click to edit Header"
                      >
                        {metadata.headerFooter.headerText}
                      </div>
                    )}
                    <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
                      {currentTab.title}
                    </span>
                  </div>
                ) : (
                  <div
                    onDoubleClick={() => {
                      setIsHeaderEditing(true);
                      setIsHeaderFooterEditing(true);
                      setActiveRibbonTab('header-footer');
                    }}
                    className="h-4 -mt-2 mb-3 cursor-pointer group flex items-center justify-between text-[10px] text-transparent hover:text-slate-400 transition-colors"
                    title="Double-click to edit Header"
                  >
                    <span className="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity">
                      Double-click to add Header
                    </span>
                  </div>
                )}

                {/* Main Rich Text ContentEditable Area */}
                <div
                  ref={editorRef}
                  contentEditable={!isProtected}
                  suppressContentEditableWarning
                  onInput={handleInput}
                  onKeyDown={handleKeyDown}
                  onMouseDown={handleEditorMouseDown}
                  onClick={handleSelectionOrClick}
                  onMouseUp={() => {
                    EditorEngine.saveSelection();
                    refreshImageOverlay();
                  }}
                  onFocus={() => EditorEngine.saveSelection()}
                  onKeyUp={() => EditorEngine.saveSelection()}
                  className={`relative z-10 flex-1 outline-hidden text-sm sm:text-base leading-relaxed tracking-normal focus:outline-hidden selection:bg-blue-500/20 ${
                    showFormattingMarks ? 'master-docs-formatting-marks' : ''
                  }`}
                  style={{
                    minHeight: `${pageH - top - bottom - 30}mm`,
                    ...columnStyles,
                  }}
                />

                {/* Bottom Document Footer Band */}
                {isFooterEditing || metadata.headerFooter.footerText || metadata.headerFooter.showPageNumbers ? (
                  <div
                    className={`relative z-10 pt-2 mt-4 flex items-center justify-between text-xs select-none transition-all ${
                      isFooterEditing
                        ? 'border-t border-dashed border-blue-500/80 bg-blue-500/5 px-2 py-1 rounded'
                        : 'border-t border-transparent hover:border-slate-300/60'
                    }`}
                    onClick={() => {
                      if (!isFooterEditing) {
                        setIsFooterEditing(true);
                        setIsHeaderFooterEditing(true);
                        setActiveRibbonTab('header-footer');
                      }
                    }}
                    onDoubleClick={() => {
                      setIsFooterEditing(true);
                      setIsHeaderFooterEditing(true);
                      setActiveRibbonTab('header-footer');
                    }}
                  >
                    {isFooterEditing ? (
                      <div className="flex items-center gap-2 flex-1">
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-600 text-white">
                          Footer
                        </span>
                        <input
                          id="master-docs-footer-input"
                          type="text"
                          disabled={isProtected}
                          value={metadata.headerFooter.footerText}
                          onChange={(e) => setHeaderFooter({ footerText: e.target.value })}
                          autoFocus
                          placeholder="Type document footer text..."
                          className="bg-transparent border-none text-[11px] text-slate-800 dark:text-slate-100 focus:outline-hidden flex-1 truncate"
                        />
                      </div>
                    ) : (
                      <div
                        className="text-[11px] text-slate-500 cursor-pointer flex-1 truncate"
                        title="Click or Double-click to edit Footer"
                      >
                        {metadata.headerFooter.footerText}
                      </div>
                    )}
                    {metadata.headerFooter.showPageNumbers && (
                      <span className="text-[11px] font-mono text-slate-500 font-semibold shrink-0 ml-2">
                        {metadata.headerFooter.pageNumberFormat === 'number-only'
                          ? `${currentPage}`
                          : metadata.headerFooter.pageNumberFormat === 'x-slash-y'
                          ? `${currentPage} / ${stats.pagesEstimated}`
                          : metadata.headerFooter.pageNumberFormat === 'page-x'
                          ? `Page ${currentPage}`
                          : `Page ${currentPage} of ${stats.pagesEstimated}`}
                      </span>
                    )}
                  </div>
                ) : (
                  <div
                    onDoubleClick={() => {
                      setIsFooterEditing(true);
                      setIsHeaderFooterEditing(true);
                      setActiveRibbonTab('header-footer');
                    }}
                    className="h-4 -mb-2 mt-3 cursor-pointer group flex items-center justify-between text-[10px] text-transparent hover:text-slate-400 transition-colors"
                    title="Double-click to add Footer"
                  >
                    <span className="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity">
                      Double-click to add Footer
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* WPS Writer Bottom Status Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 h-7 bg-card/95 backdrop-blur-md border-t border-border/80 px-3 sm:px-4 flex items-center justify-between text-[11px] text-muted-foreground select-none">
        {/* Left Status: Live Page number, Line/Col & Word count */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => setIsGoToPageOpen(true)}
            className="hover:text-foreground hover:bg-secondary/60 px-1.5 py-0.5 rounded-sm transition-colors flex items-center gap-1 font-medium cursor-pointer"
            title="Click to jump to page"
          >
            <span>
              Page <strong className="text-foreground">{currentPage}</strong> of {stats.pagesEstimated}
            </span>
          </button>

          <span className="hidden lg:inline opacity-40">&bull;</span>
          <span className="hidden lg:inline font-mono text-[10px]" title="Current Cursor Line and Column">
            Ln {cursorCoords.line}, Col {cursorCoords.col}
          </span>

          <span className="opacity-40">&bull;</span>

          <button
            onClick={() => setIsWordCountOpen(true)}
            className="hover:text-foreground hover:bg-secondary/60 px-1.5 py-0.5 rounded-sm transition-colors flex items-center gap-1 font-medium cursor-pointer"
            title="Click to view detailed word and character count statistics"
          >
            <span className="font-semibold text-foreground">{stats.words.toLocaleString()}</span>
            <span>words</span>
          </button>

          <span className="opacity-40">&bull;</span>

          <button
            onClick={() => setIsSpellingOpen(true)}
            className="hover:text-foreground hover:bg-secondary/60 px-1.5 py-0.5 rounded-sm transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
            title="Spelling and Grammar Check"
          >
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            <span className="hidden sm:inline">Proofing: Clean</span>
          </button>

          <span className="hidden md:inline opacity-40">&bull;</span>
          <span className="hidden md:inline text-muted-foreground">English (US) / සිංහල Ready</span>
        </div>

        {/* Right Status: View modes, Eye Comfort & Zoom slider */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => setViewMode('read')}
              className={`px-1.5 py-0.5 rounded-sm transition-colors cursor-pointer ${
                viewMode === 'read' ? 'bg-secondary text-blue-600 dark:text-blue-400 font-bold' : 'hover:bg-secondary hover:text-foreground'
              }`}
              title="Read Mode"
            >
              Read
            </button>
            <button
              onClick={() => setViewMode('print')}
              className={`px-1.5 py-0.5 rounded-sm transition-colors cursor-pointer ${
                viewMode === 'print' ? 'bg-secondary text-blue-600 dark:text-blue-400 font-bold' : 'hover:bg-secondary hover:text-foreground'
              }`}
              title="Print Layout"
            >
              Print
            </button>
            <button
              onClick={() => setViewMode('web')}
              className={`px-1.5 py-0.5 rounded-sm transition-colors cursor-pointer ${
                viewMode === 'web' ? 'bg-secondary text-blue-600 dark:text-blue-400 font-bold' : 'hover:bg-secondary hover:text-foreground'
              }`}
              title="Web Layout"
            >
              Web
            </button>
          </div>

          <span className="opacity-40">&bull;</span>

          <button
            onClick={() => setPaperTheme(paperTheme === 'eye-protection' ? 'light' : 'eye-protection')}
            className={`px-2 py-0.5 rounded text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${
              paperTheme === 'eye-protection'
                ? 'bg-emerald-600 text-white font-bold shadow-xs'
                : 'hover:bg-secondary text-muted-foreground hover:text-foreground'
            }`}
            title="WPS Eye Comfort Mode (Soft Green Paper)"
          >
            <span>👁️</span>
            <span className="hidden sm:inline">Eye Comfort</span>
          </button>

          <span className="opacity-40">&bull;</span>

          {/* Zoom Slider */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setZoomLevel(Math.max(50, zoomLevel - 10))}
              className="h-4 w-4 rounded-sm flex items-center justify-center hover:bg-secondary text-xs cursor-pointer"
              title="Zoom Out"
            >
              -
            </button>
            <input
              type="range"
              min="50"
              max="200"
              step="5"
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseInt(e.target.value, 10))}
              className="w-16 sm:w-20 h-1 bg-border rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <button
              onClick={() => setZoomLevel(Math.min(200, zoomLevel + 10))}
              className="h-4 w-4 rounded-sm flex items-center justify-center hover:bg-secondary text-xs cursor-pointer"
              title="Zoom In"
            >
              +
            </button>
            <button
              onClick={() => setZoomLevel(100)}
              className="font-mono text-[11px] w-9 text-right hover:text-foreground cursor-pointer"
              title="Click to reset zoom to 100%"
            >
              {zoomLevel}%
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
