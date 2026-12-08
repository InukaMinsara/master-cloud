export type StemId = 'vocals' | 'drums' | 'bass' | 'piano' | 'other' | 'overdub';

export type SeparationPreset = '4-stems' | '2-stems' | '5-stems';

export type RightToolTab = 'chords' | 'pitch_speed' | 'metronome' | 'lyrics_tuner';

export type MasteringPreset = 'flat' | 'punchy' | 'vocal_boost' | 'warm_club' | 'karaoke';

export interface AudioStemConfig {
  id: StemId;
  label: string;
  color: string;
  volume: number; // 0 to 1.5
  pan: number; // -1 to 1
  muted: boolean;
  solo: boolean;
  peaks: number[]; // Downsampled normalized waveform peaks (0..1)
}

export interface BeatMarker {
  time: number;
  bar: number;
  beat: number;
  isDownbeat: boolean;
}

export interface ChordEvent {
  time: number;
  endTime: number;
  chord: string;
  root: string;
  quality: 'maj' | 'min' | '7';
}

export interface SectionMarker {
  time: number;
  label: string;
  color: string;
}

export interface LyricLine {
  startTime: number;
  endTime: number;
  text: string;
}

export interface AudioAnalysisResult {
  bpm: number;
  confidence: number;
  detectedKey: string;
  beats: BeatMarker[];
  chords: ChordEvent[];
  sections: SectionMarker[];
  lyrics: LyricLine[];
}

export interface DemoSongMeta {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  musicalKey: string;
  duration: number;
  genre: string;
}

export interface OnlineTrackResult {
  id: string;
  title: string;
  artist: string;
  provider: string;
  streamUrl: string;
  artworkUrl?: string;
  durationSec?: number;
}

export interface SeparationProgress {
  percent: number;
  stage: string;
}

export interface MaudioProjectBundle {
  format: 'master-audio-v1';
  title: string;
  artist: string;
  updatedAt: string;
  duration: number;
  sampleRate: number;
  separationPreset: SeparationPreset;
  bpm: number;
  musicalKey: string;
  transposeSemitones: number;
  tempoScale: number;
  metronomeEnabled: boolean;
  metronomeVolume: number;
  masteringPreset: MasteringPreset;
  stems: AudioStemConfig[];
  beats: BeatMarker[];
  chords: ChordEvent[];
  sections: SectionMarker[];
  lyrics: LyricLine[];
}
