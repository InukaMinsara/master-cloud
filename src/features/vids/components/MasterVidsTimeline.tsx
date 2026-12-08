import React, { useMemo, useRef, useState } from 'react';
import {
  Scissors,
  Trash2,
  Copy,
  Undo2,
  Redo2,
  Magnet,
  ZoomIn,
  ZoomOut,
  Wand2,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  Type,
  Smile,
  Film,
  Music,
} from 'lucide-react';
import { useMasterVidsStore } from '../stores/useMasterVidsStore';
import { autoSnapTime, getProjectTotalDuration } from '../vidsEngine';
import { VidsClip, VidsTrack } from '../types';
import { toast } from 'sonner';

type ClipDragState =
  | {
      kind: 'scrub';
    }
  | {
      kind: 'move';
      clipId: string;
      startClientX: number;
      initStartSec: number;
      prevSnap: { tracks: VidsTrack[]; clips: VidsClip[] };
    }
  | {
      kind: 'trim-left';
      clipId: string;
      startClientX: number;
      initStartSec: number;
      initDurationSec: number;
      initOffsetSec: number;
      prevSnap: { tracks: VidsTrack[]; clips: VidsClip[] };
    }
  | {
      kind: 'trim-right';
      clipId: string;
      startClientX: number;
      initStartSec: number;
      initDurationSec: number;
      initOffsetSec: number;
      prevSnap: { tracks: VidsTrack[]; clips: VidsClip[] };
    };

