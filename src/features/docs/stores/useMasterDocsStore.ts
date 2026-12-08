import { create } from 'zustand';
import {
  MasterDocTab,
  DocumentMetadata,
  RibbonTab,
  FindReplaceState,
  ActiveTableContext,
  PageSize,
  PageOrientation,
  PageMargins,
  DocumentHeaderFooter,
  DocumentWatermark,
  DocumentTheme,
  DocumentComment,
  TrackedChange,
  CitationItem,
  DocumentViewMode,
  DocumentColumnCount,
  MailMergeRecipient,
  BackstageTab,
  DrawToolState,
  WpsUiSkin,
  TabStopAlignment,
  PageBorderConfig,
  InkStroke,
  ActiveImageContext,
  ActiveFormattingState,
  MARGIN_PRESETS,
  DOCUMENT_THEMES,
} from '../types';
import { api } from '@/services/api';
import { toast } from 'sonner';

interface MasterDocsStoreState {
  tabs: MasterDocTab[];
  activeTabId: string;
  activeRibbonTab: RibbonTab;
  ribbonMode: 'classic' | 'simplified';
  isRibbonCollapsed: boolean;
  uiSkin: WpsUiSkin;
  zoomLevel: number;
  showRuler: boolean;
  tabStopType: TabStopAlignment;
  paperTheme: 'light' | 'dark' | 'eye-protection' | 'sepia';
  viewMode: DocumentViewMode;
  showNavigationPane: boolean;
  showCommentsSidebar: boolean;
  pendingCommentSelection: string | null;
  showFormattingMarks: boolean;
  showGridlines: boolean;
  isSaving: boolean;
  autosaveEnabled: boolean;
  trackChangesEnabled: boolean;
  activeTable: ActiveTableContext;
  activeImage: ActiveImageContext;
  activeFormatting: ActiveFormattingState;
  currentPage: number;
  cursorCoords: { line: number; col: number };
  editingHeaderOrFooterTarget: 'header' | 'footer' | null;
  findReplace: FindReplaceState;

  // Modal Dialog States
  isPropertiesOpen: boolean;
  isInsertImageOpen: boolean;
  isInsertLinkOpen: boolean;
  isSymbolsOpen: boolean;
  isEquationsOpen: boolean;
  isChartOpen: boolean;
  isShapesOpen: boolean;
  isMailMergeOpen: boolean;
  isCitationsOpen: boolean;
  isWatermarkOpen: boolean;
  isProtectOpen: boolean;
  isSpellingOpen: boolean;
  isWordCountOpen: boolean;
  isAboutOpen: boolean;
  isGoToPageOpen: boolean;
  isKeyboardShortcutsOpen: boolean;
  isFontModalOpen: boolean;
  isCommandPaletteOpen: boolean;
  isBookmarkModalOpen: boolean;
  isFootnoteModalOpen: boolean;
  isPageBorderOpen: boolean;
  isCoverPageOpen: boolean;
  isTextToTableOpen: boolean;
  isParagraphModalOpen: boolean;
  isTranslateOpen: boolean;
  isHeaderFooterEditing: boolean;
  activeFontFamily: string;
  activeFontSize: string;
  isBackstageOpen: boolean;
  backstageTab: BackstageTab;
  drawTool: DrawToolState;
  isReadingAloud: boolean;

  // Mail Merge State
  mailMerge: {
    active: boolean;
    recipients: MailMergeRecipient[];
    currentRecordIndex: number;
  };

  recoveredDrafts: Record<string, { content: string; title: string; savedAt: number }>;

