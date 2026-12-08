import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  InkPoint,
  MasterWhiteboardDoc,
  PollElement,
  StickyElement,
  WhiteboardCollaboratorCursor,
  WhiteboardElement,
  WhiteboardShapeKind,
  WhiteboardSurfaceStyle,
  WhiteboardTool,
} from '../types';
import {
  buildElementsFromAiPlan,
  clusterStickyNotesByColor,
  serializeMboardJson,
} from '../whiteboardEngine';
import { WHITEBOARD_TEMPLATES } from '../whiteboardTemplates';

export interface LaserTrail {
  id: string;
  points: InkPoint[];
  color: string;
  createdAt: number;
}

const MAX_HISTORY = 50;
const CLIENT_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899'];
const MY_CLIENT_ID = `wb-user-${Math.random().toString(36).slice(2, 8)}`;
const MY_CLIENT_COLOR = CLIENT_COLORS[Math.floor(Math.random() * CLIENT_COLORS.length)];
const MY_CLIENT_NAME = `Creator ${MY_CLIENT_ID.slice(-3).toUpperCase()}`;

let syncChannel: BroadcastChannel | null = null;
let syncedBoardId: string | null = null;

function createInitialDoc(templateId = 'product-brainstorm'): MasterWhiteboardDoc {
  const tpl = WHITEBOARD_TEMPLATES.find((t) => t.id === templateId) || WHITEBOARD_TEMPLATES[1] || WHITEBOARD_TEMPLATES[0];
  return {
    version: 1,
    id: `board-${Date.now().toString(36)}`,
    fileId: null,
    title: tpl.id === 'blank-infinite' ? 'Untitled Whiteboard' : tpl.title,
    surface: tpl.surface,
    panX: 80,
    panY: 40,
    zoom: 1,
    elements: tpl.buildElements(),
    updatedAt: new Date().toISOString(),
  };
}

interface MasterWhiteboardState {
  doc: MasterWhiteboardDoc;
  history: WhiteboardElement[][];
  historyIndex: number;

  activeTool: WhiteboardTool;
  activeShape: WhiteboardShapeKind;
  activeStampEmoji: string;
  penColor: string;
  penWidth: number;
  stickyColor: string;
  inkToShapeEnabled: boolean;
  selectedIds: string[];

  laserTrails: LaserTrail[];
  collaborators: Record<string, WhiteboardCollaboratorCursor>;

  // Classroom & Facilitation widgets
  showRuler: boolean;
  rulerX: number;
  rulerY: number;
  rulerAngle: number;
  spotlightEnabled: boolean;
  spotlightY: number;
  timerSecondsLeft: number;
  timerRunning: boolean;
  presentingFrameIdx: number | null;

  // Modals & Cloud status
  isAiModalOpen: boolean;
  isTemplatesModalOpen: boolean;
  isExportModalOpen: boolean;
  isGeneratingAi: boolean;
  isSaving: boolean;
  saveMessage: string | null;

  // Setters
  setTool: (tool: WhiteboardTool) => void;
  setActiveShape: (shape: WhiteboardShapeKind) => void;
  setActiveStampEmoji: (emoji: string) => void;
  setPenColor: (color: string) => void;
  setPenWidth: (width: number) => void;
  setStickyColor: (color: string) => void;
  setInkToShapeEnabled: (enabled: boolean) => void;
  setSelectedIds: (ids: string[]) => void;
  setTitle: (title: string) => void;
  setSurface: (surface: WhiteboardSurfaceStyle) => void;

  // Viewport
  setPanZoom: (panX: number, panY: number, zoom: number) => void;
  zoomAtPoint: (nextZoom: number, screenX: number, screenY: number) => void;
  resetView: () => void;
  fitToContent: (viewportW: number, viewportH: number) => void;

