import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Volume1,
  Maximize,
  Minimize,
  SkipForward,
  SkipBack,
  RotateCcw,
  Loader2,
  AlertTriangle,
  Sparkles,
  Captions,
  Sliders,
  ListVideo,
  Bookmark,
  Camera,
  Film,
  PictureInPicture,
  Brain,
  BarChart3,
  FolderSync,
  FileText,
  Music,
  Sun,
} from 'lucide-react';
import Hls from 'hls.js';
import { useVideoPlayerStore } from '@/stores/videoPlayerStore';
import { detectBrowserCodecSupport } from '@/lib/videoCodecs';
import { mediaMetadataDb } from '@/services/mediaMetadataDb';
import { audioStudioEngine } from '@/services/audioStudioEngine';
import { downloadVideoScreenshot } from '@/services/screenshotService';
import { analyticsService } from '@/services/analyticsService';
import { SmartTimeline } from './SmartTimeline';
import { SubtitleOverlay } from './SubtitleOverlay';
import { AudioVisualizerView } from './AudioVisualizerView';
import { VideoQualityCanvas } from './VideoQualityCanvas';
import { AmbilightGlow } from './AmbilightGlow';
import { MiniPlayer } from './MiniPlayer';
import { QueueDrawer } from './panels/QueueDrawer';
import { SubtitleStudioModal } from './panels/SubtitleStudioModal';
import { AudioStudioModal } from './panels/AudioStudioModal';
import { BookmarksDrawer } from './panels/BookmarksDrawer';
import { MediaLibraryModal } from './panels/MediaLibraryModal';
import { SceneDetectionModal } from './panels/SceneDetectionModal';
import { SubtitleEditorModal } from './panels/SubtitleEditorModal';
import { MasterAiModal } from './panels/MasterAiModal';
import { PlaybackAnalyticsModal } from './panels/PlaybackAnalyticsModal';
import { MediaOrganizerModal } from './panels/MediaOrganizerModal';
import { QualityBoostModal } from './panels/QualityBoostModal';
import { MediaInspectorModal } from './panels/MediaInspectorModal';
import { MediaConverterModal } from './panels/MediaConverterModal';
import { Info, RefreshCw, Tv } from 'lucide-react';
import { toast } from 'sonner';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0)
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function getResolutionBadge(width?: number, height?: number): string | null {
  if (!width || !height) return null;
  if (width >= 3840 || height >= 2160) return '4K UHD';
  if (width >= 2560 || height >= 1440) return '2K QHD';
  if (width >= 1920 || height >= 1080) return '1080p FHD';
  if (width >= 1280 || height >= 720) return '720p HD';
  if (height >= 480) return '480p';
  return `${width}×${height}`;
}

