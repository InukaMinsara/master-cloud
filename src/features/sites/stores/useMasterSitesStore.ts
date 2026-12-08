import { create } from 'zustand';
import {
  MasterSiteDocumentTab,
  SiteModeView,
  SiteNavLayout,
  SitePage,
  SiteSection,
  SiteSectionProps,
  SiteSectionType,
  SiteViewportMode,
  SitesRibbonTab,
  SitesUiSkin,
} from '../types';
import {
  createSectionPreset,
  genSiteId,
  SITE_TEMPLATES,
} from '../sitesThemes';
import { api } from '@/services/api';

const STORAGE_SKIN_KEY = 'master_sites_ui_skin';
const STORAGE_DRAFT_KEY = 'master_sites_autosave_v1';

const getInitialSkin = (): SitesUiSkin => {
  try {
    const raw = localStorage.getItem(STORAGE_SKIN_KEY);
    if (raw === 'wps-teal' || raw === 'wps-light' || raw === 'wps-dark' || raw === 'app') {
      return raw;
    }
  } catch {
    // ignore storage restriction
  }
  return 'wps-teal';
};

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'my-site'
  );
}

const createInitialSite = (
  templateId: string = 'saas-launch',
  customTitle?: string,
  author: string = 'Master Cloud User'
): MasterSiteDocumentTab => {
  const tpl = SITE_TEMPLATES.find((t) => t.id === templateId) || SITE_TEMPLATES[0];
  const pages = tpl.buildPages(customTitle);
  const title = customTitle || tpl.name;
  return {
    id: genSiteId('site'),
    fileId: null,
    title,
    slug: slugify(title),
    faviconEmoji: '🌐',
    navLayout: tpl.navLayout,
    themeId: tpl.themeId,
    seoTitle: title,
    seoDescription: tpl.description,
    footerText: `© ${new Date().getFullYear()} ${title} · Built with Master Sites`,
    showFooter: true,
    pages,
    activePageId: pages[0]?.id || '',
    isPublished: false,
    publishedAt: null,
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author,
  };
};

function clonePages(pages: SitePage[]): SitePage[] {
  return JSON.parse(JSON.stringify(pages));
}

function withActivePageUpdate(
  site: MasterSiteDocumentTab,
  updater: (pg: SitePage) => SitePage,
  recordHistory = true
): MasterSiteDocumentTab {
  const past = recordHistory ? [...site.historyPast.slice(-39), clonePages(site.pages)] : site.historyPast;
  return {
    ...site,
    pages: site.pages.map((p) => (p.id === site.activePageId ? updater(p) : p)),
    historyPast: past,
    historyFuture: recordHistory ? [] : site.historyFuture,
    isDirty: true,
  };
}

interface MasterSitesState {
  tabs: MasterSiteDocumentTab[];
  activeTabId: string;
  selectedSectionId: string | null;

  uiSkin: SitesUiSkin;
  activeRibbonTab: SitesRibbonTab;
  isRibbonCollapsed: boolean;
  leftTab: 'insert' | 'pages';
  viewportMode: SiteViewportMode;
  modeView: SiteModeView;

  isBackstageOpen: boolean;
  backstageSection: 'info' | 'new' | 'open' | 'themes' | 'export';
  isPublishModalOpen: boolean;
  isExportModalOpen: boolean;
  isCommandPaletteOpen: boolean;
  isShortcutsOpen: boolean;
  isSaving: boolean;

  setUiSkin: (skin: SitesUiSkin) => void;
  setActiveRibbonTab: (tab: SitesRibbonTab) => void;
  toggleRibbonCollapsed: () => void;
  setLeftTab: (tab: 'insert' | 'pages') => void;
  setViewportMode: (mode: SiteViewportMode) => void;
  setModeView: (view: SiteModeView) => void;

  openBackstage: (section?: MasterSitesState['backstageSection']) => void;
  closeBackstage: () => void;
  setIsPublishModalOpen: (open: boolean) => void;
  setIsExportModalOpen: (open: boolean) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;

