import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  Minimize2,
  Monitor,
  Music2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AUDIO_PRESETS } from '@/services/audioStudioEngine';
import { formatPlaybackTime } from '../localAudioEngine';
import { useMasterPlayStore } from '../stores/useMasterPlayStore';
import { youtubePlayerController } from '../youtubePlayerController';
import { PlayVisualizerCanvas } from './PlayVisualizerCanvas';
import { VisualizerMode } from '../types';

export const PlayPlayerBar: React.FC = () => {
  const {
    currentTrack,
    youtubeVideoId,
    externalEmbedUrl,
    isPlaying,
    currentTime,
    duration,
    muted,
    shuffle,
    repeatMode,
    queue,
    queueIndex,
    favorites,
    preferences,
    isFullscreenNowPlaying,
    isQueueOpen,
    isMiniMode,
    playbackNotice,
    playbackError,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setPlaybackRate,
    toggleFavorite,
    setFullscreenNowPlaying,
    setQueueOpen,
    setMiniMode,
    playTrack,
    removeFromQueue,
    clearQueue,
    updatePreferences,
    lyrics,
    lyricsLoading,
    startTrackRadio,
  } = useMasterPlayStore();

  const [fsTab, setFsTab] = useState<'visualizer' | 'lyrics' | 'upnext'>('visualizer');
  const [artErr, setArtErr] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [ytSlotRect, setYtSlotRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const youtubeHostRef = useRef<HTMLDivElement | null>(null);
  const youtubeWrapperRef = useRef<HTMLDivElement | null>(null);
  const fsStageSlotRef = useRef<HTMLDivElement | null>(null);
  const fsModalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setArtErr(false);
  }, [currentTrack?.artworkUrl]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useLayoutEffect(() => {
    if (!isFullscreenNowPlaying || !youtubeVideoId) {
      setYtSlotRect(null);
      return;
    }
    const updateSlot = () => {
      const slot = fsStageSlotRef.current;
      if (!slot) return;
      const r = slot.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 200) {
        setYtSlotRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
    };
    updateSlot();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSlot) : null;
    if (ro && fsStageSlotRef.current) ro.observe(fsStageSlotRef.current);
    const modal = fsModalRef.current;
    modal?.addEventListener('scroll', updateSlot, { passive: true });
    window.addEventListener('resize', updateSlot);
    return () => {
      ro?.disconnect();
      modal?.removeEventListener('scroll', updateSlot);
      window.removeEventListener('resize', updateSlot);
    };
  }, [isFullscreenNowPlaying, youtubeVideoId]);

  const triggerScreenFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (youtubeVideoId) {
      const iframe = youtubeWrapperRef.current?.querySelector('iframe');
      const target = iframe || youtubeWrapperRef.current;
      if (target?.requestFullscreen) {
        await target.requestFullscreen().catch(() => {});
        return;
      }
    }
    if (!isFullscreenNowPlaying) setFullscreenNowPlaying(true);
    window.setTimeout(() => {
      fsModalRef.current?.requestFullscreen?.().catch(() => {});
    }, 60);
  };

  useEffect(() => {
    if (!youtubeVideoId) {
      youtubePlayerController.destroy();
      return;
    }
    const host = youtubeHostRef.current;
    if (!host) return;
    const st = useMasterPlayStore.getState();
    youtubePlayerController.mountAndPlay(host, youtubeVideoId, {
      volume: st.preferences.volume,
      muted: st.muted,
      playbackRate: st.preferences.playbackRate,
    });
  }, [youtubeVideoId]);

  useEffect(() => {
    return () => {
      youtubePlayerController.destroy();
    };
  }, []);

  if (!currentTrack) return null;

  const isFav = favorites.some((f) => f.id === currentTrack.id);
  const isLive = currentTrack.streamType === 'live-radio';
  const safeDuration = isLive ? 0 : Math.max(duration || 0, currentTrack.durationSec || 0, 1);

  return (
    <>
      {/* Queue Slide-over Drawer */}
      {isQueueOpen && (
        <div className="fixed bottom-24 right-4 z-50 w-80 sm:w-96 max-h-[62vh] flex flex-col rounded-3xl border border-white/15 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-2xl">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-fuchsia-400" />
              <span className="text-sm font-bold text-white">Up Next ({queue.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => updatePreferences({ autoplayRadio: !preferences.autoplayRadio })}
                title="Automatically queue similar full-length songs when queue ends"
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                  preferences.autoplayRadio
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                Autoplay {preferences.autoplayRadio ? 'ON' : 'OFF'}
              </button>
              {queue.length > 0 && (
                <button onClick={clearQueue} className="text-[11px] text-rose-400 hover:underline">
                  Clear
                </button>
              )}
              <button onClick={() => setQueueOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex-1 overflow-y-auto space-y-1.5 pr-1">
            {queue.map((t, i) => (
              <div
                key={`${t.id}-${i}`}
                onClick={() => playTrack(t, queue)}
                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 cursor-pointer text-xs transition ${
                  i === queueIndex ? 'bg-fuchsia-500/20 text-fuchsia-200 ring-1 ring-fuchsia-500/40' : 'hover:bg-white/5 text-slate-300'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{t.title}</div>
                  <div className="truncate text-[10px] text-slate-400">{t.artist}</div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromQueue(i);
                  }}
                  className="rounded p-1 text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Persistent Official YouTube Player Viewport (200x200 compact corner, expands into Fullscreen stage without restarting) */}
      {youtubeVideoId && (
        <div
          ref={youtubeWrapperRef}
          style={
            isFullscreenNowPlaying && ytSlotRect && !isNativeFullscreen
              ? {
                  top: `${ytSlotRect.top}px`,
                  left: `${ytSlotRect.left}px`,
                  width: `${ytSlotRect.width}px`,
                  height: `${ytSlotRect.height}px`,
                }
              : undefined
          }
          className={`fixed overflow-hidden border border-white/15 bg-black shadow-2xl transition-all duration-200 ${
            isFullscreenNowPlaying && ytSlotRect
              ? 'z-[60] rounded-3xl'
              : `${isFullscreenNowPlaying ? 'z-[60]' : 'z-40'} bottom-24 left-4 w-[200px] h-[200px] rounded-2xl`
          }`}
        >
          <div ref={youtubeHostRef} className="w-full h-full" />
        </div>
      )}

      {/* Official Spotify / TIDAL Fallback Card when active */}
      {!youtubeVideoId && externalEmbedUrl && !isFullscreenNowPlaying && (
        <div className="fixed bottom-24 left-4 z-40 rounded-2xl border border-white/15 bg-slate-950/95 p-1.5 shadow-2xl backdrop-blur-xl">
          <div className="w-[260px] h-[160px] overflow-hidden rounded-xl bg-black">
            <iframe
              src={externalEmbedUrl}
              title={currentTrack.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </div>
      )}

      {/* Fullscreen Now Playing + Real Audio Visualizer Modal */}
      {isFullscreenNowPlaying && (
        <div ref={fsModalRef} className="fixed inset-0 z-50 flex flex-col bg-gradient-to-br from-slate-950 via-[#120b24] to-slate-950 p-4 sm:p-8 overflow-y-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-fuchsia-500/20 px-3 py-1 text-xs font-bold text-fuchsia-300 border border-fuchsia-500/30">
                MASTER PLAY · NOW PLAYING
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={triggerScreenFullscreen}
                title={isNativeFullscreen ? 'Exit Full Screen (Esc)' : 'Watch Full Screen'}
                className="flex items-center gap-1.5 rounded-xl bg-fuchsia-600/80 px-3 py-2 text-xs font-bold text-white hover:bg-fuchsia-500"
              >
                <Monitor className="h-4 w-4" /> {isNativeFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              </button>
              <button
                onClick={() => setFullscreenNowPlaying(false)}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                <ChevronDown className="h-4 w-4" /> Minimize
              </button>
            </div>
          </div>

          <div className="flex-1 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Album Artwork / Video Stage Slot */}
            <div className="lg:col-span-5 flex flex-col items-center">
              {youtubeVideoId ? (
                <div
                  ref={fsStageSlotRef}
                  className="w-full max-w-[460px] min-w-[200px] min-h-[220px] aspect-video rounded-3xl border border-white/10 bg-slate-900/40"
                />
              ) : externalEmbedUrl ? (
                <div className="w-full max-w-[380px] h-[220px] rounded-3xl overflow-hidden border border-white/15 shadow-2xl bg-black">
                  <iframe
                    src={externalEmbedUrl}
                    title={currentTrack.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                </div>
              ) : (
                <div className="relative h-64 w-64 sm:h-80 sm:w-80 rounded-3xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl shadow-fuchsia-500/20">
                  {currentTrack.artworkUrl && !artErr ? (
                    <img src={currentTrack.artworkUrl} alt="" onError={() => setArtErr(true)} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-fuchsia-900/40 to-cyan-900/40 text-fuchsia-300">
                      <Music2 className="h-24 w-24" />
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 text-center">
                <h2 className="text-2xl font-extrabold text-white">{currentTrack.title}</h2>
                <p className="text-sm text-slate-300 mt-1">
                  {currentTrack.artist}
                  {currentTrack.album && currentTrack.album !== currentTrack.artist && !/Embedded Player/i.test(currentTrack.album) ? ` · ${currentTrack.album}` : ''}
                </p>
              </div>
            </div>

            {/* Real Web Audio Visualizer + Synced Lyrics + Up Next Tabs */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 border border-white/10">
                  <button
                    onClick={() => setFsTab('visualizer')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      fsTab === 'visualizer' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Visualizer &amp; EQ
                  </button>
                  <button
                    onClick={() => setFsTab('lyrics')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      fsTab === 'lyrics' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Mic2 className="h-3.5 w-3.5" /> Lyrics
                  </button>
                  <button
                    onClick={() => setFsTab('upnext')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      fsTab === 'upnext' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Up Next ({queue.length})
                  </button>
                </div>

                {currentTrack.streamType !== 'live-radio' && (
                  <button
                    onClick={() => startTrackRadio(currentTrack)}
                    className="flex items-center gap-1 rounded-xl bg-fuchsia-500/20 border border-fuchsia-500/30 px-3 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/30"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Song Radio
                  </button>
                )}
              </div>

              {fsTab === 'visualizer' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
                      {(['bars', 'spectrum', 'waveform', 'circular'] as VisualizerMode[]).map((m) => (
                        <button
                          key={m}
                          onClick={() => updatePreferences({ visualizerMode: m })}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition ${
                            preferences.visualizerMode === m ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Sliders className="h-3.5 w-3.5 text-cyan-400" />
                      <span>EQ:</span>
                      <select
                        value={preferences.eqPreset}
                        onChange={(e) => updatePreferences({ eqPreset: e.target.value })}
                        className="rounded-xl border border-white/10 bg-slate-900 px-2.5 py-1 text-xs text-white outline-none"
                      >
                        {Object.entries(AUDIO_PRESETS).map(([k, p]) => (
                          <option key={k} value={k}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <PlayVisualizerCanvas
                    mode={preferences.visualizerMode}
                    sensitivity={preferences.visualizerSensitivity}
                    height={250}
                  />

                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-slate-300">
                    <span>Visualizer Sensitivity ({preferences.visualizerSensitivity.toFixed(1)}x)</span>
                    <input
                      type="range"
                      min="0.4"
                      max="2.5"
                      step="0.1"
                      value={preferences.visualizerSensitivity}
                      onChange={(e) => updatePreferences({ visualizerSensitivity: Number(e.target.value) })}
                      className="w-44 accent-fuchsia-500"
                    />
                  </div>
                </>
              )}

              {fsTab === 'lyrics' && (
                <div className="h-[340px] overflow-y-auto rounded-3xl border border-white/10 bg-black/30 p-5 space-y-2.5">
                  {lyricsLoading ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      Searching open LRCLIB lyrics catalog...
                    </div>
                  ) : !lyrics?.found ? (
                    <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400 gap-2">
                      <Mic2 className="h-8 w-8 text-slate-600" />
                      <span>No synchronized lyrics indexed in LRCLIB for this track.</span>
                    </div>
                  ) : lyrics.syncedLines.length > 0 ? (
                    <>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300 mb-2">
                        Synced Lyrics · {lyrics.source || 'LRCLIB'} (Click any line to seek)
                      </div>
                      {lyrics.syncedLines.map((line, i) => {
                        const nextLine = lyrics.syncedLines[i + 1];
                        const isActive = currentTime >= line.timeSec && (!nextLine || currentTime < nextLine.timeSec);
                        return (
                          <button
                            key={`${line.timeSec}-${i}`}
                            onClick={() => seekTo(line.timeSec)}
                            className={`block w-full text-left rounded-xl px-3 py-1.5 transition ${
                              isActive
                                ? 'bg-fuchsia-500/20 text-white text-lg font-extrabold'
                                : 'text-slate-400 text-sm hover:text-slate-200'
                            }`}
                          >
                            {line.text}
                          </button>
                        );
                      })}
                    </>
                  ) : (
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-200">
                      {lyrics.plainLyrics}
                    </pre>
                  )}
                </div>
              )}

              {fsTab === 'upnext' && (
                <div className="h-[340px] overflow-y-auto rounded-3xl border border-white/10 bg-black/30 p-4 space-y-1.5">
                  <div className="flex items-center justify-between pb-2 mb-1 border-b border-white/10 text-xs">
                    <span className="font-bold text-slate-300">Active Playback Queue</span>
                    <button
                      onClick={() => updatePreferences({ autoplayRadio: !preferences.autoplayRadio })}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        preferences.autoplayRadio ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      Autoplay Similar {preferences.autoplayRadio ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {queue.map((t, i) => (
                    <div
                      key={`${t.id}-${i}`}
                      onClick={() => playTrack(t, queue)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 cursor-pointer text-xs ${
                        i === queueIndex ? 'bg-fuchsia-500/25 text-white font-bold' : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span className="truncate">{i + 1}. {t.title} — {t.artist}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 ml-2">{t.durationSec > 0 ? formatPlaybackTime(t.durationSec) : ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Persistent Sticky Bottom Player Bar */}
      <footer className="sticky bottom-0 z-40 border-t border-white/10 bg-slate-950/95 px-3 sm:px-6 py-2.5 backdrop-blur-2xl">
        {(playbackError || playbackNotice) && (
          <div
            className={`mb-2 rounded-xl px-3 py-1 text-[11px] font-medium flex items-center justify-between ${
              playbackError ? 'bg-rose-500/20 text-rose-200' : 'bg-cyan-500/15 text-cyan-200'
            }`}
          >
            <span>{playbackError || playbackNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Current Track + Favorite */}
          <div className="flex items-center gap-3 min-w-0 w-full sm:w-64 lg:w-72">
            <button
              onClick={() => setFullscreenNowPlaying(true)}
              className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-800 border border-white/10"
            >
              {currentTrack.artworkUrl && !artErr ? (
                <img src={currentTrack.artworkUrl} alt="" onError={() => setArtErr(true)} className="h-full w-full object-cover" />
              ) : isLive ? (
                <div className="flex h-full w-full items-center justify-center text-cyan-400">
                  <Radio className="h-5 w-5" />
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-fuchsia-400">
                  <Music2 className="h-5 w-5" />
                </div>
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div onClick={() => setFullscreenNowPlaying(true)} className="cursor-pointer truncate text-sm font-bold text-white hover:underline">
                {currentTrack.title}
              </div>
              <div className="truncate text-xs text-slate-400">
                {currentTrack.artist}
              </div>
            </div>

            <button onClick={() => toggleFavorite(currentTrack)} className="rounded-xl p-1.5 text-slate-400 hover:text-rose-400">
              <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          </div>

          {/* Center: Transport & Seek */}
          {!isMiniMode && (
            <div className="flex flex-1 flex-col items-center max-w-xl w-full">
              <div className="flex items-center gap-1.5 sm:gap-3">
                <button
                  onClick={toggleShuffle}
                  title="Shuffle"
                  className={`rounded-lg p-1.5 transition ${shuffle ? 'text-fuchsia-400' : 'text-slate-400 hover:text-white'}`}
                >
                  <Shuffle className="h-4 w-4" />
                </button>
                <button onClick={() => playPrevious()} title="Previous Track" className="rounded-lg p-1.5 text-slate-200 hover:text-white">
                  <SkipBack className="h-5 w-5" />
                </button>
                {!isLive && !externalEmbedUrl && (
                  <button
                    onClick={() => seekTo(Math.max(0, currentTime - 10))}
                    title="Rewind 10s (Left Arrow)"
                    className="rounded-lg p-1.5 text-slate-300 hover:text-white flex items-center gap-0.5 text-[10px] font-bold"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span className="hidden sm:inline">10s</span>
                  </button>
                )}
                <button
                  onClick={() => togglePlayPause()}
                  title="Play / Pause (Space)"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-950 shadow-lg hover:scale-105 transition"
                >
                  {isPlaying ? <Pause className="h-5 w-5 fill-slate-950" /> : <Play className="h-5 w-5 fill-slate-950 ml-0.5" />}
                </button>
                {!isLive && !externalEmbedUrl && (
                  <button
                    onClick={() => seekTo(currentTime + 10)}
                    title="Forward 10s (Right Arrow)"
                    className="rounded-lg p-1.5 text-slate-300 hover:text-white flex items-center gap-0.5 text-[10px] font-bold"
                  >
                    <RotateCw className="h-4 w-4" />
                    <span className="hidden sm:inline">10s</span>
                  </button>
                )}
                <button onClick={() => playNext()} title="Next Track" className="rounded-lg p-1.5 text-slate-200 hover:text-white">
                  <SkipForward className="h-5 w-5" />
                </button>
                <button
                  onClick={cycleRepeat}
                  title={`Repeat: ${repeatMode}`}
                  className={`rounded-lg p-1.5 transition ${repeatMode !== 'off' ? 'text-fuchsia-400' : 'text-slate-400 hover:text-white'}`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
                </button>
              </div>

              <div className="mt-1.5 flex w-full items-center gap-2 text-[11px] font-mono text-slate-400">
                <span>{formatPlaybackTime(currentTime)}</span>
                {isLive ? (
                  <div className="flex-1 h-1.5 rounded-full bg-cyan-500/30 overflow-hidden">
                    <div className="h-full w-1/3 bg-cyan-400 animate-pulse" />
                  </div>
                ) : externalEmbedUrl && !youtubeVideoId ? (
                  <div className="flex-1 h-1.5 rounded-full bg-white/10" />
                ) : (
                  <input
                    type="range"
                    min="0"
                    max={safeDuration}
                    step="0.5"
                    value={Math.min(currentTime, safeDuration)}
                    onChange={(e) => seekTo(Number(e.target.value))}
                    className="flex-1 h-1.5 accent-fuchsia-500 cursor-pointer"
                  />
                )}
                <span>{isLive ? 'LIVE' : formatPlaybackTime(safeDuration)}</span>
              </div>
            </div>
          )}

          {/* Right: Speed, Volume, Queue, Mini, Visualizer Expand */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!isMiniMode && !isLive && !externalEmbedUrl && (
              <select
                value={preferences.playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                title="Playback Speed"
                className="hidden md:block rounded-lg bg-white/5 border border-white/10 px-1.5 py-1 text-[11px] font-bold text-slate-300 outline-none"
              >
                {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <option key={r} value={r} className="bg-slate-900">{r}x</option>
                ))}
              </select>
            )}

            <button onClick={toggleMute} title="Mute (M)" className="rounded-lg p-1.5 text-slate-300 hover:text-white">
              {muted || preferences.volume === 0 ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={muted ? 0 : preferences.volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="hidden sm:block w-20 accent-cyan-400 cursor-pointer"
            />

            <button
              onClick={() => setQueueOpen(!isQueueOpen)}
              title="Toggle Queue"
              className={`rounded-lg p-2 ${isQueueOpen ? 'bg-fuchsia-500/20 text-fuchsia-300' : 'text-slate-300 hover:bg-white/10'}`}
            >
              <ListMusic className="h-4 w-4" />
            </button>

            <button
              onClick={() => setMiniMode(!isMiniMode)}
              title={isMiniMode ? 'Expand Controls' : 'Compact Mini Player'}
              className="hidden md:flex rounded-lg p-2 text-slate-300 hover:bg-white/10"
            >
              {isMiniMode ? <ChevronUp className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
            </button>

            <button
              onClick={() => setFullscreenNowPlaying(true)}
              title="Now Playing Studio & Visualizer (F)"
              className="rounded-lg bg-gradient-to-r from-fuchsia-600/80 to-indigo-600/80 p-2 text-white hover:brightness-110"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              onClick={triggerScreenFullscreen}
              title={isNativeFullscreen ? 'Exit Full Screen (Esc)' : 'Watch Full Screen'}
              className="rounded-lg bg-white/10 p-2 text-slate-200 hover:bg-fuchsia-600 hover:text-white transition"
            >
              <Monitor className="h-4 w-4" />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
