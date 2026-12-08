import { create } from 'zustand';
import {
  PresentationDeckTab,
  SlideItem,
  SlideElement,
  SlideLayoutId,
  SlideTransitionConfig,
  SlideBackground,
  SlidesRibbonTab,
  SlidesUiSkin,
  SlidesViewMode,
  SlidesInspectorTab,
  SlideAspectRatio,
} from '../types';
import {
  SLIDE_THEMES,
  SLIDE_TEMPLATES,
  getSlideThemeById,
  createSlideFromLayout,
  genSlideId,
} from '../slidesThemes';
import { api } from '@/services/api';

const STORAGE_SKIN_KEY = 'master_slides_ui_skin';
const STORAGE_DECK_DRAFT_KEY = 'master_slides_autosave_v1';

const getInitialSkin = (): SlidesUiSkin => {
  try {
    const raw = localStorage.getItem(STORAGE_SKIN_KEY);
    if (raw === 'wps-presentation' || raw === 'wps-light' || raw === 'wps-dark' || raw === 'app') {
      return raw;
    }
  } catch {
    // ignore storage restriction
  }
  return 'wps-presentation';
};

const createInitialDeck = (
  templateId: string = 'series-a-pitch',
  title?: string,
  author: string = 'Master Cloud User'
): PresentationDeckTab => {
  const tpl = SLIDE_TEMPLATES.find((t) => t.id === templateId) || SLIDE_TEMPLATES[0];
  const slides = tpl.buildSlides(title || undefined, author);
  return {
    id: genSlideId('deck'),
    fileId: null,
    title: title || tpl.name.split(' (')[0],
    themeId: tpl.themeId,
    aspectRatio: '16:9',
    slides,
    activeSlideId: slides[0]?.id || '',
    comments: [],
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author,
  };
};

interface MasterSlidesState {
  tabs: PresentationDeckTab[];
  activeTabId: string;
  selectedElementId: string | null;

  // Desktop chrome state
  uiSkin: SlidesUiSkin;
  activeRibbonTab: SlidesRibbonTab;
  isRibbonCollapsed: boolean;
  isBackstageOpen: boolean;
  backstageSection: 'info' | 'new' | 'open' | 'export' | 'themes';
  viewMode: SlidesViewMode;
  inspectorTab: SlidesInspectorTab;
  zoomLevel: number;
  showRuler: boolean;
  showGrid: boolean;
  showSnapGuides: boolean;
  showNotesPane: boolean;

  // Modals & Slideshow
  isCommandPaletteOpen: boolean;
  isFindReplaceOpen: boolean;
  isInsertImageOpen: boolean;
  isInsertChartOpen: boolean;
  isInsertTableOpen: boolean;
  isShortcutsOpen: boolean;
  isSlideshowOpen: boolean;
  isPresenterView: boolean;
  slideshowStartIndex: number;
  isSaving: boolean;

  // Actions
  setUiSkin: (skin: SlidesUiSkin) => void;
  setActiveRibbonTab: (tab: SlidesRibbonTab) => void;
  toggleRibbonCollapsed: () => void;
  openBackstage: (section?: MasterSlidesState['backstageSection']) => void;
  closeBackstage: () => void;
  setViewMode: (mode: SlidesViewMode) => void;
  setInspectorTab: (tab: SlidesInspectorTab) => void;
  setZoomLevel: (zoom: number) => void;
  toggleRuler: () => void;
  toggleGrid: () => void;
  toggleSnapGuides: () => void;
  toggleNotesPane: () => void;

  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsFindReplaceOpen: (open: boolean) => void;
  setIsInsertImageOpen: (open: boolean) => void;
  setIsInsertChartOpen: (open: boolean) => void;
  setIsInsertTableOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;
  startSlideshow: (fromCurrent?: boolean, presenterMode?: boolean) => void;
  stopSlideshow: () => void;

