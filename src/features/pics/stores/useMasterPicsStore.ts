import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  DEFAULT_LIGHTROOM_SETTINGS,
  applyPixelLightroomGrade,
  compositeDocumentToCanvas,
  removeSolidOrEdgeBackground,
  serializePicsProjectJson,
} from '../picsEngine';
import { PICS_TEMPLATES } from '../picsTemplates';
import { fetchPicsModels } from '../services/picsAiService';
import {
  MasterPicsProjectTab,
  PicsAiHistoryItem,
  PicsAiModelInfo,
  PicsLayer,
  PicsLightroomSettings,
  PicsProjectData,
  PicsRightTab,
  PicsShapeKind,
  PicsToolType,
  PicsUiSkin,
  PicsWorkspaceMode,
} from '../types';

interface PicsSnapshot {
  width: number;
  height: number;
  backgroundColor: string;
  layers: PicsLayer[];
}

interface MasterPicsState {
  uiSkin: PicsUiSkin;
  workspaceMode: PicsWorkspaceMode;
  rightTab: PicsRightTab;
  activeTool: PicsToolType;
  activeShapeKind: PicsShapeKind;
  brushColor: string;
  secondaryColor: string;
  brushSize: number;
  brushOpacity: number;
  zoom: number;
  snapEnabled: boolean;
  beforeAfterSplit: number | null; // 0..1 when comparing RAW Original vs Lightroom Edit

  tabs: MasterPicsProjectTab[];
  activeTabId: string;
  selectedLayerId: string | null;

  undoStack: Record<string, PicsSnapshot[]>;
  redoStack: Record<string, PicsSnapshot[]>;

  aiModels: PicsAiModelInfo[];
  selectedAiModel: string;
  allowAiFailover: boolean;
  customGeminiKey: string;
  customPollinationsKey: string;

  isExportModalOpen: boolean;
  isDesignerWizardOpen: boolean;
  isTemplatesModalOpen: boolean;
  isShortcutsOpen: boolean;
  isCommandPaletteOpen: boolean;
  isSaving: boolean;

  setUiSkin: (skin: PicsUiSkin) => void;
  setWorkspaceMode: (mode: PicsWorkspaceMode) => void;
  setRightTab: (tab: PicsRightTab) => void;
  setActiveTool: (tool: PicsToolType) => void;
  setActiveShapeKind: (shape: PicsShapeKind) => void;
  setBrushColor: (color: string) => void;
  setSecondaryColor: (color: string) => void;
  setBrushSize: (size: number) => void;
  setBrushOpacity: (op: number) => void;
  setZoom: (z: number) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setBeforeAfterSplit: (val: number | null) => void;

  setIsExportModalOpen: (open: boolean) => void;
  setIsDesignerWizardOpen: (open: boolean) => void;
  setIsTemplatesModalOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;

  loadAiModels: () => Promise<void>;
  setSelectedAiModel: (id: string) => void;
  setAllowAiFailover: (val: boolean) => void;
  setCustomGeminiKey: (val: string) => void;
  setCustomPollinationsKey: (val: string) => void;

  openNewProject: (templateId?: string, titleOverride?: string) => string;
  openImportedProject: (data: PicsProjectData, fileId?: string | null, titleOverride?: string) => string;
  openImageAssetAsProject: (name: string, dataUrl: string, width: number, height: number, fileId?: string | null) => string;
  closeTab: (tabId: string) => void;
  setActiveTabId: (tabId: string) => void;
  renameProject: (title: string) => void;

  selectLayer: (layerId: string | null) => void;
  pushUndoSnapshot: (overridePrev?: PicsSnapshot) => void;
  undo: () => void;
  redo: () => void;

