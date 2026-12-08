import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import { MasterNoteItem, MasterNotesBundle, NoteChecklistItem, NoteNotebook } from '../types';
import { parseMnoteJson, serializeMnoteJson } from '../notesEngine';

const STORAGE_KEY = 'master_notes_workspace_v1';

const DEFAULT_NOTEBOOKS: NoteNotebook[] = [
  { id: 'nb-work', name: 'Work & Projects', icon: '💼', color: '#6366f1' },
  { id: 'nb-study', name: 'Study & Ideas', icon: '💡', color: '#f59e0b' },
  { id: 'nb-daily', name: 'Daily Journal', icon: '📅', color: '#10b981' },
];

const nowIso = () => new Date().toISOString();

function buildStarterBundle(): MasterNotesBundle {
  const ts = nowIso();
  return {
    version: 1,
    id: 'notes-workspace-default',
    fileId: null,
    title: 'Master Notebook',
    notebooks: DEFAULT_NOTEBOOKS,
    updatedAt: ts,
    notes: [
      {
        id: 'note-welcome',
        notebookId: 'nb-work',
        title: 'Welcome to Master Notes',
        icon: '🚀',
        accentColor: '#6366f1',
        pinned: true,
        tags: ['notes', 'guide'],
        content: `# Welcome to Master Notes\n\nWrite fast Markdown, build interactive checklists, and organize notebooks with tags.\n\n## Key Highlights\n- Instant auto-save locally + 1-click Cloud \`.mnote\` sync\n- Wiki-style links like [[Daily Reflections & Wins]]\n- Click **AI Summarize** anytime for instant key takeaways`,
        checklist: [
          { id: 'chk-1', text: 'Create your first custom notebook', done: true },
          { id: 'chk-2', text: 'Try Write / Split / Read viewing modes', done: false },
          { id: 'chk-3', text: 'Save a .mnote backup to Master Cloud Drive', done: false },
        ],
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'note-study',
        notebookId: 'nb-study',
        title: 'AI Engineering Study Guide',
        icon: '🧠',
        accentColor: '#f59e0b',
        pinned: false,
        tags: ['study', 'ai'],
        content: `## Transformer & LLM Quick Notes\n\n> Attention lets models weigh context across long sequences in parallel.\n\n- Self-Attention formula: \`softmax(QK^T / sqrt(d_k)) V\`\n- RAG combines vector retrieval with grounded generation\n- Use **AI Summarize** button to create crisp study flashcards!`,
        checklist: [
          { id: 'chk-s1', text: 'Practice prompt evaluation metrics', done: false },
        ],
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'note-daily',
        notebookId: 'nb-daily',
        title: 'Daily Reflections & Wins',
        icon: '✨',
        accentColor: '#10b981',
        pinned: false,
        tags: ['journal', 'today'],
        content: `### Today's Gratitude & Top Focus\n\n1. Stay focused on 1 meaningful milestone before noon.\n2. Take breaks and track hydration.`,
        checklist: [],
        createdAt: ts,
        updatedAt: ts,
      },
    ],
  };
}

function loadPersistedBundle(): MasterNotesBundle {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = parseMnoteJson(raw);
      if (parsed && parsed.notes.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read error
  }
  return buildStarterBundle();
}

function persistBundle(bundle: MasterNotesBundle) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore quota errors
  }
}

interface MasterNotesState {
  bundle: MasterNotesBundle;
  activeNoteId: string;
  filterNotebookId: string; // 'all' | 'pinned' | nb.id
  filterTag: string | null;
  searchQuery: string;
  viewMode: 'edit' | 'split' | 'read';
  aiSummaryResult: string | null;
  isAiBusy: boolean;
  isSaving: boolean;
  toastMessage: string | null;

  setActiveNoteId: (id: string) => void;
  setFilterNotebookId: (id: string) => void;
  setFilterTag: (tag: string | null) => void;
  setSearchQuery: (q: string) => void;
  setViewMode: (mode: 'edit' | 'split' | 'read') => void;
  setToastMessage: (msg: string | null) => void;
  clearAiSummary: () => void;

