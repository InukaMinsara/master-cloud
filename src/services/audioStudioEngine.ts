/**
 * MASTER CLOUD - Audio Studio Web Audio API Engine
 * 10-Band Equalizer, Bass & Treble tone controls, Stereo/Mono Balance,
 * Audio Delay, Dynamics Compressor / Volume Booster, and Real-time Beat/Mood Detection.
 * 
 * Features: 32, 33, 42, 43, 48, 49, 50
 */

export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export interface AudioPresets {
  [key: string]: {
    name: string;
    description: string;
    gains: number[]; // 10 values, -12dB to +12dB
    bass?: number;
    treble?: number;
  };
}

export const AUDIO_PRESETS: AudioPresets = {
  flat: {
    name: 'Flat (Default)',
    description: 'Neutral, transparent frequency response',
    gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: 0,
    treble: 0,
  },
  'bass-boost': {
    name: 'Bass Boost',
    description: 'Deep, punchy low-end enhancement for cinema and electronic tracks',
    gains: [6, 5, 4, 2, 0, 0, 0, 1, 2, 3],
    bass: 4,
    treble: 0,
  },
  vocal: {
    name: 'Vocal Enhancer',
    description: 'Boosts dialogue and speech intelligibility, reduces rumble',
    gains: [-3, -2, 0, 2, 4, 5, 4, 2, 0, -1],
    bass: -2,
    treble: 2,
  },
  cinema: {
    name: 'Cinema / Movie',
    description: 'Dynamic cinema profile with sub-bass depth and crisp dialogue presence',
    gains: [5, 4, 2, 0, 2, 3, 4, 3, 2, 4],
    bass: 3,
    treble: 2,
  },
  pop: {
    name: 'Pop',
    description: 'Clear vocals with rounded low end and vibrant high frequencies',
    gains: [-1, 1, 3, 4, 3, 0, -1, 1, 3, 4],
    bass: 1,
    treble: 3,
  },
  rock: {
    name: 'Rock',
    description: 'Punchy bass, scooped midrange, and sharp electric guitars',
    gains: [5, 4, 2, -1, -2, 0, 2, 4, 5, 5],
    bass: 3,
    treble: 3,
  },
  classical: {
    name: 'Classical',
    description: 'Natural acoustic concert hall balance with delicate high end',
    gains: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
    bass: 2,
    treble: 2,
  },
  electronic: {
    name: 'Electronic / Dance',
    description: 'Elevated sub-bass and bright hi-hat sizzle',
    gains: [6, 5, 2, 0, -2, 1, 2, 3, 5, 6],
    bass: 5,
    treble: 4,
  },
};

export interface BeatDetectionResult {
  isBeat: boolean;
  beatStrength: number;
  bassEnergy: number;
}

export interface AudioMoodResult {
  mood: 'energetic' | 'calm' | 'ambient' | 'intense';
  intensity: number; // 0.0 - 1.0
  dominantBand: 'bass' | 'mid' | 'treble';
  tempoConfidence: number;
}

class AudioStudioEngine {
  private audioCtx: AudioContext | null = null;
  private sourceMap = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>();
  private currentVideo: HTMLVideoElement | null = null;

  // Nodes
  private delayNode: DelayNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private bassFilter: BiquadFilterNode | null = null;
  private trebleFilter: BiquadFilterNode | null = null;
  private stereoPanner: StereoPannerNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private boosterGainNode: GainNode | null = null;
  private masterGainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  // Settings
  private isConnected = false;
  private isMono = false;
  private volumeBoost = 1.0; // 1.0 = 100%, up to 2.0 = 200%