  // Element Mutations + History
  commitElements: (elements: WhiteboardElement[]) => void;
  addElement: (el: WhiteboardElement, selectNew?: boolean) => void;
  updateElement: (id: string, patch: Partial<WhiteboardElement>, recordHistory?: boolean) => void;
  updateElementsBatch: (updater: (els: WhiteboardElement[]) => WhiteboardElement[], recordHistory?: boolean) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;
  voteSticky: (id: string) => void;
  reactSticky: (id: string, emoji: string) => void;
  votePoll: (pollId: string, optionId: string) => void;
  clusterStickies: () => void;
  clearBoard: () => void;
  undo: () => void;
  redo: () => void;

  // Ephemeral Laser
  pushLaserTrail: (points: InkPoint[]) => void;
  pruneLaserTrails: () => void;

  // Classroom & Presentation
  toggleRuler: () => void;
  updateRuler: (x: number, y: number, angle: number) => void;
  toggleSpotlight: () => void;
  setSpotlightY: (y: number) => void;
  startTimer: (seconds: number) => void;
  toggleTimer: () => void;
  resetTimer: (seconds?: number) => void;
  tickTimer: () => void;
  startPresentation: (viewportW: number, viewportH: number) => void;
  nextPresentationFrame: (viewportW: number, viewportH: number) => void;
  prevPresentationFrame: (viewportW: number, viewportH: number) => void;
  stopPresentation: () => void;

  // Modals
  setAiModalOpen: (open: boolean) => void;
  setTemplatesModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setSaveMessage: (msg: string | null) => void;