  // Actions
  setActiveTabId: (tabId: string) => void;
  openNewDocument: (templateTitle?: string, templateContent?: string) => string;
  openExistingDocument: (fileId: string, fileName: string, content: string) => string;
  closeTab: (tabId: string) => void;
  updateContent: (content: string) => void;
  updateTitle: (title: string) => void;
  setActiveRibbonTab: (tab: RibbonTab) => void;
  setRibbonMode: (mode: 'classic' | 'simplified') => void;
  toggleRibbonMode: () => void;
  toggleRibbonCollapse: () => void;
  setUiSkin: (skin: WpsUiSkin) => void;
  setZoomLevel: (zoom: number) => void;
  toggleRuler: () => void;
  cycleTabStopType: () => void;
  setPaperTheme: (theme: 'light' | 'dark' | 'eye-protection' | 'sepia') => void;
  setViewMode: (mode: DocumentViewMode) => void;
  toggleNavigationPane: () => void;
  toggleCommentsSidebar: () => void;
  setPendingCommentSelection: (text: string | null) => void;
  toggleFormattingMarks: () => void;
  toggleGridlines: () => void;
  toggleTrackChanges: () => void;
  setActiveTable: (context: ActiveTableContext) => void;
  setActiveImage: (context: ActiveImageContext) => void;
  setActiveFormatting: (fmt: Partial<ActiveFormattingState>) => void;
  setCurrentPage: (page: number) => void;
  setCursorCoords: (coords: { line: number; col: number }) => void;
  setEditingHeaderOrFooterTarget: (target: 'header' | 'footer' | null) => void;
  setPageSize: (size: PageSize) => void;
  setOrientation: (orientation: PageOrientation) => void;
  setMargins: (margins: PageMargins) => void;
  setColumns: (cols: DocumentColumnCount) => void;
  setHeaderFooter: (hf: Partial<DocumentHeaderFooter>) => void;
  setWatermark: (wm: Partial<DocumentWatermark>) => void;
  setPageBorder: (border: PageBorderConfig) => void;
  setTheme: (theme: DocumentTheme) => void;
  setProtection: (isProtected: boolean, password?: string) => void;
  setFindReplace: (updates: Partial<FindReplaceState>) => void;

  // Modal open/close actions
  setIsPropertiesOpen: (open: boolean) => void;
  setIsInsertImageOpen: (open: boolean) => void;
  setIsInsertLinkOpen: (open: boolean) => void;
  setIsSymbolsOpen: (open: boolean) => void;
  setIsEquationsOpen: (open: boolean) => void;
  setIsChartOpen: (open: boolean) => void;
  setIsShapesOpen: (open: boolean) => void;
  setIsMailMergeOpen: (open: boolean) => void;
  setIsCitationsOpen: (open: boolean) => void;
  setIsWatermarkOpen: (open: boolean) => void;
  setIsProtectOpen: (open: boolean) => void;
  setIsSpellingOpen: (open: boolean) => void;
  setIsWordCountOpen: (open: boolean) => void;
  setIsAboutOpen: (open: boolean) => void;
  setIsGoToPageOpen: (open: boolean) => void;
  setIsKeyboardShortcutsOpen: (open: boolean) => void;
  setIsFontModalOpen: (open: boolean) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsBookmarkModalOpen: (open: boolean) => void;
  setIsFootnoteModalOpen: (open: boolean) => void;
  setIsPageBorderOpen: (open: boolean) => void;
  setIsCoverPageOpen: (open: boolean) => void;
  setIsTextToTableOpen: (open: boolean) => void;
  setIsParagraphModalOpen: (open: boolean) => void;
  setIsTranslateOpen: (open: boolean) => void;
  setIsHeaderFooterEditing: (editing: boolean) => void;
  setActiveFontFamily: (font: string) => void;
  setActiveFontSize: (size: string) => void;
  openBackstage: (tab?: BackstageTab) => void;
  closeBackstage: () => void;
  setBackstageTab: (tab: BackstageTab) => void;
  setDrawTool: (updates: Partial<DrawToolState>) => void;
  addInkStroke: (stroke: InkStroke) => void;
  removeInkStroke: (id: string) => void;
  clearInkStrokes: () => void;
  setIsReadingAloud: (reading: boolean) => void;

  // Review & Comments actions
  addComment: (selectedText: string, text: string) => void;
  replyComment: (commentId: string, text: string) => void;
  resolveComment: (commentId: string) => void;
  deleteComment: (commentId: string) => void;
  acceptTrackedChange: (id: string) => void;
  rejectTrackedChange: (id: string) => void;
  acceptAllChanges: () => void;
  rejectAllChanges: () => void;

  // Citations actions
  addCitation: (citation: CitationItem) => void;
  deleteCitation: (id: string) => void;

  // Mail Merge actions
  setMailMergeRecipients: (recipients: MailMergeRecipient[]) => void;
  toggleMailMergePreview: () => void;
  nextMailMergeRecord: () => void;
  prevMailMergeRecord: () => void;

  // Storage & undo/redo
  saveDocument: () => Promise<boolean>;
  undo: () => void;
  redo: () => void;
  checkForRecoveredDraft: (tabId: string, fileId?: string) => void;
  restoreRecoveredDraft: (tabId: string) => void;
  discardRecoveredDraft: (tabId: string) => void;
}