  // Deck tab operations
  setActiveTabId: (id: string) => void;
  openNewDeck: (templateId?: string, customTitle?: string) => void;
  openImportedDeck: (title: string, slides: SlideItem[], fileId?: string | null, themeId?: string) => void;
  closeTab: (id: string) => void;
  updateDeckTitle: (title: string) => void;
  saveDeck: () => Promise<void>;

  // Undo / Redo
  undo: () => void;
  redo: () => void;

  // Slide CRUD & Navigation
  setActiveSlideId: (slideId: string) => void;
  addSlide: (layout?: SlideLayoutId, afterCurrent?: boolean) => void;
  duplicateSlide: (slideId?: string) => void;
  deleteSlide: (slideId?: string) => void;
  reorderSlides: (fromIndex: number, toIndex: number) => void;
  applyLayoutToSlide: (layout: SlideLayoutId) => void;
  toggleHideSlide: (slideId?: string) => void;
  updateSlideNotes: (notes: string) => void;
  setSlideTransition: (transition: Partial<SlideTransitionConfig>, applyToAll?: boolean) => void;
  setSlideBackground: (bg: Partial<SlideBackground>, applyToAll?: boolean) => void;

  // Theme & Aspect ratio
  applyThemeToAll: (themeId: string) => void;
  setAspectRatio: (ratio: SlideAspectRatio) => void;

  // Element selection, creation & transforms
  selectElement: (elementId: string | null) => void;
  addElement: (element: Omit<SlideElement, 'id' | 'zIndex'>) => void;
  updateElement: (elementId: string, patch: Partial<SlideElement>, skipHistory?: boolean) => void;
  updateElementStyle: (elementId: string, stylePatch: Partial<SlideElement['style']>, skipHistory?: boolean) => void;
  deleteElement: (elementId?: string) => void;
  duplicateElement: (elementId?: string) => void;
  bringElementForward: (elementId: string) => void;
  sendElementBackward: (elementId: string) => void;
  alignElementCenter: (elementId: string, axis: 'x' | 'y' | 'both') => void;

  // Comments
  addComment: (text: string) => void;
  toggleResolveComment: (commentId: string) => void;
  deleteComment: (commentId: string) => void;
  replaceTextInDeck: (findText: string, replaceWith: string) => number;
}

const cloneSlides = (slides: SlideItem[]): SlideItem[] => JSON.parse(JSON.stringify(slides));

const pushDeckMutation = (
  state: MasterSlidesState,
  mutator: (tab: PresentationDeckTab) => Partial<PresentationDeckTab>,
  recordHistory: boolean = true
): Partial<MasterSlidesState> => {
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== state.activeTabId) return tab;
    const historyPast = recordHistory
      ? [...tab.historyPast.slice(-29), cloneSlides(tab.slides)]
      : tab.historyPast;
    const updated = {
      ...tab,
      ...mutator(tab),
      historyPast,
      historyFuture: recordHistory ? [] : tab.historyFuture,
      isDirty: true,
    };
    return updated;
  });

  // Best-effort draft autosave
  try {
    const active = tabs.find((t) => t.id === state.activeTabId);
    if (active) {
      localStorage.setItem(
        STORAGE_DECK_DRAFT_KEY,
        JSON.stringify({ title: active.title, themeId: active.themeId, slides: active.slides, aspectRatio: active.aspectRatio })
      );
    }
  } catch {
    // ignore storage quota errors
  }

  return { tabs };
};

const defaultInitialDeck = createInitialDeck('series-a-pitch');