  addRasterLayer: (name?: string, dataUrl?: string, bounds?: { x: number; y: number; width: number; height: number }, meta?: { prompt?: string; model?: string; kind?: 'raster' | 'ai-generated' }) => string;
  addVectorLayer: (shapeKind: PicsShapeKind, bounds?: { x: number; y: number; width: number; height: number }, points?: Array<{ x: number; y: number }>) => string;
  addTextLayer: (text: string, opts?: Partial<PicsLayer>) => string;
  updateLayer: (layerId: string, patch: Partial<PicsLayer>, skipUndo?: boolean) => void;
  updateLayerLightroom: (layerId: string, patch: Partial<PicsLightroomSettings>, skipUndo?: boolean) => void;
  resetLayerLightroom: (layerId: string) => void;
  duplicateLayer: (layerId: string) => void;
  deleteLayer: (layerId: string) => void;
  moveLayerOrder: (layerId: string, dir: 'up' | 'down') => void;
  flipLayer: (layerId: string, axis: 'x' | 'y') => void;
  resizeCanvas: (width: number, height: number, backgroundColor?: string) => void;
  cropCanvas: (x: number, y: number, width: number, height: number) => void;
  applyMagicCutoutOnLayer: (layerId: string, tolerance?: number) => Promise<boolean>;
  flattenLayersToPng: (imageCache: Map<string, HTMLImageElement>) => string | null;
  recordAiHistory: (item: PicsAiHistoryItem) => void;

  saveProject: (format?: 'mpic' | 'png', imageCache?: Map<string, HTMLImageElement>) => Promise<void>;
}

const cloneLayers = (layers: PicsLayer[]): PicsLayer[] => JSON.parse(JSON.stringify(layers));

function createInitialTab(): MasterPicsProjectTab {
  const tpl = PICS_TEMPLATES[0];
  return {
    id: 'pic-tab-1',
    fileId: null,
    title: 'AI Studio Artwork',
    width: tpl.width,
    height: tpl.height,
    backgroundColor: tpl.backgroundColor,
    layers: cloneLayers(tpl.layers),
    aiHistory: [],
    isDirty: false,
    lastSavedAt: null,
  };
}

const INITIAL_TAB = createInitialTab();