const DEFAULT_METADATA: DocumentMetadata = {
  id: '',
  title: 'Untitled Document',
  author: 'Master Cloud User',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  pageSize: 'A4',
  orientation: 'portrait',
  margins: MARGIN_PRESETS.normal,
  columns: 1,
  headerFooter: {
    headerText: '',
    footerText: '',
    showPageNumbers: false,
    pageNumberPosition: 'bottom-right',
    pageNumberFormat: 'page-x-of-y',
    differentFirstPage: false,
  },
  watermark: {
    enabled: false,
    type: 'text',
    text: 'CONFIDENTIAL',
    color: '#94a3b8',
    opacity: 0.15,
    angle: -45,
  },
  theme: DOCUMENT_THEMES[0],
  pageBorder: {
    style: 'none',
    color: '#3b82f6',
    width: 2,
  },
  version: 1,
  tags: ['document'],
  isProtected: false,
};

const SAMPLE_MAIL_MERGE_RECIPIENTS: MailMergeRecipient[] = [
  { FirstName: 'Alexander', LastName: 'Wright', Company: 'Master Cloud Enterprise', Email: 'a.wright@mastercloud.io', City: 'San Francisco' },
  { FirstName: 'Sarah', LastName: 'Connor', Company: 'Cyberdyne Systems', Email: 's.connor@cyberdyne.net', City: 'Los Angeles' },
  { FirstName: 'Elena', LastName: 'Rostova', Company: 'Aether Quantum Labs', Email: 'elena@aetherquantum.org', City: 'Zurich' },
  { FirstName: 'David', LastName: 'Kwon', Company: 'Nexus Infrastructure', Email: 'd.kwon@nexusinfra.io', City: 'Seoul' },
];

const getInitialSkin = (): WpsUiSkin => {
  try {
    const saved = localStorage.getItem('master_docs_ui_skin') as WpsUiSkin | null;
    if (saved && ['wps-light', 'wps-blue', 'wps-dark', 'app'].includes(saved)) {
      return saved;
    }
  } catch {}
  return 'wps-light';
};

const createInitialTab = (): MasterDocTab => {
  const id = 'doc_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  return {
    id,
    title: 'Untitled Document',
    content: '<p><br></p>',
    metadata: {
      ...DEFAULT_METADATA,
      id,
    },
    isDirty: false,
    lastSavedAt: null,
    history: { past: [], future: [] },
    comments: [],
    trackedChanges: [],
    citations: [],
    inkStrokes: [],
  };
};

let autosaveTimer: any = null;

