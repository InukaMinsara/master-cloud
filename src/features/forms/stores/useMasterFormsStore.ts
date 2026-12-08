import { create } from 'zustand';
import {
  FormDocumentTab,
  FormField,
  FormFieldType,
  FormThemeConfig,
  FormSettingsConfig,
  FormResponseSubmission,
  FormModeView,
  FormsRibbonTab,
  FormsUiSkin,
} from '../types';
import { FORMS_TEMPLATES, createFieldByType, genFormId } from '../formsTemplates';
import { api } from '@/services/api';

const STORAGE_SKIN_KEY = 'master_forms_ui_skin';
const STORAGE_DRAFT_KEY = 'master_forms_autosave_v1';

const getInitialSkin = (): FormsUiSkin => {
  try {
    const raw = localStorage.getItem(STORAGE_SKIN_KEY);
    if (raw === 'wps-violet' || raw === 'wps-light' || raw === 'wps-dark' || raw === 'app') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'wps-violet';
};

const createInitialFormTab = (
  templateId: string = 'product-feedback',
  customTitle?: string,
  author: string = 'Master Cloud User'
): FormDocumentTab => {
  const tpl = FORMS_TEMPLATES.find((t) => t.id === templateId) || FORMS_TEMPLATES[0];
  const base = tpl.buildForm();
  return {
    ...base,
    id: genFormId('form'),
    fileId: null,
    title: customTitle || base.title,
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author,
  };
};

const cloneFields = (fields: FormField[]): FormField[] => JSON.parse(JSON.stringify(fields));

const mutateFormFields = (
  state: MasterFormsState,
  mutator: (form: FormDocumentTab) => Partial<FormDocumentTab>,
  recordHistory: boolean = true
): Partial<MasterFormsState> => {
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== state.activeTabId) return tab;
    const historyPast = recordHistory
      ? [...tab.historyPast.slice(-29), cloneFields(tab.fields)]
      : tab.historyPast;
    return {
      ...tab,
      ...mutator(tab),
      historyPast,
      historyFuture: recordHistory ? [] : tab.historyFuture,
      isDirty: true,
    };
  });

  try {
    const active = tabs.find((t) => t.id === state.activeTabId);
    if (active) {
      localStorage.setItem(
        STORAGE_DRAFT_KEY,
        JSON.stringify({
          title: active.title,
          description: active.description,
          fields: active.fields,
          responses: active.responses,
          theme: active.theme,
          settings: active.settings,
        })
      );
    }
  } catch {
    // ignore storage errors
  }

  return { tabs };
};

interface MasterFormsState {
  tabs: FormDocumentTab[];
  activeTabId: string;

  uiSkin: FormsUiSkin;
  activeRibbonTab: FormsRibbonTab;
  modeView: FormModeView;
  isRibbonCollapsed: boolean;
  isBackstageOpen: boolean;
  backstageSection: 'info' | 'new' | 'open' | 'export';
  isSaving: boolean;

  isShareModalOpen: boolean;
  isCommandPaletteOpen: boolean;
  isShortcutsOpen: boolean;

  setUiSkin: (skin: FormsUiSkin) => void;
  setActiveRibbonTab: (tab: FormsRibbonTab) => void;
  setModeView: (mode: FormModeView) => void;
  toggleRibbonCollapsed: () => void;
  openBackstage: (sec?: MasterFormsState['backstageSection']) => void;
  closeBackstage: () => void;
  setIsShareModalOpen: (open: boolean) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;

  // Form Tab Lifecycle
  setActiveTabId: (id: string) => void;
  openNewForm: (templateId?: string, title?: string) => void;
  openImportedForm: (data: Partial<FormDocumentTab>, fileId?: string | null) => void;
  closeTab: (id: string) => void;
  updateFormMeta: (title?: string, description?: string) => void;
  saveForm: () => Promise<void>;

  // Undo / Redo
  undo: () => void;
  redo: () => void;

  // Field CRUD
  setActiveFieldId: (id: string | null) => void;
  addField: (type: FormFieldType, afterFieldId?: string | null) => void;
  updateField: (fieldId: string, patch: Partial<FormField>) => void;
  duplicateField: (fieldId: string) => void;
  deleteField: (fieldId: string) => void;
  moveField: (fromIndex: number, toIndex: number) => void;

  // Theme & Settings
  updateTheme: (patch: Partial<FormThemeConfig>) => void;
  updateSettings: (patch: Partial<FormSettingsConfig>) => void;

  // Responses
  submitResponse: (
    respondentName: string,
    answers: Record<string, string | string[] | number>,
    completionSec: number
  ) => FormResponseSubmission | null;
  addSampleResponse: () => void;
  clearResponses: () => void;
}

const defaultFormTab = createInitialFormTab('product-feedback');

