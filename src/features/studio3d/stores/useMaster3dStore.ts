import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  DEFAULT_MATERIAL,
  DEFAULT_TIMELINE,
  DEFAULT_WORLD,
  M3D_STARTER_PRESETS,
  applySubdivisionStep,
  buildModifiedGeometry,
  exportObjectToGlb,
  exportObjectToObj,
  exportObjectToStl,
  extractGeometryArrays,
  extrudeClusterAlongNormal,
  relaxGeometryLaplacian,
  resolveBaseGeometry,
  serializeM3dBundle,
} from '../meshEngine';
import {
  CameraSettings,
  GizmoMode,
  InteractionMode,
  LightSettings,
  LightType,
  M3dProjectBundle,
  MaterialSettings,
  ModifierItem,
  ModifierType,
  PrimitiveType,
  SceneNode,
  SculptBrushType,
  StudioWorkspace,
  TimelineState,
  ViewportShading,
  ViewportStats,
  WorldSettings,
} from '../types';

const MAX_UNDO = 30;

interface SceneSnapshot {
  nodes: SceneNode[];
  selectedId: string | null;
  activeCameraId: string | null;
  world: WorldSettings;
}

export type ViewportCameraCommand =
  | 'front'
  | 'right'
  | 'top'
  | 'iso'
  | 'frame'
  | 'camera'
  | 'zoom_in'
  | 'zoom_out';

