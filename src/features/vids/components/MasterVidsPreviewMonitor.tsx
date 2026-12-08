import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMasterVidsStore } from '../stores/useMasterVidsStore';
import {
  formatTimecode,
  getProjectTotalDuration,
  getResolutionForAspectRatio,
  renderTimelineFrame,
} from '../vidsEngine';
import { VidsAspectRatio } from '../types';

export const sharedVidsMediaCache = new Map<string, HTMLVideoElement | HTMLImageElement>();

export const MasterVidsPreviewMonitor: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const {
    tabs,
    activeTabId,
    selectedClipId,
    isPlaying,
    setIsPlaying,
    togglePlay,
    currentTimeSec,
    setCurrentTimeSec,
    setAspectRatio,
    updateClipTransform,
  } = useMasterVidsStore();

  const [monitorMuted, setMonitorMuted] = useState(false);
  const [draggingPos, setDraggingPos] = useState<{
    clipId: string;
    startClientX: number;
    startClientY: number;
    initX: number;
    initY: number;
  } | null>(null);

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const res = getResolutionForAspectRatio(proj?.aspectRatio || '16:9');
  const totalDuration = useMemo(() => (proj ? getProjectTotalDuration(proj.clips) : 5), [proj]);
  const assetsMap = useMemo(() => new Map((proj?.assets || []).map((a) => [a.id, a])), [proj?.assets]);

  // Preload HTMLMediaElements for any user-uploaded video/image assets
  useEffect(() => {
    if (!proj) return;
    proj.assets.forEach((asset) => {
      if (!asset.srcUrl || sharedVidsMediaCache.has(asset.id)) return;
      if (asset.kind === 'video') {
        const v = document.createElement('video');
        v.src = asset.srcUrl;
        v.playsInline = true;
        v.preload = 'auto';
        sharedVidsMediaCache.set(asset.id, v);
      } else if (asset.kind === 'image') {
        const img = new Image();
        img.src = asset.srcUrl;
        sharedVidsMediaCache.set(asset.id, img);
      }
    });
  }, [proj?.assets]);

  // Playback Loop
  useEffect(() => {
    if (!isPlaying || !proj) {
      // Pause any cached video elements when paused
      sharedVidsMediaCache.forEach((el) => {
        if (el instanceof HTMLVideoElement && !el.paused) el.pause();
      });
      return;
    }

    lastFrameTimeRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;
      const state = useMasterVidsStore.getState();
      const nextT = state.currentTimeSec + dt;
      if (nextT >= totalDuration) {
        setCurrentTimeSec(0);
        setIsPlaying(false);
        return;
      }
      setCurrentTimeSec(nextT);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, totalDuration, setCurrentTimeSec, setIsPlaying]);

  // Frame Draw on currentTimeSec or clips/ratio change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !proj) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sync any uploaded videos cleanly
    proj.clips.forEach((c) => {
      const el = sharedVidsMediaCache.get(c.assetId);
      if (el instanceof HTMLVideoElement) {
        const active = currentTimeSec >= c.startSec && currentTimeSec < c.startSec + c.durationSec;
        el.muted = monitorMuted || Boolean(c.muted);
        el.playbackRate = Math.max(0.25, Math.min(4, c.speed));
        if (active) {
          const targetTime = Math.max(0, c.sourceOffsetSec + (currentTimeSec - c.startSec) * c.speed);
          if (Math.abs(el.currentTime - targetTime) > 0.16) {
            el.currentTime = Math.min(el.duration || targetTime, targetTime);
          }
          if (isPlaying && el.paused) el.play().catch(() => {});
        } else if (!el.paused) {
          el.pause();
        }
      }
    });

    renderTimelineFrame(
      ctx,
      res.width,
      res.height,
      proj.clips,
      proj.tracks,
      assetsMap,
      sharedVidsMediaCache,
      currentTimeSec,
      proj.bgColor
    );
  }, [proj, res.width, res.height, assetsMap, currentTimeSec, isPlaying, monitorMuted]);

  if (!proj) return null;

  const selectedClip = selectedClipId ? proj.clips.find((c) => c.id === selectedClipId) || null : null;
  const selectedIsVisibleNow =
    selectedClip &&
    selectedClip.type !== 'audio' &&
    currentTimeSec >= selectedClip.startSec &&
    currentTimeSec <= selectedClip.startSec + selectedClip.durationSec;

  const aspectBoxStyle: React.CSSProperties =
    proj.aspectRatio === '9:16'
      ? { aspectRatio: '9 / 16', height: '100%', maxHeight: '100%', width: 'auto' }
      : proj.aspectRatio === '1:1'
      ? { aspectRatio: '1 / 1', height: '100%', maxHeight: '100%', width: 'auto' }
      : proj.aspectRatio === '4:5'
      ? { aspectRatio: '4 / 5', height: '100%', maxHeight: '100%', width: 'auto' }
      : { aspectRatio: '16 / 9', width: '100%', maxWidth: '100%', maxHeight: '100%' };

  return (
    <div className="flex-1 flex flex-col bg-background/60 min-w-0 min-h-0 select-none">
      {/* Player Stage Area */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden">
        <div
          style={aspectBoxStyle}
          onPointerMove={(e) => {
            if (!draggingPos) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const scaleFactor = res.width / Math.max(1, rect.width);
            updateClipTransform(
              draggingPos.clipId,
              {
                x: Math.round(draggingPos.initX + (e.clientX - draggingPos.startClientX) * scaleFactor),
                y: Math.round(draggingPos.initY + (e.clientY - draggingPos.startClientY) * scaleFactor),
              },
              true
            );
          }}
          onPointerUp={() => setDraggingPos(null)}
          className="relative rounded-xl overflow-hidden border border-border/70 bg-black shadow-2xl flex items-center justify-center"
        >
          <canvas
            ref={canvasRef}
            data-testid="master-vids-canvas"
            width={res.width}
            height={res.height}
            className="w-full h-full object-contain block"
          />

          {/* Interactive On-Screen Overlay Transform Handle for Selected Text / Sticker / Image */}
          {selectedClip && selectedIsVisibleNow && selectedClip.type !== 'video' && (
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingPos({
                  clipId: selectedClip.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  initX: selectedClip.transform.x,
                  initY: selectedClip.transform.y,
                });
              }}
              style={{
                left: `${50 + (selectedClip.transform.x / res.width) * 100}%`,
                top: `${50 + (selectedClip.transform.y / res.height) * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute px-3 py-1.5 border-2 border-[#06b6d4] rounded-lg bg-[#06b6d4]/10 cursor-move flex items-center justify-center min-w-[90px] min-h-[34px]"
              title="Drag directly on Player Monitor to reposition overlay"
            >
              <span className="text-[9px] font-bold bg-[#06b6d4] text-slate-950 px-1.5 py-0.5 rounded -mt-7 shadow">
                Drag Overlay
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Classic CapCut Transport & Aspect Bar */}
      <div className="h-10 border-t border-border/60 bg-card/80 px-3 flex items-center justify-between gap-2 text-xs shrink-0">
        {/* Timecode */}
        <div className="flex items-center gap-1.5 font-mono text-[11px] min-w-[130px]">
          <span className="text-[#06b6d4] font-bold">{formatTimecode(currentTimeSec, proj.fps)}</span>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">{formatTimecode(totalDuration, proj.fps)}</span>
        </div>

        {/* Center Play Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentTimeSec(0);
            }}
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            title="Jump to Start"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentTimeSec(currentTimeSec - 1 / proj.fps)}
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            title="Previous Frame"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="vids-play-toggle"
            onClick={togglePlay}
            className="h-7 w-9 rounded-lg bg-[#06b6d4] hover:bg-[#0891b2] text-slate-950 font-bold flex items-center justify-center shadow-xs cursor-pointer"
            title="Play / Pause (Space)"
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => setCurrentTimeSec(currentTimeSec + 1 / proj.fps)}
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            title="Next Frame"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Aspect Ratio & Mute */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-border/70 bg-background/60 p-0.5 gap-0.5">
            {(['16:9', '9:16', '1:1', '4:5'] as VidsAspectRatio[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                  proj.aspectRatio === ratio
                    ? 'bg-[#06b6d4] text-slate-950'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setMonitorMuted((m) => !m)}
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            title={monitorMuted ? 'Unmute Monitor' : 'Mute Monitor'}
          >
            {monitorMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-500" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