export const useMasterSlidesStore = create<MasterSlidesState>((set, get) => ({
  tabs: [defaultInitialDeck],
  activeTabId: defaultInitialDeck.id,
  selectedElementId: null,

  uiSkin: getInitialSkin(),
  activeRibbonTab: 'home',
  isRibbonCollapsed: false,
  isBackstageOpen: false,
  backstageSection: 'info',
  viewMode: 'normal',
  inspectorTab: 'none',
  zoomLevel: 100,
  showRuler: true,
  showGrid: false,
  showSnapGuides: true,
  showNotesPane: true,

  isCommandPaletteOpen: false,
  isFindReplaceOpen: false,
  isInsertImageOpen: false,
  isInsertChartOpen: false,
  isInsertTableOpen: false,
  isShortcutsOpen: false,
  isSlideshowOpen: false,
  isPresenterView: false,
  slideshowStartIndex: 0,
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
    if (tab === 'menu') {
      set({ isBackstageOpen: true });
      return;
    }
    set({ activeRibbonTab: tab, isRibbonCollapsed: false });
  },

  toggleRibbonCollapsed: () => set((s) => ({ isRibbonCollapsed: !s.isRibbonCollapsed })),
  openBackstage: (section = 'info') => set({ isBackstageOpen: true, backstageSection: section }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  setViewMode: (viewMode) => set({ viewMode }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setZoomLevel: (zoom) => set({ zoomLevel: Math.max(35, Math.min(200, zoom)) }),
  toggleRuler: () => set((s) => ({ showRuler: !s.showRuler })),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnapGuides: () => set((s) => ({ showSnapGuides: !s.showSnapGuides })),
  toggleNotesPane: () => set((s) => ({ showNotesPane: !s.showNotesPane })),

  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsFindReplaceOpen: (open) => set({ isFindReplaceOpen: open }),
  setIsInsertImageOpen: (open) => set({ isInsertImageOpen: open }),
  setIsInsertChartOpen: (open) => set({ isInsertChartOpen: open }),
  setIsInsertTableOpen: (open) => set({ isInsertTableOpen: open }),
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),

  startSlideshow: (fromCurrent = false, presenterMode = false) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === state.activeTabId);
    if (!tab) return;
    const idx = fromCurrent
      ? Math.max(0, tab.slides.findIndex((s) => s.id === tab.activeSlideId))
      : 0;
    set({
      isSlideshowOpen: true,
      isPresenterView: presenterMode,
      slideshowStartIndex: idx,
      selectedElementId: null,
    });
  },
  stopSlideshow: () => set({ isSlideshowOpen: false, isPresenterView: false }),

  setActiveTabId: (id) => set({ activeTabId: id, selectedElementId: null }),

  openNewDeck: (templateId = 'series-a-pitch', customTitle) => {
    const newTab = createInitialDeck(templateId, customTitle);
    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: newTab.id,
      selectedElementId: null,
      isBackstageOpen: false,
      activeRibbonTab: 'home',
    }));
  },

  openImportedDeck: (title, slides, fileId = null, themeId = 'swiss-light') => {
    const safeSlides = slides.length > 0 ? slides : [createSlideFromLayout('title', SLIDE_THEMES[0], 1)];
    const deck: PresentationDeckTab = {
      id: genSlideId('deck'),
      fileId,
      title: title || 'Imported Presentation',
      themeId,
      aspectRatio: '16:9',
      slides: safeSlides,
      activeSlideId: safeSlides[0].id,
      comments: [],
      historyPast: [],
      historyFuture: [],
      isDirty: false,
      lastSavedAt: fileId ? new Date().toISOString() : null,
      author: 'Master Cloud User',
    };
    set((s) => ({
      tabs: [...s.tabs, deck],
      activeTabId: deck.id,
      selectedElementId: null,
      isBackstageOpen: false,
    }));
  },

  closeTab: (id) => {
    const state = get();
    if (state.tabs.length <= 1) {
      const fresh = createInitialDeck('blank-deck');
      set({ tabs: [fresh], activeTabId: fresh.id, selectedElementId: null });
      return;
    }
    const remaining = state.tabs.filter((t) => t.id !== id);
    const nextActive = state.activeTabId === id ? remaining[remaining.length - 1].id : state.activeTabId;
    set({ tabs: remaining, activeTabId: nextActive, selectedElementId: null });
  },

  updateDeckTitle: (title) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, title, isDirty: true } : t)),
    })),

  saveDeck: async () => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === state.activeTabId);
    if (!tab) return;
    set({ isSaving: true });
    try {
      const payload = JSON.stringify({
        format: 'mslide',
        version: '1.0',
        title: tab.title,
        themeId: tab.themeId,
        aspectRatio: tab.aspectRatio,
        slides: tab.slides,
        comments: tab.comments,
        updatedAt: new Date().toISOString(),
      });
      localStorage.setItem(STORAGE_DECK_DRAFT_KEY, payload);

      // Sync to Master Cloud if fileId already exists or via File upload API
      if (tab.fileId) {
        const blob = new Blob([payload], { type: 'application/x-master-slide' });
        await api.uploadFile(new File([blob], `${tab.title.trim() || 'Presentation'}.mslide`, { type: 'application/x-master-slide' }), null);
      }

      set((s) => ({
        isSaving: false,
        tabs: s.tabs.map((t) =>
          t.id === tab.id ? { ...t, isDirty: false, lastSavedAt: new Date().toISOString() } : t
        ),
      }));
    } catch {
      set({ isSaving: false });
    }
  },

  undo: () =>
    set((s) => {
      const tabs = s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId || tab.historyPast.length === 0) return tab;
        const previous = tab.historyPast[tab.historyPast.length - 1];
        const nextPast = tab.historyPast.slice(0, -1);
        const stillHasActive = previous.some((sl) => sl.id === tab.activeSlideId);
        return {
          ...tab,
          slides: previous,
          activeSlideId: stillHasActive ? tab.activeSlideId : previous[0]?.id || '',
          historyPast: nextPast,
          historyFuture: [cloneSlides(tab.slides), ...tab.historyFuture].slice(0, 30),
          isDirty: true,
        };
      });
      return { tabs, selectedElementId: null };
    }),

  redo: () =>
    set((s) => {
      const tabs = s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId || tab.historyFuture.length === 0) return tab;
        const next = tab.historyFuture[0];
        const remainingFuture = tab.historyFuture.slice(1);
        const stillHasActive = next.some((sl) => sl.id === tab.activeSlideId);
        return {
          ...tab,
          slides: next,
          activeSlideId: stillHasActive ? tab.activeSlideId : next[0]?.id || '',
          historyPast: [...tab.historyPast, cloneSlides(tab.slides)].slice(-30),
          historyFuture: remainingFuture,
          isDirty: true,
        };
      });
      return { tabs, selectedElementId: null };
    }),

  setActiveSlideId: (slideId) =>
    set((s) => ({
      selectedElementId: null,
      activeRibbonTab: s.activeRibbonTab === 'shape-format' ? 'home' : s.activeRibbonTab,
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, activeSlideId: slideId } : t)),
    })),

  addSlide: (layout = 'title-content', afterCurrent = true) =>
    set((s) => {
      let createdSlideId = '';
      const updated = pushDeckMutation(s, (tab) => {
        const theme = getSlideThemeById(tab.themeId);
        const curIdx = tab.slides.findIndex((sl) => sl.id === tab.activeSlideId);
        const insertIdx = afterCurrent && curIdx >= 0 ? curIdx + 1 : tab.slides.length;
        const newSlide = createSlideFromLayout(layout, theme, insertIdx + 1);
        createdSlideId = newSlide.id;
        const slides = [...tab.slides];
        slides.splice(insertIdx, 0, newSlide);
        return { slides, activeSlideId: newSlide.id };
      });
      return { ...updated, selectedElementId: null, activeRibbonTab: 'home' };
    }),

  duplicateSlide: (slideId) =>
    set((s) => {
      const updated = pushDeckMutation(s, (tab) => {
        const targetId = slideId || tab.activeSlideId;
        const idx = tab.slides.findIndex((sl) => sl.id === targetId);
        if (idx < 0) return {};
        const copy: SlideItem = cloneSlides([tab.slides[idx]])[0];
        copy.id = genSlideId('slide');
        copy.title = `${copy.title} (Copy)`;
        copy.elements = copy.elements.map((el) => ({ ...el, id: genSlideId('el') }));
        const slides = [...tab.slides];
        slides.splice(idx + 1, 0, copy);
        return { slides, activeSlideId: copy.id };
      });
      return { ...updated, selectedElementId: null };
    }),

  deleteSlide: (slideId) =>
    set((s) => {
      const updated = pushDeckMutation(s, (tab) => {
        if (tab.slides.length <= 1) return {};
        const targetId = slideId || tab.activeSlideId;
        const idx = tab.slides.findIndex((sl) => sl.id === targetId);
        const slides = tab.slides.filter((sl) => sl.id !== targetId);
        const nextIdx = Math.max(0, Math.min(slides.length - 1, idx));
        const nextActive = tab.activeSlideId === targetId ? slides[nextIdx].id : tab.activeSlideId;
        return { slides, activeSlideId: nextActive };
      });
      return { ...updated, selectedElementId: null };
    }),

  reorderSlides: (fromIndex, toIndex) =>
    set((s) =>
      pushDeckMutation(s, (tab) => {
        if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= tab.slides.length || toIndex >= tab.slides.length) {
          return {};
        }
        const slides = [...tab.slides];
        const [moved] = slides.splice(fromIndex, 1);
        slides.splice(toIndex, 0, moved);
        return { slides };
      })
    ),

  applyLayoutToSlide: (layout) =>
    set((s) => {
      const updated = pushDeckMutation(s, (tab) => {
        const theme = getSlideThemeById(tab.themeId);
        const idx = tab.slides.findIndex((sl) => sl.id === tab.activeSlideId);
        if (idx < 0) return {};
        const templateSlide = createSlideFromLayout(layout, theme, idx + 1);
        const slides = tab.slides.map((sl) =>
          sl.id === tab.activeSlideId
            ? { ...sl, layout, elements: templateSlide.elements }
            : sl
        );
        return { slides };
      });
      return { ...updated, selectedElementId: null };
    }),

  toggleHideSlide: (slideId) =>
    set((s) =>
      pushDeckMutation(s, (tab) => {
        const targetId = slideId || tab.activeSlideId;
        return {
          slides: tab.slides.map((sl) =>
            sl.id === targetId ? { ...sl, hidden: !sl.hidden } : sl
          ),
        };
      })
    ),

  updateSlideNotes: (notes) =>
    set((s) =>
      pushDeckMutation(
        s,
        (tab) => ({
          slides: tab.slides.map((sl) =>
            sl.id === tab.activeSlideId ? { ...sl, notes } : sl
          ),
        }),
        false
      )
    ),

  setSlideTransition: (transition, applyToAll = false) =>
    set((s) =>
      pushDeckMutation(s, (tab) => ({
        slides: tab.slides.map((sl) =>
          applyToAll || sl.id === tab.activeSlideId
            ? { ...sl, transition: { ...sl.transition, ...transition } }
            : sl
        ),
      }))
    ),

  setSlideBackground: (bg, applyToAll = false) =>
    set((s) =>
      pushDeckMutation(s, (tab) => ({
        slides: tab.slides.map((sl) =>
          applyToAll || sl.id === tab.activeSlideId
            ? { ...sl, background: { ...sl.background, ...bg } }
            : sl
        ),
      }))
    ),

  applyThemeToAll: (themeId) =>
    set((s) => {
      const nextTheme = getSlideThemeById(themeId);
      return pushDeckMutation(s, (tab) => {
        const prevTheme = getSlideThemeById(tab.themeId);
        const slides = tab.slides.map((sl) => ({
          ...sl,
          background: {
            ...sl.background,
            mode: 'theme' as const,
            color: nextTheme.bgColor,
            gradient: nextTheme.bgGradient,
          },
          elements: sl.elements.map((el) => {
            const wasHeadingColor = el.style.color?.toLowerCase() === prevTheme.titleColor.toLowerCase();
            const wasBodyColor = el.style.color?.toLowerCase() === prevTheme.bodyColor.toLowerCase();
            const wasMutedColor = el.style.color?.toLowerCase() === prevTheme.mutedColor.toLowerCase();
            const wasAccentBg = el.style.backgroundColor?.toLowerCase() === prevTheme.accentColor.toLowerCase();
            const wasSurfaceBg = el.style.backgroundColor?.toLowerCase() === prevTheme.surfaceColor.toLowerCase();
            return {
              ...el,
              style: {
                ...el.style,
                color: wasHeadingColor
                  ? nextTheme.titleColor
                  : wasBodyColor
                  ? nextTheme.bodyColor
                  : wasMutedColor
                  ? nextTheme.mutedColor
                  : el.style.color,
                backgroundColor: wasAccentBg
                  ? nextTheme.accentColor
                  : wasSurfaceBg
                  ? nextTheme.surfaceColor
                  : el.style.backgroundColor,
              },
            };
          }),
        }));
        return { themeId, slides };
      });
    }),

  setAspectRatio: (aspectRatio) =>
    set((s) =>
      pushDeckMutation(s, () => ({ aspectRatio }))
    ),

  selectElement: (elementId) =>
    set((s) => ({
      selectedElementId: elementId,
      activeRibbonTab:
        elementId === null && s.activeRibbonTab === 'shape-format'
          ? 'home'
          : s.activeRibbonTab,
    })),

  addElement: (element) =>
    set((s) => {
      const newId = genSlideId('el');
      const updated = pushDeckMutation(s, (tab) => {
        const slides = tab.slides.map((sl) => {
          if (sl.id !== tab.activeSlideId) return sl;
          const maxZ = sl.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
          return {
            ...sl,
            elements: [...sl.elements, { ...element, id: newId, zIndex: maxZ + 1 }],
          };
        });
        return { slides };
      });
      return { ...updated, selectedElementId: newId };
    }),

  updateElement: (elementId, patch, skipHistory = false) =>
    set((s) =>
      pushDeckMutation(
        s,
        (tab) => ({
          slides: tab.slides.map((sl) =>
            sl.id === tab.activeSlideId
              ? {
                  ...sl,
                  elements: sl.elements.map((el) =>
                    el.id === elementId ? { ...el, ...patch } : el
                  ),
                }
              : sl
          ),
        }),
        !skipHistory
      )
    ),

  updateElementStyle: (elementId, stylePatch, skipHistory = false) =>
    set((s) =>
      pushDeckMutation(
        s,
        (tab) => ({
          slides: tab.slides.map((sl) =>
            sl.id === tab.activeSlideId
              ? {
                  ...sl,
                  elements: sl.elements.map((el) =>
                    el.id === elementId
                      ? { ...el, style: { ...el.style, ...stylePatch } }
                      : el
                  ),
                }
              : sl
          ),
        }),
        !skipHistory
      )
    ),

  deleteElement: (elementId) =>
    set((s) => {
      const target = elementId || s.selectedElementId;
      if (!target) return {};
      const updated = pushDeckMutation(s, (tab) => ({
        slides: tab.slides.map((sl) =>
          sl.id === tab.activeSlideId
            ? { ...sl, elements: sl.elements.filter((el) => el.id !== target) }
            : sl
        ),
      }));
      return {
        ...updated,
        selectedElementId: s.selectedElementId === target ? null : s.selectedElementId,
        activeRibbonTab: s.activeRibbonTab === 'shape-format' ? 'home' : s.activeRibbonTab,
      };
    }),

  duplicateElement: (elementId) =>
    set((s) => {
      const target = elementId || s.selectedElementId;
      if (!target) return {};
      const newId = genSlideId('el');
      const updated = pushDeckMutation(s, (tab) => ({
        slides: tab.slides.map((sl) => {
          if (sl.id !== tab.activeSlideId) return sl;
          const orig = sl.elements.find((e) => e.id === target);
          if (!orig) return sl;
          const maxZ = sl.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
          const copy: SlideElement = {
            ...JSON.parse(JSON.stringify(orig)),
            id: newId,
            x: Math.min(820, orig.x + 24),
            y: Math.min(460, orig.y + 24),
            zIndex: maxZ + 1,
          };
          return { ...sl, elements: [...sl.elements, copy] };
        }),
      }));
      return { ...updated, selectedElementId: newId };
    }),

  bringElementForward: (elementId) =>
    set((s) =>
      pushDeckMutation(s, (tab) => ({
        slides: tab.slides.map((sl) => {
          if (sl.id !== tab.activeSlideId) return sl;
          const maxZ = sl.elements.reduce((m, e) => Math.max(m, e.zIndex), 1);
          return {
            ...sl,
            elements: sl.elements.map((el) =>
              el.id === elementId ? { ...el, zIndex: maxZ + 1 } : el
            ),
          };
        }),
      }))
    ),

  sendElementBackward: (elementId) =>
    set((s) =>
      pushDeckMutation(s, (tab) => ({
        slides: tab.slides.map((sl) => {
          if (sl.id !== tab.activeSlideId) return sl;
          const minZ = sl.elements.reduce((m, e) => Math.min(m, e.zIndex), 1);
          return {
            ...sl,
            elements: sl.elements.map((el) =>
              el.id === elementId ? { ...el, zIndex: Math.max(0, minZ - 1) } : el
            ),
          };
        }),
      }))
    ),

  alignElementCenter: (elementId, axis) =>
    set((s) =>
      pushDeckMutation(s, (tab) => {
        const canvasH = tab.aspectRatio === '4:3' ? 720 : 540;
        return {
          slides: tab.slides.map((sl) =>
            sl.id === tab.activeSlideId
              ? {
                  ...sl,
                  elements: sl.elements.map((el) => {
                    if (el.id !== elementId) return el;
                    return {
                      ...el,
                      x: axis === 'x' || axis === 'both' ? Math.round((960 - el.width) / 2) : el.x,
                      y: axis === 'y' || axis === 'both' ? Math.round((canvasH - el.height) / 2) : el.y,
                    };
                  }),
                }
              : sl
          ),
        };
      })
    ),

  addComment: (text) =>
    set((s) => ({
      tabs: s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId) return tab;
        return {
          ...tab,
          comments: [
            ...tab.comments,
            {
              id: genSlideId('cmt'),
              slideId: tab.activeSlideId,
              author: tab.author,
              text,
              createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              resolved: false,
            },
          ],
          isDirty: true,
        };
      }),
    })),

  toggleResolveComment: (commentId) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === s.activeTabId
          ? {
              ...tab,
              comments: tab.comments.map((c) =>
                c.id === commentId ? { ...c, resolved: !c.resolved } : c
              ),
            }
          : tab
      ),
    })),

  deleteComment: (commentId) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === s.activeTabId
          ? { ...tab, comments: tab.comments.filter((c) => c.id !== commentId) }
          : tab
      ),
    })),

  replaceTextInDeck: (findText, replaceWith) => {
    const query = findText.trim();
    if (!query) return 0;
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let hitCount = 0;
    let firstSlideHit: string | null = null;
    set((s) =>
      pushDeckMutation(s, (tab) => {
        const slides = tab.slides.map((sl) => ({
          ...sl,
          elements: sl.elements.map((el) => {
            if (!el.text) return el;
            const matches = el.text.match(regex);
            if (!matches) return el;
            hitCount += matches.length;
            if (!firstSlideHit) firstSlideHit = sl.id;
            return { ...el, text: el.text.replace(regex, replaceWith) };
          }),
        }));
        return { slides, activeSlideId: firstSlideHit || tab.activeSlideId };
      })
    );
    return hitCount;
  },
}));