export const MasterVidsTimeline: React.FC = () => {
  const lanesRef = useRef<HTMLDivElement>(null);

  const {
    tabs,
    activeTabId,
    selectedClipId,
    setSelectedClipId,
    currentTimeSec,
    setCurrentTimeSec,
    setIsPlaying,
    timelineZoom,
    setTimelineZoom,
    snapEnabled,
    toggleSnap,
    splitClipAtPlayhead,
    duplicateClip,
    deleteClip,
    rippleDeleteClip,
    generateAutoCaptions,
    moveClip,
    resizeClipTrim,
    commitSnapshot,
    toggleTrackMute,
    toggleTrackVisible,
    toggleTrackLock,
    undo,
    redo,
  } = useMasterVidsStore();

  const [drag, setDrag] = useState<ClipDragState | null>(null);

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const totalSec = useMemo(
    () => Math.max(15, Math.ceil(getProjectTotalDuration(proj?.clips || []) + 3)),
    [proj?.clips]
  );
  const timelineWidthPx = Math.round(totalSec * timelineZoom);

  if (!proj) return null;

  const clientXToTime = (clientX: number): number => {
    const rect = lanesRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const scrollLeft = lanesRef.current?.scrollLeft || 0;
    const px = clientX - rect.left + scrollLeft;
    return Math.max(0, Number((px / timelineZoom).toFixed(3)));
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.kind === 'scrub') {
      setIsPlaying(false);
      setCurrentTimeSec(clientXToTime(e.clientX));
      return;
    }

    const deltaSec = (e.clientX - drag.startClientX) / timelineZoom;

    if (drag.kind === 'move') {
      const clip = proj.clips.find((c) => c.id === drag.clipId);
      if (!clip) return;
      const otherClips = proj.clips.filter((c) => c.id !== clip.id && c.trackId === clip.trackId);
      const rawStart = Math.max(0, drag.initStartSec + deltaSec);
      const snappedStart = autoSnapTime(rawStart, otherClips, currentTimeSec, snapEnabled, 0.22);
      moveClip(drag.clipId, snappedStart, clip.trackId, true);
      return;
    }

    if (drag.kind === 'trim-left') {
      const maxShift = drag.initDurationSec - 0.25;
      const clampedDelta = Math.max(-drag.initOffsetSec, Math.min(maxShift, deltaSec));
      resizeClipTrim(
        drag.clipId,
        drag.initStartSec + clampedDelta,
        drag.initDurationSec - clampedDelta,
        drag.initOffsetSec + clampedDelta,
        true
      );
      return;
    }

    if (drag.kind === 'trim-right') {
      const rawDur = Math.max(0.25, drag.initDurationSec + deltaSec);
      resizeClipTrim(drag.clipId, drag.initStartSec, rawDur, drag.initOffsetSec, true);
    }
  };

  const handlePointerUp = () => {
    if (drag && (drag.kind === 'move' || drag.kind === 'trim-left' || drag.kind === 'trim-right')) {
      commitSnapshot(drag.prevSnap);
    }
    setDrag(null);
  };

  const makeSnapshot = () => ({
    tracks: JSON.parse(JSON.stringify(proj.tracks)) as VidsTrack[],
    clips: JSON.parse(JSON.stringify(proj.clips)) as VidsClip[],
  });

  const clipColorClasses = (clip: VidsClip) => {
    if (clip.type === 'text') return 'bg-pink-500/25 border-pink-400/70 text-pink-100';
    if (clip.type === 'sticker') return 'bg-amber-500/25 border-amber-400/70 text-amber-100';
    if (clip.type === 'audio') return 'bg-emerald-600/30 border-emerald-400/70 text-emerald-100';
    if (clip.type === 'image') return 'bg-violet-600/30 border-violet-400/70 text-violet-100';
    return 'bg-cyan-600/35 border-cyan-400/80 text-cyan-50';
  };

  const trackIcon = (type: VidsTrack['type']) => {
    if (type === 'text') return <Type className="h-3.5 w-3.5 text-pink-400" />;
    if (type === 'overlay') return <Smile className="h-3.5 w-3.5 text-amber-400" />;
    if (type === 'audio') return <Music className="h-3.5 w-3.5 text-emerald-400" />;
    return <Film className="h-3.5 w-3.5 text-[#06b6d4]" />;
  };

  return (
    <section
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="h-[250px] sm:h-[270px] border-t border-border bg-card flex flex-col shrink-0 select-none z-20"
    >
      {/* Top Timeline Tools Bar */}
      <div className="h-9 px-3 border-b border-border/60 bg-secondary/30 flex items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1">
          <button type="button" onClick={undo} className="p-1.5 rounded-lg hover:bg-secondary cursor-pointer" title="Undo (Ctrl+Z)">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={redo} className="p-1.5 rounded-lg hover:bg-secondary cursor-pointer" title="Redo (Ctrl+Y)">
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-border mx-1" />
          <button
            type="button"
            data-testid="vids-split-btn"
            onClick={() => {
              const ok = splitClipAtPlayhead();
              if (ok) toast.success('Split clip at playhead');
              else toast.info('Move playhead inside a clip to split (Ctrl+B)');
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary/70 hover:bg-secondary font-semibold cursor-pointer"
            title="Split Clip at Playhead (Ctrl+B)"
          >
            <Scissors className="h-3.5 w-3.5 text-[#06b6d4]" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={() => selectedClipId && duplicateClip(selectedClipId)}
            disabled={!selectedClipId}
            className="p-1.5 rounded-lg hover:bg-secondary disabled:opacity-35 cursor-pointer"
            title="Duplicate Clip"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectedClipId && deleteClip(selectedClipId)}
            disabled={!selectedClipId}
            className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500 disabled:opacity-35 cursor-pointer"
            title="Delete Selected Clip (Del)"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedClipId) {
                rippleDeleteClip(selectedClipId);
                toast.success('Ripple deleted clip & closed gap');
              }
            }}
            disabled={!selectedClipId}
            className="px-2 py-1 rounded-lg hover:bg-secondary text-[11px] disabled:opacity-35 cursor-pointer hidden sm:inline"
            title="Ripple Delete (closes timeline gap)"
          >
            Ripple Del
          </button>
          <div className="h-4 w-px bg-border mx-1 hidden md:block" />
          <button
            type="button"
            onClick={() => {
              const cnt = generateAutoCaptions();
              if (cnt > 0) toast.success(`Added ${cnt} synced caption block(s)`);
            }}
            className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#06b6d4]/15 text-[#06b6d4] hover:bg-[#06b6d4]/25 font-semibold cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Auto-Captions</span>
          </button>
        </div>

        {/* Right: Snap Toggle + Timeline Zoom */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleSnap}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
              snapEnabled ? 'bg-[#06b6d4]/20 text-[#06b6d4]' : 'text-muted-foreground hover:bg-secondary'
            }`}
            title="Magnetic Snapping"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Snap</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTimelineZoom(timelineZoom - 12)}
              className="p-1 rounded hover:bg-secondary cursor-pointer"
              title="Zoom Out Timeline"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              min={24}
              max={160}
              value={timelineZoom}
              onChange={(e) => setTimelineZoom(Number(e.target.value))}
              className="w-20 accent-cyan-500 hidden sm:block"
            />
            <button
              type="button"
              onClick={() => setTimelineZoom(timelineZoom + 12)}
              className="p-1 rounded hover:bg-secondary cursor-pointer"
              title="Zoom In Timeline"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Track Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Track Headers Column */}
        <div className="w-40 sm:w-44 border-r border-border bg-secondary/20 flex flex-col shrink-0">
          <div className="h-6 border-b border-border/60 px-2 flex items-center text-[10px] font-mono text-muted-foreground">
            Tracks ({proj.tracks.length})
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-border/40">
            {proj.tracks.map((tr) => (
              <div key={tr.id} className="h-11 px-2 flex items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  {trackIcon(tr.type)}
                  <span className="truncate font-medium">{tr.name}</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {tr.type === 'audio' ? (
                    <button
                      type="button"
                      onClick={() => toggleTrackMute(tr.id)}
                      className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                      title={tr.muted ? 'Unmute Track' : 'Mute Track'}
                    >
                      {tr.muted ? <VolumeX className="h-3 w-3 text-rose-500" /> : <Volume2 className="h-3 w-3" />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleTrackVisible(tr.id)}
                      className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                      title={tr.visible === false ? 'Show Track' : 'Hide Track'}
                    >
                      {tr.visible === false ? <EyeOff className="h-3 w-3 text-amber-500" /> : <Eye className="h-3 w-3" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleTrackLock(tr.id)}
                    className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                    title={tr.locked ? 'Unlock Track' : 'Lock Track'}
                  >
                    {tr.locked ? <Lock className="h-3 w-3 text-amber-500" /> : <Unlock className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable Time Ruler + Track Lanes + Magnetic Clips */}
        <div ref={lanesRef} className="flex-1 overflow-x-auto overflow-y-auto relative bg-background/50">
          <div style={{ width: timelineWidthPx }} className="relative min-h-full">
            {/* Time Ruler */}
            <div
              onPointerDown={(e) => {
                setIsPlaying(false);
                setCurrentTimeSec(clientXToTime(e.clientX));
                setDrag({ kind: 'scrub' });
              }}
              className="h-6 border-b border-border/60 bg-secondary/20 relative cursor-ew-resize sticky top-0 z-20"
            >
              {Array.from({ length: totalSec + 1 }).map((_, sec) => (
                <div
                  key={sec}
                  style={{ left: sec * timelineZoom }}
                  className="absolute top-0 bottom-0 border-l border-border/70 pl-1 text-[9px] font-mono text-muted-foreground pointer-events-none"
                >
                  {sec}s
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            <div className="divide-y divide-border/40">
              {proj.tracks.map((tr) => {
                const trackClips = proj.clips.filter((c) => c.trackId === tr.id);
                return (
                  <div
                    key={tr.id}
                    className={`h-11 relative ${tr.visible === false || tr.muted ? 'opacity-45' : ''}`}
                  >
                    {trackClips.map((clip) => {
                      const leftPx = clip.startSec * timelineZoom;
                      const widthPx = Math.max(24, clip.durationSec * timelineZoom);
                      const isSelected = selectedClipId === clip.id;

                      return (
                        <div
                          key={clip.id}
                          data-testid={`vids-clip-${clip.id}`}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            if (tr.locked) return;
                            setDrag({
                              kind: 'move',
                              clipId: clip.id,
                              startClientX: e.clientX,
                              initStartSec: clip.startSec,
                              prevSnap: makeSnapshot(),
                            });
                          }}
                          style={{ left: leftPx, width: widthPx }}
                          className={`absolute top-1 bottom-1 rounded-lg border px-2 flex items-center justify-between overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${clipColorClasses(
                            clip
                          )} ${isSelected ? 'ring-2 ring-white shadow-md z-10' : ''}`}
                        >
                          {/* Left Trim Handle */}
                          {!tr.locked && (
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setSelectedClipId(clip.id);
                                setDrag({
                                  kind: 'trim-left',
                                  clipId: clip.id,
                                  startClientX: e.clientX,
                                  initStartSec: clip.startSec,
                                  initDurationSec: clip.durationSec,
                                  initOffsetSec: clip.sourceOffsetSec,
                                  prevSnap: makeSnapshot(),
                                });
                              }}
                              className="w-1.5 h-full absolute left-0 top-0 bottom-0 bg-white/30 hover:bg-white cursor-ew-resize"
                              title="Trim Start"
                            />
                          )}

                          {/* Clip Label & Waveform Bars */}
                          <div className="flex-1 min-w-0 px-1 flex flex-col justify-center">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-[10px] font-bold truncate">{clip.name}</span>
                              {clip.speed !== 1 && (
                                <span className="text-[8px] px-1 rounded bg-black/35 font-mono">
                                  {clip.speed}x
                                </span>
                              )}
                              {clip.transitionIn.type !== 'none' && (
                                <span className="text-[8px] px-1 rounded bg-cyan-950/60 border border-cyan-400/40">
                                  {clip.transitionIn.type}
                                </span>
                              )}
                            </div>
                            {clip.type === 'audio' && clip.waveform && (
                              <div className="flex items-end gap-[2px] h-3 mt-0.5 opacity-80">
                                {clip.waveform.slice(0, Math.max(8, Math.floor(widthPx / 5))).map((bar, i) => (
                                  <div
                                    key={i}
                                    className="flex-1 bg-emerald-300/90 rounded-t-xs"
                                    style={{ height: `${Math.round(bar * 100)}%` }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Right Trim Handle */}
                          {!tr.locked && (
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setSelectedClipId(clip.id);
                                setDrag({
                                  kind: 'trim-right',
                                  clipId: clip.id,
                                  startClientX: e.clientX,
                                  initStartSec: clip.startSec,
                                  initDurationSec: clip.durationSec,
                                  initOffsetSec: clip.sourceOffsetSec,
                                  prevSnap: makeSnapshot(),
                                });
                              }}
                              className="w-1.5 h-full absolute right-0 top-0 bottom-0 bg-white/30 hover:bg-white cursor-ew-resize"
                              title="Trim End"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Playhead Needle Spanning Ruler & Tracks */}
            <div
              style={{ left: currentTimeSec * timelineZoom }}
              className="absolute top-0 bottom-0 w-0.5 bg-[#06b6d4] pointer-events-none z-30 shadow-[0_0_8px_rgba(6,182,212,0.85)]"
            >
              <div className="w-3 h-3 -ml-[5px] bg-[#06b6d4] rounded-b-sm shadow" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
