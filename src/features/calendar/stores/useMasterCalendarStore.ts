import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  CalendarCategory,
  CalendarViewMode,
  MasterCalendarBundle,
  MasterCalendarEvent,
} from '../types';
import {
  formatDateIsoLocal,
  parseMcalJson,
  parseNaturalEventInput,
  serializeMcalJson,
} from '../calendarEngine';

const STORAGE_KEY = 'master_calendar_workspace_v1';

const today = () => formatDateIsoLocal(new Date());

function addDays(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  return formatDateIsoLocal(new Date(y, m - 1, d + delta));
}

function createStarterCalendar(): MasterCalendarBundle {
  const t = today();
  return {
    version: 1,
    id: 'cal-workspace-default',
    fileId: null,
    title: 'Master Calendar',
    updatedAt: new Date().toISOString(),
    events: [
      {
        id: 'ev-standup',
        title: 'Morning Sprint & Priorities',
        date: t,
        startTime: '09:30',
        endTime: '10:15',
        category: 'work',
        location: 'Studio Meet',
        description: 'Review today’s Master Tasks & Whiteboard sprint cards.',
      },
      {
        id: 'ev-study',
        title: 'Deep Focus Session',
        date: t,
        startTime: '14:00',
        endTime: '15:30',
        category: 'study',
        description: 'Distraction-free block',
      },
      {
        id: 'ev-health',
        title: 'Evening Walk / Workout',
        date: addDays(t, 1),
        startTime: '17:30',
        endTime: '18:30',
        category: 'health',
      },
    ],
  };
}

function loadPersisted(): MasterCalendarBundle {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = parseMcalJson(raw);
      if (parsed) return parsed;
    }
  } catch {
    // Fallback cleanly
  }
  return createStarterCalendar();
}

function persist(bundle: MasterCalendarBundle) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch {}
}

interface MasterCalendarState {
  bundle: MasterCalendarBundle;
  viewMode: CalendarViewMode;
  selectedDate: string; // YYYY-MM-DD
  visibleCategories: Record<CalendarCategory, boolean>;
  showTasksLayer: boolean;
  isAiBusy: boolean;
  isSaving: boolean;
  toastMessage: string | null;

  setViewMode: (m: CalendarViewMode) => void;
  setSelectedDate: (iso: string) => void;
  navigatePeriod: (dir: -1 | 1) => void;
  jumpToToday: () => void;
  toggleCategory: (cat: CalendarCategory) => void;
  setShowTasksLayer: (v: boolean) => void;
  setToastMessage: (m: string | null) => void;

  addEvent: (ev: Omit<MasterCalendarEvent, 'id'> & { id?: string }) => string;
  quickAddNatural: (raw: string) => string;
  updateEvent: (id: string, patch: Partial<MasterCalendarEvent>) => void;
  deleteEvent: (id: string) => void;
  importEventsBatch: (events: MasterCalendarEvent[]) => void;

  runAiDayPlanner: (goal: string) => Promise<number>;
  loadBundle: (bundle: MasterCalendarBundle, fileId?: string | null) => void;
  saveToCloudDrive: () => Promise<string | null>;
}

const initBundle = loadPersisted();