  createNotebook: (name: string, icon?: string) => void;
  createNote: (opts?: { notebookId?: string; title?: string; icon?: string; content?: string }) => string;
  createOrOpenDailyNote: () => string;
  updateNote: (id: string, patch: Partial<MasterNoteItem>) => void;
  togglePinNote: (id: string) => void;
  deleteNote: (id: string) => void;
  addTagToNote: (id: string, tag: string) => void;
  removeTagFromNote: (id: string, tag: string) => void;
  addChecklistItem: (noteId: string, text: string) => void;
  toggleChecklistItem: (noteId: string, itemId: string) => void;
  removeChecklistItem: (noteId: string, itemId: string) => void;

  runAiSummarize: (noteId: string) => Promise<void>;

  loadBundle: (bundle: MasterNotesBundle, fileId?: string | null) => void;
  saveToCloudDrive: () => Promise<string | null>;
}

const initialBundle = loadPersistedBundle();

export const useMasterNotesStore = create<MasterNotesState>((set, get) => ({
  bundle: initialBundle,
  activeNoteId: initialBundle.notes[0]?.id || '',
  filterNotebookId: 'all',
  filterTag: null,
  searchQuery: '',
  viewMode: 'split',
  aiSummaryResult: null,
  isAiBusy: false,
  isSaving: false,
  toastMessage: null,

  setActiveNoteId: (activeNoteId) => set({ activeNoteId, aiSummaryResult: null }),
  setFilterNotebookId: (filterNotebookId) => set({ filterNotebookId }),
  setFilterTag: (filterTag) => set({ filterTag }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setViewMode: (viewMode) => set({ viewMode }),
  setToastMessage: (toastMessage) => set({ toastMessage }),
  clearAiSummary: () => set({ aiSummaryResult: null }),

  createNotebook: (name, icon = '📘') => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const nb: NoteNotebook = {
      id: `nb-${Date.now().toString(36)}`,
      name: trimmed,
      icon,
      color: '#6366f1',
    };
    set((s) => {
      const next = { ...s.bundle, notebooks: [...s.bundle.notebooks, nb], updatedAt: nowIso() };
      persistBundle(next);
      return { bundle: next, filterNotebookId: nb.id };
    });
  },

  createNote: (opts) => {
    const state = get();
    const id = `note-${Date.now().toString(36)}`;
    const nbId =
      opts?.notebookId ||
      (state.filterNotebookId !== 'all' && state.filterNotebookId !== 'pinned'
        ? state.filterNotebookId
        : state.bundle.notebooks[0]?.id || 'nb-work');
    const ts = nowIso();
    const newNote: MasterNoteItem = {
      id,
      notebookId: nbId,
      title: opts?.title || 'Untitled Note',
      icon: opts?.icon || '📝',
      accentColor: '#6366f1',
      content: opts?.content ?? '',
      checklist: [],
      tags: [],
      pinned: false,
      createdAt: ts,
      updatedAt: ts,
    };
    const next = {
      ...state.bundle,
      notes: [newNote, ...state.bundle.notes],
      updatedAt: ts,
    };
    persistBundle(next);
    set({ bundle: next, activeNoteId: id, aiSummaryResult: null });
    return id;
  },

  createOrOpenDailyNote: () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const title = `Daily Note — ${todayStr}`;
    const state = get();
    const existing = state.bundle.notes.find((n) => n.title === title && !n.archived);
    if (existing) {
      set({ activeNoteId: existing.id, filterNotebookId: 'all', filterTag: null });
      return existing.id;
    }
    return state.createNote({
      notebookId: 'nb-daily',
      title,
      icon: '📅',
      content: `# ${title}\n\n## Top Priorities\n- \n\n## Notes & Thoughts\n`,
    });
  },

  updateNote: (id, patch) => {
    set((s) => {
      const ts = nowIso();
      const next: MasterNotesBundle = {
        ...s.bundle,
        updatedAt: ts,
        notes: s.bundle.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: ts } : n)),
      };
      persistBundle(next);
      return { bundle: next };
    });
  },

  togglePinNote: (id) => {
    const note = get().bundle.notes.find((n) => n.id === id);
    if (note) get().updateNote(id, { pinned: !note.pinned });
  },

  deleteNote: (id) => {
    set((s) => {
      const remaining = s.bundle.notes.filter((n) => n.id !== id);
      const next: MasterNotesBundle = { ...s.bundle, notes: remaining, updatedAt: nowIso() };
      persistBundle(next);
      const nextActive = s.activeNoteId === id ? remaining[0]?.id || '' : s.activeNoteId;
      return { bundle: next, activeNoteId: nextActive };
    });
  },

  addTagToNote: (id, tag) => {
    const clean = tag.trim().replace(/^#/, '').toLowerCase();
    if (!clean) return;
    const note = get().bundle.notes.find((n) => n.id === id);
    if (!note || note.tags.includes(clean)) return;
    get().updateNote(id, { tags: [...note.tags, clean] });
  },

  removeTagFromNote: (id, tag) => {
    const note = get().bundle.notes.find((n) => n.id === id);
    if (!note) return;
    get().updateNote(id, { tags: note.tags.filter((t) => t !== tag) });
  },

  addChecklistItem: (noteId, text) => {
    const clean = text.trim();
    if (!clean) return;
    const note = get().bundle.notes.find((n) => n.id === noteId);
    if (!note) return;
    const item: NoteChecklistItem = {
      id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text: clean,
      done: false,
    };
    get().updateNote(noteId, { checklist: [...note.checklist, item] });
  },

  toggleChecklistItem: (noteId, itemId) => {
    const note = get().bundle.notes.find((n) => n.id === noteId);
    if (!note) return;
    get().updateNote(noteId, {
      checklist: note.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
    });
  },

  removeChecklistItem: (noteId, itemId) => {
    const note = get().bundle.notes.find((n) => n.id === noteId);
    if (!note) return;
    get().updateNote(noteId, {
      checklist: note.checklist.filter((c) => c.id !== itemId),
    });
  },

  runAiSummarize: async (noteId) => {
    const note = get().bundle.notes.find((n) => n.id === noteId);
    if (!note) return;
    set({ isAiBusy: true });
    try {
      const res = await fetch('/api/productivity/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'note-summarize',
          input: `${note.title}\n\n${note.content}`,
        }),
      });
      const data = await res.json();
      set({
        isAiBusy: false,
        aiSummaryResult: data?.summary || 'No summary generated.',
      });
    } catch {
      set({ isAiBusy: false, toastMessage: 'Could not reach AI summarize service' });
      setTimeout(() => set({ toastMessage: null }), 2600);
    }
  },

  loadBundle: (bundle, fileId = null) => {
    const next = { ...bundle, fileId: fileId ?? bundle.fileId };
    persistBundle(next);
    set({ bundle: next, activeNoteId: next.notes[0]?.id || '', aiSummaryResult: null });
  },

  saveToCloudDrive: async () => {
    const { bundle } = get();
    set({ isSaving: true, toastMessage: 'Saving .mnote notebook to Master Cloud...' });
    try {
      const safeName = (bundle.title || 'Master Notebook').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.mnote') ? safeName : `${safeName}.mnote`;
      const jsonStr = serializeMnoteJson({ ...bundle, updatedAt: nowIso() });
      const blob = new Blob([jsonStr], { type: 'application/x-master-note' });
      const file = new File([blob], fileName, { type: 'application/x-master-note' });
      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {
        // Guest session fallback
      }
      const uploadedId = (uploaded as any)?.file?.id || (uploaded as any)?.id || bundle.fileId;
      set((s) => {
        const next = { ...s.bundle, fileId: uploadedId || s.bundle.fileId };
        persistBundle(next);
        return { isSaving: false, bundle: next, toastMessage: `Saved "${fileName}" to Master Cloud ✨` };
      });
      setTimeout(() => set({ toastMessage: null }), 2800);
      return uploadedId || null;
    } catch (err: any) {
      set({ isSaving: false, toastMessage: err?.message || 'Cloud login required — notes remain saved locally!' });
      setTimeout(() => set({ toastMessage: null }), 3200);
      return null;
    }
  },
}));