export const useMasterFormsStore = create<MasterFormsState>((set, get) => ({
  tabs: [defaultFormTab],
  activeTabId: defaultFormTab.id,

  uiSkin: getInitialSkin(),
  activeRibbonTab: 'design',
  modeView: 'builder',
  isRibbonCollapsed: false,
  isBackstageOpen: false,
  backstageSection: 'info',
  isSaving: false,

  isShareModalOpen: false,
  isCommandPaletteOpen: false,
  isShortcutsOpen: false,

  setUiSkin: (uiSkin) => {
    try {
      localStorage.setItem(STORAGE_SKIN_KEY, uiSkin);
    } catch {
      // ignore
    }
    set({ uiSkin });
  },

  setActiveRibbonTab: (tab) => {
    if (tab === 'menu') {
      set({ isBackstageOpen: true });
      return;
    }
    const modeSync: FormModeView | null =
      tab === 'responses' ? 'responses' : tab === 'settings' ? 'settings' : null;
    set((s) => ({
      activeRibbonTab: tab,
      isRibbonCollapsed: false,
      modeView: modeSync || (s.modeView === 'responses' || s.modeView === 'settings' ? 'builder' : s.modeView),
    }));
  },

  setModeView: (modeView) => set({ modeView }),
  toggleRibbonCollapsed: () => set((s) => ({ isRibbonCollapsed: !s.isRibbonCollapsed })),
  openBackstage: (backstageSection = 'info') => set({ isBackstageOpen: true, backstageSection }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  setIsShareModalOpen: (open) => set({ isShareModalOpen: open }),
  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),

  setActiveTabId: (id) => set({ activeTabId: id }),

  openNewForm: (templateId = 'product-feedback', title) => {
    const next = createInitialFormTab(templateId, title);
    set((s) => ({
      tabs: [...s.tabs, next],
      activeTabId: next.id,
      isBackstageOpen: false,
      modeView: 'builder',
      activeRibbonTab: 'design',
    }));
  },

  openImportedForm: (data, fileId = null) => {
    const base = createInitialFormTab('blank-form');
    const tab: FormDocumentTab = {
      ...base,
      id: genFormId('form'),
      fileId,
      title: data.title || 'Imported Form',
      description: data.description || '',
      fields: Array.isArray(data.fields) && data.fields.length > 0 ? data.fields : base.fields,
      responses: Array.isArray(data.responses) ? data.responses : [],
      theme: data.theme || base.theme,
      settings: data.settings || base.settings,
      activeFieldId: data.fields?.[0]?.id || base.activeFieldId,
      isDirty: false,
    };
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      isBackstageOpen: false,
      modeView: 'builder',
    }));
  },

  closeTab: (id) => {
    const s = get();
    if (s.tabs.length <= 1) {
      const fresh = createInitialFormTab('blank-form');
      set({ tabs: [fresh], activeTabId: fresh.id });
      return;
    }
    const remaining = s.tabs.filter((t) => t.id !== id);
    const nextId = s.activeTabId === id ? remaining[remaining.length - 1].id : s.activeTabId;
    set({ tabs: remaining, activeTabId: nextId });
  },

  updateFormMeta: (title, description) =>
    set((s) =>
      mutateFormFields(
        s,
        (f) => ({
          title: title !== undefined ? title : f.title,
          description: description !== undefined ? description : f.description,
        }),
        false
      )
    ),

  saveForm: async () => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    if (!tab) return;
    set({ isSaving: true });
    try {
      const payload = JSON.stringify({
        format: 'mform',
        version: '1.0',
        title: tab.title,
        description: tab.description,
        fields: tab.fields,
        responses: tab.responses,
        theme: tab.theme,
        settings: tab.settings,
        updatedAt: new Date().toISOString(),
      });
      localStorage.setItem(STORAGE_DRAFT_KEY, payload);
      if (tab.fileId) {
        const blob = new Blob([payload], { type: 'application/x-master-form' });
        await api.uploadFile(
          new File([blob], `${tab.title.trim() || 'Form'}.mform`, { type: 'application/x-master-form' }),
          null
        );
      }
      set((state) => ({
        isSaving: false,
        tabs: state.tabs.map((t) =>
          t.id === tab.id ? { ...t, isDirty: false, lastSavedAt: new Date().toISOString() } : t
        ),
      }));
    } catch {
      set({ isSaving: false });
    }
  },

  undo: () =>
    set((s) => ({
      tabs: s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId || tab.historyPast.length === 0) return tab;
        const prev = tab.historyPast[tab.historyPast.length - 1];
        return {
          ...tab,
          fields: prev,
          historyPast: tab.historyPast.slice(0, -1),
          historyFuture: [cloneFields(tab.fields), ...tab.historyFuture].slice(0, 30),
          isDirty: true,
        };
      }),
    })),

  redo: () =>
    set((s) => ({
      tabs: s.tabs.map((tab) => {
        if (tab.id !== s.activeTabId || tab.historyFuture.length === 0) return tab;
        const next = tab.historyFuture[0];
        return {
          ...tab,
          fields: next,
          historyPast: [...tab.historyPast, cloneFields(tab.fields)].slice(-30),
          historyFuture: tab.historyFuture.slice(1),
          isDirty: true,
        };
      }),
    })),

  setActiveFieldId: (id) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, activeFieldId: id } : t)),
    })),

  addField: (type, afterFieldId) =>
    set((s) =>
      mutateFormFields(s, (form) => {
        const created = createFieldByType(type, form.fields.length + 1);
        const anchorId = afterFieldId ?? form.activeFieldId;
        const idx = anchorId ? form.fields.findIndex((f) => f.id === anchorId) : -1;
        const next = [...form.fields];
        if (idx >= 0) next.splice(idx + 1, 0, created);
        else next.push(created);
        return { fields: next, activeFieldId: created.id };
      })
    ),

  updateField: (fieldId, patch) =>
    set((s) =>
      mutateFormFields(s, (form) => ({
        fields: form.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
      }))
    ),

  duplicateField: (fieldId) =>
    set((s) =>
      mutateFormFields(s, (form) => {
        const idx = form.fields.findIndex((f) => f.id === fieldId);
        if (idx < 0) return {};
        const copy: FormField = JSON.parse(JSON.stringify(form.fields[idx]));
        copy.id = genFormId('q');
        copy.title = `${copy.title} (Copy)`;
        const next = [...form.fields];
        next.splice(idx + 1, 0, copy);
        return { fields: next, activeFieldId: copy.id };
      })
    ),

  deleteField: (fieldId) =>
    set((s) =>
      mutateFormFields(s, (form) => {
        if (form.fields.length <= 1) return {};
        const idx = form.fields.findIndex((f) => f.id === fieldId);
        const next = form.fields.filter((f) => f.id !== fieldId);
        const nextActive =
          form.activeFieldId === fieldId
            ? next[Math.max(0, Math.min(next.length - 1, idx))]?.id || null
            : form.activeFieldId;
        return { fields: next, activeFieldId: nextActive };
      })
    ),

  moveField: (fromIndex, toIndex) =>
    set((s) =>
      mutateFormFields(s, (form) => {
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= form.fields.length ||
          toIndex >= form.fields.length
        ) {
          return {};
        }
        const next = [...form.fields];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return { fields: next };
      })
    ),

  updateTheme: (patch) =>
    set((s) =>
      mutateFormFields(
        s,
        (form) => ({ theme: { ...form.theme, ...patch } }),
        false
      )
    ),

  updateSettings: (patch) =>
    set((s) =>
      mutateFormFields(
        s,
        (form) => ({ settings: { ...form.settings, ...patch } }),
        false
      )
    ),

  submitResponse: (respondentName, answers, completionSec) => {
    const s = get();
    const form = s.tabs.find((t) => t.id === s.activeTabId);
    if (!form || !form.settings.acceptingResponses) return null;

    let quizScore = 0;
    let quizTotal = 0;
    if (form.settings.isQuiz) {
      form.fields.forEach((f) => {
        if (f.points && f.correctOption) {
          quizTotal += f.points;
          if (String(answers[f.id] || '') === f.correctOption) {
            quizScore += f.points;
          }
        }
      });
    }

    const entry: FormResponseSubmission = {
      id: genFormId('resp'),
      submittedAt: new Date().toLocaleString([], {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      respondentName: respondentName.trim() || 'Anonymous Respondent',
      completionSec: Math.max(5, Math.round(completionSec)),
      answers,
      ...(form.settings.isQuiz ? { quizScore, quizTotal } : {}),
    };

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === s.activeTabId
          ? { ...t, responses: [entry, ...t.responses], isDirty: true }
          : t
      ),
    }));

    return entry;
  },

  addSampleResponse: () => {
    const s = get();
    const form = s.tabs.find((t) => t.id === s.activeTabId);
    if (!form) return;
    const answers: Record<string, string | string[] | number> = {};
    form.fields.forEach((f) => {
      if (f.type === 'rating') answers[f.id] = 4 + Math.round(Math.random());
      else if (f.type === 'nps') answers[f.id] = 8 + Math.round(Math.random() * 2);
      else if (f.type === 'multiple-choice' || f.type === 'dropdown') {
        const opts = f.options || ['Option A'];
        answers[f.id] = opts[Math.floor(Math.random() * opts.length)];
      } else if (f.type === 'checkboxes') {
        answers[f.id] = (f.options || []).slice(0, 2);
      } else if (f.type === 'short-text' || f.type === 'long-text') {
        answers[f.id] = 'Great performance & seamless office workflow!';
      }
    });
    s.submitResponse(`Guest #${form.responses.length + 1}`, answers, 48 + Math.round(Math.random() * 45));
  },

  clearResponses: () =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, responses: [], isDirty: true } : t)),
    })),
}));