export const useMasterDocsStore = create<MasterDocsStoreState>((set, get) => ({
  tabs: [createInitialTab()],
  activeTabId: '',
  activeRibbonTab: 'home',
  ribbonMode: 'classic',
  isRibbonCollapsed: false,
  uiSkin: getInitialSkin(),
  zoomLevel: 100,
  showRuler: true,
  tabStopType: 'left',
  paperTheme: 'light',
  viewMode: 'print',
  showNavigationPane: false,
  showCommentsSidebar: false,
  pendingCommentSelection: null,
  showFormattingMarks: false,
  showGridlines: false,
  isSaving: false,
  autosaveEnabled: true,
  trackChangesEnabled: false,
  activeTable: {
    tableElement: null,
    selectedCell: null,
    rowIndex: -1,
    colIndex: -1,
    totalRows: 0,
    totalCols: 0,
  },
  activeImage: {
    figureElement: null,
    imgElement: null,
    widthPct: 80,
    align: 'center',
    rotation: 0,
    flipH: false,
    frameStyle: 'rounded',
  },
  activeFormatting: {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    subscript: false,
    superscript: false,
    align: 'left',
    unorderedList: false,
    orderedList: false,
    blockTag: 'p',
  },
  currentPage: 1,
  cursorCoords: { line: 1, col: 1 },
  editingHeaderOrFooterTarget: null,
  findReplace: {
    isOpen: false,
    searchQuery: '',
    replaceText: '',
    matchCase: false,
    matchWholeWord: false,
    currentIndex: 0,
    totalMatches: 0,
  },

  isPropertiesOpen: false,
  isInsertImageOpen: false,
  isInsertLinkOpen: false,
  isSymbolsOpen: false,
  isEquationsOpen: false,
  isChartOpen: false,
  isShapesOpen: false,
  isMailMergeOpen: false,
  isCitationsOpen: false,
  isWatermarkOpen: false,
  isProtectOpen: false,
  isSpellingOpen: false,
  isWordCountOpen: false,
  isAboutOpen: false,
  isGoToPageOpen: false,
  isKeyboardShortcutsOpen: false,
  isFontModalOpen: false,
  isCommandPaletteOpen: false,
  isBookmarkModalOpen: false,
  isFootnoteModalOpen: false,
  isPageBorderOpen: false,
  isCoverPageOpen: false,
  isTextToTableOpen: false,
  isParagraphModalOpen: false,
  isTranslateOpen: false,
  isHeaderFooterEditing: false,
  activeFontFamily: 'Inter',
  activeFontSize: '11 pt',
  isBackstageOpen: false,
  backstageTab: 'info',
  drawTool: {
    active: false,
    tool: 'select',
    color: '#000000',
    size: 3,
  },
  isReadingAloud: false,

  mailMerge: {
    active: false,
    recipients: SAMPLE_MAIL_MERGE_RECIPIENTS,
    currentRecordIndex: 0,
  },

  recoveredDrafts: {},

  setActiveTabId: (tabId) => {
    set({ activeTabId: tabId });
    get().checkForRecoveredDraft(tabId);
  },

  openNewDocument: (templateTitle, templateContent) => {
    const id = 'doc_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const newTab: MasterDocTab = {
      id,
      title: templateTitle || 'Untitled Document',
      content: templateContent || '<p><br></p>',
      metadata: {
        ...DEFAULT_METADATA,
        id,
        title: templateTitle || 'Untitled Document',
      },
      isDirty: false,
      lastSavedAt: null,
      history: { past: [], future: [] },
      comments: [],
      trackedChanges: [],
      citations: [],
    };

    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: id,
    }));

    return id;
  },

  openExistingDocument: (fileId, fileName, content) => {
    const existing = get().tabs.find((t) => t.fileId === fileId);
    if (existing) {
      set({ activeTabId: existing.id });
      return existing.id;
    }

    const id = 'doc_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const cleanTitle = fileName.replace(/\.[^/.]+$/, '');

    let parsedContent = content;
    let parsedMetadata = { ...DEFAULT_METADATA, id, fileId, title: cleanTitle };
    let parsedComments: DocumentComment[] = [];
    let parsedChanges: TrackedChange[] = [];
    let parsedCitations: CitationItem[] = [];

    if (content.trim().startsWith('{') && content.includes('"htmlContent"')) {
      try {
        const json = JSON.parse(content);
        if (json.htmlContent) parsedContent = json.htmlContent;
        if (json.metadata) parsedMetadata = { ...parsedMetadata, ...json.metadata };
        if (json.comments) parsedComments = json.comments;
        if (json.trackedChanges) parsedChanges = json.trackedChanges;
        if (json.citations) parsedCitations = json.citations;
      } catch {}
    }

    const newTab: MasterDocTab = {
      id,
      fileId,
      title: cleanTitle,
      content: parsedContent,
      metadata: parsedMetadata,
      isDirty: false,
      lastSavedAt: new Date().toISOString(),
      history: { past: [], future: [] },
      comments: parsedComments,
      trackedChanges: parsedChanges,
      citations: parsedCitations,
    };

    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: id,
    }));

    get().checkForRecoveredDraft(id, fileId);
    return id;
  },

  closeTab: (tabId) => {
    const { tabs, activeTabId } = get();
    if (tabs.length === 1) {
      const freshTab = createInitialTab();
      set({ tabs: [freshTab], activeTabId: freshTab.id });
      return;
    }

    const remainingTabs = tabs.filter((t) => t.id !== tabId);
    let nextActiveId = activeTabId;
    if (activeTabId === tabId) {
      const closingIndex = tabs.findIndex((t) => t.id === tabId);
      const nextIndex = Math.max(0, closingIndex - 1);
      nextActiveId = remainingTabs[nextIndex].id;
    }

    set({ tabs: remainingTabs, activeTabId: nextActiveId });
  },

  updateContent: (content) => {
    const { activeTabId, tabs, autosaveEnabled, trackChangesEnabled } = get();
    const currentTab = tabs.find((t) => t.id === activeTabId);
    if (!currentTab || currentTab.content === content) return;

    if (currentTab.metadata.isProtected) {
      toast.error('Document is locked for editing.');
      return;
    }

    const newPast = [...currentTab.history.past, currentTab.content].slice(-50);

    let updatedChanges = currentTab.trackedChanges;
    if (trackChangesEnabled) {
      const stripHtml = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const prevText = stripHtml(currentTab.content);
      const nextText = stripHtml(content);
      const isDeletion = nextText.length < prevText.length;
      const nowTime = Date.now();
      const lastChange = updatedChanges[updatedChanges.length - 1];
      const deltaSnippet = isDeletion
        ? prevText.slice(Math.max(0, nextText.length - 20), prevText.length).trim()
        : nextText.slice(Math.max(0, prevText.length - 12), nextText.length).trim();

      if (
        lastChange &&
        lastChange.type === (isDeletion ? 'deletion' : 'insertion') &&
        lastChange.id.startsWith('tc_') &&
        nowTime - Number(lastChange.id.split('_')[1] || 0) < 4000
      ) {
        const updatedText = deltaSnippet ? `"${deltaSnippet.slice(-48)}"` : lastChange.text;
        updatedChanges = updatedChanges.map((tc, i) =>
          i === updatedChanges.length - 1
            ? { ...tc, text: updatedText, afterContent: content }
            : tc
        );
      } else {
        const changeId = 'tc_' + nowTime;
        updatedChanges = [
          ...updatedChanges,
          {
            id: changeId,
            type: isDeletion ? 'deletion' : 'insertion',
            author: currentTab.metadata.author,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            text: deltaSnippet
              ? `${isDeletion ? 'Removed' : 'Inserted'}: "${deltaSnippet.slice(-48)}"`
              : isDeletion
              ? 'Removed content'
              : 'Formatted / inserted content',
            beforeContent: currentTab.content,
            afterContent: content,
          },
        ];
      }
    }

    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              content,
              isDirty: true,
              history: { past: newPast, future: [] },
              trackedChanges: updatedChanges,
              metadata: { ...tab.metadata, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));

    const draftKey = `master_docs_draft_${currentTab.fileId || currentTab.id}`;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          title: currentTab.title,
          content,
          savedAt: Date.now(),
        })
      );
    } catch {}

    if (autosaveEnabled) {
      if (autosaveTimer) clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(() => {
        get().saveDocument();
      }, 1800);
    }
  },

  updateTitle: (title) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              title,
              isDirty: true,
              metadata: { ...tab.metadata, title, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));
  },

  setActiveRibbonTab: (tab) => set({ activeRibbonTab: tab }),
  setRibbonMode: (mode) => set({ ribbonMode: mode }),
  toggleRibbonMode: () => set((s) => ({ ribbonMode: s.ribbonMode === 'classic' ? 'simplified' : 'classic' })),
  toggleRibbonCollapse: () => set((s) => ({ isRibbonCollapsed: !s.isRibbonCollapsed })),
  setUiSkin: (skin) => {
    try {
      localStorage.setItem('master_docs_ui_skin', skin);
    } catch {}
    set({ uiSkin: skin });
  },
  setZoomLevel: (zoom) => set({ zoomLevel: zoom }),
  toggleRuler: () => set((s) => ({ showRuler: !s.showRuler })),
  cycleTabStopType: () =>
    set((s) => {
      const order: TabStopAlignment[] = ['left', 'center', 'right', 'decimal'];
      const next = order[(order.indexOf(s.tabStopType) + 1) % order.length];
      return { tabStopType: next };
    }),
  setPaperTheme: (theme) => set({ paperTheme: theme }),
  setViewMode: (mode) => set({ viewMode: mode }),
  toggleNavigationPane: () => set((s) => ({ showNavigationPane: !s.showNavigationPane })),
  toggleCommentsSidebar: () => set((s) => ({ showCommentsSidebar: !s.showCommentsSidebar })),
  setPendingCommentSelection: (text) => set({ pendingCommentSelection: text }),
  toggleFormattingMarks: () => set((s) => ({ showFormattingMarks: !s.showFormattingMarks })),
  toggleGridlines: () => set((s) => ({ showGridlines: !s.showGridlines })),
  toggleTrackChanges: () => {
    const next = !get().trackChangesEnabled;
    set({ trackChangesEnabled: next });
    if (next) toast.info('Track Changes enabled: revisions will be logged.');
    else toast.info('Track Changes paused.');
  },

  setActiveTable: (context) => set({ activeTable: context }),
  setActiveImage: (context) => set({ activeImage: context }),
  setActiveFormatting: (fmt) =>
    set((s) => ({ activeFormatting: { ...s.activeFormatting, ...fmt } })),
  setCurrentPage: (page) => set({ currentPage: page }),
  setCursorCoords: (coords) => set({ cursorCoords: coords }),
  setEditingHeaderOrFooterTarget: (target) => set({ editingHeaderOrFooterTarget: target }),

  setPageSize: (size) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: { ...tab.metadata, pageSize: size, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));
  },

  setOrientation: (orientation) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: { ...tab.metadata, orientation, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));
  },

  setMargins: (margins) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: { ...tab.metadata, margins, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));
  },

  setColumns: (cols) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: { ...tab.metadata, columns: cols, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));
    toast.success(`Layout set to ${cols} column${cols > 1 ? 's' : ''}`);
  },

  setHeaderFooter: (hf) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: {
                ...tab.metadata,
                headerFooter: { ...tab.metadata.headerFooter, ...hf },
                updatedAt: new Date().toISOString(),
              },
            }
          : tab
      ),
    }));
  },

  setWatermark: (wm) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: {
                ...tab.metadata,
                watermark: { ...tab.metadata.watermark, ...wm },
                updatedAt: new Date().toISOString(),
              },
            }
          : tab
      ),
    }));
  },

  setPageBorder: (border) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: {
                ...tab.metadata,
                pageBorder: border,
                updatedAt: new Date().toISOString(),
              },
            }
          : tab
      ),
    }));
  },

  setTheme: (theme) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              isDirty: true,
              metadata: { ...tab.metadata, theme, updatedAt: new Date().toISOString() },
            }
          : tab
      ),
    }));
    toast.success(`Theme "${theme.name}" applied`);
  },

  setProtection: (isProtected, password) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              metadata: {
                ...tab.metadata,
                isProtected,
                protectionPassword: password,
                updatedAt: new Date().toISOString(),
              },
            }
          : tab
      ),
    }));
    if (isProtected) toast.success('Document editing locked');
    else toast.info('Document editing unlocked');
  },

  setFindReplace: (updates) =>
    set((state) => ({ findReplace: { ...state.findReplace, ...updates } })),

  // Modals
  setIsPropertiesOpen: (open) => set({ isPropertiesOpen: open }),
  setIsInsertImageOpen: (open) => set({ isInsertImageOpen: open }),
  setIsInsertLinkOpen: (open) => set({ isInsertLinkOpen: open }),
  setIsSymbolsOpen: (open) => set({ isSymbolsOpen: open }),
  setIsEquationsOpen: (open) => set({ isEquationsOpen: open }),
  setIsChartOpen: (open) => set({ isChartOpen: open }),
  setIsShapesOpen: (open) => set({ isShapesOpen: open }),
  setIsMailMergeOpen: (open) => set({ isMailMergeOpen: open }),
  setIsCitationsOpen: (open) => set({ isCitationsOpen: open }),
  setIsWatermarkOpen: (open) => set({ isWatermarkOpen: open }),
  setIsProtectOpen: (open) => set({ isProtectOpen: open }),
  setIsSpellingOpen: (open) => set({ isSpellingOpen: open }),
  setIsWordCountOpen: (open) => set({ isWordCountOpen: open }),
  setIsAboutOpen: (open) => set({ isAboutOpen: open }),
  setIsGoToPageOpen: (open) => set({ isGoToPageOpen: open }),
  setIsKeyboardShortcutsOpen: (open) => set({ isKeyboardShortcutsOpen: open }),
  setIsFontModalOpen: (open) => set({ isFontModalOpen: open }),
  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsBookmarkModalOpen: (open) => set({ isBookmarkModalOpen: open }),
  setIsFootnoteModalOpen: (open) => set({ isFootnoteModalOpen: open }),
  setIsPageBorderOpen: (open) => set({ isPageBorderOpen: open }),
  setIsCoverPageOpen: (open) => set({ isCoverPageOpen: open }),
  setIsTextToTableOpen: (open) => set({ isTextToTableOpen: open }),
  setIsParagraphModalOpen: (open) => set({ isParagraphModalOpen: open }),
  setIsTranslateOpen: (open) => set({ isTranslateOpen: open }),
  setIsHeaderFooterEditing: (editing) => set({ isHeaderFooterEditing: editing }),
  setActiveFontFamily: (font) => set({ activeFontFamily: font }),
  setActiveFontSize: (size) => set({ activeFontSize: size }),
  openBackstage: (tab = 'info') => set({ isBackstageOpen: true, backstageTab: tab }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  setBackstageTab: (tab) => set({ backstageTab: tab }),
  setDrawTool: (updates) => set((s) => ({ drawTool: { ...s.drawTool, ...updates } })),
  addInkStroke: (stroke) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? { ...tab, inkStrokes: [...(tab.inkStrokes || []), stroke], isDirty: true }
          : tab
      ),
    }));
  },
  removeInkStroke: (id) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? { ...tab, inkStrokes: (tab.inkStrokes || []).filter((s) => s.id !== id), isDirty: true }
          : tab
      ),
    }));
  },
  clearInkStrokes: () => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId ? { ...tab, inkStrokes: [], isDirty: true } : tab
      ),
    }));
    toast.info('Cleared all ink drawings');
  },
  setIsReadingAloud: (reading) => set({ isReadingAloud: reading }),

  // Comments
  addComment: (selectedText, text) => {
    const { activeTabId, tabs } = get();
    const currentTab = tabs.find((t) => t.id === activeTabId);
    if (!currentTab) return;

    const newComment: DocumentComment = {
      id: 'cmt_' + Date.now(),
      author: currentTab.metadata.author,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      selectedText: selectedText || 'Selected passage',
      comment: text,
      resolved: false,
      replies: [],
    };

    set((state) => ({
      showCommentsSidebar: true,
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? { ...t, comments: [newComment, ...t.comments], isDirty: true }
          : t
      ),
    }));
    toast.success('Comment added');
  },

  replyComment: (commentId, text) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              comments: t.comments.map((c) =>
                c.id === commentId
                  ? {
                      ...c,
                      replies: [
                        ...c.replies,
                        {
                          id: 'rep_' + Date.now(),
                          author: t.metadata.author,
                          text,
                          createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        },
                      ],
                    }
                  : c
              ),
              isDirty: true,
            }
          : t
      ),
    }));
  },

  resolveComment: (commentId) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              comments: t.comments.map((c) =>
                c.id === commentId ? { ...c, resolved: !c.resolved } : c
              ),
              isDirty: true,
            }
          : t
      ),
    }));
  },

  deleteComment: (commentId) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? { ...t, comments: t.comments.filter((c) => c.id !== commentId), isDirty: true }
          : t
      ),
    }));
    toast.info('Comment removed');
  },

  // Track Changes Actions
  acceptTrackedChange: (id) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? { ...t, trackedChanges: t.trackedChanges.filter((tc) => tc.id !== id), isDirty: true }
          : t
      ),
    }));
    toast.success('Accepted revision');
  },

  rejectTrackedChange: (id) => {
    const { activeTabId, tabs } = get();
    const currentTab = tabs.find((t) => t.id === activeTabId);
    const targetChange = currentTab?.trackedChanges.find((tc) => tc.id === id);

    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== activeTabId) return t;
        const revertedContent = targetChange?.beforeContent !== undefined ? targetChange.beforeContent : t.content;
        return {
          ...t,
          content: revertedContent,
          trackedChanges: t.trackedChanges.filter((tc) => tc.id !== id),
          isDirty: true,
        };
      }),
    }));
    toast.info(targetChange?.beforeContent ? 'Revision rejected and reverted' : 'Rejected revision');
  },

  acceptAllChanges: () => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId ? { ...t, trackedChanges: [], isDirty: true } : t
      ),
    }));
    toast.success('Accepted all revisions');
  },

  rejectAllChanges: () => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId ? { ...t, trackedChanges: [], isDirty: true } : t
      ),
    }));
    toast.info('Rejected all revisions');
  },

  // Citations Actions
  addCitation: (citation) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? { ...t, citations: [...t.citations, citation], isDirty: true }
          : t
      ),
    }));
    toast.success('Citation source added');
  },

  deleteCitation: (id) => {
    const { activeTabId } = get();
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? { ...t, citations: t.citations.filter((c) => c.id !== id), isDirty: true }
          : t
      ),
    }));
  },

  // Mail Merge Actions
  setMailMergeRecipients: (recipients) => {
    set((s) => ({ mailMerge: { ...s.mailMerge, recipients, currentRecordIndex: 0 } }));
  },

  toggleMailMergePreview: () => {
    set((s) => ({ mailMerge: { ...s.mailMerge, active: !s.mailMerge.active } }));
  },

  nextMailMergeRecord: () => {
    const { mailMerge } = get();
    if (mailMerge.recipients.length === 0) return;
    const nextIdx = (mailMerge.currentRecordIndex + 1) % mailMerge.recipients.length;
    set((s) => ({ mailMerge: { ...s.mailMerge, currentRecordIndex: nextIdx } }));
  },

  prevMailMergeRecord: () => {
    const { mailMerge } = get();
    if (mailMerge.recipients.length === 0) return;
    const prevIdx =
      mailMerge.currentRecordIndex === 0
        ? mailMerge.recipients.length - 1
        : mailMerge.currentRecordIndex - 1;
    set((s) => ({ mailMerge: { ...s.mailMerge, currentRecordIndex: prevIdx } }));
  },

  saveDocument: async () => {
    const { activeTabId, tabs } = get();
    const currentTab = tabs.find((t) => t.id === activeTabId);
    if (!currentTab) return false;

    set({ isSaving: true });
    try {
      const mdocData = JSON.stringify({
        version: '2.0',
        title: currentTab.title,
        metadata: currentTab.metadata,
        htmlContent: currentTab.content,
        comments: currentTab.comments,
        trackedChanges: currentTab.trackedChanges,
        citations: currentTab.citations,
        savedAt: new Date().toISOString(),
      });

      if (currentTab.fileId) {
        await api.updateFileContent(currentTab.fileId, mdocData, 'application/x-master-doc');
      } else {
        const fileName = `${currentTab.title.trim() || 'Untitled Document'}.mdoc`;
        const newFile = await api.createDocumentFile(
          fileName,
          mdocData,
          'application/x-master-doc',
          'mdoc',
          null
        );
        if (newFile) {
          set((state) => ({
            tabs: state.tabs.map((t) =>
              t.id === activeTabId ? { ...t, fileId: newFile.id } : t
            ),
          }));
        }
      }

      const draftKey = `master_docs_draft_${currentTab.fileId || currentTab.id}`;
      localStorage.removeItem(draftKey);

      set((state) => ({
        isSaving: false,
        tabs: state.tabs.map((tab) =>
          tab.id === activeTabId
            ? {
                ...tab,
                isDirty: false,
                lastSavedAt: new Date().toISOString(),
              }
            : tab
        ),
      }));

      window.dispatchEvent(new Event('mc_storage_updated'));
      return true;
    } catch (err: any) {
      console.error('Failed to save document to Master Cloud:', err);
      toast.error('Could not save to Master Cloud. Cached locally in browser.');
      set({ isSaving: false });
      return false;
    }
  },

  undo: () => {
    const { activeTabId, tabs } = get();
    const currentTab = tabs.find((t) => t.id === activeTabId);
    if (!currentTab || currentTab.history.past.length === 0) return;

    const previousContent = currentTab.history.past[currentTab.history.past.length - 1];
    const newPast = currentTab.history.past.slice(0, -1);
    const newFuture = [currentTab.content, ...currentTab.history.future];

    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              content: previousContent,
              isDirty: true,
              history: { past: newPast, future: newFuture },
            }
          : tab
      ),
    }));
  },

  redo: () => {
    const { activeTabId, tabs } = get();
    const currentTab = tabs.find((t) => t.id === activeTabId);
    if (!currentTab || currentTab.history.future.length === 0) return;

    const nextContent = currentTab.history.future[0];
    const newFuture = currentTab.history.future.slice(1);
    const newPast = [...currentTab.history.past, currentTab.content];

    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              content: nextContent,
              isDirty: true,
              history: { past: newPast, future: newFuture },
            }
          : tab
      ),
    }));
  },

  checkForRecoveredDraft: (tabId, fileId) => {
    const currentTab = get().tabs.find((t) => t.id === tabId);
    if (!currentTab) return;

    const key = `master_docs_draft_${fileId || currentTab.fileId || tabId}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft && draft.content && draft.content !== currentTab.content) {
          set((state) => ({
            recoveredDrafts: {
              ...state.recoveredDrafts,
              [tabId]: draft,
            },
          }));
        }
      }
    } catch {}
  },

  restoreRecoveredDraft: (tabId) => {
    const draft = get().recoveredDrafts[tabId];
    if (!draft) return;

    get().updateContent(draft.content);
    if (draft.title) get().updateTitle(draft.title);

    set((state) => {
      const nextDrafts = { ...state.recoveredDrafts };
      delete nextDrafts[tabId];
      return { recoveredDrafts: nextDrafts };
    });

    toast.success('Restored unsaved working session!');
  },

  discardRecoveredDraft: (tabId) => {
    const currentTab = get().tabs.find((t) => t.id === tabId);
    if (currentTab) {
      const key = `master_docs_draft_${currentTab.fileId || tabId}`;
      localStorage.removeItem(key);
    }

    set((state) => {
      const nextDrafts = { ...state.recoveredDrafts };
      delete nextDrafts[tabId];
      return { recoveredDrafts: nextDrafts };
    });

    toast.info('Discarded recovered draft.');
  },
}));

const initialTabs = useMasterDocsStore.getState().tabs;
if (initialTabs.length > 0) {
  useMasterDocsStore.setState({ activeTabId: initialTabs[0].id });
}
