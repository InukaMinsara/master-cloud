import React, { useState } from 'react';
import { Plus, Copy, Trash2, EyeOff, Eye, Sparkles, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import {
  SLIDE_CANVAS_WIDTH,
  SLIDE_CANVAS_HEIGHT_16_9,
  SLIDE_CANVAS_HEIGHT_4_3,
  getSlideThemeById,
} from '../slidesThemes';
import { MasterSlidesElementView } from './MasterSlidesElementView';

export const MasterSlidesSorterView: React.FC = () => {
  const {
    tabs,
    activeTabId,
    setActiveSlideId,
    setViewMode,
    addSlide,
    duplicateSlide,
    deleteSlide,
    toggleHideSlide,
    reorderSlides,
  } = useMasterSlidesStore();

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const currentTab = tabs.find((t) => t.id === activeTabId);
  if (!currentTab) return null;

  const theme = getSlideThemeById(currentTab.themeId);
  const canvasH =
    currentTab.aspectRatio === '4:3' ? SLIDE_CANVAS_HEIGHT_4_3 : SLIDE_CANVAS_HEIGHT_16_9;
  const cardW = 240;
  const scale = cardW / SLIDE_CANVAS_WIDTH;
  const cardH = Math.round(canvasH * scale);

  return (
    <div className="flex-1 flex flex-col bg-muted/40 overflow-y-auto p-6 pb-14 select-none">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-base font-bold text-foreground">Slide Sorter — {currentTab.title}</h2>
          <p className="text-xs text-muted-foreground">
            Drag slides to reorder, or double-click any slide to jump back to Normal editing view.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => addSlide('title-content', true)}
            className="h-8 text-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5 text-[#d24726]" /> Add Slide
          </Button>
          <Button
            size="sm"
            onClick={() => setViewMode('normal')}
            className="h-8 text-xs gap-1.5 bg-[#d24726] hover:bg-[#b83a1c] text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Normal View
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
        {currentTab.slides.map((slide, idx) => {
          const isActive = slide.id === currentTab.activeSlideId;
          const bgStyle =
            slide.background.mode === 'solid'
              ? slide.background.color
              : slide.background.gradient || theme.bgGradient || theme.bgColor;

          return (
            <div
              key={slide.id}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== idx) {
                  reorderSlides(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onClick={() => setActiveSlideId(slide.id)}
              onDoubleClick={() => {
                setActiveSlideId(slide.id);
                setViewMode('normal');
              }}
              className={`group rounded-xl border p-2.5 bg-card flex flex-col gap-2 cursor-pointer transition-all ${
                isActive
                  ? 'ring-2 ring-[#d24726] border-[#d24726] shadow-lg'
                  : 'border-border/80 hover:border-foreground/30 shadow-xs'
              }`}
            >
              <div
                style={{
                  width: `${cardW}px`,
                  height: `${cardH}px`,
                  background: bgStyle,
                }}
                className={`mx-auto relative overflow-hidden rounded border border-border/70 ${
                  slide.hidden ? 'opacity-45' : ''
                }`}
              >
                <div
                  style={{
                    width: `${SLIDE_CANVAS_WIDTH}px`,
                    height: `${canvasH}px`,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                  }}
                  className="pointer-events-none relative"
                >
                  {[...slide.elements]
                    .sort((a, b) => a.zIndex - b.zIndex)
                    .map((el) => (
                      <div
                        key={el.id}
                        style={{
                          position: 'absolute',
                          left: `${el.x}px`,
                          top: `${el.y}px`,
                          width: `${el.width}px`,
                          height: `${el.height}px`,
                          zIndex: el.zIndex,
                          transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                        }}
                      >
                        <MasterSlidesElementView element={el} theme={theme} />
                      </div>
                    ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#d24726]">{idx + 1}</span>
                  <span className="text-muted-foreground truncate max-w-[115px]">{slide.title}</span>
                  {slide.transition.type !== 'none' && <Sparkles className="h-3 w-3 text-amber-500" />}
                </div>
                <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => toggleHideSlide(slide.id)}
                    className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                    title={slide.hidden ? 'Unhide' : 'Hide'}
                  >
                    {slide.hidden ? <EyeOff className="h-3.5 w-3.5 text-rose-500" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateSlide(slide.id)}
                    className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                    title="Duplicate"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {currentTab.slides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteSlide(slide.id)}
                      className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
