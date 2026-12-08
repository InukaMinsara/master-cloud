export type VidsUiSkin = 'capcut-dark' | 'capcut-teal' | 'wps-light' | 'app';

export type VidsAssetTab =
  | 'media'
  | 'audio'
  | 'text'
  | 'stickers'
  | 'filters'
  | 'transitions';

export type VidsAspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type VidsTrackType = 'overlay' | 'text' | 'video' | 'audio';

export type VidsFilterPreset =
  | 'none'
  | 'teal-orange'
  | 'cinematic'
  | 'vintage'
  | 'bw-noir'
  | 'vivid'
  | 'cyber';

export type VidsTransitionType = 'none' | 'fade' | 'slide-left' | 'zoom-in' | 'wipe';

export type VidsTextAnimation = 'none' | 'fade' | 'pop' | 'slide-up' | 'typewriter';

export interface VidsMediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'audio' | 'procedural';
  durationSec: number;
  srcUrl?: string;
  width?: number;
  height?: number;
  accentColor?: string;
  presetKind?: 'aurora' | 'cyber-grid' | 'product-showcase' | 'chill-beat' | 'pulse-bgm';
  waveform?: number[];
}

export interface VidsClipTransform {
  x: number; // Normalized center offset px relative to canvas center
  y: number;
  scale: number; // 1 = 100%
  rotation: number; // degrees
  opacity: number; // 0..1
}

export interface VidsColorGrade {
  brightness: number; // -50..50
  contrast: number; // -50..50
  saturation: number; // -100..100
  filterPreset: VidsFilterPreset;
}

export interface VidsClip {
  id: string;
  assetId: string;
  trackId: string;
  type: 'video' | 'image' | 'text' | 'sticker' | 'audio';
  name: string;
  startSec: number;
  durationSec: number;
  sourceOffsetSec: number;
  sourceDurationSec: number;
  speed: number;
  volume: number;
  fadeInSec: number;
  fadeOutSec: number;
  muted?: boolean;
  transform: VidsClipTransform;
  color: VidsColorGrade;
  transitionIn: {
    type: VidsTransitionType;
    durationSec: number;
  };
  // Text & sticker properties
  text?: string;
  fontSize?: number;
  textColor?: string;
  bgColor?: string;
  fontWeight?: 'semibold' | 'bold' | 'extrabold';
  textAnimation?: VidsTextAnimation;
  emoji?: string;
  waveform?: number[];
  accentColor?: string;
}

export interface VidsTrack {
  id: string;
  name: string;
  type: VidsTrackType;
  muted?: boolean;
  locked?: boolean;
  visible?: boolean;
}

export interface VidsProjectTemplate {
  id: string;
  name: string;
  category: 'Promo' | 'Shorts' | 'Vlog' | 'Blank';
  description: string;
  aspectRatio: VidsAspectRatio;
  accent: string;
  buildProject: (customTitle?: string) => {
    assets: VidsMediaAsset[];
    tracks: VidsTrack[];
    clips: VidsClip[];
  };
}

export interface MasterVidsProjectTab {
  id: string;
  fileId: string | null;
  title: string;
  aspectRatio: VidsAspectRatio;
  fps: 24 | 30 | 60;
  bgColor: string;
  assets: VidsMediaAsset[];
  tracks: VidsTrack[];
  clips: VidsClip[];
  historyPast: Array<{ tracks: VidsTrack[]; clips: VidsClip[] }>;
  historyFuture: Array<{ tracks: VidsTrack[]; clips: VidsClip[] }>;
  isDirty: boolean;
  lastSavedAt: string | null;
  author: string;
}