export const useMasterCalendarStore = create<MasterCalendarState>((set, get) => ({
  bundle: initBundle,
  viewMode: 'month',
  selectedDate: today(),
  visibleCategories: {
    work: true,
    personal: true,
    study: true,
    health: true,
    holiday: true,
  },
  showTasksLayer: true,
  isAiBusy: false,
  isSaving: false,
  toastMessage: null,

  setViewMode: (viewMode) => set({ viewMode }),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  jumpToToday: () => set({ selectedDate: today() }),

  navigatePeriod: (dir) => {
    const { viewMode, selectedDate } = get();
    const [y, m, d] = selectedDate.split('-').map(Number);
    if (viewMode === 'month') {
      set({ selectedDate: formatDateIsoLocal(new Date(y, m - 1 + dir, 1)) });
    } else if (viewMode === 'week') {
      set({ selectedDate: formatDateIsoLocal(new Date(y, m - 1, d + dir * 7)) });
    } else {
      set({ selectedDate: formatDateIsoLocal(new Date(y, m - 1, d + dir)) });
    }
  },

  toggleCategory: (cat) =>
    set((s) => ({
      visibleCategories: { ...s.visibleCategories, [cat]: !s.visibleCategories[cat] },
    })),

  setShowTasksLayer: (showTasksLayer) => set({ showTasksLayer }),
  setToastMessage: (toastMessage) => set({ toastMessage }),

  addEvent: (ev) => {
    const id = ev.id || `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record: MasterCalendarEvent = {
      ...ev,
      id,
    };
    set((s) => {
      const next: MasterCalendarBundle = {
        ...s.bundle,
        events: [...s.bundle.events, record],
        updatedAt: new Date().toISOString(),
      };
      persist(next);
      return { bundle: next, toastMessage: `Scheduled "${record.title}" (${record.date})` };
    });
    setTimeout(() => set({ toastMessage: null }), 2400);
    return id;
  },

  quickAddNatural: (raw) => {
    const parsed = parseNaturalEventInput(raw, get().selectedDate);
    return get().addEvent({
      title: parsed.title,
      date: parsed.date,
      startTime: parsed.startTime,
      endTime: parsed.endTime,
      location: parsed.location,
      category: parsed.category,
    });
  },

  updateEvent: (id, patch) => {
    set((s) => {
      const next: MasterCalendarBundle = {
        ...s.bundle,
        events: s.bundle.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        updatedAt: new Date().toISOString(),
      };
      persist(next);
      return { bundle: next };
    });
  },

  deleteEvent: (id) => {
    set((s) => {
      const next: MasterCalendarBundle = {
        ...s.bundle,
        events: s.bundle.events.filter((e) => e.id !== id),
        updatedAt: new Date().toISOString(),
      };
      persist(next);
      return { bundle: next };
    });
  },

  importEventsBatch: (events) => {
    set((s) => {
      const next: MasterCalendarBundle = {
        ...s.bundle,
        events: [...s.bundle.events, ...events],
        updatedAt: new Date().toISOString(),
      };
      persist(next);
      return { bundle: next, toastMessage: `Imported ${events.length} calendar events 📅` };
    });
    setTimeout(() => set({ toastMessage: null }), 2600);
  },

  runAiDayPlanner: async (goal) => {
    const targetDate = get().selectedDate;
    set({ isAiBusy: true });
    try {
      const res = await fetch('/api/productivity/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'calendar-plan',
          input: goal,
          todayIso: targetDate,
        }),
      });
      const data = await res.json();
      const blocks = Array.isArray(data?.events) ? data.events : [];
      const created: MasterCalendarEvent[] = blocks.map((b: any, i: number) => ({
        id: `ai-ev-${Date.now()}-${i}`,
        title: String(b.title || 'Focus Block'),
        date: String(b.date || targetDate),
        startTime: String(b.startTime || '09:00'),
        endTime: String(b.endTime || '10:00'),
        category: b.category || 'work',
        description: 'AI Planned Block',
      }));
      if (created.length > 0) {
        get().importEventsBatch(created);
      }
      set({ isAiBusy: false });
      return created.length;
    } catch {
      set({ isAiBusy: false, toastMessage: 'AI day planner failed' });
      setTimeout(() => set({ toastMessage: null }), 2400);
      return 0;
    }
  },

  loadBundle: (bundle, fileId = null) => {
    const next = { ...bundle, fileId: fileId ?? bundle.fileId };
    persist(next);
    set({ bundle: next });
  },

  saveToCloudDrive: async () => {
    const { bundle } = get();
    set({ isSaving: true, toastMessage: 'Saving .mcal calendar to Master Cloud...' });
    try {
      const safeName = (bundle.title || 'Master Calendar').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.mcal') ? safeName : `${safeName}.mcal`;
      const jsonStr = serializeMcalJson({ ...bundle, updatedAt: new Date().toISOString() });
      const blob = new Blob([jsonStr], { type: 'application/x-master-calendar' });
      const file = new File([blob], fileName, { type: 'application/x-master-calendar' });
      const uploaded = await api.uploadFile(file, null);
      try {
        await useFileStore.getState().fetchItems();
      } catch {}
      const uploadedId = (uploaded as any)?.file?.id || (uploaded as any)?.id || bundle.fileId;
      set((s) => {
        const next = { ...s.bundle, fileId: uploadedId || s.bundle.fileId };
        persist(next);
        return { isSaving: false, bundle: next, toastMessage: `Saved "${fileName}" to Master Cloud ✨` };
      });
      setTimeout(() => set({ toastMessage: null }), 2800);
      return uploadedId || null;
    } catch (err: any) {
      set({ isSaving: false, toastMessage: err?.message || 'Cloud login required — events stay saved locally!' });
      setTimeout(() => set({ toastMessage: null }), 3200);
      return null;
    }
  },
}));
