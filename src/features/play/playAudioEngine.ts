import { AUDIO_PRESETS, EQ_FREQUENCIES } from '@/services/audioStudioEngine';
import { LyricLine } from './types';

/** Parses standard [mm:ss.xx] LRC lyrics timestamps into sorted timeline rows. */
export function parseLrcLyrics(lrc: string): LyricLine[] {
  if (!lrc) return [];
  const lines: LyricLine[] = [];
  const rows = String(lrc).split(/\r?\n/);
  const tagRe = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const raw of rows) {
    const matches = [...raw.matchAll(tagRe)];
    if (matches.length === 0) continue;
    const text = raw.replace(tagRe, '').trim();
    for (const m of matches) {
      const mins = Number(m[1] || 0);
      const secs = Number(m[2] || 0);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      lines.push({ timeSec: mins * 60 + secs + frac, text });
    }
  }
  return lines.filter((l) => l.text.length > 0).sort((a, b) => a.timeSec - b.timeSec);
}

export interface AudioEnergyMetrics {
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  overall: number; // 0..1
}

/** Pure DSP band energy calculator usable in both UI Visualizer & offline unit tests. */
export function computeAudioBandEnergy(freqBins: Uint8Array, sensitivity = 1.0): AudioEnergyMetrics {
  if (!freqBins || freqBins.length === 0) {
    return { bass: 0, mid: 0, treble: 0, overall: 0 };
  }
  const len = freqBins.length;
  const bassEnd = Math.min(len, Math.max(4, Math.floor(len * 0.04)));
  const midEnd = Math.min(len, Math.max(bassEnd + 4, Math.floor(len * 0.25)));

  let bassSum = 0;
  let midSum = 0;
  let trebleSum = 0;

  for (let i = 0; i < len; i++) {
    const v = freqBins[i] / 255;
    if (i < bassEnd) bassSum += v;
    else if (i < midEnd) midSum += v;
    else trebleSum += v;
  }

  const clamp = (x: number) => Math.max(0, Math.min(1, x * sensitivity));
  const bass = clamp(bassSum / Math.max(1, bassEnd));
  const mid = clamp(midSum / Math.max(1, midEnd - bassEnd));
  const treble = clamp(trebleSum / Math.max(1, len - midEnd));
  return {
    bass,
    mid,
    treble,
    overall: Math.min(1, (bass * 0.5 + mid * 0.35 + treble * 0.15)),
  };
}

export class MasterPlayAudioController {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private gainNode: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private freqArray: Uint8Array<ArrayBuffer> | null = null;
  private timeArray: Uint8Array<ArrayBuffer> | null = null;
  private graphAttached = false;
  private visualizerBlockedReason: string | null = null;
  private currentBlobUrl: string | null = null;

  public ensureAudioElement(): HTMLAudioElement {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'metadata';
      this.audioEl.crossOrigin = 'anonymous';
    }
    return this.audioEl;
  }

  public initWebAudioGraph(): boolean {
    if (typeof window === 'undefined') return false;
    const el = this.ensureAudioElement();

    if (!this.audioCtx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) {
        this.visualizerBlockedReason = 'Web Audio API unsupported in this browser';
        return false;
      }
      this.audioCtx = new Ctor();
    }

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    if (this.graphAttached) return true;

    try {
      this.sourceNode = this.audioCtx.createMediaElementSource(el);
      this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
        const f = this.audioCtx!.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.2;
        f.gain.value = 0;
        return f;
      });

      this.compressor = this.audioCtx.createDynamicsCompressor();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.82;

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = 1;

      let tail: AudioNode = this.sourceNode;
      for (const f of this.eqFilters) {
        tail.connect(f);
        tail = f;
      }
      tail.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.gainNode);
      this.gainNode.connect(this.audioCtx.destination);

      this.freqArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeArray = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
      this.graphAttached = true;
      this.visualizerBlockedReason = null;
      return true;
    } catch {
      this.visualizerBlockedReason = 'External audio CORS blocked Web Audio graph; using direct playback';
      return false;
    }
  }

  public applyEqPreset(presetKey: string) {
    const preset = AUDIO_PRESETS[presetKey] || AUDIO_PRESETS.flat;
    this.eqFilters.forEach((filter, idx) => {
      filter.gain.value = preset.gains[idx] ?? 0;
    });
  }

  public setVolume(vol: number, muted = false) {
    const el = this.ensureAudioElement();
    el.muted = muted;
    el.volume = Math.max(0, Math.min(1, vol));
  }

  public setPlaybackRate(rate: number) {
    const el = this.ensureAudioElement();
    el.playbackRate = Math.max(0.5, Math.min(2, rate));
  }

  public seekTo(seconds: number) {
    const el = this.ensureAudioElement();
    if (Number.isFinite(seconds) && Number.isFinite(el.duration)) {
      el.currentTime = Math.max(0, Math.min(el.duration, seconds));
    }
  }

  public async loadAndPlay(url: string, isBlobObjectUrl = false, resumeAtSec = 0): Promise<void> {
    const el = this.ensureAudioElement();
    if (this.currentBlobUrl && this.currentBlobUrl !== url) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }
    if (isBlobObjectUrl) this.currentBlobUrl = url;

    this.initWebAudioGraph();
    el.src = url;
    el.load();

    if (resumeAtSec > 1) {
      el.addEventListener(
        'loadedmetadata',
        () => {
          if (resumeAtSec < el.duration - 2) {
            el.currentTime = resumeAtSec;
          }
        },
        { once: true }
      );
    }

    await el.play();
  }

  public pause() {
    this.audioEl?.pause();
  }

  public async resume(): Promise<void> {
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }
    await this.audioEl?.play();
  }

  public getRealAudioSnapshot(sensitivity = 1.1): {
    active: boolean;
    freq: Uint8Array | null;
    time: Uint8Array | null;
    energy: AudioEnergyMetrics;
    blockedReason: string | null;
  } {
    const el = this.audioEl;
    if (!this.analyser || !this.freqArray || !this.timeArray || !el || el.paused) {
      return {
        active: false,
        freq: null,
        time: null,
        energy: { bass: 0, mid: 0, treble: 0, overall: 0 },
        blockedReason: this.visualizerBlockedReason,
      };
    }
    this.analyser.getByteFrequencyData(this.freqArray);
    this.analyser.getByteTimeDomainData(this.timeArray);
    const energy = computeAudioBandEnergy(this.freqArray, sensitivity);
    return {
      active: true,
      freq: this.freqArray,
      time: this.timeArray,
      energy,
      blockedReason: this.visualizerBlockedReason,
    };
  }
}

export const playAudioController = new MasterPlayAudioController();