export const useMasterPicsStore = create<MasterPicsState>((set, get) => ({
  uiSkin: 'photoshop-pro',
  workspaceMode: 'photoshop',
  rightTab: 'ai-studio',
  activeTool: 'select',
  activeShapeKind: 'rounded-rect',
  brushColor: '#06b6d4',
  secondaryColor: '#0f172a',
  brushSize: 18,
  brushOpacity: 1,
  zoom: 0.65,
  snapEnabled: true,
  beforeAfterSplit: null,

  tabs: [INITIAL_TAB],
  activeTabId: INITIAL_TAB.id,
  selectedLayerId: INITIAL_TAB.layers[0]?.id || null,

  undoStack: {},
  redoStack: {},

  aiModels: [],
  selectedAiModel: 'auto-imagen',
  allowAiFailover: true,
  customGeminiKey: typeof window !== 'undefined' ? localStorage.getItem('mpic_gemini_key') || '' : '',
  customPollinationsKey: typeof window !== 'undefined' ? localStorage.getItem('mpic_polli_key') || '' : '',

  isExportModalOpen: false,
  isDesignerWizardOpen: false,
  isTemplatesModalOpen: false,
  isShortcutsOpen: false,
  isCommandPaletteOpen: false,
  isSaving: false,

  setUiSkin: (uiSkin) => set({ uiSkin }),
  setWorkspaceMode: (mode) => {
    const tabByMode: Record<PicsWorkspaceMode, PicsRightTab> = {
      photoshop: 'layers',
      lightroom: 'lightroom',
      illustrator: 'vector',
      'photos-ai': 'ai-studio',
      designer: 'ai-studio',
    };
    const toolByMode: Record<PicsWorkspaceMode, PicsToolType> = {
      photoshop: 'select',
      lightroom: 'select',
      illustrator: 'shape',
      'photos-ai': 'select',
      designer: 'text',
    };
    set({
      workspaceMode: mode,
      rightTab: tabByMode[mode],
      activeTool: toolByMode[mode],
      beforeAfterSplit: mode === 'lightroom' ? 0.5 : null,
    });
  },
  setRightTab: (rightTab) => set({ rightTab }),
  setActiveTool: (activeTool) => set({ activeTool }),
  setActiveShapeKind: (activeShapeKind) => set({ activeShapeKind }),
  setBrushColor: (brushColor) => set({ brushColor }),
  setSecondaryColor: (secondaryColor) => set({ secondaryColor }),
  setBrushSize: (brushSize) => set({ brushSize: Math.max(1, Math.min(180, brushSize)) }),
  setBrushOpacity: (brushOpacity) => set({ brushOpacity: Math.max(0.05, Math.min(1, brushOpacity)) }),
  setZoom: (zoom) => set({ zoom: Math.max(0.15, Math.min(3.5, Number(zoom.toFixed(2)))) }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setBeforeAfterSplit: (beforeAfterSplit) => set({ beforeAfterSplit }),

  setIsExportModalOpen: (isExportModalOpen) => set({ isExportModalOpen }),
  setIsDesignerWizardOpen: (isDesignerWizardOpen) => set({ isDesignerWizardOpen }),
  setIsTemplatesModalOpen: (isTemplatesModalOpen) => set({ isTemplatesModalOpen }),
  setIsShortcutsOpen: (isShortcutsOpen) => set({ isShortcutsOpen }),
  setIsCommandPaletteOpen: (isCommandPaletteOpen) => set({ isCommandPaletteOpen }),

  loadAiModels: async () => {
    const models = await fetchPicsModels();
    set({ aiModels: models });
  },
  setSelectedAiModel: (selectedAiModel) => set({ selectedAiModel }),
  setAllowAiFailover: (allowAiFailover) => set({ allowAiFailover }),
  setCustomGeminiKey: (val) => {
    if (typeof window !== 'undefined') localStorage.setItem('mpic_gemini_key', val);
    set({ customGeminiKey: val });
  },
  setCustomPollinationsKey: (val) => {
    if (typeof window !== 'undefined') localStorage.setItem('mpic_polli_key', val);
    set({ customPollinationsKey: val });
  },

  openNewProject: (templateId = 'ai-canvas-1024', titleOverride) => {
    const tpl = PICS_TEMPLATES.find((t) => t.id === templateId) || PICS_TEMPLATES[0];
    const id = `pic-tab-${Date.now()}`;
    const layers = cloneLayers(tpl.layers).map((l, idx) => ({
      ...l,
      id: `${id}-l-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    const newTab: MasterPicsProjectTab = {
      id,
      fileId: null,
      title: titleOverride || tpl.title.replace(/\s*\(.*\)$/, ''),
      width: tpl.width,
      height: tpl.height,
      backgroundColor: tpl.backgroundColor,
      layers,
      aiHistory: [],
      isDirty: false,
      lastSavedAt: null,
    };
    const idealZoom = tpl.width > 1400 ? 0.5 : tpl.height > 1200 ? 0.45 : 0.65;
    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: id,
      selectedLayerId: layers[0]?.id || null,
      workspaceMode: tpl.defaultMode,
      zoom: idealZoom,
      beforeAfterSplit: tpl.defaultMode === 'lightroom' ? 0.5 : null,
    }));
    return id;
  },

  openImportedProject: (data, fileId = null, titleOverride) => {
    const id = `pic-tab-${Date.now()}`;
    const newTab: MasterPicsProjectTab = {
      id,
      fileId,
      title: titleOverride || data.title || 'Imported Design',
      width: data.width,
      height: data.height,
      backgroundColor: data.backgroundColor,
      layers: cloneLayers(data.layers),
      aiHistory: data.aiHistory || [],
      isDirty: false,
      lastSavedAt: fileId ? new Date().toISOString() : null,
    };
    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: id,
      selectedLayerId: newTab.layers[0]?.id || null,
    }));
    return id;
  },

  openImageAssetAsProject: (name, dataUrl, width, height, fileId = null) => {
    const w = Math.max(200, Math.min(2400, width || 1024));
    const h = Math.max(200, Math.min(2400, height || 1024));
    const layerId = `layer-photo-${Date.now()}`;
    const tabId = `pic-tab-${Date.now()}`;
    const cleanName = name.replace(/\.[^/.]+$/, '');
    const newTab: MasterPicsProjectTab = {
      id: tabId,
      fileId,
      title: cleanName,
      width: w,
      height: h,
      backgroundColor: '#090d16',
      layers: [
        {
          id: layerId,
          name: cleanName,
          kind: 'raster',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'source-over',
          x: 0,
          y: 0,
          width: w,
          height: h,
          rotation: 0,
          imageDataUrl: dataUrl,
          lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS },
        },
      ],
      aiHistory: [],
      isDirty: false,
      lastSavedAt: null,
    };
    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: tabId,
      selectedLayerId: layerId,
      rightTab: 'lightroom',
    }));
    return tabId;
  },

  closeTab: (tabId) => {
    const { tabs, activeTabId } = get();
    if (tabs.length <= 1) return;
    const filtered = tabs.filter((t) => t.id !== tabId);
    const nextActive = activeTabId === tabId ? filtered[0] : filtered.find((t) => t.id === activeTabId) || filtered[0];
    set({
      tabs: filtered,
      activeTabId: nextActive.id,
      selectedLayerId: nextActive.layers[0]?.id || null,
    });
  },

  setActiveTabId: (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    set({
      activeTabId: tabId,
      selectedLayerId: tab?.layers[0]?.id || null,
    });
  },

  renameProject: (title) => {
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, title: title || 'Untitled', isDirty: true } : t)),
    }));
  },

  selectLayer: (selectedLayerId) => set({ selectedLayerId }),

  pushUndoSnapshot: (overridePrev) => {
    const { tabs, activeTabId, undoStack } = get();
    const proj = tabs.find((t) => t.id === activeTabId);
    if (!proj) return;
    const snap: PicsSnapshot = overridePrev || {
      width: proj.width,
      height: proj.height,
      backgroundColor: proj.backgroundColor,
      layers: cloneLayers(proj.layers),
    };
    const prev = undoStack[activeTabId] || [];
    set((s) => ({
      undoStack: { ...s.undoStack, [activeTabId]: [...prev.slice(-34), snap] },
      redoStack: { ...s.redoStack, [activeTabId]: [] },
    }));
  },

  undo: () => {
    const { tabs, activeTabId, undoStack, redoStack } = get();
    const list = undoStack[activeTabId] || [];
    if (list.length === 0) return;
    const proj = tabs.find((t) => t.id === activeTabId);
    if (!proj) return;
    const prevSnap = list[list.length - 1];
    const currentSnap: PicsSnapshot = {
      width: proj.width,
      height: proj.height,
      backgroundColor: proj.backgroundColor,
      layers: cloneLayers(proj.layers),
    };
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              width: prevSnap.width,
              height: prevSnap.height,
              backgroundColor: prevSnap.backgroundColor,
              layers: cloneLayers(prevSnap.layers),
              isDirty: true,
            }
          : t
      ),
      undoStack: { ...s.undoStack, [activeTabId]: list.slice(0, -1) },
      redoStack: { ...s.redoStack, [activeTabId]: [...(redoStack[activeTabId] || []), currentSnap] },
    }));
  },

  redo: () => {
    const { tabs, activeTabId, undoStack, redoStack } = get();
    const list = redoStack[activeTabId] || [];
    if (list.length === 0) return;
    const proj = tabs.find((t) => t.id === activeTabId);
    if (!proj) return;
    const nextSnap = list[list.length - 1];
    const currentSnap: PicsSnapshot = {
      width: proj.width,
      height: proj.height,
      backgroundColor: proj.backgroundColor,
      layers: cloneLayers(proj.layers),
    };
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              width: nextSnap.width,
              height: nextSnap.height,
              backgroundColor: nextSnap.backgroundColor,
              layers: cloneLayers(nextSnap.layers),
              isDirty: true,
            }
          : t
      ),
      redoStack: { ...s.redoStack, [activeTabId]: list.slice(0, -1) },
      undoStack: { ...s.undoStack, [activeTabId]: [...(undoStack[activeTabId] || []), currentSnap] },
    }));
  },

  addRasterLayer: (name, dataUrl, bounds, meta) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return '';
    get().pushUndoSnapshot();
    const id = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const w = bounds?.width || proj.width;
    const h = bounds?.height || proj.height;
    const newLayer: PicsLayer = {
      id,
      name: name || (meta?.kind === 'ai-generated' ? 'AI Imagen Layer' : `Layer ${proj.layers.length + 1}`),
      kind: meta?.kind || 'raster',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: bounds?.x ?? Math.round((proj.width - w) / 2),
      y: bounds?.y ?? Math.round((proj.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      imageDataUrl: dataUrl,
      aiPrompt: meta?.prompt,
      aiModel: meta?.model,
      lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS },
    };
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, layers: [...t.layers, newLayer], isDirty: true } : t)),
      selectedLayerId: id,
    }));
    return id;
  },

  addVectorLayer: (shapeKind, bounds, points) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return '';
    get().pushUndoSnapshot();
    const id = `vec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const w = bounds?.width || 240;
    const h = bounds?.height || 240;
    const newLayer: PicsLayer = {
      id,
      name: `Vector ${shapeKind}`,
      kind: 'vector',
      shapeKind,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: bounds?.x ?? Math.round(proj.width / 2 - w / 2),
      y: bounds?.y ?? Math.round(proj.height / 2 - h / 2),
      width: w,
      height: h,
      rotation: 0,
      fill: get().brushColor,
      stroke: shapeKind === 'path' ? get().brushColor : '#ffffff',
      strokeWidth: shapeKind === 'path' ? Math.max(4, get().brushSize) : 3,
      cornerRadius: shapeKind === 'rounded-rect' ? 28 : 0,
      points,
      lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS },
    };
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, layers: [...t.layers, newLayer], isDirty: true } : t)),
      selectedLayerId: id,
    }));
    return id;
  },

  addTextLayer: (text, opts) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return '';
    get().pushUndoSnapshot();
    const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const w = opts?.width || Math.round(proj.width * 0.72);
    const h = opts?.height || 100;
    const newLayer: PicsLayer = {
      id,
      name: opts?.name || text.slice(0, 22) || 'Text Layer',
      kind: 'text',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: opts?.x ?? Math.round((proj.width - w) / 2),
      y: opts?.y ?? Math.round(proj.height / 2 - h / 2),
      width: w,
      height: h,
      rotation: opts?.rotation || 0,
      text,
      fontFamily: opts?.fontFamily || 'Inter, system-ui, sans-serif',
      fontSize: opts?.fontSize || 52,
      fontWeight: opts?.fontWeight || '900',
      textColor: opts?.textColor || '#ffffff',
      textAlign: opts?.textAlign || 'center',
      bgPillColor: opts?.bgPillColor || 'transparent',
      bgPillRadius: opts?.bgPillRadius ?? 18,
      shadowBlur: opts?.shadowBlur ?? 12,
      shadowColor: opts?.shadowColor || 'rgba(0,0,0,0.65)',
      lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS },
    };
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, layers: [...t.layers, newLayer], isDirty: true } : t)),
      selectedLayerId: id,
    }));
    return id;
  },

  updateLayer: (layerId, patch, skipUndo = false) => {
    if (!skipUndo) get().pushUndoSnapshot();
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId
          ? {
              ...t,
              isDirty: true,
              layers: t.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
            }
          : t
      ),
    }));
  },

  updateLayerLightroom: (layerId, patch, skipUndo = false) => {
    if (!skipUndo) get().pushUndoSnapshot();
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId
          ? {
              ...t,
              isDirty: true,
              layers: t.layers.map((l) =>
                l.id === layerId ? { ...l, lightroom: { ...l.lightroom, ...patch } } : l
              ),
            }
          : t
      ),
    }));
  },

  resetLayerLightroom: (layerId) => {
    get().pushUndoSnapshot();
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId
          ? {
              ...t,
              isDirty: true,
              layers: t.layers.map((l) =>
                l.id === layerId ? { ...l, lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS } } : l
              ),
            }
          : t
      ),
    }));
  },

  duplicateLayer: (layerId) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    const src = proj?.layers.find((l) => l.id === layerId);
    if (!proj || !src) return;
    get().pushUndoSnapshot();
    const copy: PicsLayer = {
      ...JSON.parse(JSON.stringify(src)),
      id: `layer-${Date.now()}-copy`,
      name: `${src.name} Copy`,
      x: src.x + 24,
      y: src.y + 24,
    };
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, layers: [...t.layers, copy], isDirty: true } : t)),
      selectedLayerId: copy.id,
    }));
  },

  deleteLayer: (layerId) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return;
    get().pushUndoSnapshot();
    const nextLayers = proj.layers.filter((l) => l.id !== layerId);
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, layers: nextLayers, isDirty: true } : t)),
      selectedLayerId: nextLayers[nextLayers.length - 1]?.id || null,
    }));
  },

  moveLayerOrder: (layerId, dir) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return;
    const idx = proj.layers.findIndex((l) => l.id === layerId);
    if (idx < 0) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= proj.layers.length) return;
    get().pushUndoSnapshot();
    const next = [...proj.layers];
    [next[idx], next[target]] = [next[target], next[idx]];
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, layers: next, isDirty: true } : t)),
    }));
  },

  flipLayer: (layerId, axis) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    const src = proj?.layers.find((l) => l.id === layerId);
    if (!src) return;
    get().updateLayer(layerId, axis === 'x' ? { flipX: !src.flipX } : { flipY: !src.flipY });
  },

  resizeCanvas: (width, height, backgroundColor) => {
    get().pushUndoSnapshot();
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId
          ? {
              ...t,
              width: Math.max(200, width),
              height: Math.max(200, height),
              backgroundColor: backgroundColor ?? t.backgroundColor,
              isDirty: true,
            }
          : t
      ),
    }));
  },

  cropCanvas: (x, y, width, height) => {
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    get().pushUndoSnapshot();
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId
          ? {
              ...t,
              width: w,
              height: h,
              isDirty: true,
              layers: t.layers.map((l) => ({ ...l, x: l.x - Math.round(x), y: l.y - Math.round(y) })),
            }
          : t
      ),
    }));
  },

  applyMagicCutoutOnLayer: async (layerId, tolerance = 42) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    const layer = proj?.layers.find((l) => l.id === layerId);
    if (!layer || !layer.imageDataUrl) return false;

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const w = Math.min(1280, img.naturalWidth || layer.width);
        const h = Math.min(1280, img.naturalHeight || layer.height);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(false);
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const cleaned = removeSolidOrEdgeBackground(imgData.data, w, h, tolerance);
        const baked = applyPixelLightroomGrade(cleaned, w, h, DEFAULT_LIGHTROOM_SETTINGS);
        imgData.data.set(baked);
        ctx.putImageData(imgData, 0, 0);
        const nextUrl = c.toDataURL('image/png');
        get().updateLayer(layerId, { imageDataUrl: nextUrl, name: `${layer.name} (Cutout)` });
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = layer.imageDataUrl!;
    });
  },

  flattenLayersToPng: (imageCache) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return null;
    const c = document.createElement('canvas');
    c.width = proj.width;
    c.height = proj.height;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    compositeDocumentToCanvas(ctx, proj.width, proj.height, proj, imageCache, { drawCheckerboard: false });
    return c.toDataURL('image/png');
  },

  recordAiHistory: (item) => {
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === s.activeTabId ? { ...t, aiHistory: [item, ...t.aiHistory].slice(0, 30) } : t
      ),
    }));
  },

  saveProject: async (format = 'mpic', imageCache = new Map()) => {
    const proj = get().tabs.find((t) => t.id === get().activeTabId);
    if (!proj) return;
    set({ isSaving: true });
    try {
      const cleanName = proj.title.replace(/\.[^/.]+$/, '');
      if (format === 'png') {
        const pngData = get().flattenLayersToPng(imageCache);
        if (!pngData) throw new Error('Canvas render failed');
        const res = await fetch(pngData);
        const blob = await res.blob();
        const file = new File([blob], `${cleanName}.png`, { type: 'image/png' });
        await api.uploadFile(file, null);
      } else {
        const payload = serializePicsProjectJson({
          version: 1,
          title: cleanName,
          width: proj.width,
          height: proj.height,
          backgroundColor: proj.backgroundColor,
          layers: proj.layers,
          aiHistory: proj.aiHistory,
        });
        const blob = new Blob([payload], { type: 'application/x-master-pics' });
        const file = new File([blob], `${cleanName}.mpic`, { type: 'application/x-master-pics' });
        const uploaded = await api.uploadFile(file, null);
        set((s) => ({
          tabs: s.tabs.map((t) =>
            t.id === proj.id
              ? { ...t, fileId: uploaded?.id || t.fileId, isDirty: false, lastSavedAt: new Date().toISOString() }
              : t
          ),
        }));
      }
      await useFileStore.getState().fetchItems();
    } finally {
      set({ isSaving: false });
    }
  },
}));
