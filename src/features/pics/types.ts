export type PicsUiSkin = 'photoshop-pro' | 'lightroom-slate' | 'designer-glass' | 'wps-light';

export type PicsWorkspaceMode =
  | 'photoshop'
  | 'lightroom'
  | 'illustrator'
  | 'photos-ai'
  | 'designer';

export type PicsRightTab = 'layers' | 'lightroom' | 'vector' | 'ai-studio';

export type PicsToolType =
  | 'select'
  | 'marquee'
  | 'brush'
  | 'eraser'
  | 'eyedropper'
  | 'bucket'
  | 'pen-vector'
  | 'shape'
  | 'text'
  | 'crop'
  | 'cutout'
  | 'hand';

export type PicsBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'soft-light'
  | 'hard-light'
  | 'difference';

export type PicsLutPreset =
  | 'none'
  | 'cinematic-teal'
  | 'kodak-portra'
  | 'fuji-velvia'
  | 'leica-bw'
  | 'moody-matte'
  | 'cyber-neon'
  | 'warm-sunset';

export interface PicsLightroomSettings {
  temperature: number; // -100 .. 100
  tint: number; // -100 .. 100
  exposure: number; // -2.0 .. 2.0 EV
  contrast: number; // -100 .. 100
  highlights: number; // -100 .. 100
  shadows: number; // -100 .. 100
  whites: number; // -100 .. 100
  blacks: number; // -100 .. 100
  clarity: number; // -100 .. 100
  vibrance: number; // -100 .. 100
  saturation: number; // -100 .. 100
  vignette: number; // 0 .. 100
  grain: number; // 0 .. 100
  blur: number; // 0 .. 25 px
  sharpen: number; // 0 .. 100
  lutPreset: PicsLutPreset;
}

export interface PicsVectorPoint {
  x: number;
  y: number;
}

export type PicsLayerKind = 'raster' | 'vector' | 'text' | 'ai-generated';
export type PicsShapeKind = 'rect' | 'rounded-rect' | 'ellipse' | 'star' | 'polygon' | 'badge' | 'path';

export interface PicsLayer {
  id: string;
  name: string;
  kind: PicsLayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 .. 1
  blendMode: PicsBlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  flipX?: boolean;
  flipY?: boolean;
  lightroom: PicsLightroomSettings;

  // Raster / AI image data
  imageDataUrl?: string;
  aiPrompt?: string;
  aiModel?: string;

  // Illustrator Vector Properties
  shapeKind?: PicsShapeKind;
  fill?: string;
  gradient?: {
    enabled: boolean;
    from: string;
    to: string;
    angle: number;
  };
  stroke?: string;
  strokeWidth?: number;
  cornerRadius?: number;
  points?: PicsVectorPoint[]; // Normalized relative to layer (x,y) in px

  // Microsoft Designer / Photopea Typography Properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '600' | '700' | '800' | '900';
  textColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  bgPillColor?: string;
  bgPillRadius?: number;
  shadowBlur?: number;
  shadowColor?: string;
}

export interface PicsAiModelInfo {
  id: string;
  name: string;
  provider: 'auto' | 'pollinations' | 'nvidia' | 'gemini' | 'comfyui' | 'puter';
  family: string;
  description: string;
  supportsEdit: boolean;
  freeUnlimited: boolean;
  recommended?: boolean;
  health?: string;
}

export interface PicsAiHistoryItem {
  id: string;
  prompt: string;
  modelUsed: string;
  provider: string;
  dataUrl: string;
  width: number;
  height: number;
  isEdit?: boolean;
  createdAt: string;
  fallbackUsed?: boolean;
}

export interface PicsTemplateMeta {
  id: string;
  title: string;
  category: 'AI & Photos' | 'Microsoft Designer' | 'Lightroom RAW' | 'Illustrator Vector' | 'Photoshop Blank';
  description: string;
  width: number;
  height: number;
  backgroundColor: string;
  accentGradient: string;
  defaultMode: PicsWorkspaceMode;
  layers: PicsLayer[];
}

export interface PicsProjectData {
  version: number;
  title: string;
  width: number;
  height: number;
  backgroundColor: string;
  layers: PicsLayer[];
  aiHistory: PicsAiHistoryItem[];
}

export interface MasterPicsProjectTab {
  id: string;
  fileId: string | null;
  title: string;
  width: number;
  height: number;
  backgroundColor: string;
  layers: PicsLayer[];
  aiHistory: PicsAiHistoryItem[];
  isDirty: boolean;
  lastSavedAt: string | null;
}

export interface PicsSnapGuide {
  axis: 'x' | 'y';
  pos: number;
}
