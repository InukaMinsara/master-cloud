import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Grid,
  Monitor,
  PenTool,
  Eraser,
  CircleDot,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import {
  SLIDE_CANVAS_WIDTH,
  SLIDE_CANVAS_HEIGHT_16_9,
  SLIDE_CANVAS_HEIGHT_4_3,
  getSlideThemeById,
} from '../slidesThemes';
import { MasterSlidesElementView } from './MasterSlidesElementView';

export const MasterSlidesPresenterOverlay: React.FC = () => {
  const {
    tabs,
    activeTabId,
    isSlideshowOpen,
    isPresenterView,
    slideshowStartIndex,
    stopSlideshow,
  } = useMasterSlidesStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const visibleSlides = currentTab ? currentTab.slides.filter((s) => !s.hidden) : [];

  const [currentIdx, setCurrentIdx] = useState(0);
  const [revealedStep, setRevealedStep] = useState(0);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [penEnabled, setPenEnabled] = useState(false);
  const [inkPaths, setInkPaths] = useState<string[]>([]);
  const [activeStroke, setActiveStroke] = useState<string | null>(null);
  const [gridOverview, setGridOverview] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [splitPresenter, setSplitPresenter] = useState(false);
  const [transitionAnimKey, setTransitionAnimKey] = useState(0);

  useEffect(() => {
    if (isSlideshowOpen) {
      const safeStart = Math.max(0, Math.min(visibleSlides.length - 1, slideshowStartIndex));
      setCurrentIdx(safeStart);
      setRevealedStep(0);
      setSplitPresenter(isPresenterView);
      setElapsedSec(0);
      setInkPaths([]);
      setBlackout(false);
      setGridOverview(false);
    }
  }, [isSlideshowOpen, isPresenterView, slideshowStartIndex, visibleSlides.length]);

  useEffect(() => {
    if (!isSlideshowOpen) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isSlideshowOpen]);

  const currentSlide = visibleSlides[currentIdx];
  const nextSlide = visibleSlides[currentIdx + 1] || null;
  const maxAnimOrder = currentSlide
    ? currentSlide.elements.reduce((m, e) => (e.animation && e.animation !== 'none' ? Math.max(m, e.animationOrder || 1) : m), 0)
    : 0;

  const goNext = useCallback(() => {
    if (blackout) {
      setBlackout(false);
      return;
    }
    if (revealedStep < maxAnimOrder) {
      setRevealedStep((r) => r + 1);
      return;
    }
    if (currentIdx < visibleSlides.length - 1) {
      setCurrentIdx((i) => i + 1);
      setRevealedStep(0);
      setInkPaths([]);
      setTransitionAnimKey((k) => k + 1);
    }
  }, [blackout, revealedStep, maxAnimOrder, currentIdx, visibleSlides.length]);

  const goPrev = useCallback(() => {
    if (currentIdx > 0) {
      setCurrentIdx((i) => i - 1);
      setRevealedStep(99);
      setInkPaths([]);
      setTransitionAnimKey((k) => k + 1);
    }
  }, [currentIdx]);

  useEffect(() => {
    if (!isSlideshowOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopSlideshow();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace' || e.key === 'PageUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'b') {
        setBlackout((b) => !b);
      } else if (e.key.toLowerCase() === 'g') {
        setGridOverview((g) => !g);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSlideshowOpen, goNext, goPrev, stopSlideshow]);

  if (!isSlideshowOpen || !currentTab || visibleSlides.length === 0) return null;

  const theme = getSlideThemeById(currentTab.themeId);
  const canvasH = currentTab.aspectRatio === '4:3' ? SLIDE_CANVAS_HEIGHT_4_3 : SLIDE_CANVAS_HEIGHT_16_9;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const renderSlideProjection = (slideItem: typeof currentSlide, interactiveInk: boolean) => {
    if (!slideItem) return null;
    const bgStyle =
      slideItem.background.mode === 'solid'
        ? slideItem.background.color
        : slideItem.background.gradient || theme.bgGradient || theme.bgColor;

    const animClass =
      slideItem.transition.type === 'zoom-in'
        ? 'animate-in zoom-in-95 fade-in'
        : slideItem.transition.type === 'push-left'
        ? 'animate-in slide-in-from-right-12 fade-in'
        : slideItem.transition.type === 'slide-up'
        ? 'animate-in slide-in-from-bottom-10 fade-in'
        : slideItem.transition.type === 'fade'
        ? 'animate-in fade-in'
        : '';

    return (
      <div
        key={`${slideItem.id}_${transitionAnimKey}`}
        onMouseMove={(e) => {
          if (!interactiveInk) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * SLIDE_CANVAS_WIDTH;
          const y = ((e.clientY - rect.top) / rect.height) * canvasH;
          if (laserEnabled) setLaserPos({ x, y });
          if (penEnabled && activeStroke !== null) {
            setActiveStroke((prev) => `${prev} L ${x.toFixed(1)} ${y.toFixed(1)}`);
          }
        }}
        onMouseDown={(e) => {
          if (!interactiveInk || !penEnabled) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * SLIDE_CANVAS_WIDTH;
          const y = ((e.clientY - rect.top) / rect.height) * canvasH;
          setActiveStroke(`M ${x.toFixed(1)} ${y.toFixed(1)}`);
        }}
        onMouseUp={() => {
          if (penEnabled && activeStroke) {
            setInkPaths((p) => [...p, activeStroke]);
            setActiveStroke(null);
          }
        }}
        onClick={() => {
          if (interactiveInk && !penEnabled) goNext();
        }}
        style={{
          aspectRatio: `${SLIDE_CANVAS_WIDTH} / ${canvasH}`,
          background: bgStyle,
          animationDuration: `${slideItem.transition.durationSec || 0.4}s`,
        }}
        className={`relative w-full max-w-full max-h-full overflow-hidden rounded-lg shadow-2xl select-none ${animClass} ${
          laserEnabled ? 'cursor-none' : penEnabled ? 'cursor-crosshair' : 'cursor-pointer'
        }`}
      >
        <svg viewBox={`0 0 ${SLIDE_CANVAS_WIDTH} ${canvasH}`} className="w-full h-full block">
          <foreignObject x="0" y="0" width={SLIDE_CANVAS_WIDTH} height={canvasH}>
            <div className="relative w-full h-full">
              {[...slideItem.elements]
                .sort((a, b) => a.zIndex - b.zIndex)
                .map((el) => {
                  const needsStep = el.animation && el.animation !== 'none';
                  const order = el.animationOrder || 1;
                  const visible = !needsStep || revealedStep >= order;
                  return (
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
                        opacity: visible ? 1 : 0,
                        transition: 'opacity 0.35s ease, transform 0.35s ease',
                      }}
                    >
                      <MasterSlidesElementView element={el} theme={theme} />
                    </div>
                  );
                })}
            </div>
          </foreignObject>

          {/* Live Pen Annotation Ink Overlay */}
          {interactiveInk &&
            inkPaths.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            ))}
          {interactiveInk && activeStroke && (
            <path d={activeStroke} fill="none" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          )}

          {/* Laser Pointer Glowing Dot */}
          {interactiveInk && laserEnabled && laserPos && (
            <g className="pointer-events-none">
              <circle cx={laserPos.x} cy={laserPos.y} r="12" fill="rgba(239, 68, 68, 0.3)" />
              <circle cx={laserPos.x} cy={laserPos.y} r="5" fill="#ef4444" />
            </g>
          )}
        </svg>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[120] bg-zinc-950 text-white flex flex-col justify-between p-4 sm:p-6">
      {/* Top Presenter HUD */}
      <div className="flex items-center justify-between text-xs text-zinc-300 z-20">
        <div className="flex items-center gap-3">
          <span className="font-bold text-white">{currentTab.title}</span>
          <span className="px-2 py-0.5 rounded-full bg-zinc-800 font-mono">
            Slide {currentIdx + 1} / {visibleSlides.length}
          </span>
          <span className="flex items-center gap-1 font-mono text-emerald-400">
            <Clock className="h-3.5 w-3.5" /> {formatTimer(elapsedSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setLaserEnabled((v) => !v);
              setPenEnabled(false);
            }}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              laserEnabled ? 'bg-rose-600 text-white font-semibold' : 'bg-zinc-800 hover:bg-zinc-700'
            }`}
            title="Laser Pointer"
          >
            <CircleDot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Laser</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPenEnabled((v) => !v);
              setLaserEnabled(false);
            }}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              penEnabled ? 'bg-amber-600 text-white font-semibold' : 'bg-zinc-800 hover:bg-zinc-700'
            }`}
            title="Live Ink Pen"
          >
            <PenTool className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pen</span>
          </button>

          {inkPaths.length > 0 && (
            <button
              type="button"
              onClick={() => setInkPaths([])}
              className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 cursor-pointer"
              title="Erase Ink"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSplitPresenter((v) => !v)}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              splitPresenter ? 'bg-[#d24726] text-white font-semibold' : 'bg-zinc-800 hover:bg-zinc-700'
            }`}
            title="Toggle Dual-Pane Presenter View"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Presenter</span>
          </button>

          <button
            type="button"
            onClick={() => setGridOverview((v) => !v)}
            className={`px-2 py-1 rounded-lg cursor-pointer ${
              gridOverview ? 'bg-blue-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'
            }`}
            title="All Slides Grid (G)"
          >
            <Grid className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={stopSlideshow}
            className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-semibold flex items-center gap-1 cursor-pointer ml-2"
            title="End Slide Show (Esc)"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Main Stage Area */}
      {blackout ? (
        <div
          onClick={() => setBlackout(false)}
          className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-sm cursor-pointer"
        >
          Screen Blackout Active — Click or press B / Space to resume
        </div>
      ) : gridOverview ? (
        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 py-6">
          {visibleSlides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setCurrentIdx(i);
                setGridOverview(false);
              }}
              className={`rounded-xl border p-2 text-left transition-all cursor-pointer ${
                i === currentIdx ? 'border-[#d24726] ring-2 ring-[#d24726]' : 'border-zinc-700 hover:border-zinc-500'
              }`}
            >
              <div className="aspect-video overflow-hidden rounded">{renderSlideProjection(s, false)}</div>
              <div className="text-[11px] mt-1.5 text-zinc-300 font-medium">
                {i + 1}. {s.title}
              </div>
            </button>
          ))}
        </div>
      ) : splitPresenter ? (
        /* Dual-Pane Presenter View */
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 py-4 min-h-0 items-center">
          <div className="lg:col-span-8 flex flex-col items-center justify-center max-h-full">
            {renderSlideProjection(currentSlide, true)}
          </div>
          <div className="lg:col-span-4 h-full flex flex-col gap-4 min-h-0">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-3">
              <div className="text-[11px] font-bold uppercase text-zinc-400 mb-2">Next Slide Preview</div>
              {nextSlide ? (
                <div className="aspect-video overflow-hidden rounded">{renderSlideProjection(nextSlide, false)}</div>
              ) : (
                <div className="aspect-video rounded bg-zinc-950 flex items-center justify-center text-xs text-zinc-500">
                  End of Presentation
                </div>
              )}
            </div>
            <div className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900/90 p-4 flex flex-col min-h-0">
              <div className="text-[11px] font-bold uppercase text-[#f97316] mb-2">Speaker Notes</div>
              <div className="flex-1 overflow-y-auto text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                {currentSlide?.notes || 'No speaker notes for this slide.'}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Full-Screen Audience Projection */
        <div className="flex-1 flex items-center justify-center min-h-0 py-3">
          {renderSlideProjection(currentSlide, true)}
        </div>
      )}

      {/* Bottom Controls */}
      <div className="flex items-center justify-center gap-3 z-20">
        <button
          type="button"
          onClick={() => {
            setCurrentIdx(0);
            setRevealedStep(0);
            setElapsedSec(0);
          }}
          className="p-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
          title="Restart Slide Show"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={currentIdx === 0}
          onClick={goPrev}
          className="px-4 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 flex items-center gap-1 text-xs cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </button>
        <button
          type="button"
          onClick={goNext}
          className="px-5 py-1.5 rounded-full bg-[#d24726] hover:bg-[#b83a1c] text-white font-semibold flex items-center gap-1 text-xs cursor-pointer"
        >
          {currentIdx === visibleSlides.length - 1 && revealedStep >= maxAnimOrder ? 'Finish' : 'Next'}{' '}
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