  // Templates / Load / Save / AI / Collab Sync
  applyTemplate: (templateId: string) => void;
  loadBoardDoc: (doc: MasterWhiteboardDoc) => void;
  saveToCloudDrive: () => Promise<string | null>;
  generateWithAi: (
    prompt: string,
    layout: 'mindmap' | 'kanban' | 'swot' | 'brainstorm',
    viewportW?: number,
    viewportH?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  initCollabSync: () => void;
  broadcastCursor: (x: number, y: number) => void;
}

function broadcastBoardElements(boardId: string, elements: WhiteboardElement[], surface: WhiteboardSurfaceStyle, title: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  if (!syncChannel || syncedBoardId !== boardId) {
    if (syncChannel) syncChannel.close();
    syncChannel = new BroadcastChannel(`master_whiteboard_${boardId}`);
    syncedBoardId = boardId;
  }
  syncChannel.postMessage({
    type: 'SYNC_BOARD',
    sender: MY_CLIENT_ID,
    elements,
    surface,
    title,
  });
}

function focusFrameCamera(
  doc: MasterWhiteboardDoc,
  frameIdx: number,
  viewportW: number,
  viewportH: number
): { panX: number; panY: number; zoom: number } | null {
  const frames = doc.elements
    .filter((e) => e.kind === 'frame')
    .sort((a: any, b: any) => (a.orderIndex || 0) - (b.orderIndex || 0));
  const target = frames[frameIdx];
  if (!target) return null;
  const pad = 80;
  const scaleX = (viewportW - pad * 2) / Math.max(100, target.width);
  const scaleY = (viewportH - pad * 2) / Math.max(100, target.height);
  const nextZoom = Math.max(0.25, Math.min(2.2, Math.min(scaleX, scaleY)));
  const panX = viewportW / 2 - (target.x + target.width / 2) * nextZoom;
  const panY = viewportH / 2 - (target.y + target.height / 2) * nextZoom;
  return { panX, panY, zoom: nextZoom };
}

const initialDoc = createInitialDoc('product-brainstorm');

export const useMasterWhiteboardStore = create<MasterWhiteboardState>((set, get) => ({
  doc: initialDoc,
  history: [initialDoc.elements],
  historyIndex: 0,

  activeTool: 'select',
  activeShape: 'rounded',
  activeStampEmoji: '👍',
  penColor: '#0f172a',
  penWidth: 4,
  stickyColor: '#fef08a',
  inkToShapeEnabled: true,
  selectedIds: [],

  laserTrails: [],
  collaborators: {},

  showRuler: false,
  rulerX: 240,
  rulerY: 220,
  rulerAngle: 0,
  spotlightEnabled: false,
  spotlightY: 320,
  timerSecondsLeft: 300,
  timerRunning: false,
  presentingFrameIdx: null,

  isAiModalOpen: false,
  isTemplatesModalOpen: false,
  isExportModalOpen: false,
  isGeneratingAi: false,
  isSaving: false,
  saveMessage: null,

  setTool: (activeTool) => set({ activeTool }),
  setActiveShape: (activeShape) => set({ activeShape, activeTool: 'shape' }),
  setActiveStampEmoji: (activeStampEmoji) => set({ activeStampEmoji, activeTool: 'stamp' }),
  setPenColor: (penColor) => set({ penColor }),
  setPenWidth: (penWidth) => set({ penWidth }),
  setStickyColor: (stickyColor) => set({ stickyColor }),
  setInkToShapeEnabled: (inkToShapeEnabled) => set({ inkToShapeEnabled }),
  setSelectedIds: (selectedIds) => set({ selectedIds }),
  setTitle: (title) =>
    set((state) => ({
      doc: { ...state.doc, title, updatedAt: new Date().toISOString() },
    })),

  setSurface: (surface) =>
    set((state) => {
      const darkSurface = surface === 'chalkboard-green' || surface === 'blackboard-dark';
      let nextPen = state.penColor;
      if (darkSurface && (state.penColor === '#0f172a' || state.penColor === '#000000')) {
        nextPen = '#ffffff';
      } else if (!darkSurface && state.penColor === '#ffffff') {
        nextPen = '#0f172a';
      }
      const nextDoc = { ...state.doc, surface, updatedAt: new Date().toISOString() };
      broadcastBoardElements(nextDoc.id, nextDoc.elements, surface, nextDoc.title);
      return { doc: nextDoc, penColor: nextPen };
    }),

  setPanZoom: (panX, panY, zoom) =>
    set((state) => ({
      doc: {
        ...state.doc,
        panX,
        panY,
        zoom: Math.max(0.15, Math.min(4, zoom)),
      },
    })),

  zoomAtPoint: (nextZoom, screenX, screenY) =>
    set((state) => {
      const clamped = Math.max(0.15, Math.min(4, nextZoom));
      const { panX, panY, zoom } = state.doc;
      const worldX = (screenX - panX) / zoom;
      const worldY = (screenY - panY) / zoom;
      return {
        doc: {
          ...state.doc,
          zoom: clamped,
          panX: screenX - worldX * clamped,
          panY: screenY - worldY * clamped,
        },
      };
    }),

  resetView: () =>
    set((state) => ({
      doc: { ...state.doc, panX: 80, panY: 40, zoom: 1 },
    })),

  fitToContent: (viewportW, viewportH) =>
    set((state) => {
      const els = state.doc.elements;
      if (els.length === 0) {
        return { doc: { ...state.doc, panX: 80, panY: 40, zoom: 1 } };
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      els.forEach((e) => {
        if (e.x < minX) minX = e.x;
        if (e.y < minY) minY = e.y;
        if (e.x + e.width > maxX) maxX = e.x + e.width;
        if (e.y + e.height > maxY) maxY = e.y + e.height;
      });
      const contentW = Math.max(200, maxX - minX);
      const contentH = Math.max(200, maxY - minY);
      const pad = 90;
      const nextZoom = Math.max(0.25, Math.min(1.5, Math.min((viewportW - pad * 2) / contentW, (viewportH - pad * 2) / contentH)));
      const panX = viewportW / 2 - ((minX + maxX) / 2) * nextZoom;
      const panY = viewportH / 2 - ((minY + maxY) / 2) * nextZoom;
      return {
        doc: { ...state.doc, panX, panY, zoom: nextZoom },
      };
    }),

  commitElements: (elements) =>
    set((state) => {
      const sliced = state.history.slice(0, state.historyIndex + 1);
      const nextHist = [...sliced, elements].slice(-MAX_HISTORY);
      const nextDoc = {
        ...state.doc,
        elements,
        updatedAt: new Date().toISOString(),
      };
      broadcastBoardElements(nextDoc.id, elements, nextDoc.surface, nextDoc.title);
      return {
        doc: nextDoc,
        history: nextHist,
        historyIndex: nextHist.length - 1,
      };
    }),

  addElement: (el, selectNew = false) => {
    const state = get();
    const nextEls = [...state.doc.elements, el];
    state.commitElements(nextEls);
    if (selectNew) {
      set({ selectedIds: [el.id] });
    }
  },

  updateElement: (id, patch, recordHistory = true) => {
    const state = get();
    const nextEls = state.doc.elements.map((el) =>
      el.id === id ? ({ ...el, ...patch } as WhiteboardElement) : el
    );
    if (recordHistory) {
      state.commitElements(nextEls);
    } else {
      const nextDoc = { ...state.doc, elements: nextEls, updatedAt: new Date().toISOString() };
      broadcastBoardElements(nextDoc.id, nextEls, nextDoc.surface, nextDoc.title);
      set({ doc: nextDoc });
    }
  },

  updateElementsBatch: (updater, recordHistory = true) => {
    const state = get();
    const nextEls = updater(state.doc.elements);
    if (recordHistory) {
      state.commitElements(nextEls);
    } else {
      const nextDoc = { ...state.doc, elements: nextEls, updatedAt: new Date().toISOString() };
      broadcastBoardElements(nextDoc.id, nextEls, nextDoc.surface, nextDoc.title);
      set({ doc: nextDoc });
    }
  },

  deleteSelected: () => {
    const state = get();
    if (state.selectedIds.length === 0) return;
    const delSet = new Set(state.selectedIds);
    const nextEls = state.doc.elements.filter(
      (e) => !delSet.has(e.id) && !(e.kind === 'connector' && (delSet.has(e.fromId || '') || delSet.has(e.toId || '')))
    );
    state.commitElements(nextEls);
    set({ selectedIds: [] });
  },

  duplicateSelected: () => {
    const state = get();
    if (state.selectedIds.length === 0) return;
    const selSet = new Set(state.selectedIds);
    const maxZ = state.doc.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
    let offsetZ = maxZ + 1;
    const copies: WhiteboardElement[] = [];
    const newIds: string[] = [];

    state.doc.elements.forEach((e) => {
      if (!selSet.has(e.id)) return;
      const copyId = `${e.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      newIds.push(copyId);
      if (e.kind === 'connector') {
        copies.push({
          ...e,
          id: copyId,
          fromId: null,
          toId: null,
          x: e.x + 28,
          y: e.y + 28,
          x2: e.x2 + 28,
          y2: e.y2 + 28,
          zIndex: offsetZ++,
        });
      } else {
        copies.push({
          ...e,
          id: copyId,
          x: e.x + 28,
          y: e.y + 28,
          zIndex: offsetZ++,
        } as WhiteboardElement);
      }
    });

    if (copies.length > 0) {
      state.commitElements([...state.doc.elements, ...copies]);
      set({ selectedIds: newIds });
    }
  },

  bringToFront: (id) => {
    const state = get();
    const maxZ = state.doc.elements.reduce((m, e) => Math.max(m, e.zIndex), 1);
    state.updateElement(id, { zIndex: maxZ + 1 });
  },

  sendToBack: (id) => {
    const state = get();
    const minZ = state.doc.elements.reduce((m, e) => Math.min(m, e.zIndex), 1);
    state.updateElement(id, { zIndex: Math.max(0, minZ - 1) });
  },

  voteSticky: (id) => {
    const state = get();
    const nextEls = state.doc.elements.map((e) =>
      e.id === id && e.kind === 'sticky'
        ? { ...e, votes: (e.votes || 0) + 1 }
        : e
    );
    state.commitElements(nextEls);
  },

  reactSticky: (id, emoji) => {
    const state = get();
    const nextEls = state.doc.elements.map((e) => {
      if (e.id === id && e.kind === 'sticky') {
        const nextReactions = { ...(e.reactions || {}) };
        nextReactions[emoji] = (nextReactions[emoji] || 0) + 1;
        return { ...e, reactions: nextReactions };
      }
      return e;
    });
    state.commitElements(nextEls);
  },

  votePoll: (pollId, optionId) => {
    const state = get();
    const nextEls = state.doc.elements.map((e) => {
      if (e.id === pollId && e.kind === 'poll') {
        const poll = e as PollElement;
        return {
          ...poll,
          options: poll.options.map((opt) =>
            opt.id === optionId ? { ...opt, votes: opt.votes + 1 } : opt
          ),
        };
      }
      return e;
    });
    state.commitElements(nextEls);
  },

  clusterStickies: () => {
    const state = get();
    const clustered = clusterStickyNotesByColor(state.doc.elements, 80, 100);
    state.commitElements(clustered);
    set({ saveMessage: 'Grouped sticky notes neatly by color ✨' });
    setTimeout(() => set({ saveMessage: null }), 2600);
  },

  clearBoard: () => {
    const state = get();
    state.commitElements([]);
    set({ selectedIds: [] });
  },

  undo: () =>
    set((state) => {
      if (state.historyIndex <= 0) return state;
      const nextIdx = state.historyIndex - 1;
      const elements = state.history[nextIdx];
      const nextDoc = { ...state.doc, elements, updatedAt: new Date().toISOString() };
      broadcastBoardElements(nextDoc.id, elements, nextDoc.surface, nextDoc.title);
      return { doc: nextDoc, historyIndex: nextIdx, selectedIds: [] };
    }),

  redo: () =>
    set((state) => {
      if (state.historyIndex >= state.history.length - 1) return state;
      const nextIdx = state.historyIndex + 1;
      const elements = state.history[nextIdx];
      const nextDoc = { ...state.doc, elements, updatedAt: new Date().toISOString() };
      broadcastBoardElements(nextDoc.id, elements, nextDoc.surface, nextDoc.title);
      return { doc: nextDoc, historyIndex: nextIdx, selectedIds: [] };
    }),

  pushLaserTrail: (points) =>
    set((state) => ({
      laserTrails: [
        ...state.laserTrails,
        {
          id: `laser-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          points,
          color: '#ef4444',
          createdAt: Date.now(),
        },
      ],
    })),

  pruneLaserTrails: () =>
    set((state) => {
      const now = Date.now();
      const kept = state.laserTrails.filter((t) => now - t.createdAt < 1800);
      return kept.length === state.laserTrails.length ? state : { laserTrails: kept };
    }),

  toggleRuler: () => set((s) => ({ showRuler: !s.showRuler })),
  updateRuler: (rulerX, rulerY, rulerAngle) => set({ rulerX, rulerY, rulerAngle }),
  toggleSpotlight: () => set((s) => ({ spotlightEnabled: !s.spotlightEnabled })),
  setSpotlightY: (spotlightY) => set({ spotlightY }),

  startTimer: (seconds) => set({ timerSecondsLeft: seconds, timerRunning: true }),
  toggleTimer: () => set((s) => ({ timerRunning: s.timerSecondsLeft > 0 ? !s.timerRunning : false })),
  resetTimer: (seconds = 300) => set({ timerSecondsLeft: seconds, timerRunning: false }),
  tickTimer: () =>
    set((s) => {
      if (!s.timerRunning) return s;
      if (s.timerSecondsLeft <= 1) {
        return { timerSecondsLeft: 0, timerRunning: false, saveMessage: '⏰ Workshop Timer finished!' };
      }
      return { timerSecondsLeft: s.timerSecondsLeft - 1 };
    }),

  startPresentation: (viewportW, viewportH) =>
    set((state) => {
      const frames = state.doc.elements.filter((e) => e.kind === 'frame');
      if (frames.length === 0) {
        return { saveMessage: 'Add at least 1 Frame (F) to run Presentation Walkthrough' };
      }
      const cam = focusFrameCamera(state.doc, 0, viewportW, viewportH);
      return {
        presentingFrameIdx: 0,
        doc: cam ? { ...state.doc, ...cam } : state.doc,
      };
    }),

  nextPresentationFrame: (viewportW, viewportH) =>
    set((state) => {
      const frames = state.doc.elements.filter((e) => e.kind === 'frame');
      if (frames.length === 0) return { presentingFrameIdx: null };
      const curr = state.presentingFrameIdx ?? 0;
      const next = (curr + 1) % frames.length;
      const cam = focusFrameCamera(state.doc, next, viewportW, viewportH);
      return {
        presentingFrameIdx: next,
        doc: cam ? { ...state.doc, ...cam } : state.doc,
      };
    }),

  prevPresentationFrame: (viewportW, viewportH) =>
    set((state) => {
      const frames = state.doc.elements.filter((e) => e.kind === 'frame');
      if (frames.length === 0) return { presentingFrameIdx: null };
      const curr = state.presentingFrameIdx ?? 0;
      const prev = (curr - 1 + frames.length) % frames.length;
      const cam = focusFrameCamera(state.doc, prev, viewportW, viewportH);
      return {
        presentingFrameIdx: prev,
        doc: cam ? { ...state.doc, ...cam } : state.doc,
      };
    }),

  stopPresentation: () => set({ presentingFrameIdx: null }),

  setAiModalOpen: (isAiModalOpen) => set({ isAiModalOpen }),
  setTemplatesModalOpen: (isTemplatesModalOpen) => set({ isTemplatesModalOpen }),
  setExportModalOpen: (isExportModalOpen) => set({ isExportModalOpen }),
  setSaveMessage: (saveMessage) => set({ saveMessage }),

  applyTemplate: (templateId) => {
    const nextDoc = createInitialDoc(templateId);
    const darkSurface = nextDoc.surface === 'chalkboard-green' || nextDoc.surface === 'blackboard-dark';
    set({
      doc: nextDoc,
      history: [nextDoc.elements],
      historyIndex: 0,
      selectedIds: [],
      penColor: darkSurface ? '#ffffff' : '#0f172a',
      isTemplatesModalOpen: false,
      saveMessage: `Loaded "${nextDoc.title}"`,
    });
    setTimeout(() => set({ saveMessage: null }), 2200);
  },

  loadBoardDoc: (doc) => {
    const darkSurface = doc.surface === 'chalkboard-green' || doc.surface === 'blackboard-dark';
    set({
      doc,
      history: [doc.elements],
      historyIndex: 0,
      selectedIds: [],
      penColor: darkSurface ? '#ffffff' : '#0f172a',
      presentingFrameIdx: null,
    });
    get().initCollabSync();
  },

  saveToCloudDrive: async () => {
    const state = get();
    set({ isSaving: true, saveMessage: 'Saving to Master Cloud...' });
    try {
      const safeName = (state.doc.title || 'Untitled Whiteboard').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.mboard') ? safeName : `${safeName}.mboard`;
      const jsonStr = serializeMboardJson({
        ...state.doc,
        updatedAt: new Date().toISOString(),
      });
      const blob = new Blob([jsonStr], { type: 'application/vnd.mastercloud.whiteboard+json' });
      const file = new File([blob], fileName, { type: 'application/vnd.mastercloud.whiteboard+json' });

      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {
        // Ignore refresh error if unauthenticated guest
      }

      const uploadedId = (uploaded as any)?.file?.id || (uploaded as any)?.id || state.doc.fileId;
      set((s) => ({
        isSaving: false,
        saveMessage: `Saved "${fileName}" to Master Cloud ✨`,
        doc: { ...s.doc, fileId: uploadedId || s.doc.fileId },
      }));
      setTimeout(() => set({ saveMessage: null }), 3000);
      return uploadedId || null;
    } catch (err: any) {
      set({
        isSaving: false,
        saveMessage: err?.message || 'Cloud login required — use Export JSON to save locally',
      });
      setTimeout(() => set({ saveMessage: null }), 4000);
      return null;
    }
  },

  generateWithAi: async (prompt, layout, viewportW = 1280, viewportH = 720) => {
    set({ isGeneratingAi: true });
    try {
      const res = await fetch('/api/whiteboard/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, layout }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.boardPlan) {
        set({ isGeneratingAi: false });
        return { ok: false, error: data?.error || 'AI generation failed' };
      }

      const state = get();
      const maxX = state.doc.elements.reduce((m, e) => Math.max(m, e.x + e.width), 0);
      const originX = state.doc.elements.length > 0 ? maxX + 120 : 80;
      const maxZ = state.doc.elements.reduce((m, e) => Math.max(m, e.zIndex), 10);

      const generated = buildElementsFromAiPlan(data.boardPlan, originX, 90, maxZ + 1);
      const nextEls = [...state.doc.elements, ...generated];
      state.commitElements(nextEls);

      // Focus camera nicely onto newly generated diagram
      let gMinX = Infinity;
      let gMinY = Infinity;
      let gMaxX = -Infinity;
      let gMaxY = -Infinity;
      generated.forEach((g) => {
        if (g.x < gMinX) gMinX = g.x;
        if (g.y < gMinY) gMinY = g.y;
        if (g.x + g.width > gMaxX) gMaxX = g.x + g.width;
        if (g.y + g.height > gMaxY) gMaxY = g.y + g.height;
      });
      const gw = Math.max(200, gMaxX - gMinX);
      const gh = Math.max(200, gMaxY - gMinY);
      const zoom = Math.max(0.4, Math.min(1.1, Math.min((viewportW - 140) / gw, (viewportH - 160) / gh)));
      const panX = viewportW / 2 - ((gMinX + gMaxX) / 2) * zoom;
      const panY = viewportH / 2 - ((gMinY + gMaxY) / 2) * zoom;

      set((s) => ({
        isGeneratingAi: false,
        isAiModalOpen: false,
        doc: { ...s.doc, panX, panY, zoom },
        saveMessage: `Generated "${data.boardPlan.title}" ✨`,
      }));
      setTimeout(() => set({ saveMessage: null }), 3200);
      return { ok: true };
    } catch (err: any) {
      set({ isGeneratingAi: false });
      return { ok: false, error: err?.message || 'Network error calling AI whiteboard generator' };
    }
  },

  initCollabSync: () => {
    if (typeof BroadcastChannel === 'undefined') return;
    const { doc } = get();
    if (syncChannel && syncedBoardId === doc.id) return;
    if (syncChannel) syncChannel.close();
    syncChannel = new BroadcastChannel(`master_whiteboard_${doc.id}`);
    syncedBoardId = doc.id;
    syncChannel.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.sender === MY_CLIENT_ID) return;
      if (msg.type === 'SYNC_BOARD' && Array.isArray(msg.elements)) {
        set((s) => ({
          doc: {
            ...s.doc,
            elements: msg.elements,
            surface: msg.surface || s.doc.surface,
            title: msg.title || s.doc.title,
          },
        }));
      } else if (msg.type === 'CURSOR') {
        set((s) => ({
          collaborators: {
            ...s.collaborators,
            [msg.sender]: {
              clientId: msg.sender,
              name: msg.name,
              color: msg.color,
              x: msg.x,
              y: msg.y,
              updatedAt: Date.now(),
            },
          },
        }));
      }
    };
  },

  broadcastCursor: (x, y) => {
    if (!syncChannel) return;
    syncChannel.postMessage({
      type: 'CURSOR',
      sender: MY_CLIENT_ID,
      name: MY_CLIENT_NAME,
      color: MY_CLIENT_COLOR,
      x,
      y,
    });
  },
}));
