import React, { useState } from 'react';
import { Plus, Copy, Trash2, EyeOff, Sparkles } from 'lucide-react';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import {
  SLIDE_CANVAS_WIDTH,
  SLIDE_CANVAS_HEIGHT_16_9,
  SLIDE_CANVAS_HEIGHT_4_3,
  getSlideThemeById,
} from '../slidesThemes';
import { MasterSlidesElementView } from './MasterSlidesElementView';

export const MasterSlidesThumbnails: React.FC = () => {
  const {
    tabs,
    activeTabId,
    setActiveSlideId,
    addSlide,
    duplicateSlide,
    deleteSlide,
    reorderSlides,
  } = useMasterSlidesStore();

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const currentTab = tabs.find((t) => t.id === activeTabId);
  if (!currentTab) return null;

  const theme = getSlideThemeById(currentTab.themeId);
  const canvasH =
    currentTab.aspectRatio === '4:3' ? SLIDE_CANVAS_HEIGHT_4_3 : SLIDE_CANVAS_HEIGHT_16_9;
  const thumbWidth = 172;
  const scale = thumbWidth / SLIDE_CANVAS_WIDTH;
  const thumbHeight = Math.round(canvasH * scale);

  return (
    <aside className="w-56 border-r border-border/70 bg-card/80 backdrop-blur-xs flex flex-col select-none shrink-0">
      <div className="px-3 py-2 border-b border-border/50 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Slides ({currentTab.slides.length})
        </span>
        <button
          type="button"
          onClick={() => addSlide('title-content', true)}
          className="h-6 px-2 rounded-md bg-[#d24726]/10 hover:bg-[#d24726]/20 text-[#d24726] dark:text-orange-400 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          title="Add New Slide"
        >
          <Plus className="h-3 w-3" />
          <span>New</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 pb-12 space-y-2.5">
        {currentTab.slides.map((slide, idx) => {
          const isActive = slide.id === currentTab.activeSlideId;
          const isDropTarget = dragOverIndex === idx && dragIndex !== idx;
          const bgStyle =
            slide.background.mode === 'solid'
              ? slide.background.color
              : slide.background.gradient || theme.bgGradient || theme.bgColor;

          return (
            <div
              key={slide.id}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverIndex(idx);
              }}
              onDragEnd={() => {
                if (dragIndex !== null && dragOverIndex !== null && dragIndex !== dragOverIndex) {
                  reorderSlides(dragIndex, dragOverIndex);
                }
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onClick={() => setActiveSlideId(slide.id)}
              className={`group relative flex items-start gap-1.5 rounded-lg p-1.5 transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#d24726]/10 ring-2 ring-[#d24726]'
                  : 'hover:bg-secondary/60'
              } ${isDropTarget ? 'border-t-2 border-blue-500 pt-2' : ''}`}
            >
              {/* Slide Number + Badges */}
              <div className="w-5 flex flex-col items-center gap-1 pt-0.5 shrink-0">
                <span
                  className={`text-[11px] font-mono font-bold ${
                    isActive ? 'text-[#d24726]' : 'text-muted-foreground'
                  }`}
                >
                  {idx + 1}
                </span>
                {slide.transition.type !== 'none' && (
                  <span title={`Transition: ${slide.transition.type}`}>
                    <Sparkles className="h-2.5 w-2.5 text-amber-500" />
                  </span>
                )}
                {slide.hidden && (
                  <span title="Hidden slide">
                    <EyeOff className="h-2.5 w-2.5 text-rose-500" />
                  </span>
                )}
              </div>

              {/* Scaled Miniature Vector Slide */}
              <div
                style={{
                  width: `${thumbWidth}px`,
                  height: `${thumbHeight}px`,
                  background: bgStyle,
                }}
                className={`relative overflow-hidden rounded border border-border/80 shadow-xs shrink-0 ${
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

              {/* Quick Hover Slide Actions */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="opacity-0 group-hover:opacity-100 absolute right-2 bottom-2 flex items-center gap-0.5 bg-card/95 border border-border rounded-md p-0.5 shadow-sm transition-opacity"
              >
                <button
                  type="button"
                  onClick={() => duplicateSlide(slide.id)}
                  className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Duplicate Slide"
                >
                  <Copy className="h-3 w-3" />
                </button>
                {currentTab.slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteSlide(slide.id)}
                    className="p-1 rounded hover:bg-rose-500/15 text-muted-foreground hover:text-rose-500 cursor-pointer"
                    title="Delete Slide"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