function cloneNodes(nodes: SceneNode[]): SceneNode[] {
  return nodes.map((n) => ({
    ...n,
    position: [...n.position] as [number, number, number],
    rotation: [...n.rotation] as [number, number, number],
    scale: [...n.scale] as [number, number, number],
    customPositions: n.customPositions ? [...n.customPositions] : undefined,
    customIndices: n.customIndices ? [...n.customIndices] : undefined,
    material: n.material ? { ...n.material } : undefined,
    modifiers: n.modifiers ? n.modifiers.map((m) => ({ ...m })) : undefined,
    light: n.light ? { ...n.light } : undefined,
    camera: n.camera ? { ...n.camera } : undefined,
    keyframes: n.keyframes
      ? n.keyframes.map((k) => ({
          frame: k.frame,
          position: [...k.position] as [number, number, number],
          rotation: [...k.rotation] as [number, number, number],
          scale: [...k.scale] as [number, number, number],
        }))
      : undefined,
  }));
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const PRIMITIVE_LABELS: Record<PrimitiveType, string> = {
  cube: 'Cube',
  sphere: 'UV Sphere',
  icosphere: 'Icosphere',
  cylinder: 'Cylinder',
  cone: 'Cone',
  torus: 'Torus',
  torusknot: 'Torus Knot',
  plane: 'Plane',
  capsule: 'Capsule',
  monkey: 'Suzanne',
};

/** Offline / deterministic AI procedural fallback when /api/ai/chat is unavailable or offline. */
function buildProceduralAiScene(prompt: string): { title: string; nodes: SceneNode[]; world?: Partial<WorldSettings> } {
  const lower = prompt.toLowerCase();
  const nodes: SceneNode[] = [];

  if (lower.includes('solar') || lower.includes('planet') || lower.includes('space')) {
    nodes.push(
      {
        id: makeUid('sun'),
        name: 'Sun Core',
        kind: 'mesh',
        collection: 'Cosmos',
        visible: true,
        locked: false,
        primitive: 'sphere',
        position: [0, 2.2, 0],
        rotation: [0, 0, 0],
        scale: [1.3, 1.3, 1.3],
        material: { ...DEFAULT_MATERIAL, color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 1.4, roughness: 0.35 },
      },
      {
        id: makeUid('earth'),
        name: 'Terra Planet',
        kind: 'mesh',
        collection: 'Cosmos',
        visible: true,
        locked: false,
        primitive: 'sphere',
        position: [3.2, 2.2, 0],
        rotation: [0, 0, 0.25],
        scale: [0.48, 0.48, 0.48],
        material: { ...DEFAULT_MATERIAL, color: '#38bdf8', roughness: 0.3, clearcoat: 0.5 },
        keyframes: [
          { frame: 1, position: [3.2, 2.2, 0], rotation: [0, 0, 0.25], scale: [0.48, 0.48, 0.48] },
          { frame: 60, position: [-3.2, 2.2, 0], rotation: [0, Math.PI, 0.25], scale: [0.48, 0.48, 0.48] },
          { frame: 120, position: [3.2, 2.2, 0], rotation: [0, Math.PI * 2, 0.25], scale: [0.48, 0.48, 0.48] },
        ],
      },
      {
        id: makeUid('saturn'),
        name: 'Ringed Giant',
        kind: 'mesh',
        collection: 'Cosmos',
        visible: true,
        locked: false,
        primitive: 'sphere',
        position: [-4.5, 2.4, -2],
        rotation: [0, 0, 0.3],
        scale: [0.75, 0.75, 0.75],
        material: { ...DEFAULT_MATERIAL, color: '#e2c799', roughness: 0.5 },
      },
      {
        id: makeUid('ring'),
        name: 'Saturn Ring',
        kind: 'mesh',
        collection: 'Cosmos',
        visible: true,
        locked: false,
        primitive: 'torus',
        position: [-4.5, 2.4, -2],
        rotation: [Math.PI / 2 - 0.35, 0.15, 0],
        scale: [1.35, 1.35, 0.18],
        material: { ...DEFAULT_MATERIAL, color: '#f59e0b', roughness: 0.4, opacity: 0.85 },
      },
      {
        id: makeUid('sunlight'),
        name: 'Solar Light',
        kind: 'light',
        collection: 'Lighting',
        visible: true,
        locked: false,
        position: [0, 4.5, 2],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        light: { type: 'point', color: '#fde68a', intensity: 120, castShadow: true },
      }
    );
    return {
      title: 'Solar System Scene',
      nodes,
      world: { environmentPreset: 'night', backgroundColor: '#070b14' },
    };
  }

  if (lower.includes('snow') || lower.includes('character')) {
    nodes.push(
      {
        id: makeUid('base'),
        name: 'Lower Body',
        kind: 'mesh',
        collection: 'Character',
        visible: true,
        locked: false,
        primitive: 'sphere',
        position: [0, 1.0, 0],
        rotation: [0, 0, 0],
        scale: [0.95, 0.9, 0.95],
        material: { ...DEFAULT_MATERIAL, color: '#f8fafc', roughness: 0.75 },
      },
      {
        id: makeUid('torso'),
        name: 'Torso',
        kind: 'mesh',
        collection: 'Character',
        visible: true,
        locked: false,
        primitive: 'sphere',
        position: [0, 2.35, 0],
        rotation: [0, 0, 0],
        scale: [0.68, 0.68, 0.68],
        material: { ...DEFAULT_MATERIAL, color: '#f8fafc', roughness: 0.75 },
      },
      {
        id: makeUid('head'),
        name: 'Head',
        kind: 'mesh',
        collection: 'Character',
        visible: true,
        locked: false,
        primitive: 'sphere',
        position: [0, 3.35, 0],
        rotation: [0, 0, 0],
        scale: [0.46, 0.46, 0.46],
        material: { ...DEFAULT_MATERIAL, color: '#ffffff', roughness: 0.65 },
      },
      {
        id: makeUid('nose'),
        name: 'Carrot Nose',
        kind: 'mesh',
        collection: 'Character',
        visible: true,
        locked: false,
        primitive: 'cone',
        position: [0, 3.35, 0.56],
        rotation: [Math.PI / 2, 0, 0],
        scale: [0.12, 0.3, 0.12],
        material: { ...DEFAULT_MATERIAL, color: '#f97316', roughness: 0.5 },
      },
      {
        id: makeUid('hat'),
        name: 'Top Hat',
        kind: 'mesh',
        collection: 'Character',
        visible: true,
        locked: false,
        primitive: 'cylinder',
        position: [0, 4.0, 0],
        rotation: [0, 0, -0.08],
        scale: [0.36, 0.38, 0.36],
        material: { ...DEFAULT_MATERIAL, color: '#1e293b', roughness: 0.45 },
      },
      {
        id: makeUid('ground'),
        name: 'Snow Ground',
        kind: 'mesh',
        collection: 'Stage',
        visible: true,
        locked: false,
        primitive: 'plane',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [3, 1, 3],
        material: { ...DEFAULT_MATERIAL, color: '#dbeafe', roughness: 0.85 },
      },
      {
        id: makeUid('sun'),
        name: 'Winter Sun',
        kind: 'light',
        collection: 'Lighting',
        visible: true,
        locked: false,
        position: [4, 7, 5],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        light: { type: 'directional', color: '#fff7ed', intensity: 2.2, castShadow: true },
      }
    );
    return {
      title: 'Snowman Character',
      nodes,
      world: { environmentPreset: 'studio', backgroundColor: '#1e293b' },
    };
  }

  // Modern architectural podium & sculptural trophy default AI generation
  nodes.push(
    {
      id: makeUid('pedestal'),
      name: 'Marble Pedestal',
      kind: 'mesh',
      collection: 'Stage',
      visible: true,
      locked: false,
      primitive: 'cylinder',
      position: [0, 0.45, 0],
      rotation: [0, 0, 0],
      scale: [1.5, 0.45, 1.5],
      material: { ...DEFAULT_MATERIAL, color: '#e2e8f0', roughness: 0.25, proceduralPattern: 'marble', clearcoat: 0.5 },
    },
    {
      id: makeUid('sculpture'),
      name: 'AI Centerpiece',
      kind: 'mesh',
      collection: 'Main',
      visible: true,
      locked: false,
      primitive: lower.includes('car') || lower.includes('box') || lower.includes('building') ? 'cube' : 'torusknot',
      position: [0, 2.0, 0],
      rotation: [0, 0.4, 0],
      scale: [0.85, 0.85, 0.85],
      material: { ...DEFAULT_MATERIAL, color: '#f97316', metallic: 0.88, roughness: 0.16, clearcoat: 0.9 },
    },
    {
      id: makeUid('orbit-gem'),
      name: 'Chrome Accent',
      kind: 'mesh',
      collection: 'Main',
      visible: true,
      locked: false,
      primitive: 'icosphere',
      position: [1.9, 1.4, 0.8],
      rotation: [0.2, 0.5, 0],
      scale: [0.38, 0.38, 0.38],
      material: { ...DEFAULT_MATERIAL, color: '#38bdf8', metallic: 0.95, roughness: 0.08, flatShading: true },
    },
    {
      id: makeUid('floor'),
      name: 'Studio Floor',
      kind: 'mesh',
      collection: 'Stage',
      visible: true,
      locked: false,
      primitive: 'plane',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [4, 1, 4],
      material: { ...DEFAULT_MATERIAL, color: '#334155', roughness: 0.55 },
    },
    {
      id: makeUid('key'),
      name: 'Studio Key Light',
      kind: 'light',
      collection: 'Lighting',
      visible: true,
      locked: false,
      position: [5, 8, 5],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      light: { type: 'directional', color: '#fffbeb', intensity: 2.3, castShadow: true },
    }
  );
  return {
    title: prompt.slice(0, 32).trim() || 'AI Studio Scene',
    nodes,
    world: { environmentPreset: 'dark_blender', backgroundColor: '#1f232b' },
  };
}

export interface Master3dState {
  title: string;
  fileId: string | null;
  isCloudM3d: boolean;
  workspace: StudioWorkspace;
  mode: InteractionMode;
  shading: ViewportShading;
  gizmo: GizmoMode;

  sculptBrush: SculptBrushType;
  sculptRadius: number;
  sculptStrength: number;
  sculptMirrorX: boolean;

  nodes: SceneNode[];
  selectedId: string | null;
  activeCameraId: string | null;
  selectedClusterIndices: number[];
  selectedClusterPos: [number, number, number] | null;

  world: WorldSettings;
  timeline: TimelineState;
  stats: ViewportStats;

  undoStack: SceneSnapshot[];
  redoStack: SceneSnapshot[];

  cameraCommand: { type: ViewportCameraCommand; seq: number } | null;
  renderTriggerSeq: number;
  exportTrigger: { format: 'glb' | 'obj' | 'stl' | 'webm'; seq: number } | null;

  lastRenderDataUrl: string | null;
  showRenderModal: boolean;
  showAiModal: boolean;
  isAiBusy: boolean;
  isSaving: boolean;
  toastMessage: string | null;

  // Actions
  setTitle: (title: string) => void;
  setWorkspace: (ws: StudioWorkspace) => void;
  setMode: (mode: InteractionMode) => void;
  setShading: (shading: ViewportShading) => void;
  setGizmo: (gizmo: GizmoMode) => void;
  setSculptBrush: (brush: SculptBrushType) => void;
  setSculptRadius: (r: number) => void;
  setSculptStrength: (s: number) => void;
  setSculptMirrorX: (m: boolean) => void;
  setWorld: (patch: Partial<WorldSettings>) => void;
  setStats: (stats: ViewportStats) => void;
  setToast: (msg: string | null) => void;

  selectNode: (id: string | null) => void;
  setSelectedCluster: (indices: number[], pos: [number, number, number] | null) => void;

  pushUndo: () => void;
  undo: () => void;
  redo: () => void;

  loadBundle: (bundle: M3dProjectBundle, opts?: { fileId?: string | null; isCloudM3d?: boolean }) => void;
  loadPreset: (presetId: string) => void;
  addPrimitive: (primitive: PrimitiveType) => void;
  addLight: (lightType?: LightType) => void;
  addCamera: () => void;
  addEmpty: () => void;
  importNodes: (imported: SceneNode[], label?: string) => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;

  updateNode: (id: string, patch: Partial<SceneNode>, recordUndo?: boolean) => void;
  updateNodeTransform: (
    id: string,
    patch: { position?: [number, number, number]; rotation?: [number, number, number]; scale?: [number, number, number] },
    recordUndo?: boolean
  ) => void;
  updateNodeMaterial: (id: string, patch: Partial<MaterialSettings>, recordUndo?: boolean) => void;
  updateNodeLight: (id: string, patch: Partial<LightSettings>) => void;
  updateNodeCamera: (id: string, patch: Partial<CameraSettings>) => void;

  addModifier: (nodeId: string, type: ModifierType) => void;
  updateModifier: (nodeId: string, modId: string, patch: Partial<ModifierItem>) => void;
  removeModifier: (nodeId: string, modId: string) => void;
  applyModifier: (nodeId: string, modId: string) => void;

  commitCustomGeometry: (nodeId: string, positions: number[], indices?: number[]) => void;
  subdivideMesh: (nodeId: string, levels?: 1 | 2) => void;
  smoothMeshGeometry: (nodeId: string, strength?: number) => void;
  extrudeSelectedCluster: (nodeId: string, amount?: number) => void;
  resetNodeGeometry: (nodeId: string) => void;

  setCurrentFrame: (frame: number) => void;
  setTimelinePlaying: (playing: boolean) => void;
  setTimelineRange: (start: number, end: number, fps?: number) => void;
  insertKeyframeAtCurrentFrame: (nodeId?: string) => void;
  deleteKeyframeAtCurrentFrame: (nodeId?: string) => void;
  generateTurntableKeyframes: (nodeId: string) => void;

  triggerCameraCommand: (type: ViewportCameraCommand) => void;
  triggerRender: () => void;
  triggerExport: (format: 'glb' | 'obj' | 'stl' | 'webm') => void;
  setLastRender: (dataUrl: string, openModal?: boolean) => void;
  setShowRenderModal: (show: boolean) => void;
  setShowAiModal: (show: boolean) => void;

  buildBundle: () => M3dProjectBundle;
  saveM3dToCloud: () => Promise<string | null>;
  saveAssetToCloud: (blob: Blob, fileName: string, mimeType: string) => Promise<string | null>;
  generateAiScene: (prompt: string) => Promise<void>;

  exportSceneGroupToBlob: (
    root: import('three').Object3D,
    format: 'glb' | 'obj' | 'stl'
  ) => Promise<{ blob: Blob; ext: string; mime: string }>;
}

const initialPreset = M3D_STARTER_PRESETS[0].bundle;

export const useMaster3dStore = create<Master3dState>((set, get) => ({
  title: initialPreset.title,
  fileId: null,
  isCloudM3d: false,
  workspace: 'layout',
  mode: 'object',
  shading: 'material',
  gizmo: 'translate',

  sculptBrush: 'draw',
  sculptRadius: 0.45,
  sculptStrength: 0.35,
  sculptMirrorX: true,

  nodes: cloneNodes(initialPreset.nodes),
  selectedId: initialPreset.nodes[0]?.id || null,
  activeCameraId: initialPreset.activeCameraId || null,
  selectedClusterIndices: [],
  selectedClusterPos: null,

  world: { ...DEFAULT_WORLD, ...initialPreset.world },
  timeline: { ...DEFAULT_TIMELINE, ...initialPreset.timeline },
  stats: { objects: initialPreset.nodes.length, vertices: 0, triangles: 0, fps: 60 },

  undoStack: [],
  redoStack: [],

  cameraCommand: null,
  renderTriggerSeq: 0,
  exportTrigger: null,

  lastRenderDataUrl: null,
  showRenderModal: false,
  showAiModal: false,
  isAiBusy: false,
  isSaving: false,
  toastMessage: null,

  setTitle: (title) => set({ title }),

  setToast: (toastMessage) => {
    set({ toastMessage });
    if (toastMessage) {
      setTimeout(() => {
        if (get().toastMessage === toastMessage) set({ toastMessage: null });
      }, 2800);
    }
  },

  setWorkspace: (workspace) => {
    const state = get();
    const sel = state.nodes.find((n) => n.id === state.selectedId);
    let nextMode: InteractionMode = state.mode;
    let nextShading: ViewportShading = state.shading;
    if (workspace === 'modeling' && sel?.kind === 'mesh') nextMode = 'edit';
    else if (workspace === 'sculpting' && sel?.kind === 'mesh') nextMode = 'sculpt';
    else if (workspace === 'layout' || workspace === 'animation' || workspace === 'rendering') nextMode = 'object';

    if (workspace === 'shading' && state.shading === 'solid') nextShading = 'material';
    if (workspace === 'rendering') nextShading = 'rendered';
    if (workspace === 'sculpting' && state.shading === 'wireframe') nextShading = 'solid';

    set({
      workspace,
      mode: nextMode,
      shading: nextShading,
      selectedClusterIndices: nextMode === 'edit' ? state.selectedClusterIndices : [],
      selectedClusterPos: nextMode === 'edit' ? state.selectedClusterPos : null,
    });
  },

  setMode: (mode) => {
    const sel = get().nodes.find((n) => n.id === get().selectedId);
    if ((mode === 'edit' || mode === 'sculpt') && sel?.kind !== 'mesh') {
      get().setToast('Select a Mesh object first for Edit or Sculpt Mode');
      return;
    }
    set({
      mode,
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
  },

  setShading: (shading) => set({ shading }),
  setGizmo: (gizmo) => set({ gizmo }),
  setSculptBrush: (sculptBrush) => set({ sculptBrush }),
  setSculptRadius: (sculptRadius) => set({ sculptRadius: Math.max(0.08, Math.min(2.5, sculptRadius)) }),
  setSculptStrength: (sculptStrength) => set({ sculptStrength: Math.max(0.05, Math.min(1.5, sculptStrength)) }),
  setSculptMirrorX: (sculptMirrorX) => set({ sculptMirrorX }),
  setWorld: (patch) => set((s) => ({ world: { ...s.world, ...patch } })),
  setStats: (stats) => set({ stats }),

  selectNode: (id) => {
    const target = get().nodes.find((n) => n.id === id);
    const currentMode = get().mode;
    set({
      selectedId: id,
      mode: target?.kind === 'mesh' ? currentMode : 'object',
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
  },

  setSelectedCluster: (indices, pos) => set({ selectedClusterIndices: indices, selectedClusterPos: pos }),

  pushUndo: () => {
    set((s) => ({
      undoStack: [
        ...s.undoStack.slice(-(MAX_UNDO - 1)),
        {
          nodes: cloneNodes(s.nodes),
          selectedId: s.selectedId,
          activeCameraId: s.activeCameraId,
          world: { ...s.world },
        },
      ],
      redoStack: [],
    }));
  },

  undo: () => {
    const s = get();
    if (s.undoStack.length === 0) return;
    const prev = s.undoStack[s.undoStack.length - 1];
    const currentSnapshot: SceneSnapshot = {
      nodes: cloneNodes(s.nodes),
      selectedId: s.selectedId,
      activeCameraId: s.activeCameraId,
      world: { ...s.world },
    };
    set({
      nodes: cloneNodes(prev.nodes),
      selectedId: prev.selectedId,
      activeCameraId: prev.activeCameraId,
      world: { ...prev.world },
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...s.redoStack.slice(-(MAX_UNDO - 1)), currentSnapshot],
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
    get().setToast('Undo ↩');
  },

  redo: () => {
    const s = get();
    if (s.redoStack.length === 0) return;
    const next = s.redoStack[s.redoStack.length - 1];
    const currentSnapshot: SceneSnapshot = {
      nodes: cloneNodes(s.nodes),
      selectedId: s.selectedId,
      activeCameraId: s.activeCameraId,
      world: { ...s.world },
    };
    set({
      nodes: cloneNodes(next.nodes),
      selectedId: next.selectedId,
      activeCameraId: next.activeCameraId,
      world: { ...next.world },
      undoStack: [...s.undoStack.slice(-(MAX_UNDO - 1)), currentSnapshot],
      redoStack: s.redoStack.slice(0, -1),
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
    get().setToast('Redo ↪');
  },

  loadBundle: (bundle, opts) => {
    const firstMesh = bundle.nodes.find((n) => n.kind === 'mesh') || bundle.nodes[0];
    set({
      title: bundle.title || 'Untitled Scene',
      fileId: opts?.fileId ?? null,
      isCloudM3d: Boolean(opts?.isCloudM3d),
      nodes: cloneNodes(bundle.nodes),
      selectedId: firstMesh?.id || null,
      activeCameraId: bundle.activeCameraId || bundle.nodes.find((n) => n.kind === 'camera')?.id || null,
      world: { ...DEFAULT_WORLD, ...(bundle.world || {}) },
      timeline: { ...DEFAULT_TIMELINE, ...(bundle.timeline || {}), isPlaying: false },
      undoStack: [],
      redoStack: [],
      mode: 'object',
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
  },

  loadPreset: (presetId) => {
    const found = M3D_STARTER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    get().pushUndo();
    const b = found.bundle;
    const firstMesh = b.nodes.find((n) => n.kind === 'mesh') || b.nodes[0];
    set({
      title: b.title,
      nodes: cloneNodes(b.nodes),
      selectedId: firstMesh?.id || null,
      activeCameraId: b.activeCameraId || b.nodes.find((n) => n.kind === 'camera')?.id || null,
      world: { ...DEFAULT_WORLD, ...b.world },
      timeline: { ...DEFAULT_TIMELINE, ...b.timeline, isPlaying: false },
      mode: presetId === 'suzanne_sculpt' ? 'sculpt' : 'object',
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
    get().setToast(`Loaded "${found.name}"`);
  },

  addPrimitive: (primitive) => {
    get().pushUndo();
    const count = get().nodes.filter((n) => n.primitive === primitive).length;
    const label = PRIMITIVE_LABELS[primitive] || 'Mesh';
    const node: SceneNode = {
      id: makeUid('mesh'),
      name: count > 0 ? `${label}.${String(count).padStart(3, '0')}` : label,
      kind: 'mesh',
      collection: 'Scene Collection',
      visible: true,
      locked: false,
      primitive,
      position: [0, primitive === 'plane' ? 0 : 1, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      material: { ...DEFAULT_MATERIAL },
      modifiers: [],
    };
    set((s) => ({
      nodes: [...s.nodes, node],
      selectedId: node.id,
      selectedClusterIndices: [],
      selectedClusterPos: null,
    }));
    get().setToast(`Added ${node.name}`);
  },

  addLight: (lightType = 'point') => {
    get().pushUndo();
    const names: Record<LightType, string> = {
      point: 'Point Light',
      directional: 'Sun Light',
      spot: 'Spot Light',
      hemisphere: 'Sky Hemi',
    };
    const node: SceneNode = {
      id: makeUid('light'),
      name: names[lightType],
      kind: 'light',
      collection: 'Lighting',
      visible: true,
      locked: false,
      position: [2.5, 4.5, 2.5],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      light: {
        type: lightType,
        color: '#ffffff',
        intensity: lightType === 'directional' || lightType === 'hemisphere' ? 2.0 : 50,
        castShadow: true,
        angle: lightType === 'spot' ? 0.6 : undefined,
      },
    };
    set((s) => ({ nodes: [...s.nodes, node], selectedId: node.id, mode: 'object' }));
    get().setToast(`Added ${node.name}`);
  },

  addCamera: () => {
    get().pushUndo();
    const node: SceneNode = {
      id: makeUid('cam'),
      name: 'Camera',
      kind: 'camera',
      collection: 'Scene Collection',
      visible: true,
      locked: false,
      position: [5, 3.5, 6],
      rotation: [-0.35, 0.65, 0],
      scale: [1, 1, 1],
      camera: { fov: 45, near: 0.1, far: 500 },
    };
    set((s) => ({ nodes: [...s.nodes, node], selectedId: node.id, activeCameraId: node.id, mode: 'object' }));
    get().setToast('Added Camera');
  },

  addEmpty: () => {
    get().pushUndo();
    const node: SceneNode = {
      id: makeUid('empty'),
      name: 'Empty Axis',
      kind: 'empty',
      collection: 'Scene Collection',
      visible: true,
      locked: false,
      position: [0, 1, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    };
    set((s) => ({ nodes: [...s.nodes, node], selectedId: node.id, mode: 'object' }));
    get().setToast('Added Empty Axis');
  },

  importNodes: (imported, label) => {
    if (!imported || imported.length === 0) {
      get().setToast('No 3D meshes found in file');
      return;
    }
    get().pushUndo();
    const cloned = cloneNodes(imported);
    set((s) => ({
      nodes: [...s.nodes, ...cloned],
      selectedId: cloned[0].id,
      mode: 'object',
    }));
    get().setToast(`Imported ${cloned.length} mesh(es)${label ? ` from ${label}` : ''}`);
  },

  duplicateSelected: () => {
    const s = get();
    const target = s.nodes.find((n) => n.id === s.selectedId);
    if (!target) return;
    get().pushUndo();
    const [clone] = cloneNodes([target]);
    clone.id = makeUid(target.kind);
    clone.name = `${target.name}.copy`;
    clone.position = [target.position[0] + 0.8, target.position[1], target.position[2]];
    set((st) => ({
      nodes: [...st.nodes, clone],
      selectedId: clone.id,
      selectedClusterIndices: [],
      selectedClusterPos: null,
    }));
    get().setToast(`Duplicated ${target.name} (Shift+D)`);
  },

  deleteSelected: () => {
    const s = get();
    if (!s.selectedId) return;
    const target = s.nodes.find((n) => n.id === s.selectedId);
    if (!target) return;
    get().pushUndo();
    const nextNodes = s.nodes.filter((n) => n.id !== s.selectedId);
    const nextSel = nextNodes[0]?.id || null;
    set({
      nodes: nextNodes,
      selectedId: nextSel,
      activeCameraId: s.activeCameraId === s.selectedId ? nextNodes.find((n) => n.kind === 'camera')?.id || null : s.activeCameraId,
      mode: 'object',
      selectedClusterIndices: [],
      selectedClusterPos: null,
    });
    get().setToast(`Deleted ${target.name}`);
  },

  updateNode: (id, patch, recordUndo = false) => {
    if (recordUndo) get().pushUndo();
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  },

  updateNodeTransform: (id, patch, recordUndo = false) => {
    if (recordUndo) get().pushUndo();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id
          ? {
              ...n,
              position: patch.position ?? n.position,
              rotation: patch.rotation ?? n.rotation,
              scale: patch.scale ?? n.scale,
            }
          : n
      ),
    }));
  },

  updateNodeMaterial: (id, patch, recordUndo = false) => {
    if (recordUndo) get().pushUndo();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, material: { ...DEFAULT_MATERIAL, ...(n.material || {}), ...patch } } : n
      ),
    }));
  },

  updateNodeLight: (id, patch) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id && n.light ? { ...n, light: { ...n.light, ...patch } } : n
      ),
    }));
  },

  updateNodeCamera: (id, patch) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id && n.camera ? { ...n, camera: { ...n.camera, ...patch } } : n
      ),
    }));
  },

  addModifier: (nodeId, type) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || node.kind !== 'mesh') return;
    get().pushUndo();
    const newMod: ModifierItem = {
      id: makeUid('mod'),
      type,
      enabled: true,
      levels: type === 'subdivision' ? 1 : undefined,
      axisX: type === 'mirror' ? true : undefined,
      axisY: false,
      axisZ: false,
      count: type === 'array' ? 3 : undefined,
      offsetX: type === 'array' ? 2.4 : undefined,
      offsetY: 0,
      offsetZ: 0,
    };
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, modifiers: [...(n.modifiers || []), newMod] } : n
      ),
    }));
    get().setToast(`Added ${type} modifier`);
  },

  updateModifier: (nodeId, modId, patch) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              modifiers: (n.modifiers || []).map((m) => (m.id === modId ? { ...m, ...patch } : m)),
            }
          : n
      ),
    }));
  },

  removeModifier: (nodeId, modId) => {
    get().pushUndo();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId
          ? { ...n, modifiers: (n.modifiers || []).filter((m) => m.id !== modId) }
          : n
      ),
    }));
  },

  applyModifier: (nodeId, modId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    const mod = node?.modifiers?.find((m) => m.id === modId);
    if (!node || !mod) return;
    get().pushUndo();
    const base = resolveBaseGeometry(node);
    const baked = buildModifiedGeometry(base, [{ ...mod, enabled: true }]);
    base.dispose();
    const { positions, indices } = extractGeometryArrays(baked);
    baked.dispose();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              customPositions: positions,
              customIndices: indices,
              modifiers: (n.modifiers || []).filter((m) => m.id !== modId),
            }
          : n
      ),
      selectedClusterIndices: [],
      selectedClusterPos: null,
    }));
    get().setToast(`Applied ${mod.type} modifier permanently`);
  },

  commitCustomGeometry: (nodeId, positions, indices) => {
    get().pushUndo();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, customPositions: positions, customIndices: indices } : n
      ),
    }));
  },

  subdivideMesh: (nodeId, levels = 1) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || node.kind !== 'mesh') return;
    get().pushUndo();
    const base = resolveBaseGeometry(node);
    const sub = applySubdivisionStep(base, levels);
    base.dispose();
    const { positions, indices } = extractGeometryArrays(sub);
    sub.dispose();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, customPositions: positions, customIndices: indices } : n
      ),
      selectedClusterIndices: [],
      selectedClusterPos: null,
    }));
    get().setToast(`Subdivided ${node.name} (x${levels})`);
  },

  smoothMeshGeometry: (nodeId, strength = 0.4) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || node.kind !== 'mesh') return;
    get().pushUndo();
    const base = resolveBaseGeometry(node);
    relaxGeometryLaplacian(base, strength);
    const { positions, indices } = extractGeometryArrays(base);
    base.dispose();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, customPositions: positions, customIndices: indices } : n
      ),
    }));
    get().setToast(`Smoothed ${node.name}`);
  },

  extrudeSelectedCluster: (nodeId, amount = 0.3) => {
    const { nodes, selectedClusterIndices } = get();
    const node = nodes.find((n) => n.id === nodeId);
    if (!node || node.kind !== 'mesh' || selectedClusterIndices.length === 0) {
      get().setToast('Click a vertex dot first to Extrude/Push along normal');
      return;
    }
    get().pushUndo();
    const base = resolveBaseGeometry(node);
    extrudeClusterAlongNormal(base, selectedClusterIndices, amount);
    const { positions, indices } = extractGeometryArrays(base);
    const pos = base.getAttribute('position');
    const first = selectedClusterIndices[0];
    const nextPos: [number, number, number] | null =
      pos && first !== undefined ? [pos.getX(first), pos.getY(first), pos.getZ(first)] : null;
    base.dispose();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, customPositions: positions, customIndices: indices } : n
      ),
      selectedClusterPos: nextPos,
    }));
    get().setToast(`Pushed vertex cluster +${amount.toFixed(2)}m`);
  },

  resetNodeGeometry: (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || !node.primitive) return;
    get().pushUndo();
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, customPositions: undefined, customIndices: undefined } : n
      ),
      selectedClusterIndices: [],
      selectedClusterPos: null,
    }));
    get().setToast('Restored clean base primitive mesh');
  },

  setCurrentFrame: (frame) => {
    set((s) => {
      const clamped = Math.max(s.timeline.startFrame, Math.min(s.timeline.endFrame, Math.round(frame)));
      return { timeline: { ...s.timeline, currentFrame: clamped } };
    });
  },

  setTimelinePlaying: (isPlaying) => set((s) => ({ timeline: { ...s.timeline, isPlaying } })),

  setTimelineRange: (startFrame, endFrame, fps) =>
    set((s) => ({
      timeline: {
        ...s.timeline,
        startFrame: Math.max(1, startFrame),
        endFrame: Math.max(startFrame + 1, endFrame),
        fps: fps ?? s.timeline.fps,
      },
    })),

  insertKeyframeAtCurrentFrame: (nodeId) => {
    const s = get();
    const targetId = nodeId || s.selectedId;
    const target = s.nodes.find((n) => n.id === targetId);
    if (!target) return;
    get().pushUndo();
    const frame = s.timeline.currentFrame;
    const entry = {
      frame,
      position: [...target.position] as [number, number, number],
      rotation: [...target.rotation] as [number, number, number],
      scale: [...target.scale] as [number, number, number],
    };
    const nextKfs = [...(target.keyframes || []).filter((k) => k.frame !== frame), entry].sort(
      (a, b) => a.frame - b.frame
    );
    set((st) => ({
      nodes: st.nodes.map((n) => (n.id === target.id ? { ...n, keyframes: nextKfs } : n)),
    }));
    get().setToast(`Keyframe inserted at Frame ${frame} (I)`);
  },

  deleteKeyframeAtCurrentFrame: (nodeId) => {
    const s = get();
    const targetId = nodeId || s.selectedId;
    const target = s.nodes.find((n) => n.id === targetId);
    if (!target || !target.keyframes?.length) return;
    get().pushUndo();
    const frame = s.timeline.currentFrame;
    set((st) => ({
      nodes: st.nodes.map((n) =>
        n.id === target.id ? { ...n, keyframes: (n.keyframes || []).filter((k) => k.frame !== frame) } : n
      ),
    }));
    get().setToast(`Removed Keyframe at Frame ${frame}`);
  },

  generateTurntableKeyframes: (nodeId) => {
    const s = get();
    const target = s.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    get().pushUndo();
    const start = s.timeline.startFrame;
    const end = s.timeline.endFrame;
    const mid = Math.round((start + end) / 2);
    const [rx, ry, rz] = target.rotation;
    const kfs = [
      { frame: start, position: [...target.position] as [number, number, number], rotation: [rx, ry, rz] as [number, number, number], scale: [...target.scale] as [number, number, number] },
      { frame: mid, position: [...target.position] as [number, number, number], rotation: [rx, ry + Math.PI, rz] as [number, number, number], scale: [...target.scale] as [number, number, number] },
      { frame: end, position: [...target.position] as [number, number, number], rotation: [rx, ry + Math.PI * 2, rz] as [number, number, number], scale: [...target.scale] as [number, number, number] },
    ];
    set((st) => ({
      nodes: st.nodes.map((n) => (n.id === nodeId ? { ...n, keyframes: kfs } : n)),
      timeline: { ...st.timeline, isPlaying: true },
    }));
    get().setToast(`360° Turntable animation generated (${start}-${end}f)`);
  },

  triggerCameraCommand: (type) => set((s) => ({ cameraCommand: { type, seq: (s.cameraCommand?.seq || 0) + 1 } })),
  triggerRender: () => set((s) => ({ renderTriggerSeq: s.renderTriggerSeq + 1 })),
  triggerExport: (format) => set((s) => ({ exportTrigger: { format, seq: (s.exportTrigger?.seq || 0) + 1 } })),
  setLastRender: (lastRenderDataUrl, openModal = true) =>
    set({ lastRenderDataUrl, showRenderModal: openModal }),
  setShowRenderModal: (showRenderModal) => set({ showRenderModal }),
  setShowAiModal: (showAiModal) => set({ showAiModal }),

  buildBundle: () => {
    const s = get();
    return {
      format: 'master-3d-v1',
      title: s.title || 'Untitled Scene',
      updatedAt: new Date().toISOString(),
      world: s.world,
      timeline: s.timeline,
      nodes: s.nodes,
      activeCameraId: s.activeCameraId,
    };
  },

  saveM3dToCloud: async () => {
    const state = get();
    set({ isSaving: true });
    state.setToast('Saving .m3d project to Master Cloud Drive...');
    try {
      const bundle = state.buildBundle();
      const json = serializeM3dBundle(bundle);
      const safeName = (state.title || 'Master 3D Scene').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.m3d') ? safeName : `${safeName}.m3d`;

      let savedId = state.fileId;
      if (state.fileId && state.isCloudM3d) {
        const updated = await api.updateFileContent(state.fileId, json, 'application/x-master-3d');
        savedId = (updated as any)?.id || state.fileId;
      } else {
        const blob = new Blob([json], { type: 'application/x-master-3d' });
        const file = new File([blob], fileName, { type: 'application/x-master-3d' });
        const uploaded = await api.uploadFile(file, null);
        savedId = (uploaded as any)?.file?.id || (uploaded as any)?.id || null;
      }
      try {
        await useFileStore.getState().fetchItems();
      } catch {}
      set({ isSaving: false, fileId: savedId, isCloudM3d: Boolean(savedId) });
      get().setToast(`Saved "${fileName}" to Master Cloud ✨`);
      return savedId;
    } catch (err: any) {
      set({ isSaving: false });
      get().setToast(err?.message || 'Cloud save failed — export .m3d locally instead');
      return null;
    }
  },

  saveAssetToCloud: async (blob, fileName, mimeType) => {
    set({ isSaving: true });
    try {
      const file = new File([blob], fileName, { type: mimeType });
      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {}
      const id = (uploaded as any)?.file?.id || (uploaded as any)?.id || null;
      set({ isSaving: false });
      get().setToast(`Saved "${fileName}" to Master Cloud ✨`);
      return id;
    } catch (err: any) {
      set({ isSaving: false });
      get().setToast(err?.message || `Failed to save ${fileName}`);
      return null;
    }
  },

  generateAiScene: async (prompt) => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;
    set({ isAiBusy: true });
    try {
      const systemHint = [
        'Return ONLY valid JSON representing a 3D scene: {"title":"...","environmentPreset":"dark_blender|studio|sunset|night","nodes":[...]}',
        'Each node has {"name":"...","kind":"mesh|light","primitive":"cube|sphere|icosphere|cylinder|cone|torus|torusknot|plane|capsule|monkey","position":[x,y,z],"rotation":[rx,ry,rz],"scale":[sx,sy,sz],"color":"#hex","metallic":0-1,"roughness":0-1,"emissive":"#hex","emissiveIntensity":0-2}.',
        'Build recognizable multi-part 3D scenes with ground plane, key light, and 4-8 styled meshes.',
      ].join('\n');

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: systemHint },
            { role: 'user', content: `Create a 3D scene for: ${cleanPrompt}` },
          ],
        }),
      });

      let built: { title: string; nodes: SceneNode[]; world?: Partial<WorldSettings> } | null = null;
      if (res.ok) {
        const payload = await res.json();
        const text = String(payload?.reply || payload?.message || payload?.content || '');
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed?.nodes) && parsed.nodes.length > 0) {
            const validPrims = new Set<string>(Object.keys(PRIMITIVE_LABELS));
            const aiNodes: SceneNode[] = parsed.nodes.slice(0, 16).map((item: any, idx: number) => {
              const isLight = item.kind === 'light';
              const pos: [number, number, number] = Array.isArray(item.position) && item.position.length === 3
                ? [Number(item.position[0]) || 0, Number(item.position[1]) || 0, Number(item.position[2]) || 0]
                : [idx * 1.5, 1, 0];
              const rot: [number, number, number] = Array.isArray(item.rotation) && item.rotation.length === 3
                ? [Number(item.rotation[0]) || 0, Number(item.rotation[1]) || 0, Number(item.rotation[2]) || 0]
                : [0, 0, 0];
              const scl: [number, number, number] = Array.isArray(item.scale) && item.scale.length === 3
                ? [Number(item.scale[0]) || 1, Number(item.scale[1]) || 1, Number(item.scale[2]) || 1]
                : [1, 1, 1];
              if (isLight) {
                return {
                  id: makeUid('ailight'),
                  name: String(item.name || `AI Light ${idx + 1}`),
                  kind: 'light',
                  collection: 'Lighting',
                  visible: true,
                  locked: false,
                  position: pos,
                  rotation: rot,
                  scale: [1, 1, 1],
                  light: {
                    type: 'point',
                    color: typeof item.color === 'string' ? item.color : '#ffffff',
                    intensity: Number(item.intensity) || 60,
                    castShadow: true,
                  },
                };
              }
              const prim: PrimitiveType = validPrims.has(item.primitive) ? item.primitive : 'cube';
              return {
                id: makeUid('aimesh'),
                name: String(item.name || PRIMITIVE_LABELS[prim]),
                kind: 'mesh',
                collection: 'AI Generated',
                visible: true,
                locked: false,
                primitive: prim,
                position: pos,
                rotation: rot,
                scale: scl,
                material: {
                  ...DEFAULT_MATERIAL,
                  color: typeof item.color === 'string' ? item.color : '#cbd5e1',
                  metallic: Math.max(0, Math.min(1, Number(item.metallic) || 0.15)),
                  roughness: Math.max(0.02, Math.min(1, Number(item.roughness ?? 0.4))),
                  emissive: typeof item.emissive === 'string' ? item.emissive : '#000000',
                  emissiveIntensity: Number(item.emissiveIntensity) || 0,
                },
                modifiers: [],
              };
            });
            built = {
              title: String(parsed.title || cleanPrompt.slice(0, 32)),
              nodes: aiNodes,
              world: parsed.environmentPreset ? { environmentPreset: parsed.environmentPreset } : undefined,
            };
          }
        }
      }

      if (!built) built = buildProceduralAiScene(cleanPrompt);
      get().pushUndo();
      set((s) => ({
        title: built!.title,
        nodes: built!.nodes,
        selectedId: built!.nodes[0]?.id || null,
        world: { ...s.world, ...(built!.world || {}) },
        mode: 'object',
        isAiBusy: false,
        showAiModal: false,
      }));
      get().setToast(`AI built "${built.title}" ✨`);
    } catch {
      const built = buildProceduralAiScene(cleanPrompt);
      get().pushUndo();
      set((s) => ({
        title: built.title,
        nodes: built.nodes,
        selectedId: built.nodes[0]?.id || null,
        world: { ...s.world, ...(built.world || {}) },
        mode: 'object',
        isAiBusy: false,
        showAiModal: false,
      }));
      get().setToast(`Generated 3D scene "${built.title}" ✨`);
    }
  },

  exportSceneGroupToBlob: async (root, format) => {
    if (format === 'obj') {
      const text = exportObjectToObj(root);
      return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), ext: 'obj', mime: 'text/plain' };
    }
    if (format === 'stl') {
      const buf = exportObjectToStl(root);
      return { blob: new Blob([buf], { type: 'model/stl' }), ext: 'stl', mime: 'model/stl' };
    }
    const glb = await exportObjectToGlb(root);
    return { blob: new Blob([glb], { type: 'model/gltf-binary' }), ext: 'glb', mime: 'model/gltf-binary' };
  },
}));
