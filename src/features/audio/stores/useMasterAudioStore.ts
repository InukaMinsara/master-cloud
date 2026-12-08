import { create } from 'zustand';
import JSZip from 'jszip';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  analyzePcmAudio,
  buildDefaultStemConfigs,
  computeWaveformPeaks,
  encodePcmToWavBlob,
  generateDemoSongStems,
  parseLrcLyrics,
  pitchShiftPcm,
  separatePcmStemsAsync,
  serializeMaudioBundle,
} from '../audioEngine';
import {
  AudioStemConfig,
  BeatMarker,
  ChordEvent,
  LyricLine,
  MasteringPreset,
  MaudioProjectBundle,
  OnlineTrackResult,
  RightToolTab,
  SectionMarker,
  SeparationPreset,
  SeparationProgress,
  StemId,
} from '../types';

export type QuickMixPreset = 'reset' | 'karaoke' | 'acapella' | 'instrumental' | 'drums_bass';

interface StemPcmPair {
  left: Float32Array;
  right: Float32Array;
  peaks?: number[];
}

// Module-level Web Audio graph & DSP buffers (kept outside Zustand state snapshots for 60fps UI)
let rawStereoCache: { left: Float32Array; right: Float32Array; sampleRate: number } | null = null;
let rawSourceBlob: { blob: Blob; ext: string } | null = null;
let rawStemsPcm: Partial<Record<StemId, StemPcmPair>> = {};
let audioCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let eqLowNode: BiquadFilterNode | null = null;
let eqMidNode: BiquadFilterNode | null = null;
let eqHighNode: BiquadFilterNode | null = null;
let pitchWorkletNode: AudioWorkletNode | null = null;
let workletLoaded = false;
let masterAnalyserNode: AnalyserNode | null = null;
let activeSources: { id: StemId; source: AudioBufferSourceNode; gain: GainNode; panner: StereoPannerNode }[] = [];
let decodedPlayBuffers: Partial<Record<StemId, AudioBuffer>> = {};
let bufferBuiltKey = '';

let playStartWallTime = 0;
let playStartTrackOffset = 0;
let rafHandle = 0;
let lastTriggeredBeatIndex = -1;
let countInTimerIds: number[] = [];

// Mic overdub recording state
let recStream: MediaStream | null = null;
let recMediaRecorder: MediaRecorder | null = null;
let recChunks: BlobPart[] = [];
let recStartTrackSec = 0;