  // Real-time Beat Detection state
  private energyHistory: number[] = [];
  private lastBeatTime = 0;
  private beatHoldFrames = 0;
  private analysisFreqBuffer: Uint8Array | null = null;

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    return this.audioCtx;
  }

  /**
   * Resumes the AudioContext if suspended by browser autoplay policy
   */
  ensureContextResumed(): void {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  /**
   * Connects the Web Audio API processing graph to a video/audio element
   */
  attachVideo(video: HTMLVideoElement): boolean {
    if (!video || typeof window === 'undefined') return false;
    const ctx = this.getAudioContext();
    if (!ctx) return false;

    if (this.currentVideo === video && this.isConnected) {
      return true;
    }

    try {
      this.currentVideo = video;

      // 1. Get or create MediaElementAudioSourceNode (single source rule)
      let sourceNode = this.sourceMap.get(video);
      if (!sourceNode) {
        sourceNode = ctx.createMediaElementSource(video);
        this.sourceMap.set(video, sourceNode);
      } else {
        try {
          sourceNode.disconnect();
        } catch {
          // ignore
        }
      }

      // 2. Delay Node (for audio/video sync adjustment, up to 2.0 seconds)
      this.delayNode = ctx.createDelay(2.0);
      this.delayNode.delayTime.value = 0;

      // 3. 10-band Equalizer filters (peaking filters)
      this.eqFilters = EQ_FREQUENCIES.map((freq) => {
        const filter = ctx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.4;
        filter.gain.value = 0;
        return filter;
      });

      // 4. Dedicated Bass tone control (lowshelf at 100Hz)
      this.bassFilter = ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 100;
      this.bassFilter.gain.value = 0;

      // 5. Dedicated Treble tone control (highshelf at 10kHz)
      this.trebleFilter = ctx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 10000;
      this.trebleFilter.gain.value = 0;

      // 6. Stereo Panner Node
      if (ctx.createStereoPanner) {
        this.stereoPanner = ctx.createStereoPanner();
        this.stereoPanner.pan.value = 0;
      } else {
        this.stereoPanner = null;
      }

      // 7. Booster Gain Node (supports up to 200% volume)
      this.boosterGainNode = ctx.createGain();
      this.boosterGainNode.gain.value = this.volumeBoost;

      // 8. Dynamics Compressor Node (Feature 43 - Studio limiter prevents clipping & distortion)
      this.compressorNode = ctx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -12; // dB
      this.compressorNode.knee.value = 30; // soft knee
      this.compressorNode.ratio.value = 12; // gentle limiting
      this.compressorNode.attack.value = 0.003; // 3ms fast attack
      this.compressorNode.release.value = 0.25; // 250ms release

      // 9. Master Safe Gain Node
      this.masterGainNode = ctx.createGain();
      this.masterGainNode.gain.value = 1.0;

      // 10. Real-time Audio Spectrum Analyser Node
      this.analyserNode = ctx.createAnalyser();
      this.analyserNode.fftSize = 256;
      this.analyserNode.smoothingTimeConstant = 0.8;
      this.analysisFreqBuffer = new Uint8Array(this.analyserNode.frequencyBinCount);

      // ── Assemble audio graph ───────────────────────────────────────────
      // source -> delay -> eq[0..9] -> bass -> treble -> pan -> booster -> compressor -> masterGain -> analyser -> destination
      let lastNode: AudioNode = sourceNode;

      lastNode.connect(this.delayNode);
      lastNode = this.delayNode;

      for (const eqNode of this.eqFilters) {
        lastNode.connect(eqNode);
        lastNode = eqNode;
      }

      lastNode.connect(this.bassFilter);
      lastNode = this.bassFilter;

      lastNode.connect(this.trebleFilter);
      lastNode = this.trebleFilter;

      if (this.stereoPanner) {
        lastNode.connect(this.stereoPanner);
        lastNode = this.stereoPanner;
      }

      lastNode.connect(this.boosterGainNode);
      lastNode = this.boosterGainNode;

      lastNode.connect(this.compressorNode);
      lastNode = this.compressorNode;

      lastNode.connect(this.masterGainNode);
      lastNode = this.masterGainNode;

      lastNode.connect(this.analyserNode);
      this.analyserNode.connect(ctx.destination);

      this.isConnected = true;
      return true;
    } catch (err) {
      console.warn('AudioStudio: Web Audio graph connection failed (falling back to direct output):', err);
      this.isConnected = false;
      return false;
    }
  }

  getAnalyserNode(): AnalyserNode | null {
    return this.analyserNode;
  }

  getByteFrequencyData(outputArray: Uint8Array): void {
    if (this.analyserNode) {
      this.analyserNode.getByteFrequencyData(outputArray as any);
    }
  }

  getByteTimeDomainData(outputArray: Uint8Array): void {
    if (this.analyserNode) {
      this.analyserNode.getByteTimeDomainData(outputArray as any);
    }
  }

  // ── Frequency Band Analysis (Features 48 & 50) ─────────────────────────

  private sampleFrequencies(): Uint8Array {
    if (!this.analyserNode || !this.analysisFreqBuffer) {
      return new Uint8Array(128);
    }
    this.analyserNode.getByteFrequencyData(this.analysisFreqBuffer as any);
    return this.analysisFreqBuffer;
  }

  /**
   * Bass energy (20Hz - 250Hz, bins 0 to 6) normalized 0.0 - 1.0
   */
  getBassEnergy(): number {
    const data = this.sampleFrequencies();
    const subBins = Math.min(8, data.length);
    let sum = 0;
    for (let i = 0; i < subBins; i++) {
      sum += data[i];
    }
    return sum / (subBins * 255);
  }

  /**
   * Midrange energy (250Hz - 4000Hz, bins 7 to 32) normalized 0.0 - 1.0
   */
  getMidEnergy(): number {
    const data = this.sampleFrequencies();
    const start = 7;
    const end = Math.min(36, data.length);
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += data[i];
    }
    return sum / ((end - start) * 255);
  }

  /**
   * Treble energy (4000Hz - 16000Hz, bins 33 to 100) normalized 0.0 - 1.0
   */
  getTrebleEnergy(): number {
    const data = this.sampleFrequencies();
    const start = 37;
    const end = Math.min(100, data.length);
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += data[i];
    }
    return sum / ((end - start) * 255);
  }

  /**
   * Detects kick/beat spikes via energy differentials (Feature 49)
   */
  detectBeat(): BeatDetectionResult {
    const bass = this.getBassEnergy();
    const now = performance.now();

    // Maintain a rolling history of bass energies (~40 frames)
    this.energyHistory.push(bass);
    if (this.energyHistory.length > 40) {
      this.energyHistory.shift();
    }

    // Compute rolling average
    const avgEnergy =
      this.energyHistory.reduce((a, b) => a + b, 0) / Math.max(1, this.energyHistory.length);

    // Variance
    let variance = 0;
    for (const val of this.energyHistory) {
      variance += (val - avgEnergy) ** 2;
    }
    variance /= Math.max(1, this.energyHistory.length);

    // Dynamic threshold multiplier based on variance
    const c = -15 * variance + 1.45;
    const threshold = avgEnergy * Math.max(1.15, Math.min(1.8, c));

    let isBeat = false;
    let beatStrength = 0;

    // Minimum 180ms refractory period between beats
    if (bass > threshold && bass > 0.25 && now - this.lastBeatTime > 180) {
      isBeat = true;
      this.lastBeatTime = now;
      beatStrength = Math.min(1.0, (bass - threshold) * 3 + 0.3);
      this.beatHoldFrames = 4;
    } else if (this.beatHoldFrames > 0) {
      this.beatHoldFrames--;
      isBeat = true;
      beatStrength = 0.5 * (this.beatHoldFrames / 4);
    }

    return {
      isBeat,
      beatStrength,
      bassEnergy: bass,
    };
  }

  /**
   * Evaluates overall musical mood and tempo for AI Adaptive Visualizer (Feature 50)
   */
  getAudioMood(): AudioMoodResult {
    const bass = this.getBassEnergy();
    const mid = this.getMidEnergy();
    const treble = this.getTrebleEnergy();
    const totalEnergy = bass * 0.45 + mid * 0.35 + treble * 0.2;

    let dominantBand: 'bass' | 'mid' | 'treble' = 'mid';
    if (bass >= mid && bass >= treble) dominantBand = 'bass';
    else if (treble >= bass && treble >= mid) dominantBand = 'treble';

    let mood: 'energetic' | 'calm' | 'ambient' | 'intense' = 'calm';
    if (totalEnergy > 0.65 || bass > 0.75) {
      mood = 'intense';
    } else if (totalEnergy > 0.38) {
      mood = 'energetic';
    } else if (totalEnergy > 0.15) {
      mood = 'ambient';
    } else {
      mood = 'calm';
    }

    return {
      mood,
      intensity: totalEnergy,
      dominantBand,
      tempoConfidence: Math.min(1.0, (bass + mid) * 1.2),
    };
  }

  // ── Tone, EQ & Volume Controls ──────────────────────────────────────────

  setBandGain(bandIndex: number, gainDb: number) {
    if (this.eqFilters[bandIndex]) {
      const clamped = Math.max(-12, Math.min(12, gainDb));
      this.eqFilters[bandIndex].gain.value = clamped;
    }
  }

  setAllBands(gains: number[]) {
    gains.forEach((gain, i) => {
      this.setBandGain(i, gain);
    });
  }

  setBass(gainDb: number) {
    if (this.bassFilter) {
      const clamped = Math.max(-12, Math.min(12, gainDb));
      this.bassFilter.gain.value = clamped;
    }
  }

  setTreble(gainDb: number) {
    if (this.trebleFilter) {
      const clamped = Math.max(-12, Math.min(12, gainDb));
      this.trebleFilter.gain.value = clamped;
    }
  }

  setPan(pan: number) {
    if (this.stereoPanner) {
      const clamped = Math.max(-1, Math.min(1, pan));
      this.stereoPanner.pan.value = clamped;
    }
  }

  /**
   * Adjusts audio delay from 0 to 2.0s for synchronization (Feature 33)
   */
  setAudioDelay(delaySeconds: number) {
    if (this.delayNode) {
      const clamped = Math.max(0, Math.min(2.0, delaySeconds));
      this.delayNode.delayTime.value = clamped;
    }
  }

  /**
   * Sets volume booster (1.0 = 100%, up to 2.0 = 200%) safely handled by dynamics compressor (Feature 43)
   */
  setVolumeBooster(multiplier: number) {
    this.volumeBoost = Math.max(1.0, Math.min(2.0, multiplier));
    if (this.boosterGainNode) {
      this.boosterGainNode.gain.value = this.volumeBoost;
    }
  }

  getVolumeBooster(): number {
    return this.volumeBoost;
  }

  /**
   * Downmixes stereo to mono or vice versa (Feature 32)
   */
  setMonoMode(enabled: boolean) {
    this.isMono = enabled;
    if (this.stereoPanner) {
      this.stereoPanner.pan.value = 0;
    }
    // Set channel count mode on master gain
    if (this.masterGainNode) {
      this.masterGainNode.channelCount = enabled ? 1 : 2;
      this.masterGainNode.channelCountMode = 'explicit';
    }
  }

  getMonoMode(): boolean {
    return this.isMono;
  }

  applyPreset(presetKey: string): boolean {
    const preset = AUDIO_PRESETS[presetKey];
    if (!preset) return false;

    this.setAllBands(preset.gains);
    if (preset.bass !== undefined) this.setBass(preset.bass);
    if (preset.treble !== undefined) this.setTreble(preset.treble);
    return true;
  }

  reset() {
    this.applyPreset('flat');
    this.setPan(0);
    this.setAudioDelay(0);
    this.setVolumeBooster(1.0);
    this.setMonoMode(false);
  }

  cleanup() {
    if (this.masterGainNode) {
      try {
        this.masterGainNode.disconnect();
      } catch {}
    }
    this.isConnected = false;
    this.currentVideo = null;
  }
}

export const audioStudioEngine = new AudioStudioEngine();