  setActiveTabId: (id: string) => void;
  openNewSite: (templateId?: string, customTitle?: string) => void;
  openImportedSite: (data: any, fileId?: string | null, fallbackTitle?: string) => void;
  closeTab: (id: string) => void;
  updateSiteMeta: (
    patch: Partial<
      Pick<
        MasterSiteDocumentTab,
        | 'title'
        | 'slug'
        | 'faviconEmoji'
        | 'navLayout'
        | 'themeId'
        | 'seoTitle'
        | 'seoDescription'
        | 'footerText'
        | 'showFooter'
      >
    >
  ) => void;
  publishSite: () => void;
  saveSite: () => Promise<void>;

  switchPage: (pageId: string) => void;
  switchPageBySlug: (slug: string) => void;
  addPage: (title?: string) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  updatePageMeta: (pageId: string, patch: Partial<Pick<SitePage, 'title' | 'slug' | 'showInNav' | 'seoDescription'>>) => void;

  selectSection: (sectionId: string | null) => void;
  addSection: (type: SiteSectionType, insertAfterId?: string | null) => string;
  updateSection: (sectionId: string, patch: Partial<Pick<SiteSection, 'label' | 'visible'>>) => void;
  updateSectionProps: (sectionId: string, propsPatch: Partial<SiteSectionProps>) => void;
  duplicateSection: (sectionId: string) => void;
  deleteSection: (sectionId: string) => void;
  moveSection: (sectionId: string, direction: 'up' | 'down') => void;

  undo: () => void;
  redo: () => void;
}