async function ensureAudioGraph(): Promise<AudioContext | null> {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    audioCtx = new Ctx();
    masterGainNode = audioCtx.createGain();
    masterGainNode.gain.value = 0.95;

    eqLowNode = audioCtx.createBiquadFilter();
    eqLowNode.type = 'lowshelf';
    eqLowNode.frequency.value = 120;

    eqMidNode = audioCtx.createBiquadFilter();
    eqMidNode.type = 'peaking';
    eqMidNode.frequency.value = 2400;
    eqMidNode.Q.value = 1.0;

    eqHighNode = audioCtx.createBiquadFilter();
    eqHighNode.type = 'highshelf';
    eqHighNode.frequency.value = 7500;

    masterAnalyserNode = audioCtx.createAnalyser();
    masterAnalyserNode.fftSize = 128;

    eqLowNode.connect(eqMidNode);
    eqMidNode.connect(eqHighNode);

    // Load CSP-safe self-hosted AudioWorklet real-time Pitch Shifter
    if (audioCtx.audioWorklet && !workletLoaded) {
      try {
        await audioCtx.audioWorklet.addModule('/audio-pitch-worklet.js');
        pitchWorkletNode = new AudioWorkletNode(audioCtx, 'master-pitch-shift-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        eqHighNode.connect(pitchWorkletNode);
        pitchWorkletNode.connect(masterGainNode);
        workletLoaded = true;
      } catch {
        eqHighNode.connect(masterGainNode);
      }
    } else if (pitchWorkletNode) {
      eqHighNode.connect(pitchWorkletNode);
    } else {
      eqHighNode.connect(masterGainNode);
    }

    masterGainNode.connect(masterAnalyserNode);
    masterAnalyserNode.connect(audioCtx.destination);
  }

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function updateLivePitchParam(transposeSemitones: number, tempoScale: number, preservePitch: boolean) {
  const tempoCompSemis = preservePitch ? -12 * Math.log2(Math.max(0.4, tempoScale)) : 0;
  const netSemitones = transposeSemitones + tempoCompSemis;
  if (pitchWorkletNode && audioCtx) {
    const param = pitchWorkletNode.parameters.get('semitones');
    if (param) param.setValueAtTime(netSemitones, audioCtx.currentTime);
  }
}

function applyMasteringEq(preset: MasteringPreset) {
  if (!eqLowNode || !eqMidNode || !eqHighNode) return;
  const map: Record<MasteringPreset, [number, number, number]> = {
    flat: [0, 0, 0],
    punchy: [3.8, -1.0, 3.2],
    vocal_boost: [-1.5, 4.8, 2.2],
    warm_club: [5.5, -1.5, 1.5],
    karaoke: [2.2, -2.2, 2.5],
  };
  const [low, mid, high] = map[preset] || [0, 0, 0];
  eqLowNode.gain.value = low;
  eqMidNode.gain.value = mid;
  eqHighNode.gain.value = high;
}

function stopActiveSources() {
  for (const tid of countInTimerIds) window.clearTimeout(tid);
  countInTimerIds = [];
  for (const s of activeSources) {
    try {
      s.source.onended = null;
      s.source.stop();
      s.source.disconnect();
      s.gain.disconnect();
      s.panner.disconnect();
    } catch {}
  }
  activeSources = [];
  if (rafHandle) {
    cancelAnimationFrame(rafHandle);
    rafHandle = 0;
  }
}

function playMetronomeClick(isDownbeat: boolean, volume: number) {
  if (!audioCtx || volume <= 0.01) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(isDownbeat ? 1200 : 780, now);
  osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 540 : 400, now + 0.045);

  gain.gain.setValueAtTime(volume * (isDownbeat ? 0.5 : 0.3), now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

function getEffectiveStemVolume(stem: AudioStemConfig, stems: AudioStemConfig[]): number {
  const anySolo = stems.some((s) => s.solo);
  if (stem.muted) return 0;
  if (anySolo && !stem.solo) return 0;
  return stem.volume;
}

function syncAudioGains(stems: AudioStemConfig[]) {
  for (const node of activeSources) {
    const cfg = stems.find((s) => s.id === node.id);
    if (!cfg || !audioCtx) continue;
    const eff = getEffectiveStemVolume(cfg, stems);
    node.gain.gain.setTargetAtTime(eff, audioCtx.currentTime, 0.015);
    node.panner.pan.setTargetAtTime(cfg.pan, audioCtx.currentTime, 0.015);
  }
}

export function getMasterAnalyserNode(): AnalyserNode | null {
  return masterAnalyserNode;
}

export interface MasterAudioState {
  fileId: string | null;
  title: string;
  artist: string;
  duration: number;
  sampleRate: number;
  currentTime: number;
  isPlaying: boolean;
  isCountingIn: boolean;
  countInBeat: number;
  isSeparating: boolean;
  separationProgress: SeparationProgress | null;
  engineMode: 'neural-mdx' | 'stft-hpss' | 'demo-synth';
  isSaving: boolean;

  isRecordingOverdub: boolean;
  hasOverdub: boolean;

  separationPreset: SeparationPreset;
  bpm: number;
  musicalKey: string;
  transposeSemitones: number;
  tempoScale: number;
  preservePitch: boolean;
  metronomeEnabled: boolean;
  metronomeVolume: number;
  countInEnabled: boolean;
  currentBeatNumber: number;

  loopEnabled: boolean;
  loopStart: number;
  loopEnd: number;
  autoSpeedTrainer: boolean;

  masterVolume: number;
  masteringPreset: MasteringPreset;
  rightTab: RightToolTab;

  stems: AudioStemConfig[];
  beats: BeatMarker[];
  chords: ChordEvent[];
  sections: SectionMarker[];
  lyrics: LyricLine[];

  onlineSearchResults: OnlineTrackResult[];
  isSearchingOnline: boolean;

  showExportModal: boolean;
  showSearchModal: boolean;
  showAiModal: boolean;
  isAiBusy: boolean;
  aiTip: string | null;
  toastMessage: string | null;

  // Actions
  setTitle: (title: string) => void;
  setRightTab: (tab: RightToolTab) => void;
  setToast: (msg: string | null) => void;
  setShowExportModal: (show: boolean) => void;
  setShowSearchModal: (show: boolean) => void;
  setShowAiModal: (show: boolean) => void;

  loadDemoSong: (songId: string) => void;
  loadAudioFile: (file: File | Blob, name?: string, cloudFileId?: string | null, artistHint?: string) => Promise<void>;
  loadMaudioBundle: (bundle: MaudioProjectBundle, cloudFileId?: string | null) => void;
  changeSeparationPreset: (preset: SeparationPreset) => Promise<void>;

  searchOnlineTracks: (query: string) => Promise<void>;
  loadOnlineTrack: (track: OnlineTrackResult) => Promise<void>;

  togglePlay: () => Promise<void>;
  stop: () => void;
  seek: (seconds: number) => void;

  setStemVolume: (id: StemId, volume: number) => void;
  setStemPan: (id: StemId, pan: number) => void;
  toggleStemMute: (id: StemId) => void;
  toggleStemSolo: (id: StemId) => void;
  applyQuickMix: (preset: QuickMixPreset) => void;

  setTranspose: (semitones: number) => void;
  setTempoScale: (scale: number) => void;
  setPreservePitch: (preserve: boolean) => void;
  setBpmManual: (bpm: number) => void;

  setMetronomeEnabled: (enabled: boolean) => void;
  setMetronomeVolume: (vol: number) => void;
  setCountInEnabled: (enabled: boolean) => void;
  setAutoSpeedTrainer: (enabled: boolean) => void;
  setMasteringPreset: (preset: MasteringPreset) => void;
  setMasterVolume: (vol: number) => void;

  setLoopRegion: (start: number, end: number, enabled?: boolean) => void;
  toggleLoop: () => void;

  startOverdubRecord: () => Promise<void>;
  stopOverdubRecord: () => Promise<void>;
  clearOverdub: () => void;
  playTuningReferenceTone: (freqHz: number) => Promise<void>;

  renderStemOrMixToWavBlob: (target: StemId | 'mix') => Blob | null;
  exportAllStemsZipBlob: () => Promise<Blob | null>;
  saveMaudioToCloud: () => Promise<string | null>;
  saveWavToCloud: (target: StemId | 'mix', fileName?: string) => Promise<string | null>;
  askAudioAi: (question: string) => Promise<void>;
}

function buildAudioBuffersIfNeeded(
  stems: AudioStemConfig[],
  sampleRate: number,
  transposeSemitones: number,
  tempoScale: number,
  preservePitch: boolean
) {
  if (!audioCtx) return;

  // If AudioWorklet is active, buffers remain dry (0 shift) -> real-time worklet handles all pitch/tempo compensation at 0ms latency!
  const useWorklet = Boolean(pitchWorkletNode);
  const tempoComp = !useWorklet && preservePitch ? -12 * Math.log2(Math.max(0.4, tempoScale)) : 0;
  const offlineShift = useWorklet ? 0 : transposeSemitones + tempoComp;

  const key = `${stems.map((s) => `${s.id}:${rawStemsPcm[s.id]?.left.length || 0}`).join(',')}|${offlineShift.toFixed(2)}|${sampleRate}`;
  if (bufferBuiltKey === key && Object.keys(decodedPlayBuffers).length > 0) return;

  const nextBuffers: Partial<Record<StemId, AudioBuffer>> = {};
  for (const stem of stems) {
    const pcm = rawStemsPcm[stem.id];
    if (!pcm || pcm.left.length === 0) continue;
    const shiftL = Math.abs(offlineShift) > 0.05 ? pitchShiftPcm(pcm.left, offlineShift, sampleRate) : pcm.left;
    const shiftR = Math.abs(offlineShift) > 0.05 ? pitchShiftPcm(pcm.right, offlineShift, sampleRate) : pcm.right;
    const buf = audioCtx.createBuffer(2, shiftL.length, sampleRate);
    buf.copyToChannel(new Float32Array(shiftL), 0);
    buf.copyToChannel(new Float32Array(shiftR), 1);
    nextBuffers[stem.id] = buf;
  }
  decodedPlayBuffers = nextBuffers;
  bufferBuiltKey = key;
}

const initialDemo = generateDemoSongStems('midnight_neon', 44100);
rawStemsPcm = initialDemo.separated.stems;

async function fetchSyncedLyricsForTrack(artist: string, title: string, duration: number): Promise<LyricLine[] | null> {
  try {
    const cleanTitle = title.replace(/\.(mp3|wav|flac|m4a|ogg|mp4|webm)$/i, '').trim();
    const res = await fetch(
      `/api/play/lyrics?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(cleanTitle)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.syncedLyrics || data?.plainLyrics || '';
    if (!raw) return null;
    const lines = parseLrcLyrics(raw, duration);
    return lines.length > 0 ? lines : null;
  } catch {
    return null;
  }
}

export const useMasterAudioStore = create<MasterAudioState>((set, get) => ({
  fileId: null,
  title: initialDemo.meta.title,
  artist: initialDemo.meta.artist,
  duration: initialDemo.meta.duration,
  sampleRate: initialDemo.separated.sampleRate,
  currentTime: 0,
  isPlaying: false,
  isCountingIn: false,
  countInBeat: 1,
  isSeparating: false,
  separationProgress: null,
  engineMode: 'demo-synth',
  isSaving: false,

  isRecordingOverdub: false,
  hasOverdub: false,

  separationPreset: '4-stems',
  bpm: initialDemo.analysis.bpm,
  musicalKey: initialDemo.analysis.detectedKey,
  transposeSemitones: 0,
  tempoScale: 1.0,
  preservePitch: true,
  metronomeEnabled: false,
  metronomeVolume: 0.75,
  countInEnabled: false,
  currentBeatNumber: 1,

  loopEnabled: false,
  loopStart: 0,
  loopEnd: Math.min(8, initialDemo.meta.duration),
  autoSpeedTrainer: false,

  masterVolume: 0.95,
  masteringPreset: 'flat',
  rightTab: 'chords',

  stems: buildDefaultStemConfigs('4-stems', {
    vocals: initialDemo.separated.stems.vocals.peaks,
    drums: initialDemo.separated.stems.drums.peaks,
    bass: initialDemo.separated.stems.bass.peaks,
    other: initialDemo.separated.stems.other.peaks,
  }),
  beats: initialDemo.analysis.beats,
  chords: initialDemo.analysis.chords,
  sections: initialDemo.analysis.sections,
  lyrics: initialDemo.analysis.lyrics,

  onlineSearchResults: [],
  isSearchingOnline: false,

  showExportModal: false,
  showSearchModal: false,
  showAiModal: false,
  isAiBusy: false,
  aiTip: null,
  toastMessage: null,

  setTitle: (title) => set({ title }),
  setRightTab: (rightTab) => set({ rightTab }),
  setShowExportModal: (showExportModal) => set({ showExportModal }),
  setShowSearchModal: (showSearchModal) => set({ showSearchModal }),
  setShowAiModal: (showAiModal) => set({ showAiModal }),

  setToast: (toastMessage) => {
    set({ toastMessage });
    if (toastMessage) {
      setTimeout(() => {
        if (get().toastMessage === toastMessage) set({ toastMessage: null });
      }, 3200);
    }
  },

  loadDemoSong: (songId) => {
    get().stop();
    const demo = generateDemoSongStems(songId, 44100);
    rawStereoCache = null;
    rawSourceBlob = null;
    rawStemsPcm = demo.separated.stems;
    bufferBuiltKey = '';
    decodedPlayBuffers = {};

    const preset = get().separationPreset === '2-stems' ? '2-stems' : get().separationPreset === '5-stems' ? '5-stems' : '4-stems';
    const stems = buildDefaultStemConfigs(preset, {
      vocals: demo.separated.stems.vocals.peaks,
      drums: demo.separated.stems.drums.peaks,
      bass: demo.separated.stems.bass.peaks,
      piano: demo.separated.stems.piano.peaks,
      other: demo.separated.stems.other.peaks,
    });

    set({
      fileId: null,
      title: demo.meta.title,
      artist: demo.meta.artist,
      duration: demo.meta.duration,
      sampleRate: demo.separated.sampleRate,
      currentTime: 0,
      transposeSemitones: 0,
      tempoScale: 1.0,
      bpm: demo.analysis.bpm,
      musicalKey: demo.analysis.detectedKey,
      stems,
      beats: demo.analysis.beats,
      chords: demo.analysis.chords,
      sections: demo.analysis.sections,
      lyrics: demo.analysis.lyrics,
      engineMode: 'demo-synth',
      hasOverdub: false,
      loopEnabled: false,
      loopStart: 0,
      loopEnd: Math.min(8, demo.meta.duration),
    });
    get().setToast(`Loaded Studio Track "${demo.meta.title}"`);
  },

  loadAudioFile: async (file, name, cloudFileId = null, artistHint = '') => {
    get().stop();
    const rawName = name || (file as File).name || 'Audio Track';
    const trackName = rawName.replace(/\.[^/.]+$/, '');
    const fileExt = (rawName.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
    let artistGuess = artistHint;
    let songGuess = trackName;
    if (!artistGuess && trackName.includes(' - ')) {
      const [a, ...rest] = trackName.split(' - ');
      artistGuess = a.trim();
      songGuess = rest.join(' - ').trim();
    }

    rawSourceBlob = { blob: file, ext: fileExt };
    set({
      isSeparating: true,
      separationProgress: { percent: 4, stage: 'Checking UVR5 MDX-Net Neural Engine...' },
      title: songGuess || trackName,
      artist: artistGuess || 'UVR5 Neural AI Separation',
    });

    try {
      const ctx = await ensureAudioGraph();
      if (!ctx) throw new Error('Web Audio API unavailable in browser');
      const preset = get().separationPreset;

      // Attempt real UVR5 / Kuielab Neural ONNX separation via local backend first
      let neuralOk = false;
      try {
        const statusRes = await fetch('/api/audio/status', { signal: AbortSignal.timeout(2500) });
        const statusJson = statusRes.ok ? await statusRes.json() : null;
        if (statusJson?.neuralReady) {
          set({ separationProgress: { percent: 6, stage: 'Uploading audio to Neural MDX-Net Engine...' } });
          const upRes = await fetch(
            `/api/audio/separate?mode=${encodeURIComponent(preset)}&ext=${encodeURIComponent(fileExt)}&lyrics=1`,
            { method: 'POST', body: file }
          );
          const upJson = upRes.ok ? await upRes.json() : null;
          if (upJson?.ok && upJson.jobId) {
            const jobId = String(upJson.jobId);
            let jobData: any = null;
            while (true) {
              await new Promise((r) => setTimeout(r, 450));
              const pollRes = await fetch(`/api/audio/job/${encodeURIComponent(jobId)}`);
              if (!pollRes.ok) break;
              jobData = await pollRes.json();
              set({
                separationProgress: {
                  percent: Number(jobData.percent || 10),
                  stage: String(jobData.stage || 'Running Neural Network...'),
                },
              });
              if (jobData.status === 'done' || jobData.status === 'error') break;
            }

            if (jobData?.status === 'done' && Array.isArray(jobData.stemsAvailable) && jobData.stemsAvailable.length > 0) {
              set({ separationProgress: { percent: 96, stage: 'Loading Studio Neural WAV Stems into Mixer...' } });
              const loadedStems: Partial<Record<StemId, StemPcmPair>> = {};
              let maxSamples = 0;
              let actualSr = 44100;
              let actualDur = 0;

              await Promise.all(
                jobData.stemsAvailable.map(async (stId: StemId) => {
                  const sRes = await fetch(`/api/audio/stem/${encodeURIComponent(jobId)}/${encodeURIComponent(stId)}`);
                  if (!sRes.ok) return;
                  const buf = await ctx.decodeAudioData(await sRes.arrayBuffer());
                  actualSr = buf.sampleRate;
                  actualDur = Math.max(actualDur, buf.duration);
                  const l = buf.getChannelData(0).slice();
                  const r = buf.numberOfChannels > 1 ? buf.getChannelData(1).slice() : l.slice();
                  maxSamples = Math.max(maxSamples, l.length);
                  loadedStems[stId] = { left: l, right: r, peaks: computeWaveformPeaks(l, r) };
                })
              );

              fetch(`/api/audio/cleanup/${encodeURIComponent(jobId)}`, { method: 'POST' }).catch(() => {});

              if (maxSamples > 0 && loadedStems.vocals) {
                const mixL = new Float32Array(maxSamples);
                const mixR = new Float32Array(maxSamples);
                const mono = new Float32Array(maxSamples);
                for (const st of Object.values(loadedStems)) {
                  if (!st) continue;
                  for (let i = 0; i < st.left.length; i++) {
                    mixL[i] += st.left[i];
                    mixR[i] += st.right[i];
                  }
                }
                for (let i = 0; i < maxSamples; i++) mono[i] = 0.5 * (mixL[i] + mixR[i]);

                rawStereoCache = { left: mixL, right: mixR, sampleRate: actualSr };
                rawStemsPcm = loadedStems;
                bufferBuiltKey = '';
                decodedPlayBuffers = {};

                const analysis = analyzePcmAudio(mono, actualSr);
                const lrcDb = await fetchSyncedLyricsForTrack(artistGuess || '', songGuess || trackName, actualDur);
                const whisperLyrics: LyricLine[] = Array.isArray(jobData.lyrics) ? jobData.lyrics : [];
                const finalLyrics =
                  lrcDb ||
                  (whisperLyrics.length > 0
                    ? whisperLyrics
                    : [
                        {
                          startTime: 0,
                          endTime: actualDur,
                          text: `UVR5 MDX-Net Neural Separation Complete • Key: ${analysis.detectedKey} • ${analysis.bpm} BPM`,
                        },
                      ]);

                const stems = buildDefaultStemConfigs(preset, {
                  vocals: loadedStems.vocals?.peaks,
                  drums: loadedStems.drums?.peaks,
                  bass: loadedStems.bass?.peaks,
                  piano: loadedStems.piano?.peaks,
                  other: loadedStems.other?.peaks,
                });

                set({
                  fileId: cloudFileId,
                  title: songGuess || trackName,
                  artist: artistGuess || 'UVR5 Neural Master Audio',
                  duration: actualDur,
                  sampleRate: actualSr,
                  currentTime: 0,
                  transposeSemitones: 0,
                  tempoScale: 1.0,
                  bpm: analysis.bpm,
                  musicalKey: analysis.detectedKey,
                  stems,
                  beats: analysis.beats,
                  chords: analysis.chords,
                  sections: analysis.sections,
                  lyrics: finalLyrics,
                  engineMode: 'neural-mdx',
                  hasOverdub: false,
                  loopEnabled: false,
                  loopStart: 0,
                  loopEnd: Math.min(8, actualDur),
                  isSeparating: false,
                  separationProgress: null,
                });
                neuralOk = true;
                get().setToast(`Neural MDX-Net Separated ${stems.length} Studio Stems ✨`);
              }
            }
          }
        }
      } catch {
        neuralOk = false;
      }

      if (neuralOk) return;

      // Offline / Browser-only STFT + HPSS Fallback
      set({ separationProgress: { percent: 10, stage: 'Decoding stereo audio cleanly in browser...' } });
      const arrayBuf = await file.arrayBuffer();
      const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
      const sr = audioBuf.sampleRate;
      const left = audioBuf.getChannelData(0).slice();
      const right = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1).slice() : left.slice();
      rawStereoCache = { left, right, sampleRate: sr };

      const separated = await separatePcmStemsAsync(left, right, sr, preset, (percent, stage) => {
        set({ separationProgress: { percent, stage } });
      });
      rawStemsPcm = separated.stems;
      bufferBuiltKey = '';
      decodedPlayBuffers = {};

      set({ separationProgress: { percent: 90, stage: 'Analyzing Chords, BPM Beat Grid & Lyrics...' } });
      await new Promise((r) => setTimeout(r, 0));

      const mono = new Float32Array(left.length);
      for (let i = 0; i < left.length; i++) mono[i] = 0.5 * (left[i] + right[i]);
      const analysis = analyzePcmAudio(mono, sr);

      const syncedLyrics = await fetchSyncedLyricsForTrack(artistGuess || '', songGuess || trackName, audioBuf.duration);
      const stems = buildDefaultStemConfigs(preset, {
        vocals: separated.stems.vocals.peaks,
        drums: separated.stems.drums.peaks,
        bass: separated.stems.bass.peaks,
        piano: separated.stems.piano.peaks,
        other: separated.stems.other.peaks,
      });

      set({
        fileId: cloudFileId,
        title: songGuess || trackName,
        artist: artistGuess || 'Separated Master Audio',
        duration: audioBuf.duration,
        sampleRate: sr,
        currentTime: 0,
        transposeSemitones: 0,
        tempoScale: 1.0,
        bpm: analysis.bpm,
        musicalKey: analysis.detectedKey,
        stems,
        beats: analysis.beats,
        chords: analysis.chords,
        sections: analysis.sections,
        lyrics: syncedLyrics || [
          {
            startTime: 0,
            endTime: audioBuf.duration,
            text: `STFT + HPSS Stem Separation complete • Key: ${analysis.detectedKey} • ${analysis.bpm} BPM`,
          },
        ],
        engineMode: 'stft-hpss',
        hasOverdub: false,
        loopEnabled: false,
        loopStart: 0,
        loopEnd: Math.min(8, audioBuf.duration),
        isSeparating: false,
        separationProgress: null,
      });
      get().setToast(`AI Separated ${stems.length} Stems for "${songGuess || trackName}" ✨`);
    } catch (err: any) {
      set({ isSeparating: false, separationProgress: null });
      get().setToast(err?.message || 'Failed to decode/separate audio file');
    }
  },

  loadMaudioBundle: (bundle, cloudFileId = null) => {
    get().stop();
    set({
      fileId: cloudFileId,
      title: bundle.title || 'Master Audio Project',
      artist: bundle.artist || 'Master Audio',
      duration: bundle.duration || 16,
      sampleRate: bundle.sampleRate || 44100,
      separationPreset: bundle.separationPreset || '4-stems',
      bpm: bundle.bpm || 120,
      musicalKey: bundle.musicalKey || 'A Minor',
      transposeSemitones: bundle.transposeSemitones || 0,
      tempoScale: bundle.tempoScale || 1.0,
      metronomeEnabled: Boolean(bundle.metronomeEnabled),
      metronomeVolume: bundle.metronomeVolume ?? 0.75,
      masteringPreset: bundle.masteringPreset || 'flat',
      stems: bundle.stems,
      beats: bundle.beats || [],
      chords: bundle.chords || [],
      sections: bundle.sections || [],
      lyrics: bundle.lyrics || [],
      currentTime: 0,
    });
    get().setToast(`Loaded "${bundle.title}"`);
  },

  changeSeparationPreset: async (preset) => {
    const wasPlaying = get().isPlaying;
    const prevTime = get().currentTime;
    get().stop();

    if (rawSourceBlob) {
      set({ separationPreset: preset });
      await get().loadAudioFile(rawSourceBlob.blob, `${get().title}.${rawSourceBlob.ext}`, get().fileId, get().artist);
      return;
    }

    if (rawStereoCache) {
      set({
        isSeparating: true,
        separationProgress: { percent: 15, stage: `Re-separating tracks into ${preset}...` },
      });
      const sep = await separatePcmStemsAsync(
        rawStereoCache.left,
        rawStereoCache.right,
        rawStereoCache.sampleRate,
        preset,
        (percent, stage) => set({ separationProgress: { percent, stage } })
      );
      if (rawStemsPcm.overdub) {
        sep.stems.overdub = {
          left: rawStemsPcm.overdub.left,
          right: rawStemsPcm.overdub.right,
          peaks: rawStemsPcm.overdub.peaks || [],
        };
      }
      rawStemsPcm = sep.stems;
      bufferBuiltKey = '';
      decodedPlayBuffers = {};
      const stems = buildDefaultStemConfigs(
        preset,
        {
          vocals: sep.stems.vocals.peaks,
          drums: sep.stems.drums.peaks,
          bass: sep.stems.bass.peaks,
          piano: sep.stems.piano.peaks,
          other: sep.stems.other.peaks,
          overdub: rawStemsPcm.overdub?.peaks,
        },
        get().hasOverdub
      );
      set({ separationPreset: preset, stems, currentTime: prevTime, isSeparating: false, separationProgress: null });
    } else {
      const stems = buildDefaultStemConfigs(
        preset,
        {
          vocals: rawStemsPcm.vocals?.peaks,
          drums: rawStemsPcm.drums?.peaks,
          bass: rawStemsPcm.bass?.peaks,
          piano: rawStemsPcm.piano?.peaks,
          other: rawStemsPcm.other?.peaks,
          overdub: rawStemsPcm.overdub?.peaks,
        },
        get().hasOverdub
      );
      set({ separationPreset: preset, stems, currentTime: prevTime });
    }
    get().setToast(`Switched to ${preset.toUpperCase()} Mix`);
    if (wasPlaying) get().togglePlay();
  },

  searchOnlineTracks: async (query) => {
    set({ isSearchingOnline: true });
    try {
      const res = await fetch(
        `/api/play/search?q=${encodeURIComponent(query.trim() || 'acoustic pop')}&fullOnly=1&audioOnly=1`
      );
      const data = await res.json();
      const tracks: OnlineTrackResult[] = Array.isArray(data?.tracks)
        ? data.tracks
            .filter((t: any) => t && t.streamUrl && t.isPlayable !== false)
            .slice(0, 18)
            .map((t: any) => ({
              id: String(t.id),
              title: String(t.title || 'Untitled Track'),
              artist: String(t.artist || 'Unknown Artist'),
              provider: String(t.provider || 'stream'),
              streamUrl: String(t.streamUrl),
              artworkUrl: t.artworkUrl,
              durationSec: Number(t.durationSec || 0),
            }))
        : [];
      set({ onlineSearchResults: tracks, isSearchingOnline: false });
    } catch {
      set({ onlineSearchResults: [], isSearchingOnline: false });
      get().setToast('Failed to search online tracks');
    }
  },

  loadOnlineTrack: async (track) => {
    set({
      showSearchModal: false,
      isSeparating: true,
      separationProgress: { percent: 4, stage: `Downloading "${track.title}" via CORS-clean audio relay...` },
    });
    try {
      const proxyUrl = track.streamUrl.startsWith('/api/')
        ? track.streamUrl
        : `/api/play/stream?url=${encodeURIComponent(track.streamUrl)}`;
      const res = await fetch(proxyUrl);
      if (!res.ok) throw new Error(`Stream fetch HTTP ${res.status}`);
      const blob = await res.blob();
      await get().loadAudioFile(blob, track.title, null, track.artist);
    } catch (err: any) {
      set({ isSeparating: false, separationProgress: null });
      get().setToast(err?.message || 'Failed to stream online song cleanly');
    }
  },

  togglePlay: async () => {
    const state = get();
    if (state.isPlaying || state.isCountingIn) {
      const elapsed = audioCtx && state.isPlaying ? (audioCtx.currentTime - playStartWallTime) * state.tempoScale : 0;
      const stoppedAt = Math.min(state.duration, Math.max(0, playStartTrackOffset + elapsed));
      stopActiveSources();
      set({ isPlaying: false, isCountingIn: false, currentTime: state.isCountingIn ? state.currentTime : stoppedAt });
      return;
    }

    const ctx = await ensureAudioGraph();
    if (!ctx || !eqLowNode) {
      get().setToast('Web Audio playback unavailable');
      return;
    }

    // Optional 1-2-3-4 Count-In pre-roll before dropping into track
    if (state.countInEnabled) {
      const beatMs = (60 / (state.bpm * state.tempoScale)) * 1000;
      set({ isCountingIn: true, countInBeat: 1 });
      playMetronomeClick(true, state.metronomeVolume);
      for (let b = 2; b <= 4; b++) {
        const tid = window.setTimeout(() => {
          if (!get().isCountingIn) return;
          set({ countInBeat: b });
          playMetronomeClick(false, get().metronomeVolume);
        }, beatMs * (b - 1));
        countInTimerIds.push(tid);
      }
      const dropId = window.setTimeout(() => {
        set({ isCountingIn: false });
        // Bypass count-in check safely on actual drop
        const prevCi = get().countInEnabled;
        set({ countInEnabled: false });
        get().togglePlay().then(() => set({ countInEnabled: prevCi }));
      }, beatMs * 4);
      countInTimerIds.push(dropId);
      return;
    }

    applyMasteringEq(state.masteringPreset);
    if (masterGainNode) masterGainNode.gain.value = state.masterVolume;
    updateLivePitchParam(state.transposeSemitones, state.tempoScale, state.preservePitch);

    buildAudioBuffersIfNeeded(
      state.stems,
      state.sampleRate,
      state.transposeSemitones,
      state.tempoScale,
      state.preservePitch
    );

    stopActiveSources();
    const startOffset = state.currentTime >= state.duration - 0.05 ? 0 : state.currentTime;
    const now = ctx.currentTime + 0.025;
    playStartWallTime = now;
    playStartTrackOffset = startOffset;
    lastTriggeredBeatIndex = -1;

    for (const stem of state.stems) {
      const buf = decodedPlayBuffers[stem.id];
      if (!buf) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = state.tempoScale;

      const gain = ctx.createGain();
      gain.gain.value = getEffectiveStemVolume(stem, state.stems);

      const panner = ctx.createStereoPanner();
      panner.pan.value = stem.pan;

      src.connect(gain);
      gain.connect(panner);
      panner.connect(eqLowNode);
      src.start(now, startOffset);

      activeSources.push({ id: stem.id, source: src, gain, panner });
    }

    set({ isPlaying: true, currentTime: startOffset });

    const tick = () => {
      const s = get();
      if (!s.isPlaying || !audioCtx) return;

      const trackTime = playStartTrackOffset + (audioCtx.currentTime - playStartWallTime) * s.tempoScale;

      // A-B Practice Loop + optional Auto-Speed Trainer (+5% speed per repeat)
      if (s.loopEnabled && s.loopEnd > s.loopStart + 0.15 && trackTime >= s.loopEnd) {
        stopActiveSources();
        const nextScale =
          s.autoSpeedTrainer && s.tempoScale < 1.0 ? Math.min(1.0, Number((s.tempoScale + 0.05).toFixed(2))) : s.tempoScale;
        set({ currentTime: s.loopStart, isPlaying: false, tempoScale: nextScale });
        if (nextScale !== s.tempoScale) {
          get().setToast(`Speed Trainer stepped up to ${Math.round(nextScale * 100)}%`);
        }
        get().togglePlay();
        return;
      }

      if (trackTime >= s.duration) {
        stopActiveSources();
        set({ isPlaying: false, currentTime: 0, currentBeatNumber: 1 });
        return;
      }

      // Synchronized Smart Metronome Click
      if (s.beats.length > 0) {
        let bIdx = lastTriggeredBeatIndex;
        for (let i = 0; i < s.beats.length; i++) {
          if (s.beats[i].time <= trackTime) bIdx = i;
          else break;
        }
        if (bIdx > lastTriggeredBeatIndex && bIdx >= 0) {
          lastTriggeredBeatIndex = bIdx;
          const b = s.beats[bIdx];
          if (s.metronomeEnabled) {
            playMetronomeClick(b.isDownbeat, s.metronomeVolume);
          }
          if (b.beat !== s.currentBeatNumber) {
            set({ currentBeatNumber: b.beat });
          }
        }
      }

      set({ currentTime: trackTime });
      rafHandle = requestAnimationFrame(tick);
    };
    rafHandle = requestAnimationFrame(tick);
  },

  stop: () => {
    stopActiveSources();
    set({ isPlaying: false, isCountingIn: false, currentTime: 0, currentBeatNumber: 1 });
  },

  seek: (seconds) => {
    const s = get();
    const clamped = Math.max(0, Math.min(s.duration, seconds));
    if (s.isPlaying) {
      stopActiveSources();
      set({ isPlaying: false, currentTime: clamped });
      get().togglePlay();
    } else {
      set({ currentTime: clamped });
    }
  },

  setStemVolume: (id, volume) => {
    set((s) => {
      const nextStems = s.stems.map((st) => (st.id === id ? { ...st, volume: Math.max(0, Math.min(1.5, volume)) } : st));
      syncAudioGains(nextStems);
      return { stems: nextStems };
    });
  },

  setStemPan: (id, pan) => {
    set((s) => {
      const nextStems = s.stems.map((st) => (st.id === id ? { ...st, pan: Math.max(-1, Math.min(1, pan)) } : st));
      syncAudioGains(nextStems);
      return { stems: nextStems };
    });
  },

  toggleStemMute: (id) => {
    set((s) => {
      const nextStems = s.stems.map((st) => (st.id === id ? { ...st, muted: !st.muted } : st));
      syncAudioGains(nextStems);
      return { stems: nextStems };
    });
  },

  toggleStemSolo: (id) => {
    set((s) => {
      const nextStems = s.stems.map((st) => (st.id === id ? { ...st, solo: !st.solo } : st));
      syncAudioGains(nextStems);
      return { stems: nextStems };
    });
  },

  applyQuickMix: (preset) => {
    set((s) => {
      const nextStems = s.stems.map((st) => {
        if (preset === 'reset') return { ...st, muted: false, solo: false, volume: 1.0, pan: 0 };
        if (preset === 'karaoke') return { ...st, muted: st.id === 'vocals', solo: false, volume: 1.0 };
        if (preset === 'acapella') return { ...st, muted: st.id !== 'vocals', solo: st.id === 'vocals', volume: 1.05 };
        if (preset === 'instrumental') return { ...st, muted: st.id === 'vocals', solo: false };
        if (preset === 'drums_bass') return { ...st, muted: st.id !== 'drums' && st.id !== 'bass', solo: false };
        return st;
      });
      syncAudioGains(nextStems);
      return { stems: nextStems };
    });
  },

  setTranspose: (semitones) => {
    const clamped = Math.max(-12, Math.min(12, Math.round(semitones)));
    const s = get();
    set({ transposeSemitones: clamped });
    if (pitchWorkletNode) {
      // Zero-latency live AudioWorklet update — NO pause, NO buffer rebuild!
      updateLivePitchParam(clamped, s.tempoScale, s.preservePitch);
    } else if (s.isPlaying) {
      const t = s.currentTime;
      stopActiveSources();
      bufferBuiltKey = '';
      set({ isPlaying: false, currentTime: t });
      get().togglePlay();
    } else {
      bufferBuiltKey = '';
    }
  },

  setTempoScale: (scale) => {
    const clamped = Math.max(0.5, Math.min(1.75, Number(scale.toFixed(2))));
    const s = get();
    // Re-anchor timeline position cleanly so speed slider never jumps the playhead
    if (s.isPlaying && audioCtx) {
      const nowTime = audioCtx.currentTime;
      playStartTrackOffset = Math.min(s.duration, playStartTrackOffset + (nowTime - playStartWallTime) * s.tempoScale);
      playStartWallTime = nowTime;
      for (const node of activeSources) {
        node.source.playbackRate.setTargetAtTime(clamped, nowTime, 0.015);
      }
      if (pitchWorkletNode) {
        updateLivePitchParam(s.transposeSemitones, clamped, s.preservePitch);
      } else {
        stopActiveSources();
        bufferBuiltKey = '';
        set({ tempoScale: clamped, isPlaying: false, currentTime: playStartTrackOffset });
        get().togglePlay();
        return;
      }
    }
    set({ tempoScale: clamped });
  },

  setPreservePitch: (preservePitch) => {
    set({ preservePitch });
    updateLivePitchParam(get().transposeSemitones, get().tempoScale, preservePitch);
  },

  setBpmManual: (bpm) => {
    const safeBpm = Math.max(40, Math.min(240, Math.round(bpm)));
    const scale = Number((safeBpm / (get().bpm || 120)).toFixed(2));
    get().setTempoScale(scale);
  },

  setMetronomeEnabled: (metronomeEnabled) => set({ metronomeEnabled }),
  setMetronomeVolume: (metronomeVolume) => set({ metronomeVolume: Math.max(0, Math.min(1.2, metronomeVolume)) }),
  setCountInEnabled: (countInEnabled) => set({ countInEnabled }),
  setAutoSpeedTrainer: (autoSpeedTrainer) => set({ autoSpeedTrainer }),

  setMasteringPreset: (masteringPreset) => {
    applyMasteringEq(masteringPreset);
    set({ masteringPreset });
  },

  setMasterVolume: (masterVolume) => {
    const v = Math.max(0, Math.min(1.5, masterVolume));
    if (masterGainNode && audioCtx) {
      masterGainNode.gain.setTargetAtTime(v, audioCtx.currentTime, 0.015);
    }
    set({ masterVolume: v });
  },

  setLoopRegion: (start, end, enabled = true) => {
    const s = Math.max(0, Math.min(get().duration - 0.5, start));
    const e = Math.max(s + 0.5, Math.min(get().duration, end));
    set({ loopStart: s, loopEnd: e, loopEnabled: enabled });
  },

  toggleLoop: () => set((s) => ({ loopEnabled: !s.loopEnabled })),

  startOverdubRecord: async () => {
    try {
      const ctx = await ensureAudioGraph();
      if (!ctx) throw new Error('AudioContext unavailable');
      recStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      recChunks = [];
      recStartTrackSec = get().currentTime;
      recMediaRecorder = new MediaRecorder(recStream);
      recMediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunks.push(ev.data);
      };
      recMediaRecorder.start();
      set({ isRecordingOverdub: true });
      if (!get().isPlaying) {
        await get().togglePlay();
      }
      get().setToast('Recording Mic Overdub — sing or play over your stems 🎙️');
    } catch {
      get().setToast('Allow Microphone access in browser settings to record Overdub');
      set({ isRecordingOverdub: false });
    }
  },

  stopOverdubRecord: async () => {
    if (!recMediaRecorder) {
      set({ isRecordingOverdub: false });
      return;
    }
    const recorder = recMediaRecorder;
    recMediaRecorder = null;

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });

    recStream?.getTracks().forEach((tr) => tr.stop());
    recStream = null;
    set({ isRecordingOverdub: false });

    try {
      const ctx = await ensureAudioGraph();
      if (!ctx || recChunks.length === 0) return;
      const blob = new Blob(recChunks, { type: recorder.mimeType || 'audio/webm' });
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      const recCh = buf.getChannelData(0);

      const s = get();
      const targetLen = Math.round(s.duration * s.sampleRate);
      const outL = new Float32Array(targetLen);
      const outR = new Float32Array(targetLen);
      const offsetSample = Math.max(0, Math.round(recStartTrackSec * s.sampleRate));

      const ratio = buf.sampleRate / s.sampleRate;
      for (let i = 0; i < targetLen - offsetSample; i++) {
        const srcIdx = Math.floor(i * ratio);
        if (srcIdx >= recCh.length) break;
        outL[offsetSample + i] = recCh[srcIdx];
        outR[offsetSample + i] = recCh[srcIdx];
      }

      const peaks = computeWaveformPeaks(outL, outR);
      rawStemsPcm.overdub = { left: outL, right: outR, peaks };
      bufferBuiltKey = '';

      set((st) => {
        const filtered = st.stems.filter((x) => x.id !== 'overdub');
        const nextStems = buildDefaultStemConfigs(
          st.separationPreset,
          {
            ...Object.fromEntries(filtered.map((f) => [f.id, f.peaks])),
            overdub: peaks,
          },
          true
        ).map((item) => {
          const prev = filtered.find((f) => f.id === item.id);
          return prev ? { ...prev } : item;
        });
        return { stems: nextStems, hasOverdub: true };
      });
      get().setToast('Saved Mic Overdub track cleanly into Mixer ✨');
    } catch {
      get().setToast('Recorded audio could not be decoded cleanly');
    }
  },

  clearOverdub: () => {
    delete rawStemsPcm.overdub;
    bufferBuiltKey = '';
    set((s) => ({
      hasOverdub: false,
      stems: s.stems.filter((st) => st.id !== 'overdub'),
    }));
  },

  playTuningReferenceTone: async (freqHz) => {
    const ctx = await ensureAudioGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freqHz, now);
    osc2.frequency.setValueAtTime(freqHz * 2, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.4);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.45);
    osc2.stop(now + 1.45);
  },

  renderStemOrMixToWavBlob: (target) => {
    const state = get();
    const sr = state.sampleRate || 44100;
    const firstPcm = Object.values(rawStemsPcm).find((v) => v && v.left.length > 0);
    if (!firstPcm) return null;
    const len = firstPcm.left.length;

    const shiftIfNeeded = (arr: Float32Array) =>
      state.transposeSemitones !== 0 ? pitchShiftPcm(arr, state.transposeSemitones, sr) : arr;

    if (target !== 'mix') {
      const pcm = rawStemsPcm[target];
      if (!pcm) return null;
      return encodePcmToWavBlob(shiftIfNeeded(pcm.left), shiftIfNeeded(pcm.right), sr);
    }

    const mixL = new Float32Array(len);
    const mixR = new Float32Array(len);
    for (const st of state.stems) {
      const eff = getEffectiveStemVolume(st, state.stems);
      if (eff <= 0) continue;
      const pcm = rawStemsPcm[st.id];
      if (!pcm) continue;
      const gainL = eff * (st.pan <= 0 ? 1 : 1 - st.pan);
      const gainR = eff * (st.pan >= 0 ? 1 : 1 + st.pan);
      for (let i = 0; i < len; i++) {
        mixL[i] += pcm.left[i] * gainL;
        mixR[i] += pcm.right[i] * gainR;
      }
    }
    return encodePcmToWavBlob(shiftIfNeeded(mixL), shiftIfNeeded(mixR), sr);
  },

  exportAllStemsZipBlob: async () => {
    const state = get();
    const zip = new JSZip();
    const safeTitle = (state.title || 'MasterAudio').replace(/[\\/:*?"<>|]/g, '_');

    for (const st of state.stems) {
      const blob = state.renderStemOrMixToWavBlob(st.id);
      if (blob) {
        zip.file(`${safeTitle}_${st.id}.wav`, await blob.arrayBuffer());
      }
    }
    const mixBlob = state.renderStemOrMixToWavBlob('mix');
    if (mixBlob) {
      zip.file(`${safeTitle}_CustomMix.wav`, await mixBlob.arrayBuffer());
    }
    return zip.generateAsync({ type: 'blob' });
  },

  saveMaudioToCloud: async () => {
    const s = get();
    set({ isSaving: true });
    s.setToast('Saving Master Audio (.maudio) project to Cloud...');
    try {
      const bundle: MaudioProjectBundle = {
        format: 'master-audio-v1',
        title: s.title,
        artist: s.artist,
        updatedAt: new Date().toISOString(),
        duration: s.duration,
        sampleRate: s.sampleRate,
        separationPreset: s.separationPreset,
        bpm: s.bpm,
        musicalKey: s.musicalKey,
        transposeSemitones: s.transposeSemitones,
        tempoScale: s.tempoScale,
        metronomeEnabled: s.metronomeEnabled,
        metronomeVolume: s.metronomeVolume,
        masteringPreset: s.masteringPreset,
        stems: s.stems,
        beats: s.beats,
        chords: s.chords,
        sections: s.sections,
        lyrics: s.lyrics,
      };
      const json = serializeMaudioBundle(bundle);
      const safeName = (s.title || 'Track').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.maudio') ? safeName : `${safeName}.maudio`;
      const blob = new Blob([json], { type: 'application/x-master-audio' });
      const file = new File([blob], fileName, { type: 'application/x-master-audio' });
      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {}
      const id = (uploaded as any)?.file?.id || (uploaded as any)?.id || null;
      set({ isSaving: false, fileId: id });
      get().setToast(`Saved "${fileName}" to Master Cloud ✨`);
      return id;
    } catch (err: any) {
      set({ isSaving: false });
      get().setToast(err?.message || 'Cloud save unavailable — export WAV locally instead');
      return null;
    }
  },

  saveWavToCloud: async (target, fileName) => {
    const blob = get().renderStemOrMixToWavBlob(target);
    if (!blob) return null;
    set({ isSaving: true });
    try {
      const safeTitle = (get().title || 'MasterAudio').replace(/[\\/:*?"<>|]/g, '_');
      const outName = fileName || `${safeTitle}_${target}.wav`;
      const file = new File([blob], outName, { type: 'audio/wav' });
      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {}
      const id = (uploaded as any)?.file?.id || (uploaded as any)?.id || null;
      set({ isSaving: false });
      get().setToast(`Saved "${outName}" to Master Cloud ✨`);
      return id;
    } catch (err: any) {
      set({ isSaving: false });
      get().setToast(err?.message || 'WAV Cloud upload failed');
      return null;
    }
  },

  askAudioAi: async (question) => {
    const s = get();
    set({ isAiBusy: true, aiTip: null });
    const chordSummary = s.chords.slice(0, 12).map((c) => c.chord).join(' - ');
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'system',
              content:
                'You are Master Audio AI Music Coach (like Moises AI). Give concise practical advice on chords, guitar voicings, vocal warmups, EQ, mixing stems, or practice loops.',
            },
            {
              role: 'user',
              content: `Track: "${s.title}", Key: ${s.musicalKey}, BPM: ${Math.round(s.bpm * s.tempoScale)}, Chords: ${chordSummary}. Question: ${question}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        set({ isAiBusy: false, aiTip: String(data?.reply || data?.message || 'Practice tips ready!') });
        return;
      }
      throw new Error('Offline fallback');
    } catch {
      const tip = `Track "${s.title}" sits in ${s.musicalKey} at ${Math.round(s.bpm * s.tempoScale)} BPM (${chordSummary || 'Am - F - C - G'}). Try isolating Drums + Bass first, turn on Smart Click + Count-In, set an A-B loop with Auto-Speed Trainer (+5% per repeat), or mute Vocals to record a Mic Overdub!`;
      set({ isAiBusy: false, aiTip: tip });
    }
  },
}));
