import React, { useState, useRef, useEffect } from 'react';
import {
  Copy,
  Trash2,
  BringToFront,
  SendToBack,
  StickyNote,
  Play,
  Grid,
  LayoutTemplate,
  MessageSquare,
  RotateCw,
} from 'lucide-react';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import {
  SLIDE_CANVAS_WIDTH,
  SLIDE_CANVAS_HEIGHT_16_9,
  SLIDE_CANVAS_HEIGHT_4_3,
  getSlideThemeById,
} from '../slidesThemes';
import { SlideElement } from '../types';
import { MasterSlidesElementView } from './MasterSlidesElementView';

type DragMode =
  | null
  | { type: 'move'; startX: number; startY: number; origX: number; origY: number }
  | {
      type: 'resize';
      dir: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | { type: 'rotate'; centerX: number; centerY: number };

export const MasterSlidesStage: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedElementId,
    selectElement,
    setActiveRibbonTab,
    updateElement,
    deleteElement,
    duplicateElement,
    bringElementForward,
    sendElementBackward,
    updateSlideNotes,
    showRuler,
    showGrid,
    showSnapGuides,
    showNotesPane,
    toggleNotesPane,
    zoomLevel,
    setZoomLevel,
    viewMode,
    setViewMode,
    inspectorTab,
    setInspectorTab,
    startSlideshow,
  } = useMasterSlidesStore();

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState(0.85);
  const [snapState, setSnapState] = useState<{ cx: boolean; cy: boolean }>({ cx: false, cy: false });
  const [dragState, setDragState] = useState<DragMode>(null);

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSlide = currentTab?.slides.find((s) => s.id === currentTab.activeSlideId);
  const slideIdx = currentTab ? currentTab.slides.findIndex((s) => s.id === currentTab.activeSlideId) : 0;

  const canvasH =
    currentTab?.aspectRatio === '4:3' ? SLIDE_CANVAS_HEIGHT_4_3 : SLIDE_CANVAS_HEIGHT_16_9;

  // Responsive Fit calculation so 100% fits cleanly on 1280px & 1440px screens
  useEffect(() => {
    const computeFit = () => {
      if (!stageContainerRef.current) return;
      const rect = stageContainerRef.current.getBoundingClientRect();
      const availW = Math.max(320, rect.width - 72);
      const availH = Math.max(240, rect.height - 64);
      const base = Math.min(availW / SLIDE_CANVAS_WIDTH, availH / canvasH);
      setFitScale(Math.max(0.35, Math.min(1.15, base)));
    };
    computeFit();
    window.addEventListener('resize', computeFit);
    return () => window.removeEventListener('resize', computeFit);
  }, [canvasH, showNotesPane, inspectorTab]);

  const effectiveScale = fitScale * (zoomLevel / 100);

  // Pointer drag/resize/rotate listeners
  useEffect(() => {
    if (!dragState || !selectedElementId || !currentSlide) return;
    const el = currentSlide.elements.find((e) => e.id === selectedElementId);
    if (!el) return;

    const handleMove = (e: MouseEvent) => {
      if (dragState.type === 'move') {
        const dx = (e.clientX - dragState.startX) / effectiveScale;
        const dy = (e.clientY - dragState.startY) / effectiveScale;
        let nextX = Math.round(dragState.origX + dx);
        let nextY = Math.round(dragState.origY + dy);

        let snappedX = false;
        let snappedY = false;
        if (showSnapGuides) {
          const elCenterX = nextX + el.width / 2;
          const elCenterY = nextY + el.height / 2;
          if (Math.abs(elCenterX - SLIDE_CANVAS_WIDTH / 2) <= 7) {
            nextX = Math.round(SLIDE_CANVAS_WIDTH / 2 - el.width / 2);
            snappedX = true;
          }
          if (Math.abs(elCenterY - canvasH / 2) <= 7) {
            nextY = Math.round(canvasH / 2 - el.height / 2);
            snappedY = true;
          }
        }
        setSnapState({ cx: snappedX, cy: snappedY });
        updateElement(el.id, { x: nextX, y: nextY }, true);
      } else if (dragState.type === 'resize') {
        const dx = (e.clientX - dragState.startX) / effectiveScale;
        const dy = (e.clientY - dragState.startY) / effectiveScale;
        let nextX = dragState.origX;
        let nextY = dragState.origY;
        let nextW = dragState.origW;
        let nextH = dragState.origH;

        if (dragState.dir.includes('e')) nextW = Math.max(24, Math.round(dragState.origW + dx));
        if (dragState.dir.includes('s')) nextH = Math.max(16, Math.round(dragState.origH + dy));
        if (dragState.dir.includes('w')) {
          const wDelta = Math.min(dragState.origW - 24, dx);
          nextX = Math.round(dragState.origX + wDelta);
          nextW = Math.round(dragState.origW - wDelta);
        }
        if (dragState.dir.includes('n')) {
          const hDelta = Math.min(dragState.origH - 16, dy);
          nextY = Math.round(dragState.origY + hDelta);
          nextH = Math.round(dragState.origH - hDelta);
        }
        updateElement(el.id, { x: nextX, y: nextY, width: nextW, height: nextH }, true);
      } else if (dragState.type === 'rotate') {
        const angleRad = Math.atan2(e.clientY - dragState.centerY, e.clientX - dragState.centerX);
        const deg = Math.round((angleRad * 180) / Math.PI + 90);
        const norm = ((deg % 360) + 360) % 360;
        const snapped = Math.abs(norm) < 4 || Math.abs(norm - 360) < 4 ? 0 : norm;
        updateElement(el.id, { rotation: snapped }, true);
      }
    };

    const handleUp = () => {
      setDragState(null);
      setSnapState({ cx: false, cy: false });
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [dragState, selectedElementId, currentSlide, effectiveScale, showSnapGuides, canvasH, updateElement]);

  if (!currentTab || !currentSlide) return null;
  const theme = getSlideThemeById(currentTab.themeId);
  const bgStyle =
    currentSlide.background.mode === 'solid'
      ? currentSlide.background.color
      : currentSlide.background.gradient || theme.bgGradient || theme.bgColor;

  const sortedElements = [...currentSlide.elements].sort((a, b) => a.zIndex - b.zIndex);
  const selectedElement = currentSlide.elements.find((e) => e.id === selectedElementId) || null;

  const handleElementMouseDown = (e: React.MouseEvent, el: SlideElement) => {
    e.stopPropagation();
    if (editingElementId === el.id) return;
    setEditingElementId(null);
    selectElement(el.id);
    if (el.locked) return;
    setDragState({
      type: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
    });
  };

  const handleResizeStart = (e: React.MouseEvent, el: SlideElement, dir: string) => {
    e.stopPropagation();
    e.preventDefault();
    setDragState({
      type: 'resize',
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    });
  };

  const handleRotateStart = (e: React.MouseEvent, el: SlideElement) => {
    e.stopPropagation();
    e.preventDefault();
    if (!paperRef.current) return;
    const pRect = paperRef.current.getBoundingClientRect();
    const centerX = pRect.left + (el.x + el.width / 2) * effectiveScale;
    const centerY = pRect.top + (el.y + el.height / 2) * effectiveScale;
    setDragState({ type: 'rotate', centerX, centerY });
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-muted/40 overflow-hidden relative">
      {/* Main Interactive Center Stage */}
      <div
        ref={stageContainerRef}
        onClick={() => {
          selectElement(null);
          setEditingElementId(null);
        }}
        className="flex-1 overflow-auto flex items-center justify-center p-4 pb-8 relative"
      >
        <div className="flex flex-col items-center">
          {/* Top Horizontal Pixel Ruler */}
          {showRuler && (
            <div
              style={{ width: `${Math.round(SLIDE_CANVAS_WIDTH * effectiveScale)}px` }}
              className="h-5 mb-1.5 ml-6 bg-card/95 border border-border/80 rounded-2xs flex items-end justify-between px-1 text-[9px] font-mono text-muted-foreground select-none relative overflow-hidden"
            >
              {Array.from({ length: 13 }, (_, i) => i * 80).map((tick) => (
                <div key={tick} className="flex flex-col items-center">
                  <span>{tick}</span>
                  <span className="h-1.5 w-px bg-border" />
                </div>
              ))}
            </div>
          )}

          <div className="flex items-start">
            {/* Left Vertical Pixel Ruler */}
            {showRuler && (
              <div
                style={{ height: `${Math.round(canvasH * effectiveScale)}px` }}
                className="w-5 mr-1.5 bg-card/95 border border-border/80 rounded-2xs flex flex-col justify-between py-1 items-end text-[8.5px] font-mono text-muted-foreground select-none overflow-hidden"
              >
                {Array.from({ length: 7 }, (_, i) => Math.round((canvasH / 6) * i)).map((tick) => (
                  <div key={tick} className="flex items-center gap-0.5 pr-0.5">
                    <span className="-rotate-90 origin-center">{tick}</span>
                    <span className="w-1 h-px bg-border" />
                  </div>
                ))}
              </div>
            )}

            {/* Physical 16:9 / 4:3 Vector Slide Canvas */}
            <div
              style={{
                width: `${Math.round(SLIDE_CANVAS_WIDTH * effectiveScale)}px`,
                height: `${Math.round(canvasH * effectiveScale)}px`,
              }}
              className="relative shadow-2xl rounded-xs ring-1 ring-border/80 overflow-visible"
            >
              <div
                ref={paperRef}
                style={{
                  width: `${SLIDE_CANVAS_WIDTH}px`,
                  height: `${canvasH}px`,
                  transform: `scale(${effectiveScale})`,
                  transformOrigin: 'top left',
                  background: bgStyle,
                }}
                className="relative overflow-hidden select-none"
              >
                {/* Alignment Grid Overlay */}
                {showGrid && (
                  <div
                    className="absolute inset-0 pointer-events-none z-0 opacity-25"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle, currentColor 1px, transparent 1px)',
                      backgroundSize: '24px 24px',
                      color: theme.mutedColor,
                    }}
                  />
                )}

                {/* Smart Center Snap Guide Hairlines */}
                {snapState.cx && (
                  <div
                    style={{ left: `${SLIDE_CANVAS_WIDTH / 2}px` }}
                    className="absolute top-0 bottom-0 w-px bg-[#d24726] z-50 pointer-events-none"
                  />
                )}
                {snapState.cy && (
                  <div
                    style={{ top: `${canvasH / 2}px` }}
                    className="absolute left-0 right-0 h-px bg-[#d24726] z-50 pointer-events-none"
                  />
                )}

                {/* Render Slide Objects */}
                {sortedElements.map((el) => {
                  const isSelected = el.id === selectedElementId;
                  const isEditing = editingElementId === el.id;

                  return (
                    <div
                      key={el.id}
                      onMouseDown={(e) => handleElementMouseDown(e, el)}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        selectElement(el.id);
                        setEditingElementId(el.id);
                      }}
                      style={{
                        position: 'absolute',
                        left: `${el.x}px`,
                        top: `${el.y}px`,
                        width: `${el.width}px`,
                        height: `${el.height}px`,
                        zIndex: el.zIndex,
                        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                      }}
                      className={`group transition-shadow ${
                        isSelected
                          ? 'ring-2 ring-[#d24726] shadow-lg'
                          : 'hover:ring-1 hover:ring-blue-400/70'
                      } ${isEditing ? 'cursor-text' : 'cursor-move'}`}
                    >
                      <MasterSlidesElementView
                        element={el}
                        theme={theme}
                        isEditing={isEditing}
                        onTextChange={(txt) => updateElement(el.id, { text: txt }, true)}
                        onFinishEdit={() => setEditingElementId(null)}
                        onTableCellChange={(r, c, val) => {
                          if (!el.tableData) return;
                          const next = el.tableData.map((row, ri) =>
                            ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row
                          );
                          updateElement(el.id, { tableData: next }, true);
                        }}
                      />

                      {/* Animation Order Badge */}
                      {el.animation && el.animation !== 'none' && (
                        <span
                          className="absolute -top-2.5 -left-2.5 h-5 min-w-[20px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shadow pointer-events-none"
                          title={`Animation: ${el.animation}`}
                        >
                          {el.animationOrder || 1}
                        </span>
                      )}

                      {/* 8-Point Resize & Rotate Handles when selected */}
                      {isSelected && !isEditing && (
                        <>
                          {/* Top Rotate Stem & Knob */}
                          <button
                            type="button"
                            onMouseDown={(e) => handleRotateStart(e, el)}
                            className="absolute -top-8 left-1/2 -translate-x-1/2 h-5 w-5 rounded-full bg-card border border-[#d24726] text-[#d24726] flex items-center justify-center shadow cursor-grab active:cursor-grabbing"
                            title="Drag to Rotate"
                          >
                            <RotateCw className="h-3 w-3" />
                          </button>

                          {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((dir) => {
                            const posClass =
                              dir === 'nw'
                                ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                                : dir === 'n'
                                ? '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'
                                : dir === 'ne'
                                ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                                : dir === 'e'
                                ? 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize'
                                : dir === 'se'
                                ? '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                                : dir === 's'
                                ? '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'
                                : dir === 'sw'
                                ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                : 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize';
                            return (
                              <div
                                key={dir}
                                onMouseDown={(e) => handleResizeStart(e, el, dir)}
                                className={`absolute w-3 h-3 rounded-xs bg-white border-2 border-[#d24726] shadow-xs ${posClass}`}
                              />
                            );
                          })}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Floating Quick Context Pill above Selected Object */}
              {selectedElement && !editingElementId && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${Math.max(0, Math.min(SLIDE_CANVAS_WIDTH * effectiveScale - 210, selectedElement.x * effectiveScale))}px`,
                    top: `${Math.max(-38, selectedElement.y * effectiveScale - 40)}px`,
                  }}
                  className="absolute z-40 flex items-center gap-1 px-2 py-1 rounded-full bg-card/95 border border-border shadow-xl text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setActiveRibbonTab('shape-format')}
                    className="px-2 py-0.5 rounded-full hover:bg-secondary text-amber-600 dark:text-amber-400 font-semibold cursor-pointer"
                    title="Open Shape Format Ribbon"
                  >
                    Format
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateElement(selectedElement.id)}
                    className="p-1 rounded-full hover:bg-secondary cursor-pointer"
                    title="Duplicate Element"
                  >
                    <Copy className="h-3.5 w-3.5 text-blue-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() => bringElementForward(selectedElement.id)}
                    className="p-1 rounded-full hover:bg-secondary cursor-pointer"
                    title="Bring Forward"
                  >
                    <BringToFront className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => sendElementBackward(selectedElement.id)}
                    className="p-1 rounded-full hover:bg-secondary cursor-pointer"
                    title="Send Backward"
                  >
                    <SendToBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteElement(selectedElement.id)}
                    className="p-1 rounded-full hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                    title="Delete Element"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Bottom Speaker Notes Drawer */}
      {showNotesPane && (
        <div className="h-20 mb-7 border-t border-border/80 bg-card/90 backdrop-blur-xs px-4 py-1.5 flex flex-col shrink-0">
          <div className="flex items-center gap-3 mb-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <StickyNote className="h-3 w-3 text-[#d24726]" /> Speaker Notes (Slide {slideIdx + 1})
            </span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">
              &bull; Shown automatically in Presenter View
            </span>
          </div>
          <textarea
            value={currentSlide.notes}
            onChange={(e) => updateSlideNotes(e.target.value)}
            placeholder="Click to add presenter speaker notes for this slide..."
            className="flex-1 w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/60 resize-none outline-none leading-relaxed"
          />
        </div>
      )}

      {/* WPS Presentation Bottom Status Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 h-7 bg-card/95 backdrop-blur-md border-t border-border/80 px-3 sm:px-4 flex items-center justify-between text-[11px] text-muted-foreground select-none">
        <div className="flex items-center gap-3">
          <span className="font-medium text-foreground">
            Slide {slideIdx + 1} of {currentTab.slides.length}
          </span>
          <span className="opacity-40">&bull;</span>
          <span className="hidden sm:inline">{theme.name}</span>
          <span className="opacity-40 hidden sm:inline">&bull;</span>
          <span className="hidden md:inline font-mono text-[10px]">{currentTab.aspectRatio}</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleNotesPane}
            className={`px-1.5 py-0.5 rounded-sm flex items-center gap-1 cursor-pointer ${
              showNotesPane ? 'bg-secondary text-[#d24726] dark:text-orange-400 font-bold' : 'hover:bg-secondary'
            }`}
          >
            <StickyNote className="h-3 w-3" />
            <span>Notes</span>
          </button>

          <button
            type="button"
            onClick={() => setInspectorTab(inspectorTab === 'comments' ? 'none' : 'comments')}
            className={`px-1.5 py-0.5 rounded-sm flex items-center gap-1 cursor-pointer ${
              inspectorTab === 'comments' ? 'bg-secondary text-[#d24726] font-bold' : 'hover:bg-secondary'
            }`}
          >
            <MessageSquare className="h-3 w-3" />
            <span className="hidden sm:inline">Comments ({currentTab.comments.length})</span>
          </button>

          <span className="opacity-40">&bull;</span>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setViewMode('normal')}
              className={`px-1.5 py-0.5 rounded-sm cursor-pointer ${
                viewMode === 'normal' ? 'bg-secondary text-[#d24726] font-bold' : 'hover:bg-secondary'
              }`}
              title="Normal Editing View"
            >
              <LayoutTemplate className="h-3.5 w-3.5 inline" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sorter')}
              className={`px-1.5 py-0.5 rounded-sm cursor-pointer ${
                viewMode === 'sorter' ? 'bg-secondary text-[#d24726] font-bold' : 'hover:bg-secondary'
              }`}
              title="Slide Sorter Grid"
            >
              <Grid className="h-3.5 w-3.5 inline" />
            </button>
            <button
              type="button"
              onClick={() => startSlideshow(true, false)}
              className="px-1.5 py-0.5 rounded-sm hover:bg-secondary text-[#d24726] cursor-pointer"
              title="Start Slide Show (Shift+F5)"
            >
              <Play className="h-3.5 w-3.5 inline fill-current" />
            </button>
          </div>

          <span className="opacity-40">&bull;</span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoomLevel(zoomLevel - 10)}
              className="h-4 w-4 rounded-sm hover:bg-secondary text-xs cursor-pointer"
            >
              -
            </button>
            <input
              type="range"
              min="35"
              max="200"
              step="5"
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseInt(e.target.value, 10))}
              className="w-16 sm:w-20 h-1 bg-border rounded-lg appearance-none cursor-pointer accent-[#d24726]"
            />
            <button
              type="button"
              onClick={() => setZoomLevel(zoomLevel + 10)}
              className="h-4 w-4 rounded-sm hover:bg-secondary text-xs cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel(100)}
              className="font-mono text-[11px] w-9 text-right hover:text-foreground cursor-pointer"
              title="Fit Slide to Stage (100%)"
            >
              {zoomLevel}%
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
