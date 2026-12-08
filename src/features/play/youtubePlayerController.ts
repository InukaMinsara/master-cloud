/**
 * Official YouTube IFrame Player API Controller for Master Play.
 * Uses only https://www.youtube.com/iframe_api without hiding video,
 * bypassing restrictions, or separating protected audio streams.
 */

interface YTPlayerInstance {
  loadVideoById(opts: { videoId: string; startSeconds?: number } | string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  setPlaybackRate(suggestedRate: number): void;
  getAvailablePlaybackRates?(): number[];
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        config: {
          width?: number | string;
          height?: number | string;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YouTubeControllerCallbacks {
  onTimeUpdate: (currentSec: number, durationSec: number) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}

let ytApiPromise: Promise<NonNullable<Window['YT']>> | null = null;

function ensureYouTubeIframeApi(): Promise<NonNullable<Window['YT']>> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('YouTube Player API requires a browser environment'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube Player API timed out while loading'));
    }, 15000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {}
      }
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube Player API loaded without YT.Player'));
      }
    };

    const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existingScript) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube Player API script'));
      };
      document.head.appendChild(s);
    } else if (window.YT?.Player) {
      window.clearTimeout(timeoutId);
      resolve(window.YT);
    }
  });

  return ytApiPromise;
}

class MasterPlayYouTubeController {
  private player: YTPlayerInstance | null = null;
  private hostEl: HTMLElement | null = null;
  private ready = false;
  private currentVideoId: string | null = null;
  private pollTimer: number | null = null;
  private callbacks: YouTubeControllerCallbacks | null = null;
  private desiredVolume = 0.85;
  private desiredMuted = false;
  private desiredRate = 1;
  private endedFiredForId: string | null = null;
  private mountGeneration = 0;

  setCallbacks(cb: YouTubeControllerCallbacks): void {
    this.callbacks = cb;
  }

  private startPolling(): void {
    this.stopPolling();
    this.pollTimer = window.setInterval(() => {
      if (!this.player || !this.ready) return;
      try {
        const cur = Number(this.player.getCurrentTime?.() || 0);
        const dur = Number(this.player.getDuration?.() || 0);
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur >= 0) {
          this.callbacks?.onTimeUpdate(Math.max(0, cur), Math.max(0, dur));
        }
      } catch {}
    }, 250);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private applyPlayerAudioSettings(): void {
    if (!this.player || !this.ready) return;
    try {
      this.player.setVolume(Math.round(this.desiredVolume * 100));
      if (this.desiredMuted) this.player.mute();
      else this.player.unMute();
      const rates = this.player.getAvailablePlaybackRates?.() || [1];
      if (rates.includes(this.desiredRate)) {
        this.player.setPlaybackRate(this.desiredRate);
      }
    } catch {}
  }

  async mountAndPlay(
    container: HTMLElement,
    videoId: string,
    opts: { volume: number; muted: boolean; playbackRate: number; startSeconds?: number }
  ): Promise<void> {
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      this.callbacks?.onError('Invalid YouTube track ID.');
      return;
    }

    this.desiredVolume = Math.max(0, Math.min(1, opts.volume));
    this.desiredMuted = Boolean(opts.muted);
    this.desiredRate = opts.playbackRate || 1;
    this.endedFiredForId = null;

    if (this.player && this.ready && this.hostEl && container.contains(this.hostEl)) {
      if (this.currentVideoId !== videoId) {
        this.currentVideoId = videoId;
        try {
          this.player.loadVideoById({ videoId, startSeconds: Math.max(0, opts.startSeconds || 0) });
          this.applyPlayerAudioSettings();
        } catch {}
      }
      this.startPolling();
      return;
    }

    const gen = ++this.mountGeneration;
    this.destroy();
    this.currentVideoId = videoId;

    const targetMount = document.createElement('div');
    targetMount.className = 'w-full h-full';
    container.innerHTML = '';
    container.appendChild(targetMount);
    this.hostEl = container;

    try {
      const YT = await ensureYouTubeIframeApi();
      if (gen !== this.mountGeneration) return;

      this.player = new YT.Player(targetMount, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 1,
          iv_load_policy: 3,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          start: Math.floor(Math.max(0, opts.startSeconds || 0)),
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (gen !== this.mountGeneration) return;
            this.ready = true;
            this.applyPlayerAudioSettings();
            this.startPolling();
            try {
              this.player?.playVideo();
            } catch {}
          },
          onStateChange: (e) => {
            if (gen !== this.mountGeneration) return;
            if (e.data === 1) {
              this.endedFiredForId = null;
              this.applyPlayerAudioSettings();
              this.callbacks?.onPlayStateChange(true);
            } else if (e.data === 2) {
              this.callbacks?.onPlayStateChange(false);
            } else if (e.data === 0) {
              if (this.endedFiredForId !== this.currentVideoId) {
                this.endedFiredForId = this.currentVideoId;
                this.callbacks?.onPlayStateChange(false);
                this.callbacks?.onEnded();
              }
            }
          },
          onError: (e) => {
            if (gen !== this.mountGeneration) return;
            const code = Number(e?.data || 0);
            const msg =
              code === 101 || code === 150
                ? 'This release cannot be played inside external players — try another version.'
                : code === 100
                ? 'Track unavailable or removed by creator.'
                : `Playback interrupted (code ${code}).`;
            this.callbacks?.onPlayStateChange(false);
            this.callbacks?.onError(msg);
          },
        },
      });
    } catch (err: any) {
      if (gen === this.mountGeneration) {
        this.callbacks?.onPlayStateChange(false);
        this.callbacks?.onError(err?.message || 'Could not initialize playback.');
      }
    }
  }

  play(): void {
    if (!this.player || !this.ready) return;
    try {
      this.player.playVideo();
    } catch {}
  }

  pause(): void {
    if (!this.player || !this.ready) return;
    try {
      this.player.pauseVideo();
    } catch {}
  }

  seekTo(seconds: number): void {
    if (!this.player || !this.ready) return;
    try {
      const target = Math.max(0, seconds);
      this.player.seekTo(target, true);
      const dur = Number(this.player.getDuration?.() || 0);
      this.callbacks?.onTimeUpdate(target, Number.isFinite(dur) ? Math.max(0, dur) : 0);
    } catch {}
  }

  setVolume(vol01: number, muted: boolean): void {
    this.desiredVolume = Math.max(0, Math.min(1, vol01));
    this.desiredMuted = Boolean(muted);
    if (!this.player || !this.ready) return;
    try {
      this.player.setVolume(Math.round(this.desiredVolume * 100));
      if (this.desiredMuted) this.player.mute();
      else this.player.unMute();
    } catch {}
  }

  setPlaybackRate(rate: number): void {
    this.desiredRate = rate || 1;
    if (!this.player || !this.ready) return;
    try {
      const rates = this.player.getAvailablePlaybackRates?.() || [1];
      if (rates.includes(this.desiredRate)) {
        this.player.setPlaybackRate(this.desiredRate);
      }
    } catch {}
  }

  destroy(): void {
    this.stopPolling();
    this.ready = false;
    this.currentVideoId = null;
    this.endedFiredForId = null;
    if (this.player) {
      try {
        this.player.destroy();
      } catch {}
      this.player = null;
    }
    if (this.hostEl) {
      try {
        this.hostEl.innerHTML = '';
      } catch {}
      this.hostEl = null;
    }
  }
}

export const youtubePlayerController = new MasterPlayYouTubeController();
