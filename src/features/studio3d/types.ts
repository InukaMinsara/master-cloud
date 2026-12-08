export type StudioWorkspace =
  | 'layout'
  | 'modeling'
  | 'sculpting'
  | 'shading'
  | 'animation'
  | 'rendering';

export type InteractionMode = 'object' | 'edit' | 'sculpt';

export type ViewportShading = 'wireframe' | 'solid' | 'material' | 'rendered';

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale';

export type SculptBrushType = 'draw' | 'inflate' | 'grab' | 'smooth' | 'crease' | 'flatten';

export type PrimitiveType =
  | 'cube'
  | 'sphere'
  | 'icosphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'torusknot'
  | 'plane'
  | 'capsule'
  | 'monkey';

export type LightType = 'point' | 'directional' | 'spot' | 'hemisphere';

export type SceneNodeKind = 'mesh' | 'light' | 'camera' | 'empty';

export type ModifierType = 'subdivision' | 'mirror' | 'array' | 'wireframe' | 'solidify';

export interface ModifierItem {
  id: string;
  type: ModifierType;
  enabled: boolean;
  levels?: 1 | 2;
  axisX?: boolean;
  axisY?: boolean;
  axisZ?: boolean;
  count?: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  thickness?: number;
}

export type ProceduralTexturePattern = 'none' | 'checker' | 'wood' | 'marble' | 'grid' | 'carbon';

export interface MaterialSettings {
  color: string;
  metallic: number;
  roughness: number;
  transmission: number;
  ior: number;
  clearcoat: number;
  emissive: string;
  emissiveIntensity: number;
  flatShading: boolean;
  wireframe: boolean;
  opacity: number;
  proceduralPattern: ProceduralTexturePattern;
  textureDataUrl?: string;
}

export interface KeyframeTrack {
  frame: number;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface LightSettings {
  type: LightType;
  color: string;
  intensity: number;
  castShadow: boolean;
  angle?: number;
  distance?: number;
}

export interface CameraSettings {
  fov: number;
  near: number;
  far: number;
}

export interface SceneNode {
  id: string;
  name: string;
  kind: SceneNodeKind;
  collection: string;
  visible: boolean;
  locked: boolean;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  primitive?: PrimitiveType;
  customPositions?: number[];
  customIndices?: number[];
  material?: MaterialSettings;
  modifiers?: ModifierItem[];
  light?: LightSettings;
  camera?: CameraSettings;
  keyframes?: KeyframeTrack[];
}

export type EnvironmentPreset =
  | 'dark_blender'
  | 'studio'
  | 'sunset'
  | 'night'
  | 'white_cyclorama';

export interface WorldSettings {
  backgroundColor: string;
  environmentPreset: EnvironmentPreset;
  gridVisible: boolean;
  axesVisible: boolean;
  snapEnabled: boolean;
  snapStep: number;
  ambientIntensity: number;
  exposure: number;
  shadows: boolean;
}

export interface TimelineState {
  currentFrame: number;
  startFrame: number;
  endFrame: number;
  fps: number;
  isPlaying: boolean;
  loop: boolean;
}

export interface M3dProjectBundle {
  format: 'master-3d-v1';
  title: string;
  updatedAt: string;
  world: WorldSettings;
  timeline: TimelineState;
  nodes: SceneNode[];
  activeCameraId?: string | null;
}

export interface ViewportStats {
  objects: number;
  vertices: number;
  triangles: number;
  fps: number;
}
