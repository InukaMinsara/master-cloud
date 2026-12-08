import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  MasterPdfProjectBundle,
  PdfAnnotation,
  PdfEditTool,
  PdfPageInfo,
  PdfPageNumbersConfig,
  PdfWatermarkConfig,
} from '../types';
import {
  bakeEditsIntoPdfBytes,
  base64ToBytes,
  bytesToBase64,
  createBlankPdfBytes,
  createStarterSamplePdfBytes,
  deletePageInPdf,
  duplicatePageInPdf,
  extractPagesToPdfBytes,
  insertBlankPageInPdf,
  mergeMultiplePdfBytes,
  reorderPagesInPdf,
  rotatePageInPdf,
  serializeMpdfJson,
} from '../pdfEngine';
import { analyzeAndRenderPdfPages } from '../pdfRender';

const MAX_UNDO = 30;

interface MasterPdfState {
  title: string;
  fileId: string | null;
  pdfBytes: Uint8Array | null;
  renderRevision: number; // Increments whenever underlying pdfBytes structurally changes
  pages: PdfPageInfo[];
  pageTexts: string[];
  fullText: string;
  currentPageIndex: number;
  zoom: number;

  annotations: PdfAnnotation[];
  undoStack: PdfAnnotation[][];
  redoStack: PdfAnnotation[][];

  activeTool: PdfEditTool;
  activeColor: string;
  strokeWidth: number;
  fontSize: number;
  activeStampLabel: string;
  selectedAnnId: string | null;
  savedSignatureDataUrl: string | null;

  watermark: PdfWatermarkConfig;
  pageNumbers: PdfPageNumbersConfig;

  searchQuery: string;
  showThumbnails: boolean;
  showOrganizeModal: boolean;
  showSignatureModal: boolean;
  showWatermarkModal: boolean;
  showSplitModal: boolean;
  showAiDrawer: boolean;

  aiAnswer: string | null;
  isAiBusy: boolean;
  isLoading: boolean;
  isSaving: boolean;
  toastMessage: string | null;

  // Actions
  setTitle: (title: string) => void;
  setTool: (tool: PdfEditTool) => void;
  setColor: (color: string) => void;
  setStrokeWidth: (w: number) => void;
  setFontSize: (s: number) => void;
  setActiveStampLabel: (label: string) => void;
  setSelectedAnnId: (id: string | null) => void;
  setCurrentPageIndex: (idx: number) => void;
  setZoom: (zoom: number) => void;
  setSearchQuery: (q: string) => void;
  setShowThumbnails: (show: boolean) => void;
  setShowOrganizeModal: (show: boolean) => void;
  setShowSignatureModal: (show: boolean) => void;
  setShowWatermarkModal: (show: boolean) => void;
  setShowSplitModal: (show: boolean) => void;
  setShowAiDrawer: (show: boolean) => void;
  setWatermark: (patch: Partial<PdfWatermarkConfig>) => void;
  setPageNumbers: (patch: Partial<PdfPageNumbersConfig>) => void;
  setSavedSignature: (dataUrl: string) => void;
  setToastMessage: (msg: string | null) => void;

  // Document Load & Creation
  initStarterDocument: () => Promise<void>;
  createBlankDocument: () => Promise<void>;
  loadPdfBytes: (bytes: Uint8Array, title?: string, fileId?: string | null) => Promise<void>;
  loadMpdfBundle: (bundle: MasterPdfProjectBundle, fileId?: string | null) => Promise<void>;

  // Annotations & Undo/Redo
  commitAnnotations: (next: PdfAnnotation[]) => void;
  addAnnotation: (ann: PdfAnnotation, select?: boolean) => void;
  updateAnnotation: (id: string, patch: Partial<PdfAnnotation>, recordHistory?: boolean) => void;
  deleteAnnotation: (id: string) => void;
  undo: () => void;
  redo: () => void;

  // Page Operations (Mutates PDF binary & re-renders cleanly)
  rotatePage: (pageIndex: number, deltaDeg: number) => Promise<void>;
  deletePage: (pageIndex: number) => Promise<void>;
  duplicatePage: (pageIndex: number) => Promise<void>;
  movePage: (fromIndex: number, toIndex: number) => Promise<void>;
  addBlankPage: (afterIndex?: number) => Promise<void>;
  mergePdfFiles: (otherPdfList: Uint8Array[]) => Promise<void>;
  splitExtractPages: (indices: number[]) => Promise<Uint8Array | null>;