export const useMasterSitesStore = create<MasterSitesState>((set, get) => ({
  tabs: [createInitialSite('saas-launch')],
  activeTabId: '',
  selectedSectionId: null,

  uiSkin: getInitialSkin(),
  activeRibbonTab: 'home',
  isRibbonCollapsed: false,
  leftTab: 'insert',
  viewportMode: 'desktop',
  modeView: 'editor',

  isBackstageOpen: false,
  backstageSection: 'info',
  isPublishModalOpen: false,
  isExportModalOpen: false,
  isCommandPaletteOpen: false,
  isShortcutsOpen: false,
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
  setLeftTab: (leftTab) => set({ leftTab }),
  setViewportMode: (viewportMode) => set({ viewportMode }),
  setModeView: (modeView) => set({ modeView, selectedSectionId: null }),

  openBackstage: (section = 'info') => set({ isBackstageOpen: true, backstageSection: section }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  setIsPublishModalOpen: (open) => set({ isPublishModalOpen: open }),
  setIsExportModalOpen: (open) => set({ isExportModalOpen: open }),
  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),

  setActiveTabId: (id) => set({ activeTabId: id, selectedSectionId: null }),

  openNewSite: (templateId = 'saas-launch', customTitle) => {
    const newSite = createInitialSite(templateId, customTitle);
    set((s) => ({
      tabs: [...s.tabs, newSite],
      activeTabId: newSite.id,
      selectedSectionId: newSite.pages[0]?.sections[0]?.id || null,
      isBackstageOpen: false,
      modeView: 'editor',
    }));
  },

  openImportedSite: (data, fileId = null, fallbackTitle = 'Imported Website') => {
    const pages: SitePage[] =
      Array.isArray(data?.pages) && data.pages.length > 0
        ? data.pages
        : SITE_TEMPLATES[0].buildPages(fallbackTitle);
    const title = data?.title || fallbackTitle;
    const loaded: MasterSiteDocumentTab = {
      id: genSiteId('site'),
      fileId,
      title,
      slug: data?.slug || slugify(title),
      faviconEmoji: data?.faviconEmoji || '🌐',
      navLayout: (data?.navLayout as SiteNavLayout) || 'top',
      themeId: data?.themeId || 'ocean-modern',
      seoTitle: data?.seoTitle || title,
      seoDescription: data?.seoDescription || '',
      footerText: data?.footerText || `© ${new Date().getFullYear()} ${title}`,
      showFooter: data?.showFooter ?? true,
      pages,
      activePageId: pages[0].id,
      isPublished: Boolean(data?.isPublished),
      publishedAt: data?.publishedAt || null,
      historyPast: [],
      historyFuture: [],
      isDirty: false,
      lastSavedAt: fileId ? new Date().toISOString() : null,
      author: data?.author || 'Master Cloud User',
    };
    set((s) => ({
      tabs: [...s.tabs, loaded],
      activeTabId: loaded.id,
      selectedSectionId: loaded.pages[0]?.sections[0]?.id || null,
      isBackstageOpen: false,
      modeView: 'editor',
    }));
  },

  closeTab: (id) => {
    const s = get();
    if (s.tabs.length <= 1) {
      const fresh = createInitialSite('blank-site', 'Untitled Site');
      set({ tabs: [fresh], activeTabId: fresh.id, selectedSectionId: fresh.pages[0]?.sections[0]?.id || null });
      return;
    }
    const remaining = s.tabs.filter((t) => t.id !== id);
    const active = s.activeTabId || s.tabs[0]?.id;
    const nextActive = active === id ? remaining[remaining.length - 1].id : active;
    set({ tabs: remaining, activeTabId: nextActive, selectedSectionId: null });
  },

  updateSiteMeta: (patch) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, ...patch, isDirty: true } : t)),
      };
    }),

  publishSite: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? { ...t, isPublished: true, publishedAt: new Date().toISOString(), isDirty: false }
            : t
        ),
      };
    }),

  saveSite: async () => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const site = s.tabs.find((t) => t.id === activeId);
    if (!site) return;
    set({ isSaving: true });
    try {
      const payload = JSON.stringify(
        {
          format: 'msite',
          version: '1.0',
          title: site.title,
          slug: site.slug,
          faviconEmoji: site.faviconEmoji,
          navLayout: site.navLayout,
          themeId: site.themeId,
          seoTitle: site.seoTitle,
          seoDescription: site.seoDescription,
          footerText: site.footerText,
          showFooter: site.showFooter,
          pages: site.pages,
          isPublished: site.isPublished,
          publishedAt: site.publishedAt,
          author: site.author,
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
      const blob = new Blob([payload], { type: 'application/x-master-site' });
      const fileName = `${site.title.trim() || 'Untitled Site'}.msite`;
      const uploaded = await api.uploadFile(
        new File([blob], fileName, { type: 'application/x-master-site' }),
        null
      );
      set((st) => ({
        isSaving: false,
        tabs: st.tabs.map((t) =>
          t.id === site.id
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
        selectedSectionId: null,
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, activePageId: pageId } : t)),
      };
    }),

  switchPageBySlug: (slug) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      const clean = slug.replace(/^\/+/, '').toLowerCase();
      return {
        selectedSectionId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          const hit = t.pages.find((p) => p.slug.toLowerCase() === clean);
          return hit ? { ...t, activePageId: hit.id } : t;
        }),
      };
    }),

  addPage: (title) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedSectionId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          const nextTitle = title || `Page ${t.pages.length + 1}`;
          const newPage: SitePage = {
            id: genSiteId('pg'),
            slug: slugify(nextTitle),
            title: nextTitle,
            showInNav: true,
            seoDescription: `${nextTitle} section`,
            sections: [createSectionPreset('rich-text')],
          };
          return {
            ...t,
            historyPast: [...t.historyPast.slice(-39), clonePages(t.pages)],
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
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId) return t;
          const target = t.pages.find((p) => p.id === pageId);
          if (!target) return t;
          const copy: SitePage = {
            ...clonePages([target])[0],
            id: genSiteId('pg'),
            title: `${target.title} Copy`,
            slug: `${target.slug}-copy`,
          };
          copy.sections = copy.sections.map((sec) => ({ ...sec, id: genSiteId('sec') }));
          return {
            ...t,
            historyPast: [...t.historyPast.slice(-39), clonePages(t.pages)],
            historyFuture: [],
            pages: [...t.pages, copy],
            activePageId: copy.id,
            isDirty: true,
          };
        }),
      };
    }),

  deletePage: (pageId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedSectionId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.pages.length <= 1) return t;
          const nextPages = t.pages.filter((p) => p.id !== pageId);
          return {
            ...t,
            historyPast: [...t.historyPast.slice(-39), clonePages(t.pages)],
            historyFuture: [],
            pages: nextPages,
            activePageId: t.activePageId === pageId ? nextPages[0].id : t.activePageId,
            isDirty: true,
          };
        }),
      };
    }),

  updatePageMeta: (pageId, patch) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                pages: t.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)),
                isDirty: true,
              }
            : t
        ),
      };
    }),

  selectSection: (sectionId) => set({ selectedSectionId: sectionId }),

  addSection: (type, insertAfterId = null) => {
    const newSec = createSectionPreset(type);
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedSectionId: newSec.id,
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? withActivePageUpdate(t, (pg) => {
                if (!insertAfterId) {
                  return { ...pg, sections: [...pg.sections, newSec] };
                }
                const idx = pg.sections.findIndex((x) => x.id === insertAfterId);
                if (idx === -1) return { ...pg, sections: [...pg.sections, newSec] };
                const copy = [...pg.sections];
                copy.splice(idx + 1, 0, newSec);
                return { ...pg, sections: copy };
              })
            : t
        ),
      };
    });
    return newSec.id;
  },

  updateSection: (sectionId, patch) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? withActivePageUpdate(t, (pg) => ({
                ...pg,
                sections: pg.sections.map((sec) => (sec.id === sectionId ? { ...sec, ...patch } : sec)),
              }))
            : t
        ),
      };
    }),

  updateSectionProps: (sectionId, propsPatch) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? withActivePageUpdate(t, (pg) => ({
                ...pg,
                sections: pg.sections.map((sec) =>
                  sec.id === sectionId ? { ...sec, props: { ...sec.props, ...propsPatch } } : sec
                ),
              }))
            : t
        ),
      };
    }),

  duplicateSection: (sectionId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      let duplicatedId: string | null = null;
      const nextTabs = s.tabs.map((t) =>
        t.id === activeId
          ? withActivePageUpdate(t, (pg) => {
              const idx = pg.sections.findIndex((sec) => sec.id === sectionId);
              if (idx === -1) return pg;
              const copy: SiteSection = JSON.parse(JSON.stringify(pg.sections[idx]));
              copy.id = genSiteId('sec');
              duplicatedId = copy.id;
              const next = [...pg.sections];
              next.splice(idx + 1, 0, copy);
              return { ...pg, sections: next };
            })
          : t
      );
      return {
        tabs: nextTabs,
        selectedSectionId: duplicatedId || s.selectedSectionId,
      };
    }),

  deleteSection: (sectionId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedSectionId: s.selectedSectionId === sectionId ? null : s.selectedSectionId,
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? withActivePageUpdate(t, (pg) => ({
                ...pg,
                sections: pg.sections.filter((sec) => sec.id !== sectionId),
              }))
            : t
        ),
      };
    }),

  moveSection: (sectionId, direction) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? withActivePageUpdate(t, (pg) => {
                const idx = pg.sections.findIndex((sec) => sec.id === sectionId);
                if (idx === -1) return pg;
                const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
                if (swapIdx < 0 || swapIdx >= pg.sections.length) return pg;
                const next = [...pg.sections];
                const [item] = next.splice(idx, 1);
                next.splice(swapIdx, 0, item);
                return { ...pg, sections: next };
              })
            : t
        ),
      };
    }),

  undo: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedSectionId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.historyPast.length === 0) return t;
          const prev = t.historyPast[t.historyPast.length - 1];
          const nextPast = t.historyPast.slice(0, -1);
          const hasPage = prev.some((p) => p.id === t.activePageId);
          return {
            ...t,
            pages: prev,
            activePageId: hasPage ? t.activePageId : prev[0]?.id || '',
            historyPast: nextPast,
            historyFuture: [clonePages(t.pages), ...t.historyFuture.slice(0, 39)],
            isDirty: true,
          };
        }),
      };
    }),

  redo: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedSectionId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.historyFuture.length === 0) return t;
          const next = t.historyFuture[0];
          const nextFuture = t.historyFuture.slice(1);
          const hasPage = next.some((p) => p.id === t.activePageId);
          return {
            ...t,
            pages: next,
            activePageId: hasPage ? t.activePageId : next[0]?.id || '',
            historyPast: [...t.historyPast.slice(-39), clonePages(t.pages)],
            historyFuture: nextFuture,
            isDirty: true,
          };
        }),
      };
    }),
}));

const initSite = useMasterSitesStore.getState();
if (!initSite.activeTabId && initSite.tabs.length > 0) {
  useMasterSitesStore.setState({
    activeTabId: initSite.tabs[0].id,
    selectedSectionId: initSite.tabs[0].pages[0]?.sections[0]?.id || null,
  });
}
