import { create } from 'zustand';
import {
  AnchorSide,
  ConnectorMarker,
  ConnectorRouting,
  DrawBackgroundStyle,
  DrawElement,
  DrawElementStyle,
  DrawPageTab,
  DrawRenderStyle,
  DrawRibbonTab,
  DrawToolType,
  DrawUiSkin,
  MasterDrawDocumentTab,
} from '../types';
import {
  createDefaultStyle,
  DRAW_TEMPLATES,
  DRAW_THEMES,
  genDrawId,
  getDrawThemeById,
} from '../drawTemplates';
import { getElementBounds, parseFlowchartSyntax } from '../drawGeometry';
import { api } from '@/services/api';

const STORAGE_SKIN_KEY = 'master_draw_ui_skin';
const STORAGE_DRAFT_KEY = 'master_draw_autosave_v1';

const getInitialSkin = (): DrawUiSkin => {
  try {
    const raw = localStorage.getItem(STORAGE_SKIN_KEY);
    if (raw === 'wps-rose' || raw === 'wps-light' || raw === 'wps-dark' || raw === 'app') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'wps-rose';
};

const createInitialDocument = (
  templateId: string = 'cloud-architecture',
  customTitle?: string,
  author: string = 'Master Cloud User'
): MasterDrawDocumentTab => {
  const tpl = DRAW_TEMPLATES.find((t) => t.id === templateId) || DRAW_TEMPLATES[0];
  const pages = tpl.buildPages(customTitle);
  return {
    id: genDrawId('doc'),
    fileId: null,
    title: customTitle || tpl.name,
    activeThemeId: tpl.themeId,
    pages,
    activePageId: pages[0]?.id || '',
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author,
  };
};

function clonePagesSnapshot(pages: DrawPageTab[]): DrawPageTab[] {
  return JSON.parse(JSON.stringify(pages));
}

function updateActivePageInTab(
  tab: MasterDrawDocumentTab,
  updater: (page: DrawPageTab) => DrawPageTab,
  recordHistory = true
): MasterDrawDocumentTab {
  const past = recordHistory
    ? [...tab.historyPast.slice(-39), clonePagesSnapshot(tab.pages)]
    : tab.historyPast;
  const pages = tab.pages.map((p) => (p.id === tab.activePageId ? updater(p) : p));
  return {
    ...tab,
    pages,
    historyPast: past,
    historyFuture: recordHistory ? [] : tab.historyFuture,
    isDirty: true,
  };
}

export type DrawInspectorTab = 'style' | 'layers' | 'none';

interface MasterDrawState {
  tabs: MasterDrawDocumentTab[];
  activeTabId: string;
  selectedIds: string[];
  editingElementId: string | null;
  activeTool: DrawToolType;
  clipboard: DrawElement[];

  // Studio UI chrome
  uiSkin: DrawUiSkin;
  activeRibbonTab: DrawRibbonTab;
  isRibbonCollapsed: boolean;
  isBackstageOpen: boolean;
  backstageSection: 'info' | 'new' | 'open' | 'themes' | 'export';
  showShapesSidebar: boolean;
  inspectorTab: DrawInspectorTab;
  showMinimap: boolean;

  // Viewport transform
  panX: number;
  panY: number;
  zoom: number;

  // Default creation style for next shape/stroke
  defaultStyle: DrawElementStyle;
  defaultRouting: ConnectorRouting;
  defaultEndMarker: ConnectorMarker;

  // Modals & Overlays
  isCommandPaletteOpen: boolean;
  isShortcutsOpen: boolean;
  isExportModalOpen: boolean;
  isQuickFlowModalOpen: boolean;
  isPresentationOpen: boolean;
  isSaving: boolean;

  // Actions
  setUiSkin: (skin: DrawUiSkin) => void;
  setActiveRibbonTab: (tab: DrawRibbonTab) => void;
  toggleRibbonCollapsed: () => void;
  openBackstage: (section?: MasterDrawState['backstageSection']) => void;
  closeBackstage: () => void;
  toggleShapesSidebar: () => void;
  setInspectorTab: (tab: DrawInspectorTab) => void;
  toggleMinimap: () => void;

  setActiveTool: (tool: DrawToolType) => void;
  setSelectedIds: (ids: string[]) => void;
  selectAllOnPage: () => void;
  setEditingElementId: (id: string | null) => void;
  setViewport: (panX: number, panY: number, zoom: number) => void;
  setZoom: (zoom: number) => void;
  resetViewport: () => void;
  zoomToFit: (viewportW: number, viewportH: number) => void;

  setDefaultStyle: (patch: Partial<DrawElementStyle>) => void;
  setDefaultRouting: (routing: ConnectorRouting) => void;
  setDefaultEndMarker: (marker: ConnectorMarker) => void;

  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;
  setIsExportModalOpen: (open: boolean) => void;
  setIsQuickFlowModalOpen: (open: boolean) => void;
  setIsPresentationOpen: (open: boolean) => void;

  // Tab management
  setActiveTabId: (id: string) => void;
  openNewDocument: (templateId?: string, customTitle?: string) => void;
  openImportedDocument: (data: any, fileId?: string | null, fallbackTitle?: string) => void;
  closeTab: (id: string) => void;
  updateTitle: (title: string) => void;
  saveDocument: () => Promise<void>;

  // Multi-page tabs inside workbook
  switchPage: (pageId: string) => void;
  addPage: (name?: string) => void;
  duplicatePage: (pageId?: string) => void;
  renamePage: (pageId: string, name: string) => void;
  deletePage: (pageId: string) => void;
  updatePageSettings: (
    patch: Partial<Pick<DrawPageTab, 'backgroundStyle' | 'backgroundColor' | 'gridSize' | 'snapToGrid' | 'snapToObjects' | 'renderStyle'>>
  ) => void;
  applyTheme: (themeId: string, recolorElements?: boolean) => void;

  // History
  undo: () => void;
  redo: () => void;

  // Elements CRUD & Transforms
  addElement: (element: Omit<DrawElement, 'id' | 'zIndex'>, selectAfter?: boolean) => string;
  createShapeAt: (type: DrawElement['type'], x: number, y: number, customText?: string) => string;
  updateElement: (id: string, patch: Partial<DrawElement>, skipHistory?: boolean) => void;
  updateSelectedStyle: (patch: Partial<DrawElementStyle>) => void;
  updateSelectedConnector: (patch: Partial<Pick<DrawElement, 'routing' | 'startMarker' | 'endMarker' | 'fromAnchor' | 'toAnchor'>>) => void;
  moveSelectedBy: (dx: number, dy: number, skipHistory?: boolean) => void;
  commitHistorySnapshot: (snapshotBeforeDrag?: DrawPageTab[]) => void;
  deleteSelected: () => void;
  deleteElementById: (id: string) => void;
  duplicateSelected: () => void;
  copySelected: () => void;
  cutSelected: () => void;
  pasteClipboard: () => void;

  // Arrangement & Layers
  bringToFront: () => void;
  sendToBack: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  alignSelected: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  distributeSelected: (axis: 'horizontal' | 'vertical') => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  toggleLockSelected: () => void;
  toggleElementVisibility: (id: string) => void;
  toggleElementLock: (id: string) => void;
  insertFlowchartSyntax: (syntax: string) => number;
}

export const useMasterDrawStore = create<MasterDrawState>((set, get) => ({
  tabs: [createInitialDocument('cloud-architecture')],
  activeTabId: '',
  selectedIds: [],
  editingElementId: null,
  activeTool: 'select',
  clipboard: [],

  uiSkin: getInitialSkin(),
  activeRibbonTab: 'home',
  isRibbonCollapsed: false,
  isBackstageOpen: false,
  backstageSection: 'info',
  showShapesSidebar: true,
  inspectorTab: 'style',
  showMinimap: true,

  panX: 40,
  panY: 30,
  zoom: 0.92,

  defaultStyle: createDefaultStyle(),
  defaultRouting: 'orthogonal',
  defaultEndMarker: 'arrow',

  isCommandPaletteOpen: false,
  isShortcutsOpen: false,
  isExportModalOpen: false,
  isQuickFlowModalOpen: false,
  isPresentationOpen: false,
  isSaving: false,

  setUiSkin: (skin) => {
    try {
      localStorage.setItem(STORAGE_SKIN_KEY, skin);
    } catch {
      // ignore
    }
    set({ uiSkin: skin });
  },

  setActiveRibbonTab: (tab) => {
    if (tab === 'file') {
      set({ isBackstageOpen: true });
      return;
    }
    set({ activeRibbonTab: tab, isRibbonCollapsed: false });
  },

  toggleRibbonCollapsed: () => set((s) => ({ isRibbonCollapsed: !s.isRibbonCollapsed })),
  openBackstage: (section = 'info') => set({ isBackstageOpen: true, backstageSection: section }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  toggleShapesSidebar: () => set((s) => ({ showShapesSidebar: !s.showShapesSidebar })),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),

  setActiveTool: (tool) =>
    set({
      activeTool: tool,
      editingElementId: null,
      selectedIds: tool === 'select' ? get().selectedIds : [],
    }),

  setSelectedIds: (ids) => set({ selectedIds: ids }),

  selectAllOnPage: () => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === (s.activeTabId || s.tabs[0]?.id));
    const page = tab?.pages.find((p) => p.id === tab.activePageId);
    if (!page) return;
    set({
      selectedIds: page.elements.filter((e) => e.visible !== false).map((e) => e.id),
      activeTool: 'select',
    });
  },

  setEditingElementId: (id) => set({ editingElementId: id }),

  setViewport: (panX, panY, zoom) =>
    set({ panX, panY, zoom: Math.max(0.2, Math.min(3.5, zoom)) }),

  setZoom: (zoom) => set({ zoom: Math.max(0.2, Math.min(3.5, zoom)) }),

  resetViewport: () => set({ panX: 40, panY: 30, zoom: 1 }),

  zoomToFit: (viewportW, viewportH) => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === (s.activeTabId || s.tabs[0]?.id));
    const page = tab?.pages.find((p) => p.id === tab.activePageId);
    if (!page || page.elements.length === 0) {
      set({ panX: 40, panY: 30, zoom: 1 });
      return;
    }
    const map = new Map(page.elements.map((e) => [e.id, e]));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of page.elements) {
      if (el.visible === false) continue;
      const b = getElementBounds(el, map);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
    if (!isFinite(minX)) return;
    const cw = Math.max(200, maxX - minX);
    const ch = Math.max(150, maxY - minY);
    const nextZoom = Math.max(0.25, Math.min(1.5, Math.min((viewportW - 100) / cw, (viewportH - 100) / ch)));
    const nextPanX = (viewportW - cw * nextZoom) / 2 - minX * nextZoom;
    const nextPanY = (viewportH - ch * nextZoom) / 2 - minY * nextZoom;
    set({ panX: nextPanX, panY: nextPanY, zoom: nextZoom });
  },

  setDefaultStyle: (patch) =>
    set((s) => ({ defaultStyle: { ...s.defaultStyle, ...patch } })),
  setDefaultRouting: (defaultRouting) => set({ defaultRouting }),
  setDefaultEndMarker: (defaultEndMarker) => set({ defaultEndMarker }),

  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),
  setIsExportModalOpen: (open) => set({ isExportModalOpen: open }),
  setIsQuickFlowModalOpen: (open) => set({ isQuickFlowModalOpen: open }),
  setIsPresentationOpen: (open) => set({ isPresentationOpen: open }),

  setActiveTabId: (id) =>
    set({ activeTabId: id, selectedIds: [], editingElementId: null }),

  openNewDocument: (templateId = 'cloud-architecture', customTitle) => {
    const newTab = createInitialDocument(templateId, customTitle);
    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: newTab.id,
      selectedIds: [],
      editingElementId: null,
      isBackstageOpen: false,
      activeRibbonTab: 'home',
      panX: 40,
      panY: 30,
      zoom: 0.92,
    }));
  },

  openImportedDocument: (data, fileId = null, fallbackTitle = 'Imported Diagram') => {
    const pages: DrawPageTab[] =
      Array.isArray(data?.pages) && data.pages.length > 0
        ? data.pages
        : Array.isArray(data?.elements)
        ? [
            {
              id: genDrawId('page'),
              name: 'Page 1',
              elements: data.elements,
              backgroundStyle: 'dots',
              backgroundColor: '#ffffff',
              gridSize: 20,
              snapToGrid: true,
              snapToObjects: true,
              renderStyle: 'crisp',
            },
          ]
        : DRAW_TEMPLATES[0].buildPages(fallbackTitle);

    const newTab: MasterDrawDocumentTab = {
      id: genDrawId('doc'),
      fileId,
      title: data?.title || fallbackTitle,
      activeThemeId: data?.activeThemeId || 'rose-studio',
      pages,
      activePageId: pages[0].id,
      historyPast: [],
      historyFuture: [],
      isDirty: false,
      lastSavedAt: fileId ? new Date().toISOString() : null,
      author: data?.author || 'Master Cloud User',
    };

    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: newTab.id,
      selectedIds: [],
      editingElementId: null,
      isBackstageOpen: false,
      panX: 40,
      panY: 30,
      zoom: 0.92,
    }));
  },

  closeTab: (id) => {
    const state = get();
    if (state.tabs.length <= 1) {
      const fresh = createInitialDocument('blank-canvas', 'Untitled Diagram');
      set({ tabs: [fresh], activeTabId: fresh.id, selectedIds: [], editingElementId: null });
      return;
    }
    const remaining = state.tabs.filter((t) => t.id !== id);
    const active = state.activeTabId || state.tabs[0]?.id;
    const nextActive = active === id ? remaining[remaining.length - 1].id : active;
    set({ tabs: remaining, activeTabId: nextActive, selectedIds: [], editingElementId: null });
  },

  updateTitle: (title) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, title, isDirty: true } : t)),
      };
    }),

  saveDocument: async () => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const tab = s.tabs.find((t) => t.id === activeId);
    if (!tab) return;
    set({ isSaving: true });
    try {
      const payload = JSON.stringify(
        {
          format: 'mdraw',
          version: '1.0',
          title: tab.title,
          activeThemeId: tab.activeThemeId,
          pages: tab.pages,
          author: tab.author,
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      );
      try {
        localStorage.setItem(STORAGE_DRAFT_KEY, payload);
      } catch {
        // ignore quota errors
      }

      const blob = new Blob([payload], { type: 'application/x-master-draw' });
      const fileName = `${tab.title.trim() || 'Untitled Diagram'}.mdraw`;
      const uploaded = await api.uploadFile(
        new File([blob], fileName, { type: 'application/x-master-draw' }),
        null
      );

      set((st) => ({
        isSaving: false,
        tabs: st.tabs.map((t) =>
          t.id === tab.id
            ? {
                ...t,
                fileId: t.fileId || uploaded?.id || null,
                isDirty: false,
                lastSavedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
    } catch {
      set({ isSaving: false });
    }
  },

  switchPage: (pageId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        editingElementId: null,
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, activePageId: pageId } : t)),
      };
    }),

  addPage: (name) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        editingElementId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          const curr = t.pages.find((p) => p.id === t.activePageId) || t.pages[0];
          const newPage: DrawPageTab = {
            id: genDrawId('page'),
            name: name || `Page ${t.pages.length + 1}`,
            elements: [],
            backgroundStyle: curr?.backgroundStyle || 'dots',
            backgroundColor: curr?.backgroundColor || '#ffffff',
            gridSize: curr?.gridSize || 20,
            snapToGrid: curr?.snapToGrid ?? true,
            snapToObjects: curr?.snapToObjects ?? true,
            renderStyle: curr?.renderStyle || 'crisp',
          };
          return {
            ...t,
            historyPast: [...t.historyPast.slice(-39), clonePagesSnapshot(t.pages)],
            historyFuture: [],
            pages: [...t.pages, newPage],
            activePageId: newPage.id,
            isDirty: true,
          };
        }),
      };
    }),

  duplicatePage: (pageId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          const target = t.pages.find((p) => p.id === (pageId || t.activePageId));
          if (!target) return t;
          const idMap = new Map<string, string>();
          target.elements.forEach((el) => idMap.set(el.id, genDrawId('el')));
          const clonedEls: DrawElement[] = target.elements.map((el) => ({
            ...JSON.parse(JSON.stringify(el)),
            id: idMap.get(el.id)!,
            fromId: el.fromId ? idMap.get(el.fromId) || null : el.fromId,
            toId: el.toId ? idMap.get(el.toId) || null : el.toId,
          }));
          const copyPage: DrawPageTab = {
            ...target,
            id: genDrawId('page'),
            name: `${target.name} Copy`,
            elements: clonedEls,
          };
          return {
            ...t,
            historyPast: [...t.historyPast.slice(-39), clonePagesSnapshot(t.pages)],
            historyFuture: [],
            pages: [...t.pages, copyPage],
            activePageId: copyPage.id,
            isDirty: true,
          };
        }),
      };
    }),

  renamePage: (pageId, name) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                pages: t.pages.map((p) => (p.id === pageId ? { ...p, name: name.trim() || p.name } : p)),
                isDirty: true,
              }
            : t
        ),
      };
    }),

  deletePage: (pageId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.pages.length <= 1) return t;
          const nextPages = t.pages.filter((p) => p.id !== pageId);
          return {
            ...t,
            historyPast: [...t.historyPast.slice(-39), clonePagesSnapshot(t.pages)],
            historyFuture: [],
            pages: nextPages,
            activePageId: t.activePageId === pageId ? nextPages[0].id : t.activePageId,
            isDirty: true,
          };
        }),
      };
    }),

  updatePageSettings: (patch) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({ ...p, ...patch }), false)
            : t
        ),
      };
    }),

  applyTheme: (themeId, recolorElements = true) =>
    set((s) => {
      const theme = getDrawThemeById(themeId);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        defaultStyle: {
          ...s.defaultStyle,
          fill: theme.primaryFill,
          stroke: theme.primaryStroke,
          textColor: theme.textColor,
        },
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          return {
            ...updateActivePageInTab(
              t,
              (p) => ({
                ...p,
                backgroundColor: theme.canvasBg,
                renderStyle: theme.id === 'excalidraw-pastel' ? 'sketch' : p.renderStyle,
                elements: !recolorElements
                  ? p.elements
                  : p.elements.map((el, idx) => {
                      if (el.type === 'sticky') {
                        return {
                          ...el,
                          style: {
                            ...el.style,
                            fill: theme.stickyFills[idx % theme.stickyFills.length],
                            textColor: '#0f172a',
                          },
                        };
                      }
                      if (el.type === 'connector') {
                        return {
                          ...el,
                          style: {
                            ...el.style,
                            stroke: theme.connectorStroke,
                            textColor: theme.textColor,
                          },
                        };
                      }
                      if (el.type === 'text' || el.type === 'frame' || el.type === 'freehand') {
                        return {
                          ...el,
                          style: {
                            ...el.style,
                            stroke: el.type === 'freehand' ? theme.primaryStroke : theme.secondaryStroke,
                            textColor: theme.textColor,
                          },
                        };
                      }
                      const useSecondary = idx % 3 === 1;
                      const useAccent = idx % 3 === 2;
                      return {
                        ...el,
                        style: {
                          ...el.style,
                          fill: useAccent
                            ? theme.accentFill
                            : useSecondary
                            ? theme.secondaryFill
                            : theme.primaryFill,
                          stroke: useAccent
                            ? theme.accentStroke
                            : useSecondary
                            ? theme.secondaryStroke
                            : theme.primaryStroke,
                          textColor: theme.textColor,
                        },
                      };
                    }),
              }),
              true
            ),
            activeThemeId: theme.id,
          };
        }),
      };
    }),

  undo: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        editingElementId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.historyPast.length === 0) return t;
          const previous = t.historyPast[t.historyPast.length - 1];
          const nextPast = t.historyPast.slice(0, -1);
          const stillHasActive = previous.some((p) => p.id === t.activePageId);
          return {
            ...t,
            pages: previous,
            activePageId: stillHasActive ? t.activePageId : previous[0]?.id || '',
            historyPast: nextPast,
            historyFuture: [clonePagesSnapshot(t.pages), ...t.historyFuture.slice(0, 39)],
            isDirty: true,
          };
        }),
      };
    }),

  redo: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        editingElementId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.historyFuture.length === 0) return t;
          const next = t.historyFuture[0];
          const nextFuture = t.historyFuture.slice(1);
          const stillHasActive = next.some((p) => p.id === t.activePageId);
          return {
            ...t,
            pages: next,
            activePageId: stillHasActive ? t.activePageId : next[0]?.id || '',
            historyPast: [...t.historyPast.slice(-39), clonePagesSnapshot(t.pages)],
            historyFuture: nextFuture,
            isDirty: true,
          };
        }),
      };
    }),

  addElement: (element, selectAfter = true) => {
    const newId = genDrawId('el');
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: selectAfter ? [newId] : s.selectedIds,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          return updateActivePageInTab(t, (p) => {
            const maxZ = p.elements.reduce((acc, el) => Math.max(acc, el.zIndex), 0);
            const full: DrawElement = {
              ...element,
              id: newId,
              zIndex: element.type === 'frame' ? Math.max(0, p.elements.reduce((acc, el) => Math.min(acc, el.zIndex), 1) - 1) : maxZ + 1,
            };
            return { ...p, elements: [...p.elements, full] };
          });
        }),
      };
    });
    return newId;
  },

  createShapeAt: (type, x, y, customText) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const tab = s.tabs.find((t) => t.id === activeId);
    const theme = getDrawThemeById(tab?.activeThemeId);
    const page = tab?.pages.find((p) => p.id === tab.activePageId);
    const isSketch = page?.renderStyle === 'sketch';

    const sizeMap: Record<string, { w: number; h: number; label: string; fill?: string; stroke?: string }> = {
      rect: { w: 156, h: 76, label: 'Process Step' },
      'rounded-rect': { w: 164, h: 76, label: 'Service Node' },
      diamond: { w: 146, h: 100, label: 'Decision?', fill: '#fef3c7', stroke: '#d97706' },
      ellipse: { w: 136, h: 74, label: 'Start / End', fill: theme.accentFill, stroke: theme.accentStroke },
      cylinder: { w: 142, h: 92, label: 'Database', fill: theme.secondaryFill, stroke: theme.secondaryStroke },
      cloud: { w: 164, h: 96, label: 'Cloud Service' },
      hexagon: { w: 156, h: 82, label: 'Gateway', fill: '#f3e8ff', stroke: '#7c3aed' },
      parallelogram: { w: 164, h: 72, label: 'Data I/O' },
      actor: { w: 80, h: 112, label: 'User Actor', fill: 'transparent', stroke: theme.primaryStroke },
      frame: { w: 420, h: 280, label: 'Subsystem Container', fill: 'rgba(248,250,252,0.55)', stroke: '#94a3b8' },
      sticky: { w: 185, h: 132, label: 'Note...', fill: theme.stickyFills[0], stroke: '#eab308' },
      text: { w: 190, h: 40, label: 'Double-click to edit', fill: 'transparent', stroke: 'transparent' },
    };

    const spec = sizeMap[type] || { w: 150, h: 76, label: 'Node' };
    return s.addElement({
      type,
      name: customText ?? spec.label,
      x: Math.round(x - spec.w / 2),
      y: Math.round(y - spec.h / 2),
      width: spec.w,
      height: spec.h,
      rotation: 0,
      text: customText ?? spec.label,
      style: {
        ...s.defaultStyle,
        fill: spec.fill ?? s.defaultStyle.fill,
        stroke: spec.stroke ?? s.defaultStyle.stroke,
        strokeStyle: type === 'frame' ? 'dashed' : s.defaultStyle.strokeStyle,
        shadow: type === 'text' || type === 'actor' || type === 'frame' ? false : s.defaultStyle.shadow,
        roughness: isSketch ? 1.35 : s.defaultStyle.roughness,
        fontFamily: type === 'sticky' || isSketch ? 'hand' : s.defaultStyle.fontFamily,
        textAlign: type === 'frame' || type === 'sticky' ? 'left' : s.defaultStyle.textAlign,
        textColor: type === 'sticky' ? '#0f172a' : theme.textColor,
      },
    });
  },

  updateElement: (id, patch, skipHistory = false) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(
                t,
                (p) => ({
                  ...p,
                  elements: p.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
                }),
                !skipHistory
              )
            : t
        ),
      };
    }),

  updateSelectedStyle: (patch) =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const selectedSet = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        defaultStyle: { ...s.defaultStyle, ...patch },
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  selectedSet.has(el.id) && !el.locked
                    ? { ...el, style: { ...el.style, ...patch } }
                    : el
                ),
              }))
            : t
        ),
      };
    }),

  updateSelectedConnector: (patch) =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const selectedSet = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  selectedSet.has(el.id) && el.type === 'connector' && !el.locked
                    ? { ...el, ...patch }
                    : el
                ),
              }))
            : t
        ),
      };
    }),

  moveSelectedBy: (dx, dy, skipHistory = false) =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const selectedSet = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(
                t,
                (p) => ({
                  ...p,
                  elements: p.elements.map((el) => {
                    if (!selectedSet.has(el.id) || el.locked) return el;
                    if (el.type === 'freehand' && el.points) {
                      return {
                        ...el,
                        x: el.x + dx,
                        y: el.y + dy,
                        points: el.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })),
                      };
                    }
                    if (el.type === 'connector') {
                      return {
                        ...el,
                        x: el.x + dx,
                        y: el.y + dy,
                        x2: typeof el.x2 === 'number' ? el.x2 + dx : undefined,
                        y2: typeof el.y2 === 'number' ? el.y2 + dy : undefined,
                      };
                    }
                    return { ...el, x: el.x + dx, y: el.y + dy };
                  }),
                }),
                !skipHistory
              )
            : t
        ),
      };
    }),

  commitHistorySnapshot: (snapshotBeforeDrag) =>
    set((s) => {
      if (!snapshotBeforeDrag) return s;
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                historyPast: [...t.historyPast.slice(-39), snapshotBeforeDrag],
                historyFuture: [],
                isDirty: true,
              }
            : t
        ),
      };
    }),

  deleteSelected: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const delSet = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: [],
        editingElementId: null,
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements
                  .filter((el) => !(delSet.has(el.id) && !el.locked))
                  .map((el) =>
                    el.type === 'connector'
                      ? {
                          ...el,
                          fromId: el.fromId && delSet.has(el.fromId) ? null : el.fromId,
                          toId: el.toId && delSet.has(el.toId) ? null : el.toId,
                        }
                      : el
                  ),
              }))
            : t
        ),
      };
    }),

  deleteElementById: (id) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedIds: s.selectedIds.filter((sid) => sid !== id),
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements
                  .filter((el) => !(el.id === id && !el.locked))
                  .map((el) =>
                    el.type === 'connector'
                      ? {
                          ...el,
                          fromId: el.fromId === id ? null : el.fromId,
                          toId: el.toId === id ? null : el.toId,
                        }
                      : el
                  ),
              }))
            : t
        ),
      };
    }),

  duplicateSelected: () => {
    const s = get();
    s.copySelected();
    s.pasteClipboard();
  },

  copySelected: () => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const tab = s.tabs.find((t) => t.id === activeId);
    const page = tab?.pages.find((p) => p.id === tab.activePageId);
    if (!page || s.selectedIds.length === 0) return;
    const setIds = new Set(s.selectedIds);
    const copied = page.elements
      .filter((el) => setIds.has(el.id))
      .map((el) => JSON.parse(JSON.stringify(el)));
    set({ clipboard: copied });
  },

  cutSelected: () => {
    const s = get();
    s.copySelected();
    s.deleteSelected();
  },

  pasteClipboard: () =>
    set((s) => {
      if (s.clipboard.length === 0) return s;
      const activeId = s.activeTabId || s.tabs[0]?.id;
      const idRemap = new Map<string, string>();
      s.clipboard.forEach((el) => idRemap.set(el.id, genDrawId('el')));
      const newIds: string[] = [];

      const nextTabs = s.tabs.map((t) => {
        if (t.id !== activeId) return t;
        return updateActivePageInTab(t, (p) => {
          let maxZ = p.elements.reduce((acc, el) => Math.max(acc, el.zIndex), 0);
          const pasted: DrawElement[] = s.clipboard.map((src) => {
            const nid = idRemap.get(src.id)!;
            newIds.push(nid);
            return {
              ...JSON.parse(JSON.stringify(src)),
              id: nid,
              x: src.x + 28,
              y: src.y + 28,
              x2: typeof src.x2 === 'number' ? src.x2 + 28 : src.x2,
              y2: typeof src.y2 === 'number' ? src.y2 + 28 : src.y2,
              points: src.points?.map((pt) => ({ x: pt.x + 28, y: pt.y + 28 })),
              fromId: src.fromId ? idRemap.get(src.fromId) || null : src.fromId,
              toId: src.toId ? idRemap.get(src.toId) || null : src.toId,
              locked: false,
              zIndex: ++maxZ,
            };
          });
          return { ...p, elements: [...p.elements, ...pasted] };
        });
      });

      return {
        selectedIds: newIds,
        tabs: nextTabs,
      };
    }),

  bringToFront: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => {
                let maxZ = p.elements.reduce((acc, el) => Math.max(acc, el.zIndex), 0);
                return {
                  ...p,
                  elements: p.elements.map((el) =>
                    setIds.has(el.id) ? { ...el, zIndex: ++maxZ } : el
                  ),
                };
              })
            : t
        ),
      };
    }),

  sendToBack: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => {
                let minZ = p.elements.reduce((acc, el) => Math.min(acc, el.zIndex), 1);
                return {
                  ...p,
                  elements: p.elements.map((el) =>
                    setIds.has(el.id) ? { ...el, zIndex: --minZ } : el
                  ),
                };
              })
            : t
        ),
      };
    }),

  bringForward: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  setIds.has(el.id) ? { ...el, zIndex: el.zIndex + 1 } : el
                ),
              }))
            : t
        ),
      };
    }),

  sendBackward: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  setIds.has(el.id) ? { ...el, zIndex: el.zIndex - 1 } : el
                ),
              }))
            : t
        ),
      };
    }),

  alignSelected: (mode) =>
    set((s) => {
      if (s.selectedIds.length < 2) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => {
                const targets = p.elements.filter((el) => setIds.has(el.id) && el.type !== 'connector');
                if (targets.length < 2) return p;
                const minX = Math.min(...targets.map((e) => e.x));
                const maxX = Math.max(...targets.map((e) => e.x + e.width));
                const midX = (minX + maxX) / 2;
                const minY = Math.min(...targets.map((e) => e.y));
                const maxY = Math.max(...targets.map((e) => e.y + e.height));
                const midY = (minY + maxY) / 2;

                return {
                  ...p,
                  elements: p.elements.map((el) => {
                    if (!setIds.has(el.id) || el.type === 'connector' || el.locked) return el;
                    if (mode === 'left') return { ...el, x: minX };
                    if (mode === 'center') return { ...el, x: Math.round(midX - el.width / 2) };
                    if (mode === 'right') return { ...el, x: maxX - el.width };
                    if (mode === 'top') return { ...el, y: minY };
                    if (mode === 'middle') return { ...el, y: Math.round(midY - el.height / 2) };
                    return { ...el, y: maxY - el.height };
                  }),
                };
              })
            : t
        ),
      };
    }),

  distributeSelected: (axis) =>
    set((s) => {
      if (s.selectedIds.length < 3) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => {
                const targets = p.elements
                  .filter((el) => setIds.has(el.id) && el.type !== 'connector' && !el.locked)
                  .sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
                if (targets.length < 3) return p;

                const nextPos = new Map<string, number>();
                if (axis === 'horizontal') {
                  const first = targets[0];
                  const last = targets[targets.length - 1];
                  const totalWidths = targets.reduce((acc, el) => acc + el.width, 0);
                  const gap = ((last.x + last.width) - first.x - totalWidths) / (targets.length - 1);
                  let cur = first.x;
                  for (const el of targets) {
                    nextPos.set(el.id, Math.round(cur));
                    cur += el.width + gap;
                  }
                  return {
                    ...p,
                    elements: p.elements.map((el) =>
                      nextPos.has(el.id) ? { ...el, x: nextPos.get(el.id)! } : el
                    ),
                  };
                } else {
                  const first = targets[0];
                  const last = targets[targets.length - 1];
                  const totalHeights = targets.reduce((acc, el) => acc + el.height, 0);
                  const gap = ((last.y + last.height) - first.y - totalHeights) / (targets.length - 1);
                  let cur = first.y;
                  for (const el of targets) {
                    nextPos.set(el.id, Math.round(cur));
                    cur += el.height + gap;
                  }
                  return {
                    ...p,
                    elements: p.elements.map((el) =>
                      nextPos.has(el.id) ? { ...el, y: nextPos.get(el.id)! } : el
                    ),
                  };
                }
              })
            : t
        ),
      };
    }),

  groupSelected: () =>
    set((s) => {
      if (s.selectedIds.length < 2) return s;
      const gid = genDrawId('grp');
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  setIds.has(el.id) ? { ...el, groupId: gid } : el
                ),
              }))
            : t
        ),
      };
    }),

  ungroupSelected: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  setIds.has(el.id) ? { ...el, groupId: undefined } : el
                ),
              }))
            : t
        ),
      };
    }),

  toggleLockSelected: () =>
    set((s) => {
      if (s.selectedIds.length === 0) return s;
      const setIds = new Set(s.selectedIds);
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  setIds.has(el.id) ? { ...el, locked: !el.locked } : el
                ),
              }))
            : t
        ),
      };
    }),

  toggleElementVisibility: (id) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  el.id === id ? { ...el, visible: el.visible === false ? true : false } : el
                ),
              }))
            : t
        ),
      };
    }),

  toggleElementLock: (id) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActivePageInTab(t, (p) => ({
                ...p,
                elements: p.elements.map((el) =>
                  el.id === id ? { ...el, locked: !el.locked } : el
                ),
              }))
            : t
        ),
      };
    }),

  insertFlowchartSyntax: (syntax) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const tab = s.tabs.find((t) => t.id === activeId);
    const page = tab?.pages.find((p) => p.id === tab.activePageId);
    const maxZ = page ? page.elements.reduce((acc, el) => Math.max(acc, el.zIndex), 0) : 0;
    const generated = parseFlowchartSyntax(syntax, maxZ + 1);
    if (generated.length === 0) return 0;

    set((st) => ({
      selectedIds: generated.map((g) => g.id),
      activeTool: 'select',
      tabs: st.tabs.map((t) =>
        t.id === activeId
          ? updateActivePageInTab(t, (p) => ({
              ...p,
              elements: [...p.elements, ...generated],
            }))
          : t
      ),
    }));
    return generated.length;
  },
}));

// Ensure initial activeTabId matches first created tab
const initState = useMasterDrawStore.getState();
if (!initState.activeTabId && initState.tabs.length > 0) {
  useMasterDrawStore.setState({ activeTabId: initState.tabs[0].id });
}