  // Flatten, Export & Save
  buildFinalEditedPdfBytes: () => Promise<Uint8Array | null>;
  flattenCurrentEdits: () => Promise<void>;
  saveEditedPdfToCloud: () => Promise<string | null>;
  saveProjectMpdfToCloud: () => Promise<string | null>;
  askPdfAi: (question: string) => Promise<void>;
}

function remapAnnotationsAfterPageDelete(anns: PdfAnnotation[], deletedIdx: number): PdfAnnotation[] {
  return anns
    .filter((a) => a.pageIndex !== deletedIdx)
    .map((a) => (a.pageIndex > deletedIdx ? { ...a, pageIndex: a.pageIndex - 1 } : a));
}

function remapAnnotationsAfterInsert(anns: PdfAnnotation[], insertedIdx: number): PdfAnnotation[] {
  return anns.map((a) => (a.pageIndex >= insertedIdx ? { ...a, pageIndex: a.pageIndex + 1 } : a));
}

export const useMasterPdfStore = create<MasterPdfState>((set, get) => ({
  title: 'Master Cloud Editable Sample.pdf',
  fileId: null,
  pdfBytes: null,
  renderRevision: 0,
  pages: [],
  pageTexts: [],
  fullText: '',
  currentPageIndex: 0,
  zoom: 1.1,

  annotations: [],
  undoStack: [],
  redoStack: [],

  activeTool: 'select',
  activeColor: '#2563eb',
  strokeWidth: 3,
  fontSize: 13,
  activeStampLabel: 'APPROVED',
  selectedAnnId: null,
  savedSignatureDataUrl: null,

  watermark: { enabled: false, text: 'CONFIDENTIAL', color: '#dc2626', opacity: 0.22, angleDeg: 35 },
  pageNumbers: { enabled: false, prefix: 'Page ', position: 'bottom-center' },

  searchQuery: '',
  showThumbnails: true,
  showOrganizeModal: false,
  showSignatureModal: false,
  showWatermarkModal: false,
  showSplitModal: false,
  showAiDrawer: false,

  aiAnswer: null,
  isAiBusy: false,
  isLoading: false,
  isSaving: false,
  toastMessage: null,

  setTitle: (title) => set({ title }),
  setTool: (activeTool) => set({ activeTool }),
  setColor: (activeColor) => set({ activeColor }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  setFontSize: (fontSize) => set({ fontSize }),
  setActiveStampLabel: (activeStampLabel) => set({ activeStampLabel, activeTool: 'stamp' }),
  setSelectedAnnId: (selectedAnnId) => set({ selectedAnnId }),
  setCurrentPageIndex: (currentPageIndex) => set({ currentPageIndex }),
  setZoom: (zoom) => set({ zoom: Math.max(0.4, Math.min(2.8, zoom)) }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setShowThumbnails: (showThumbnails) => set({ showThumbnails }),
  setShowOrganizeModal: (showOrganizeModal) => set({ showOrganizeModal }),
  setShowSignatureModal: (showSignatureModal) => set({ showSignatureModal }),
  setShowWatermarkModal: (showWatermarkModal) => set({ showWatermarkModal }),
  setShowSplitModal: (showSplitModal) => set({ showSplitModal }),
  setShowAiDrawer: (showAiDrawer) => set({ showAiDrawer }),
  setWatermark: (patch) => set((s) => ({ watermark: { ...s.watermark, ...patch } })),
  setPageNumbers: (patch) => set((s) => ({ pageNumbers: { ...s.pageNumbers, ...patch } })),
  setSavedSignature: (savedSignatureDataUrl) => set({ savedSignatureDataUrl, activeTool: 'sign' }),
  setToastMessage: (toastMessage) => set({ toastMessage }),

  initStarterDocument: async () => {
    const bytes = await createStarterSamplePdfBytes();
    await get().loadPdfBytes(bytes, 'Editable Sample Agreement.pdf', null);
  },

  createBlankDocument: async () => {
    const bytes = await createBlankPdfBytes('Blank Document.pdf');
    await get().loadPdfBytes(bytes, 'Blank Document.pdf', null);
    set({ toastMessage: 'Created fresh blank A4 PDF 📄' });
    setTimeout(() => set({ toastMessage: null }), 2200);
  },

  loadPdfBytes: async (bytes, title, fileId = null) => {
    set({ isLoading: true });
    try {
      const { pages, fullText, pageTexts } = await analyzeAndRenderPdfPages(bytes);
      set((s) => ({
        isLoading: false,
        pdfBytes: bytes,
        renderRevision: s.renderRevision + 1,
        title: title || s.title,
        fileId,
        pages,
        fullText,
        pageTexts,
        currentPageIndex: 0,
        annotations: [],
        undoStack: [],
        redoStack: [],
        selectedAnnId: null,
        aiAnswer: null,
      }));
    } catch (err: any) {
      set({
        isLoading: false,
        toastMessage: err?.message || 'Failed to parse PDF document',
      });
      setTimeout(() => set({ toastMessage: null }), 3500);
    }
  },

  loadMpdfBundle: async (bundle, fileId = null) => {
    const bytes = base64ToBytes(bundle.pdfBase64);
    await get().loadPdfBytes(bytes, bundle.title, fileId);
    set({
      annotations: bundle.annotations || [],
      watermark: bundle.watermark || get().watermark,
      pageNumbers: bundle.pageNumbers || get().pageNumbers,
    });
  },

  commitAnnotations: (next) =>
    set((s) => ({
      undoStack: [...s.undoStack, s.annotations].slice(-MAX_UNDO),
      redoStack: [],
      annotations: next,
    })),

  addAnnotation: (ann, select = true) => {
    const s = get();
    s.commitAnnotations([...s.annotations, ann]);
    if (select) set({ selectedAnnId: ann.id });
  },

  updateAnnotation: (id, patch, recordHistory = true) => {
    const s = get();
    const next = s.annotations.map((a) => (a.id === id ? ({ ...a, ...patch } as PdfAnnotation) : a));
    if (recordHistory) {
      s.commitAnnotations(next);
    } else {
      set({ annotations: next });
    }
  },

  deleteAnnotation: (id) => {
    const s = get();
    s.commitAnnotations(s.annotations.filter((a) => a.id !== id));
    if (s.selectedAnnId === id) set({ selectedAnnId: null });
  },

  undo: () =>
    set((s) => {
      if (s.undoStack.length === 0) return s;
      const prev = s.undoStack[s.undoStack.length - 1];
      return {
        annotations: prev,
        undoStack: s.undoStack.slice(0, -1),
        redoStack: [s.annotations, ...s.redoStack].slice(0, MAX_UNDO),
        selectedAnnId: null,
      };
    }),

  redo: () =>
    set((s) => {
      if (s.redoStack.length === 0) return s;
      const next = s.redoStack[0];
      return {
        annotations: next,
        undoStack: [...s.undoStack, s.annotations].slice(-MAX_UNDO),
        redoStack: s.redoStack.slice(1),
        selectedAnnId: null,
      };
    }),

  rotatePage: async (pageIndex, deltaDeg) => {
    const { pdfBytes } = get();
    if (!pdfBytes) return;
    const nextBytes = await rotatePageInPdf(pdfBytes, pageIndex, deltaDeg);
    const { pages, fullText, pageTexts } = await analyzeAndRenderPdfPages(nextBytes);
    set((s) => ({
      pdfBytes: nextBytes,
      renderRevision: s.renderRevision + 1,
      pages,
      fullText,
      pageTexts,
      toastMessage: `Rotated Page ${pageIndex + 1} by ${deltaDeg > 0 ? '+90°' : '-90°'}`,
    }));
    setTimeout(() => set({ toastMessage: null }), 1800);
  },

  deletePage: async (pageIndex) => {
    const { pdfBytes, pages } = get();
    if (!pdfBytes || pages.length <= 1) {
      set({ toastMessage: 'Cannot delete the only page in the PDF' });
      setTimeout(() => set({ toastMessage: null }), 2000);
      return;
    }
    const nextBytes = await deletePageInPdf(pdfBytes, pageIndex);
    const analyzed = await analyzeAndRenderPdfPages(nextBytes);
    set((s) => ({
      pdfBytes: nextBytes,
      renderRevision: s.renderRevision + 1,
      pages: analyzed.pages,
      fullText: analyzed.fullText,
      pageTexts: analyzed.pageTexts,
      annotations: remapAnnotationsAfterPageDelete(s.annotations, pageIndex),
      currentPageIndex: Math.min(s.currentPageIndex, analyzed.pages.length - 1),
      toastMessage: `Deleted Page ${pageIndex + 1}`,
    }));
    setTimeout(() => set({ toastMessage: null }), 2000);
  },

  duplicatePage: async (pageIndex) => {
    const { pdfBytes } = get();
    if (!pdfBytes) return;
    const nextBytes = await duplicatePageInPdf(pdfBytes, pageIndex);
    const analyzed = await analyzeAndRenderPdfPages(nextBytes);
    set((s) => ({
      pdfBytes: nextBytes,
      renderRevision: s.renderRevision + 1,
      pages: analyzed.pages,
      fullText: analyzed.fullText,
      pageTexts: analyzed.pageTexts,
      annotations: remapAnnotationsAfterInsert(s.annotations, pageIndex + 1),
      toastMessage: `Duplicated Page ${pageIndex + 1}`,
    }));
    setTimeout(() => set({ toastMessage: null }), 1800);
  },

  movePage: async (fromIndex, toIndex) => {
    const { pdfBytes, pages } = get();
    if (!pdfBytes || toIndex < 0 || toIndex >= pages.length || fromIndex === toIndex) return;
    const order = pages.map((_, i) => i);
    const [moved] = order.splice(fromIndex, 1);
    order.splice(toIndex, 0, moved);

    // Map annotation indices accurately to new positions
    const oldToNew = new Map<number, number>();
    order.forEach((oldIdx, newIdx) => oldToNew.set(oldIdx, newIdx));

    const nextBytes = await reorderPagesInPdf(pdfBytes, order);
    const analyzed = await analyzeAndRenderPdfPages(nextBytes);
    set((s) => ({
      pdfBytes: nextBytes,
      renderRevision: s.renderRevision + 1,
      pages: analyzed.pages,
      fullText: analyzed.fullText,
      pageTexts: analyzed.pageTexts,
      annotations: s.annotations.map((a) => ({ ...a, pageIndex: oldToNew.get(a.pageIndex) ?? a.pageIndex })),
      currentPageIndex: toIndex,
    }));
  },

  addBlankPage: async (afterIndex) => {
    const { pdfBytes, currentPageIndex } = get();
    if (!pdfBytes) return;
    const targetAfter = afterIndex ?? currentPageIndex;
    const nextBytes = await insertBlankPageInPdf(pdfBytes, targetAfter);
    const analyzed = await analyzeAndRenderPdfPages(nextBytes);
    set((s) => ({
      pdfBytes: nextBytes,
      renderRevision: s.renderRevision + 1,
      pages: analyzed.pages,
      fullText: analyzed.fullText,
      pageTexts: analyzed.pageTexts,
      annotations: remapAnnotationsAfterInsert(s.annotations, targetAfter + 1),
      currentPageIndex: targetAfter + 1,
      toastMessage: `Inserted Blank Page at #${targetAfter + 2}`,
    }));
    setTimeout(() => set({ toastMessage: null }), 1800);
  },

  mergePdfFiles: async (otherPdfList) => {
    const { pdfBytes } = get();
    if (!pdfBytes || otherPdfList.length === 0) return;
    set({ isLoading: true });
    try {
      const merged = await mergeMultiplePdfBytes([pdfBytes, ...otherPdfList]);
      const analyzed = await analyzeAndRenderPdfPages(merged);
      set((s) => ({
        isLoading: false,
        pdfBytes: merged,
        renderRevision: s.renderRevision + 1,
        pages: analyzed.pages,
        fullText: analyzed.fullText,
        pageTexts: analyzed.pageTexts,
        toastMessage: `Merged PDF — now ${analyzed.pages.length} pages 📄`,
      }));
      setTimeout(() => set({ toastMessage: null }), 2800);
    } catch (err: any) {
      set({ isLoading: false, toastMessage: err?.message || 'Merge failed' });
      setTimeout(() => set({ toastMessage: null }), 2800);
    }
  },

  splitExtractPages: async (indices) => {
    const { pdfBytes, annotations } = get();
    if (!pdfBytes) return null;
    const baked = await bakeEditsIntoPdfBytes(pdfBytes, annotations);
    return extractPagesToPdfBytes(baked, indices);
  },

  buildFinalEditedPdfBytes: async () => {
    const { pdfBytes, annotations, watermark, pageNumbers } = get();
    if (!pdfBytes) return null;
    return bakeEditsIntoPdfBytes(pdfBytes, annotations, watermark, pageNumbers);
  },

  flattenCurrentEdits: async () => {
    const baked = await get().buildFinalEditedPdfBytes();
    if (!baked) return;
    await get().loadPdfBytes(baked, get().title, get().fileId);
    set({
      watermark: { ...get().watermark, enabled: false },
      pageNumbers: { ...get().pageNumbers, enabled: false },
      toastMessage: 'Flattened all edits permanently into PDF binary ✅',
    });
    setTimeout(() => set({ toastMessage: null }), 2600);
  },

  saveEditedPdfToCloud: async () => {
    const state = get();
    set({ isSaving: true, toastMessage: 'Compiling & uploading edited PDF to Master Cloud...' });
    try {
      const finalBytes = await state.buildFinalEditedPdfBytes();
      if (!finalBytes) throw new Error('No active PDF');
      const safeName = (state.title || 'Edited Document').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
      const copyBuffer = new Uint8Array(finalBytes).buffer;
      const blob = new Blob([copyBuffer], { type: 'application/pdf' });
      const file = new File([blob], fileName, { type: 'application/pdf' });

      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {}

      const uploadedId = (uploaded as any)?.file?.id || (uploaded as any)?.id || state.fileId;
      set({
        isSaving: false,
        fileId: uploadedId || state.fileId,
        toastMessage: `Saved "${fileName}" to Master Cloud ✨`,
      });
      setTimeout(() => set({ toastMessage: null }), 3000);
      return uploadedId || null;
    } catch (err: any) {
      set({
        isSaving: false,
        toastMessage: err?.message || 'Cloud upload unavailable — use Export PDF to download locally!',
      });
      setTimeout(() => set({ toastMessage: null }), 3600);
      return null;
    }
  },

  saveProjectMpdfToCloud: async () => {
    const state = get();
    if (!state.pdfBytes) return null;
    set({ isSaving: true });
    try {
      const safeName = (state.title || 'PDF Project').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = `${safeName}.mpdf`;
      const bundle: MasterPdfProjectBundle = {
        version: 1,
        title: state.title,
        pdfBase64: bytesToBase64(state.pdfBytes),
        annotations: state.annotations,
        watermark: state.watermark,
        pageNumbers: state.pageNumbers,
        updatedAt: new Date().toISOString(),
      };
      const blob = new Blob([serializeMpdfJson(bundle)], { type: 'application/x-master-pdf' });
      const file = new File([blob], fileName, { type: 'application/x-master-pdf' });
      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {}
      set({ isSaving: false, toastMessage: `Saved editable project "${fileName}" ✨` });
      setTimeout(() => set({ toastMessage: null }), 2800);
      return (uploaded as any)?.file?.id || (uploaded as any)?.id || null;
    } catch (err: any) {
      set({ isSaving: false, toastMessage: err?.message || 'Project save failed' });
      setTimeout(() => set({ toastMessage: null }), 3000);
      return null;
    }
  },

  askPdfAi: async (question) => {
    const { fullText, pages } = get();
    const excerpt = (fullText || `Empty PDF with ${pages.length} pages`).slice(0, 7000);
    set({ isAiBusy: true, aiAnswer: null });
    try {
      const res = await fetch('/api/productivity/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'pdf-assist',
          input: `User Request: ${question}\n\nDocument Content:\n${excerpt}`,
        }),
      });
      const data = await res.json();
      set({
        isAiBusy: false,
        aiAnswer: data?.summary || 'Could not analyze PDF content.',
      });
    } catch {
      set({ isAiBusy: false, aiAnswer: 'AI service unavailable right now.' });
    }
  },
}));