const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const;
const CONTROLS_HIDE_DELAY = 3000;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function VideoPlayer() {
  // ---- Refs ---------------------------------------------------------------
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const lastSavedTimeRef = useRef(0);
  const dragCounterRef = useRef(0);

  // ---- Local UI state -----------------------------------------------------
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [isPlayerDraggingOver, setIsPlayerDraggingOver] = useState(false);

  // ---- Store State Selectors ----------------------------------------------
  const videoSrc = useVideoPlayerStore((s) => s.videoSrc);
  const videoFile = useVideoPlayerStore((s) => s.videoFile);
  const fileName = useVideoPlayerStore((s) => s.fileName);
  const isPlaying = useVideoPlayerStore((s) => s.isPlaying);
  const currentTime = useVideoPlayerStore((s) => s.currentTime);
  const duration = useVideoPlayerStore((s) => s.duration);
  const volume = useVideoPlayerStore((s) => s.volume);
  const isMuted = useVideoPlayerStore((s) => s.isMuted);
  const playbackSpeed = useVideoPlayerStore((s) => s.playbackSpeed);
  const isFullscreen = useVideoPlayerStore((s) => s.isFullscreen);
  const isLoading = useVideoPlayerStore((s) => s.isLoading);
  const hasError = useVideoPlayerStore((s) => s.hasError);
  const errorMessage = useVideoPlayerStore((s) => s.errorMessage);
  const isControlsVisible = useVideoPlayerStore((s) => s.isControlsVisible);
  const resolution = useVideoPlayerStore((s) => s.resolution);
  const isAudioOnly = useVideoPlayerStore((s) => s.isAudioOnly);
  const qualitySettings = useVideoPlayerStore((s) => s.qualitySettings);
  const isAmbilightEnabled = useVideoPlayerStore((s) => s.isAmbilightEnabled);
  const activePanel = useVideoPlayerStore((s) => s.activePanel);
  const isMiniPlayer = useVideoPlayerStore((s) => s.isMiniPlayer);
  const queue = useVideoPlayerStore((s) => s.queue);
  const bookmarks = useVideoPlayerStore((s) => s.bookmarks);
  const abRepeat = useVideoPlayerStore((s) => s.abRepeat);
  const detectedScenes = useVideoPlayerStore((s) => s.detectedScenes);
  const isTheaterMode = useVideoPlayerStore((s) => s.isTheaterMode);
  const skipStep = useVideoPlayerStore((s) => s.skipStep);
  const preservesPitch = useVideoPlayerStore((s) => s.preservesPitch);
  const resumePrompt = useVideoPlayerStore((s) => s.resumePrompt);
  const currentHlsLevel = useVideoPlayerStore((s) => s.currentHlsLevel);
  const hlsLevels = useVideoPlayerStore((s) => s.hlsLevels);

  // ---- Stable Action Selectors --------------------------------------------
  const loadVideo = useVideoPlayerStore((s) => s.loadVideo);
  const setPlaying = useVideoPlayerStore((s) => s.setPlaying);
  const setPaused = useVideoPlayerStore((s) => s.setPaused);
  const setCurrentTime = useVideoPlayerStore((s) => s.setCurrentTime);
  const setDuration = useVideoPlayerStore((s) => s.setDuration);
  const setBuffered = useVideoPlayerStore((s) => s.setBuffered);
  const setVolume = useVideoPlayerStore((s) => s.setVolume);
  const toggleMute = useVideoPlayerStore((s) => s.toggleMute);
  const setPlaybackSpeed = useVideoPlayerStore((s) => s.setPlaybackSpeed);
  const setFullscreen = useVideoPlayerStore((s) => s.setFullscreen);
  const setLoading = useVideoPlayerStore((s) => s.setLoading);
  const setError = useVideoPlayerStore((s) => s.setError);
  const clearError = useVideoPlayerStore((s) => s.clearError);
  const setControlsVisible = useVideoPlayerStore((s) => s.setControlsVisible);
  const setVideoLoaded = useVideoPlayerStore((s) => s.setVideoLoaded);
  const setResolution = useVideoPlayerStore((s) => s.setResolution);
  const setActivePanel = useVideoPlayerStore((s) => s.setActivePanel);
  const setMiniPlayer = useVideoPlayerStore((s) => s.setMiniPlayer);
  const setPointA = useVideoPlayerStore((s) => s.setPointA);
  const setPointB = useVideoPlayerStore((s) => s.setPointB);
  const clearAbRepeat = useVideoPlayerStore((s) => s.clearAbRepeat);
  const playNext = useVideoPlayerStore((s) => s.playNext);
  const playPrevious = useVideoPlayerStore((s) => s.playPrevious);
  const toggleAmbilight = useVideoPlayerStore((s) => s.toggleAmbilight);
  const setSkipStep = useVideoPlayerStore((s) => s.setSkipStep);
  const toggleTheaterMode = useVideoPlayerStore((s) => s.toggleTheaterMode);
  const dismissResumePrompt = useVideoPlayerStore((s) => s.dismissResumePrompt);
  const acceptResumePrompt = useVideoPlayerStore((s) => s.acceptResumePrompt);
  const setHlsLevels = useVideoPlayerStore((s) => s.setHlsLevels);
  const setHlsLevel = useVideoPlayerStore((s) => s.setHlsLevel);

  // ---- Mobile Touch Feedback ----------------------------------------------
  const [touchFeedback, setTouchFeedback] = useState<{ side: 'left' | 'right'; text: string } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });

  // ---- Codec compatibility pre-check --------------------------------------
  useEffect(() => {
    if (videoFile) {
      const probe = detectBrowserCodecSupport(videoFile);
      if (!probe.isSupported) {
        toast.warning(`Format Alert: ${probe.formatName}`, {
          description: probe.recommendedAction || probe.details || 'This video format may not be natively supported.',
          duration: 5000,
        });
      }
    }
  }, [videoFile]);

  // ---- HLS.js and Source Handling -----------------------------------------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSrc) return;

    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.destroy();
      hlsInstanceRef.current = null;
    }

    const isHls =
      videoSrc.includes('.m3u8') ||
      (!videoSrc.startsWith('blob:') && videoSrc.includes('m3u8'));

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      hlsInstanceRef.current = hls;

      hls.loadSource(videoSrc);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (data.levels && data.levels.length > 0) {
          const levels = data.levels.map((lvl, idx) => ({
            id: idx,
            height: lvl.height,
            bitrate: lvl.bitrate,
            label: `${lvl.height}p (${Math.round(lvl.bitrate / 1000)}kbps)`,
          }));
          setHlsLevels(levels);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError();
              break;
            default:
              hls.destroy();
              setError(`HLS Stream Error: ${data.details || 'Unable to play stream'}`);
              break;
          }
        }
      });
    } else if (isHls && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = videoSrc;
    } else {
      video.src = videoSrc;
    }

    return () => {
      if (hlsInstanceRef.current) {
        hlsInstanceRef.current.destroy();
        hlsInstanceRef.current = null;
      }
    };
  }, [videoSrc, setError]);

  // ---- Controls auto-hide -------------------------------------------------
  const showControls = useCallback(() => {
    setControlsVisible(true);

    if (controlsTimerRef.current) {
      clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
    }

    if (useVideoPlayerStore.getState().isPlaying) {
      controlsTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, CONTROLS_HIDE_DELAY);
    }
  }, [setControlsVisible]);

  useEffect(() => {
    if (isPlaying) {
      showControls();
    } else {
      setControlsVisible(true);
      if (controlsTimerRef.current) {
        clearTimeout(controlsTimerRef.current);
        controlsTimerRef.current = null;
      }
    }
  }, [isPlaying, showControls, setControlsVisible]);

  useEffect(() => {
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
      audioStudioEngine.cleanup();
    };
  }, []);

  // ---- Fullscreen listener ------------------------------------------------
  useEffect(() => {
    const handleFsChange = () => {
      const isFull = !!document.fullscreenElement;
      setFullscreen(isFull);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [setFullscreen]);

  // ---- Video element event handlers ---------------------------------------
  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration);
    setVideoLoaded();

    if (video.videoWidth && video.videoHeight) {
      setResolution({ width: video.videoWidth, height: video.videoHeight });
    }

    // Attach Web Audio API Studio Engine (10-Band EQ, Tone, Delay, Balance)
    try {
      audioStudioEngine.attachVideo(video);
      const storeState = useVideoPlayerStore.getState();
      audioStudioEngine.setAllBands(storeState.eqGains);
      audioStudioEngine.setBass(storeState.bassGain);
      audioStudioEngine.setTreble(storeState.trebleGain);
      audioStudioEngine.setPan(storeState.stereoPan);
      audioStudioEngine.setAudioDelay(storeState.audioDelay);
    } catch (e) {
      console.warn('AudioStudio attach error:', e);
    }

    // Persist media metadata to IndexedDB & restore checkpoint if available
    const mediaId = `${videoFile?.name || 'video'}_${videoFile?.size || 0}`;
    mediaMetadataDb
      .saveMediaItem({
        id: mediaId,
        name: videoFile?.name || fileName || 'Video',
        size: videoFile?.size || 0,
        duration: video.duration || 0,
        resolution: video.videoWidth && video.videoHeight ? `${video.videoWidth}×${video.videoHeight}` : undefined,
        lastPlayed: Date.now(),
        continueTime: 0,
        isFavorite: false,
        collections: ['Local Videos'],
      })
      .then(() => {
        mediaMetadataDb.getMediaItem(mediaId).then((item) => {
          if (item && item.continueTime > 5 && item.continueTime < (video.duration - 5)) {
            toast.info(`Resuming from ${formatTime(item.continueTime)}`, {
              duration: 4000,
              action: {
                label: 'Restart',
                onClick: () => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0;
                    setCurrentTime(0);
                  }
                },
              },
            });
            video.currentTime = item.continueTime;
            setCurrentTime(item.continueTime);
          }
        });
      });

    // Apply speed and volume
    video.playbackRate = playbackSpeed;
    video.volume = volume;
    video.muted = isMuted;

    video
      .play()
      .then(() => {
        setPlaying(true);
      })
      .catch(() => {
        // Autoplay blocked by browser policy
      });
  }, [playbackSpeed, volume, isMuted, videoFile, fileName, setDuration, setVideoLoaded, setResolution, setCurrentTime, setPlaying]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    setCurrentTime(video.currentTime);

    // Feature 1: A-B Repeat Loop Check
    const state = useVideoPlayerStore.getState();
    if (state.abRepeat.active && state.abRepeat.b !== null && state.abRepeat.a !== null && video.currentTime >= state.abRepeat.b) {
      video.currentTime = state.abRepeat.a;
      setCurrentTime(state.abRepeat.a);
      return;
    }

    // Feature 5: Throttled Continue Watching Persistence (every 3s)
    const now = Date.now();
    if (now - lastSavedTimeRef.current > 3000) {
      lastSavedTimeRef.current = now;
      const mediaId = `${videoFile?.name || 'video'}_${videoFile?.size || 0}`;
      mediaMetadataDb.updateContinueTime(mediaId, video.currentTime, video.duration);
    }
  }, [videoFile, setCurrentTime]);

  const handleProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.duration === 0) return;
    const buf = video.buffered;
    if (buf.length > 0) {
      const end = buf.end(buf.length - 1);
      setBuffered((end / video.duration) * 100);
    }
  }, [setBuffered]);

  const handlePlay = useCallback(() => {
    audioStudioEngine.ensureContextResumed();
    setPlaying(true);
    setPaused(false);
  }, [setPlaying, setPaused]);

  const handlePause = useCallback(() => {
    setPlaying(false);
    setPaused(true);
    const video = videoRef.current;
    if (video && video.currentTime > 2) {
      const mediaId = `${videoFile?.name || 'video'}_${videoFile?.size || 0}`;
      analyticsService.recordSession(
        mediaId,
        videoFile?.name || fileName || 'Video',
        video.currentTime,
        video.duration,
      );
    }
  }, [setPlaying, setPaused, videoFile, fileName]);

  const handleEnded = useCallback(() => {
    const { repeatMode, abRepeat: ab, queue: currentQ, currentQueueIndex: cIdx } = useVideoPlayerStore.getState();
    const video = videoRef.current;

    // Record session into Playback Analytics
    if (video && video.currentTime > 3) {
      const mediaId = `${videoFile?.name || 'video'}_${videoFile?.size || 0}`;
      analyticsService.recordSession(
        mediaId,
        videoFile?.name || fileName || 'Video',
        video.currentTime,
        video.duration,
      );
    }

    // A-B Repeat takes highest precedence
    if (ab.active && ab.a !== null && video) {
      video.currentTime = ab.a;
      video.play().catch(() => {});
      return;
    }

    // Repeat one
    if (repeatMode === 'one' && video) {
      video.currentTime = 0;
      video.play().catch(() => {});
      return;
    }

    // Advance queue if more items exist or repeat all
    if (currentQ.length > 1 && (repeatMode === 'all' || cIdx < currentQ.length - 1)) {
      playNext();
    } else {
      setPlaying(false);
      setPaused(true);
    }
  }, [playNext, setPlaying, setPaused, videoFile, fileName]);

  const handleWaiting = useCallback(() => {
    setLoading(true);
  }, [setLoading]);

  const handleCanPlay = useCallback(() => {
    setLoading(false);
  }, [setLoading]);

  const handleVideoError = useCallback(() => {
    const video = videoRef.current;
    if (!video?.error) return;
    const code = video.error.code;
    let message = 'An unknown playback error occurred';

    if (code === MediaError.MEDIA_ERR_ABORTED) {
      message = 'Playback was aborted.';
    } else if (code === MediaError.MEDIA_ERR_NETWORK) {
      message = 'A network error occurred while loading the video.';
    } else if (code === MediaError.MEDIA_ERR_DECODE || code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
      const ext = videoFile?.name.split('.').pop()?.toUpperCase() || 'this video';
      message = `Your browser cannot decode ${ext}. Browser video engines require standardized codecs like H.264 / AAC (MP4) or VP9 / Opus (WebM). If this file uses HEVC, AC3, or unsupported audio tracks, please convert it or play in a compatible browser.`;
    }

    setError(message);
  }, [videoFile, setError]);

  const handleVolumeChange = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setVolume(video.volume);
  }, [setVolume]);

  // ---- Playback control actions -------------------------------------------
  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    audioStudioEngine.ensureContextResumed();
    if (video.paused || video.ended) {
      video.play().catch(() => {
        toast.error('Playback failed — your browser may be blocking playback.');
      });
    } else {
      video.pause();
    }
  }, []);

  const seekRelative = useCallback(
    (seconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const target = Math.max(0, Math.min(video.currentTime + seconds, video.duration || 0));
      video.currentTime = target;
      setCurrentTime(target);
    },
    [setCurrentTime],
  );

  const changeVolume = useCallback(
    (vol: number) => {
      const video = videoRef.current;
      if (!video) return;
      const clamped = Math.max(0, Math.min(1, vol));
      video.volume = clamped;
      video.muted = clamped === 0;
      setVolume(clamped);
    },
    [setVolume],
  );

  const handleToggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    toggleMute();
    const next = useVideoPlayerStore.getState();
    video.volume = next.volume;
    video.muted = next.isMuted;
  }, [toggleMute]);

  const changePlaybackSpeed = useCallback(
    (speed: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.playbackRate = speed;
      setPlaybackSpeed(speed);
      setSpeedMenuOpen(false);
      toast.success(`Speed: ${speed}x`);
    },
    [setPlaybackSpeed],
  );

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      container.requestFullscreen().catch(() => {
        toast.error('Fullscreen is not permitted or supported in this browser.');
      });
    }
  }, []);

  // Quick Screenshot Action
  const takeQuickScreenshot = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const base = fileName ? fileName.replace(/\.[^/.]+$/, '') : 'frame';
      await downloadVideoScreenshot(video, `${base}_${Math.floor(video.currentTime)}s`);
      toast.success('Screenshot downloaded as PNG!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Screenshot failed: ${msg}`);
    }
  }, [fileName]);

  // Picture-in-Picture / Mini-Player Toggle
  const togglePictureInPicture = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        setMiniPlayer(!isMiniPlayer);
      }
    } else if ('requestPictureInPicture' in video) {
      try {
        await video.requestPictureInPicture();
      } catch {
        setMiniPlayer(true);
      }
    } else {
      setMiniPlayer(!isMiniPlayer);
    }
  }, [isMiniPlayer, setMiniPlayer]);

  // Sync volume / speed to video element on changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = playbackSpeed;
    (video as any).preservesPitch = preservesPitch;
  }, [playbackSpeed, preservesPitch]);

  useEffect(() => {
    if (hlsInstanceRef.current && currentHlsLevel !== undefined) {
      hlsInstanceRef.current.currentLevel = currentHlsLevel;
    }
  }, [currentHlsLevel]);

  // ---- Keyboard shortcuts -------------------------------------------------
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;

      const key = e.key;
      let handled = true;

      // Alt+T: Theater Mode
      if (e.altKey && (key === 't' || key === 'T')) {
        toggleTheaterMode();
        toast.info(!isTheaterMode ? 'Theater Mode Enabled' : 'Standard Mode');
        e.preventDefault();
        return;
      }

      switch (key) {
        case ' ':
        case 'k':
        case 'K':
          togglePlayPause();
          break;
        case 'ArrowLeft':
        case 'j':
        case 'J':
          seekRelative(-skipStep);
          break;
        case 'ArrowRight':
        case 'l':
        case 'L':
          seekRelative(skipStep);
          break;
        case 'ArrowUp':
          changeVolume(volume + 0.1);
          break;
        case 'ArrowDown':
          changeVolume(volume - 0.1);
          break;
        case 'm':
        case 'M':
          handleToggleMute();
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          break;
        case 'c':
        case 'C':
          setActivePanel('subtitles');
          break;
        case 'u':
        case 'U':
          setActivePanel('sub-editor');
          break;
        case 'e':
        case 'E':
          setActivePanel('audio');
          break;
        case 'q':
        case 'Q':
          setActivePanel('queue');
          break;
        case 'b':
        case 'B':
          setActivePanel('bookmarks');
          break;
        case 't':
        case 'T':
          setActivePanel('intelligence');
          break;
        case 'x':
        case 'X':
          setActivePanel('scenes');
          break;
        case 'y':
        case 'Y':
          setActivePanel('analytics');
          break;
        case 'o':
        case 'O':
          setActivePanel('organizer');
          break;
        case 's':
        case 'S':
          takeQuickScreenshot();
          break;
        case 'n':
        case 'N':
          playNext();
          break;
        case 'p':
        case 'P':
          playPrevious();
          break;
        case 'i':
        case 'I':
          togglePictureInPicture();
          break;
        case 'v':
        case 'V':
          setActivePanel(activePanel === 'quality' ? 'none' : 'quality');
          break;
        case 'a':
        case 'A':
          toggleAmbilight();
          toast.info(`Ambilight Glow: ${!isAmbilightEnabled ? 'Enabled' : 'Disabled'}`);
          break;
        case '[':
          setPointA(currentTime);
          toast.info(`A-B Loop: Point A set at ${formatTime(currentTime)}`);
          break;
        case ']':
          setPointB(currentTime);
          toast.info(`A-B Loop: Point B set at ${formatTime(currentTime)}`);
          break;
        case '\\':
          clearAbRepeat();
          toast.info('A-B Loop cleared');
          break;
        case '.':
        case '>': {
          if (e.shiftKey || key === '>') {
            const idx = PLAYBACK_SPEEDS.indexOf(playbackSpeed as (typeof PLAYBACK_SPEEDS)[number]);
            if (idx < PLAYBACK_SPEEDS.length - 1) {
              changePlaybackSpeed(PLAYBACK_SPEEDS[idx + 1]);
            }
          } else {
            // Feature 19: Step forward 1 frame (~1/30s)
            seekRelative(1 / 30);
            toast.info('Step Frame (+1/30s)');
          }
          break;
        }
        case ',':
        case '<': {
          if (e.shiftKey || key === '<') {
            const idx = PLAYBACK_SPEEDS.indexOf(playbackSpeed as (typeof PLAYBACK_SPEEDS)[number]);
            if (idx > 0) {
              changePlaybackSpeed(PLAYBACK_SPEEDS[idx - 1]);
            }
          } else {
            // Feature 19: Step backward 1 frame (~1/30s)
            seekRelative(-1 / 30);
            toast.info('Step Frame (-1/30s)');
          }
          break;
        }
        default:
          if (/^[0-9]$/.test(key) && duration > 0) {
            const targetTime = (Number(key) / 10) * duration;
            if (videoRef.current) videoRef.current.currentTime = targetTime;
            setCurrentTime(targetTime);
          } else {
            handled = false;
          }
      }

      if (handled) {
        e.preventDefault();
        e.stopPropagation();
        showControls();
      }
    },
    [
      togglePlayPause,
      seekRelative,
      changeVolume,
      handleToggleMute,
      toggleFullscreen,
      changePlaybackSpeed,
      showControls,
      takeQuickScreenshot,
      togglePictureInPicture,
      setActivePanel,
      playNext,
      playPrevious,
      setPointA,
      setPointB,
      clearAbRepeat,
      setCurrentTime,
      volume,
      playbackSpeed,
      duration,
      currentTime,
      toggleAmbilight,
      isAmbilightEnabled,
    ],
  );

  // ---- Drag and drop new video onto player --------------------------------
  const handlePlayerDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (dragCounterRef.current === 1) {
      setIsPlayerDraggingOver(true);
    }
  }, []);

  const handlePlayerDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const handlePlayerDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current === 0) {
      setIsPlayerDraggingOver(false);
    }
  }, []);

  const handlePlayerDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsPlayerDraggingOver(false);
      const files = Array.from(e.dataTransfer.files).filter((file) =>
        file.type.startsWith('video/') || /\.(mp4|mkv|webm|mov|avi|flv|wmv|m4v)$/i.test(file.name),
      );
      if (files.length === 1) {
        loadVideo(files[0]);
        toast.info(`Playing: ${files[0].name}`);
      } else if (files.length > 1) {
        loadVideo(files[0]);
        useVideoPlayerStore.getState().addToQueue(files.slice(1));
        toast.success(`Playing first video, added ${files.length - 1} more to queue!`);
      }
    },
    [loadVideo],
  );

  // Feature 30: Responsive Mobile Touch Controls (double-tap to seek, ripple visual)
  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('[data-controls]')) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const now = performance.now();
      const delta = now - lastTapRef.current.time;
      const dist = Math.abs(touch.clientX - lastTapRef.current.x);

      if (delta < 320 && dist < 50) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const isLeft = touch.clientX < rect.left + rect.width / 2;
          if (isLeft) {
            seekRelative(-skipStep);
            setTouchFeedback({ side: 'left', text: `-${skipStep}s` });
          } else {
            seekRelative(skipStep);
            setTouchFeedback({ side: 'right', text: `+${skipStep}s` });
          }
          setTimeout(() => setTouchFeedback(null), 600);
        }
        lastTapRef.current = { time: 0, x: 0 };
      } else {
        lastTapRef.current = { time: now, x: touch.clientX };
      }
    },
    [seekRelative, skipStep],
  );

  // ---- Volume icon helper -------------------------------------------------
  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  const volumeTrackStyle: React.CSSProperties = {
    background: `linear-gradient(
      to right,
      #06b6d4 0%,
      #06b6d4 ${volume * 100}%,
      rgba(255,255,255,0.2) ${volume * 100}%,
      rgba(255,255,255,0.2) 100%
    )`,
  };

  // ---- Close speed menu on outside click ----------------------------------
  const speedMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!speedMenuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (speedMenuRef.current && !speedMenuRef.current.contains(e.target as Node)) {
        setSpeedMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [speedMenuOpen]);

  if (!videoSrc) return null;

  const resBadge = getResolutionBadge(resolution?.width, resolution?.height);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full bg-black rounded-2xl overflow-hidden outline-none group select-none ${
        !isControlsVisible && isPlaying ? 'cursor-none' : ''
      } ${isTheaterMode ? 'shadow-2xl' : ''}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={showControls}
      onTouchEnd={handleTouchEnd}
      onDragEnter={handlePlayerDragEnter}
      onDragOver={handlePlayerDragOver}
      onDragLeave={handlePlayerDragLeave}
      onDrop={handlePlayerDrop}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('[data-controls]')) return;
        showControls();
      }}
    >
      {/* ---- Range Input Global Styles ---- */}
      <style>{`
        .vp-range {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 4px;
          border-radius: 9999px;
          outline: none;
          cursor: pointer;
          transition: height 0.15s ease;
        }
        .vp-range:hover {
          height: 6px;
        }
        .vp-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: white;
          box-shadow: 0 1px 6px rgba(0,0,0,0.6);
          cursor: pointer;
          transition: transform 0.15s ease;
        }
        .vp-range:hover::-webkit-slider-thumb {
          transform: scale(1.3);
        }
        .vp-range::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border: none;
          border-radius: 50%;
          background: white;
          box-shadow: 0 1px 6px rgba(0,0,0,0.6);
          cursor: pointer;
          transition: transform 0.15s ease;
        }
        .vp-range:hover::-moz-range-thumb {
          transform: scale(1.3);
        }
        .vp-range::-webkit-slider-runnable-track {
          border-radius: 9999px;
        }
        .vp-range::-moz-range-track {
          height: 4px;
          border-radius: 9999px;
          background: transparent;
        }
        .vp-volume {
          width: 72px;
        }
      `}</style>

      {/* ---- Dynamic Ambient Screen Glow (Ambilight) ---- */}
      <AmbilightGlow videoRef={videoRef} />

      {/* ---- Feature 22: Resume Playback Checkpoint Banner ---- */}
      {resumePrompt?.show && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-neutral-900/95 border border-cyan-500/50 backdrop-blur-md shadow-2xl animate-in fade-in slide-in-from-top-4">
          <span className="text-xs text-white">
            Resume playback from <strong className="text-cyan-400 font-mono">{formatTime(resumePrompt.time)}</strong>?
          </span>
          <button
            onClick={() => {
              if (videoRef.current) {
                videoRef.current.currentTime = resumePrompt.time;
              }
              acceptResumePrompt();
              toast.success(`Resumed playback at ${formatTime(resumePrompt.time)}`);
            }}
            className="px-3 py-1 bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold rounded-lg transition-colors shadow-sm"
          >
            Resume
          </button>
          <button
            onClick={dismissResumePrompt}
            className="px-2 py-1 text-xs text-neutral-400 hover:text-white transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ---- Feature 30: Touch Skip Ripple Indicator ---- */}
      {touchFeedback && (
        <div
          className={`absolute top-1/2 -translate-y-1/2 z-30 pointer-events-none flex flex-col items-center justify-center w-20 h-20 rounded-full bg-cyan-500/30 border border-cyan-400/50 backdrop-blur-sm animate-ping ${
            touchFeedback.side === 'left' ? 'left-12' : 'right-12'
          }`}
        >
          <span className="text-sm font-bold text-white">{touchFeedback.text}</span>
        </div>
      )}

      {/* ---- Video Element (handles both video and audio playback) ---- */}
      <video
        ref={videoRef}
        preload="metadata"
        playsInline
        className={`absolute inset-0 w-full h-full object-contain bg-black ${
          isAudioOnly ? 'opacity-0 pointer-events-none' : ''
        }`}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onProgress={handleProgress}
        onPlay={handlePlay}
        onPause={handlePause}
        onEnded={handleEnded}
        onWaiting={handleWaiting}
        onCanPlay={handleCanPlay}
        onError={handleVideoError}
        onVolumeChange={handleVolumeChange}
      />

      {/* ---- Audio-Only Music Studio & Live Visualizer ---- */}
      {isAudioOnly && <AudioVisualizerView />}

      {/* ---- Phase 4: Real-Time GPU Quality Boost & 4K Super-Resolution Canvas ---- */}
      {!isAudioOnly && <VideoQualityCanvas videoRef={videoRef} />}

      {/* ---- Feature 3: Subtitle Overlay (Video Only) ---- */}
      {!isAudioOnly && <SubtitleOverlay />}

      {/* ---- Drag Over Drop Overlay ---- */}
      {isPlayerDraggingOver && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-cyan-950/80 backdrop-blur-md border-2 border-dashed border-cyan-400">
          <Sparkles className="w-12 h-12 text-cyan-300 animate-pulse mb-2" />
          <span className="text-base font-bold text-white">Drop video or audio to play / enqueue</span>
          <span className="text-xs text-cyan-200/70 mt-1">Single file replaces current; multiple files enqueue</span>
        </div>
      )}

      {/* ---- Loading Overlay ---- */}
      {isLoading && !hasError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/50 backdrop-blur-sm pointer-events-none">
          <Loader2 className="w-12 h-12 text-cyan-400 animate-spin" />
          <span className="mt-3 text-xs text-white/80 font-medium">Buffering media…</span>
        </div>
      )}

      {/* ---- Error Overlay ---- */}
      {hasError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md p-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-4">
            <AlertTriangle className="w-7 h-7 text-red-400" />
          </div>
          <h3 className="text-base font-bold text-white mb-2">Video Playback Error</h3>
          <p className="text-white/70 text-xs max-w-md mb-6 leading-relaxed">
            {errorMessage || 'This video format or codec cannot be decoded by your browser.'}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                clearError();
                const video = videoRef.current;
                if (video && videoSrc) {
                  video.load();
                }
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-all border border-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Try Again
            </button>
            <button
              onClick={() => {
                useVideoPlayerStore.getState().closeVideo();
              }}
              className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-xs font-semibold transition-all border border-cyan-500/30"
            >
              Choose Another File
            </button>
          </div>
        </div>
      )}

      {/* ---- Click-to-Play Overlay ---- */}
      {!hasError && (
        <button
          className="absolute inset-0 z-10 flex items-center justify-center cursor-pointer"
          onClick={togglePlayPause}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {!isPlaying && isControlsVisible && !isLoading && (
            <div className="w-20 h-20 rounded-full bg-cyan-500 text-black flex items-center justify-center shadow-2xl shadow-cyan-500/30 transition-transform hover:scale-110">
              <Play className="w-9 h-9 ml-1 fill-black" />
            </div>
          )}
        </button>
      )}

      {/* ---- Top Gradient & Media Title Bar ---- */}
      <div
        className={`absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-black/80 via-black/40 to-transparent z-10 pointer-events-none transition-opacity duration-300 px-4 pt-3 flex items-start justify-between ${
          isControlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center gap-2 max-w-[55%] pointer-events-auto">
          {isAudioOnly ? (
            <div className="p-1.5 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30">
              <Music className="w-4 h-4" />
            </div>
          ) : (
            <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              <Film className="w-4 h-4" />
            </div>
          )}
          <span className="text-xs sm:text-sm font-medium text-white/90 truncate" title={fileName || 'Media'}>
            {fileName || 'Media'}
          </span>
          {isAudioOnly && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 tracking-wider">
              MUSIC
            </span>
          )}
        </div>

        {/* Feature 4, 11, 27 Top Quick Access Actions */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => setActivePanel('inspector')}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/10 transition-colors backdrop-blur-md"
            title="Inspect Format, Codecs & Metadata (Feature 4)"
          >
            <Info className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Inspect</span>
          </button>
          <button
            onClick={() => setActivePanel('converter')}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/30 transition-colors backdrop-blur-md"
            title="Local Transcoder & Conversion Fallback (Features 11-15)"
          >
            <RefreshCw className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Transcode</span>
          </button>
          <button
            onClick={toggleTheaterMode}
            className={`p-1.5 rounded-lg border transition-colors backdrop-blur-md ${
              isTheaterMode
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
            }`}
            title="Theater Mode (Alt+T) [Feature 27]"
          >
            <Tv className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ---- Bottom Controls Bar ---- */}
      <div
        data-controls
        className={`absolute bottom-0 inset-x-0 z-20 transition-opacity duration-300 ${
          isControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="bg-gradient-to-t from-black/95 via-black/70 to-transparent pt-14 pb-3 px-4">
          {/* ---- Feature 1: Smart Timeline with Hover Previews, Markers, A-B Repeat ---- */}
          <div className="relative mb-2 px-0.5">
            <SmartTimeline videoRef={videoRef} />
          </div>

          {/* ---- Controls Row ---- */}
          <div className="flex items-center justify-between gap-1 flex-wrap sm:flex-nowrap">
            {/* Left Controls */}
            <div className="flex items-center gap-0.5 sm:gap-1">
              {/* Previous in Queue */}
              {queue.length > 1 && (
                <button
                  onClick={playPrevious}
                  className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all"
                  title="Previous Video (P)"
                  aria-label="Previous video"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
              )}

              {/* Rewind */}
              <button
                onClick={() => seekRelative(-skipStep)}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all"
                title={`Rewind ${skipStep}s (← / J)`}
                aria-label={`Rewind ${skipStep} seconds`}
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Play / Pause */}
              <button
                onClick={togglePlayPause}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white transition-all"
                title={isPlaying ? 'Pause (Space / K)' : 'Play (Space / K)'}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-white" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5 fill-white" />
                )}
              </button>

              {/* Forward */}
              <button
                onClick={() => seekRelative(skipStep)}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all"
                title={`Forward ${skipStep}s (→ / L)`}
                aria-label={`Forward ${skipStep} seconds`}
              >
                <SkipForward className="w-4 h-4" />
              </button>

              {/* Feature 18: Custom Skip Controls Step Selector */}
              <button
                onClick={() => {
                  const steps = [5, 10, 15, 30];
                  const nextIdx = (steps.indexOf(skipStep) + 1) % steps.length;
                  setSkipStep(steps[nextIdx]);
                  toast.info(`Skip Interval: ${steps[nextIdx]}s`);
                }}
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-white/10 hover:bg-white/20 text-white/90 border border-white/10 transition-colors"
                title="Change Skip Interval (5s, 10s, 15s, 30s) [Feature 18]"
              >
                ±{skipStep}s
              </button>

              {/* Next in Queue */}
              {queue.length > 1 && (
                <button
                  onClick={playNext}
                  className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all"
                  title="Next Video (N)"
                  aria-label="Next video"
                >
                  <SkipForward className="w-4 h-4 text-cyan-400" />
                </button>
              )}

              {/* Volume & Mute */}
              <div className="flex items-center gap-1 ml-1">
                <button
                  onClick={handleToggleMute}
                  className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all"
                  title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  <VolumeIcon className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  className="vp-range vp-volume hidden sm:block"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  style={volumeTrackStyle}
                  aria-label="Volume slider"
                />
              </div>

              {/* Current Time / Duration */}
              <span className="ml-2 text-xs text-white/70 font-mono tabular-nums whitespace-nowrap select-none">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1 sm:gap-1.5">
              {/* Resolution or Audio Badge */}
              {isAudioOnly ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1 shadow-sm shadow-purple-500/10">
                  <Music className="w-3 h-3 text-purple-400" />
                  <span>AUDIO MODE</span>
                </span>
              ) : qualitySettings.enabled ? (
                <button
                  onClick={() => setActivePanel('quality')}
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 hidden md:flex items-center gap-1 shadow-sm shadow-amber-500/20 hover:bg-amber-500/30 transition-all cursor-pointer"
                  title="Super-Resolution Upscaling Active. Click to adjust."
                >
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>
                    {qualitySettings.upscaleTarget === '4k' || (qualitySettings.upscaleTarget === 'auto' && (resolution?.width || 0) >= 1280)
                      ? '4K UHD UPSCALE ⚡'
                      : '1080p FHD UPSCALE ⚡'}
                  </span>
                </button>
              ) : (
                resBadge && (
                  <button
                    onClick={() => setActivePanel('quality')}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hidden md:inline-block hover:bg-cyan-500/30 transition-all cursor-pointer"
                    title="Click to boost resolution & quality"
                  >
                    {resBadge}
                  </button>
                )
              )}

              {/* Ambilight Screen Glow Toggle */}
              <button
                onClick={toggleAmbilight}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  isAmbilightEnabled
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30 shadow-sm shadow-amber-400/10'
                    : 'text-white/60 hover:bg-white/10 hover:text-white'
                }`}
                title="Ambilight Screen Glow (A)"
                aria-label="Ambilight screen glow"
              >
                <Sun className="w-4 h-4 text-amber-300" />
              </button>

              {/* Phase 4: Video Quality Boost & 4K Super-Resolution */}
              {!isAudioOnly && (
                <button
                  onClick={() => setActivePanel('quality')}
                  className={`relative p-1.5 sm:p-2 rounded-xl transition-all ${
                    activePanel === 'quality' || qualitySettings.enabled
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm shadow-amber-500/20'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                  title="Quality Boost & 4K Super-Resolution (V)"
                  aria-label="Quality boost"
                >
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  {qualitySettings.enabled && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-amber-400 rounded-full animate-ping" />
                  )}
                </button>
              )}

              {/* Phase 3: Video Intelligence & Insights */}
              <button
                onClick={() => setActivePanel('intelligence')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'intelligence'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="MasterAI Media Intelligence (T)"
                aria-label="MasterAI media intelligence"
              >
                <Brain className="w-4 h-4" />
              </button>

              {/* Phase 3: Smart Scene & Chapter Detection */}
              <button
                onClick={() => setActivePanel('scenes')}
                className={`relative p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'scenes'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Smart Scene Detection (X)"
                aria-label="Smart scene detection"
              >
                <Sparkles className="w-4 h-4" />
                {detectedScenes.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-cyan-400 text-black text-[9px] font-bold rounded-full flex items-center justify-center">
                    {detectedScenes.length}
                  </span>
                )}
              </button>

              {/* Phase 3: Subtitle Editor Studio */}
              <button
                onClick={() => setActivePanel('sub-editor')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'sub-editor'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Subtitle Editor & Dictation (U)"
                aria-label="Subtitle editor"
              >
                <FileText className="w-4 h-4" />
              </button>

              {/* Subtitles Studio Appearance Toggle */}
              <button
                onClick={() => setActivePanel('subtitles')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'subtitles'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Subtitle Settings (C)"
                aria-label="Subtitle settings"
              >
                <Captions className="w-4 h-4" />
              </button>

              {/* Audio Studio Toggle (10-Band EQ) */}
              <button
                onClick={() => setActivePanel('audio')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'audio'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Audio Studio & 10-Band EQ (E)"
                aria-label="Audio studio"
              >
                <Sliders className="w-4 h-4" />
              </button>

              {/* Bookmarks Drawer Toggle */}
              <button
                onClick={() => setActivePanel('bookmarks')}
                className={`relative p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'bookmarks'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Bookmarks & Screenshots (B)"
                aria-label="Bookmarks"
              >
                <Bookmark className="w-4 h-4" />
                {bookmarks.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-amber-400 text-black text-[9px] font-bold rounded-full flex items-center justify-center">
                    {bookmarks.length}
                  </span>
                )}
              </button>

              {/* Quick Frame Screenshot */}
              <button
                onClick={takeQuickScreenshot}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all hidden xs:flex"
                title="Capture Screenshot PNG (S)"
                aria-label="Capture screenshot"
              >
                <Camera className="w-4 h-4" />
              </button>

              {/* Queue Drawer Toggle */}
              <button
                onClick={() => setActivePanel('queue')}
                className={`relative p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'queue'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Playback Queue (Q)"
                aria-label="Playback queue"
              >
                <ListVideo className="w-4 h-4" />
                {queue.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-cyan-400 text-black text-[9px] font-bold rounded-full flex items-center justify-center">
                    {queue.length}
                  </span>
                )}
              </button>

              {/* Phase 3: Playback Analytics */}
              <button
                onClick={() => setActivePanel('analytics')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'analytics'
                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Playback Analytics (Y)"
                aria-label="Playback analytics"
              >
                <BarChart3 className="w-4 h-4" />
              </button>

              {/* Phase 3: Media Organizer */}
              <button
                onClick={() => setActivePanel('organizer')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'organizer'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Media Organizer & Deduplicator (O)"
                aria-label="Media organizer"
              >
                <FolderSync className="w-4 h-4" />
              </button>

              {/* Media Library 2.0 */}
              <button
                onClick={() => setActivePanel('library')}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  activePanel === 'library'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Media Library 2.0"
                aria-label="Media library"
              >
                <Film className="w-4 h-4" />
              </button>

              {/* Playback Speed Menu */}
              <div className="relative" ref={speedMenuRef}>
                <button
                  onClick={() => setSpeedMenuOpen((prev) => !prev)}
                  className="px-2 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-all border border-white/10"
                  title="Playback Speed (< >)"
                  aria-label="Playback speed"
                >
                  {playbackSpeed === 1 ? '1x' : `${playbackSpeed}x`}
                </button>

                {speedMenuOpen && (
                  <div className="absolute bottom-full right-0 mb-2 py-1 min-w-[110px] bg-zinc-900/95 backdrop-blur-xl rounded-xl border border-white/15 shadow-2xl overflow-hidden z-30">
                    <div className="px-3 py-1 text-[10px] font-bold uppercase text-white/40 tracking-wider">
                      Speed
                    </div>
                    {PLAYBACK_SPEEDS.map((speed) => (
                      <button
                        key={speed}
                        onClick={() => changePlaybackSpeed(speed)}
                        className={`w-full px-3 py-1.5 text-xs text-left transition-all ${
                          speed === playbackSpeed
                            ? 'text-cyan-400 bg-cyan-500/10 font-bold'
                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {speed === 1 ? 'Normal (1x)' : `${speed}x`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Feature 9: HLS Adaptive Quality Selector */}
              {hlsLevels.length > 0 && (
                <select
                  value={currentHlsLevel}
                  onChange={(e) => {
                    const lvl = Number(e.target.value);
                    setHlsLevel(lvl);
                    toast.info(lvl === -1 ? 'Quality: Auto (Adaptive)' : `Quality: ${hlsLevels[lvl]?.label}`);
                  }}
                  className="bg-black/80 text-white text-[10px] font-mono px-2 py-1 rounded-lg border border-white/20 outline-none cursor-pointer"
                  title="HLS Adaptive Quality Switching (Feature 9)"
                >
                  <option value={-1}>Auto (Adaptive)</option>
                  {hlsLevels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              )}

              {/* Theater Mode */}
              <button
                onClick={toggleTheaterMode}
                className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                  isTheaterMode
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
                title="Theater Mode (Alt+T) [Feature 27]"
                aria-label="Theater mode"
              >
                <Tv className="w-4 h-4" />
              </button>

              {/* Picture-in-Picture / Mini Player */}
              <button
                onClick={togglePictureInPicture}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all"
                title="Picture-in-Picture / Mini Player (I)"
                aria-label="Mini player"
              >
                <PictureInPicture className="w-4 h-4" />
              </button>

              {/* Fullscreen */}
              <button
                onClick={toggleFullscreen}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-white transition-all"
                title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ---- Phase 2, Phase 3 & Phase 4 Modals and Drawers ---- */}
      {activePanel === 'queue' && <QueueDrawer />}
      {activePanel === 'subtitles' && <SubtitleStudioModal />}
      {activePanel === 'sub-editor' && <SubtitleEditorModal videoRef={videoRef} />}
      {activePanel === 'audio' && <AudioStudioModal />}
      {activePanel === 'bookmarks' && <BookmarksDrawer videoRef={videoRef} />}
      {activePanel === 'library' && <MediaLibraryModal />}
      {activePanel === 'scenes' && <SceneDetectionModal videoRef={videoRef} />}
      {activePanel === 'intelligence' && <MasterAiModal videoRef={videoRef} />}
      {activePanel === 'analytics' && <PlaybackAnalyticsModal />}
      {activePanel === 'organizer' && <MediaOrganizerModal />}
      {activePanel === 'quality' && <QualityBoostModal />}
      {activePanel === 'inspector' && (
        <MediaInspectorModal
          isOpen={true}
          onClose={() => setActivePanel('none')}
          onOpenConverter={() => setActivePanel('converter')}
        />
      )}
      {activePanel === 'converter' && (
        <MediaConverterModal
          isOpen={true}
          onClose={() => setActivePanel('none')}
        />
      )}

      {/* ---- Feature 6: In-App Mini Player ---- */}
      <MiniPlayer videoRef={videoRef} />
    </div>
  );
}
