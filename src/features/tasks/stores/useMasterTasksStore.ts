import { create } from 'zustand';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  MasterTaskItem,
  MasterTasksBundle,
  TaskPriority,
  TaskProject,
  TaskRecurrence,
  TaskStatus,
} from '../types';
import {
  computeNextRecurringDueDate,
  formatTaskDateIso,
  parseMtaskJson,
  parseNaturalTaskInput,
  serializeMtaskJson,
} from '../tasksEngine';

const STORAGE_KEY = 'master_tasks_workspace_v1';

const DEFAULT_PROJECTS: TaskProject[] = [
  { id: 'proj-inbox', name: 'Inbox', color: '#6366f1', icon: '📥' },
  { id: 'proj-work', name: 'Work & Launch', color: '#14b8a6', icon: '🚀' },
  { id: 'proj-study', name: 'Study & Growth', color: '#f59e0b', icon: '📚' },
  { id: 'proj-personal', name: 'Personal', color: '#ec4899', icon: '🏡' },
];

function createStarterTasks(): MasterTasksBundle {
  const todayIso = formatTaskDateIso(new Date());
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const tmrwIso = formatTaskDateIso(d);
  const ts = new Date().toISOString();

  return {
    version: 1,
    id: 'tasks-workspace-default',
    fileId: null,
    title: 'Master Tasks',
    projects: DEFAULT_PROJECTS,
    updatedAt: ts,
    tasks: [
      {
        id: 't-1',
        title: 'Finish Product Launch Demo',
        description: 'Prepare final slides and test screen transitions',
        status: 'in_progress',
        priority: 'p1',
        dueDate: todayIso,
        dueTime: '11:00',
        projectId: 'proj-work',
        tags: ['launch', 'work'],
        recurrence: 'none',
        subtasks: [
          { id: 'st-1', title: 'Update cover visuals', done: true },
          { id: 'st-2', title: 'Verify final checklist items', done: false },
        ],
        estimatedMinutes: 45,
        pomodorosCompleted: 1,
        createdAt: ts,
      },
      {
        id: 't-2',
        title: 'Review Weekly Sprint Priorities',
        status: 'todo',
        priority: 'p2',
        dueDate: todayIso,
        dueTime: '15:00',
        projectId: 'proj-study',
        tags: ['study'],
        recurrence: 'weekly',
        subtasks: [],
        estimatedMinutes: 25,
        pomodorosCompleted: 0,
        createdAt: ts,
      },
      {
        id: 't-3',
        title: 'Evening Walk & Hydration Check',
        status: 'todo',
        priority: 'p3',
        dueDate: tmrwIso,
        dueTime: '17:30',
        projectId: 'proj-personal',
        tags: ['health'],
        recurrence: 'daily',
        subtasks: [],
        estimatedMinutes: 30,
        pomodorosCompleted: 0,
        createdAt: ts,
      },
    ],
  };
}

function loadPersisted(): MasterTasksBundle {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = parseMtaskJson(raw);
      if (parsed && parsed.tasks.length > 0) return parsed;
    }
  } catch {}
  return createStarterTasks();
}

function persist(bundle: MasterTasksBundle) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch {}
}

export type TaskSmartFilter = 'today' | 'upcoming' | 'all' | 'completed';

interface MasterTasksState {
  bundle: MasterTasksBundle;
  smartFilter: TaskSmartFilter;
  selectedProjectId: string | null;
  viewMode: 'list' | 'board';
  searchQuery: string;

  // Pomodoro Focus State
  focusTaskId: string | null;
  focusSecondsLeft: number;
  focusRunning: boolean;

  isAiBusy: boolean;
  isSaving: boolean;
  toastMessage: string | null;

  setSmartFilter: (f: TaskSmartFilter) => void;
  setSelectedProjectId: (id: string | null) => void;
  setViewMode: (m: 'list' | 'board') => void;
  setSearchQuery: (q: string) => void;
  setToastMessage: (m: string | null) => void;

  addProject: (name: string, icon?: string, color?: string) => void;
  addTask: (opts: {
    title: string;
    description?: string;
    priority?: TaskPriority;
    dueDate?: string | null;
    dueTime?: string | null;
    projectId?: string;
    tags?: string[];
    recurrence?: TaskRecurrence;
    estimatedMinutes?: number;
  }) => string;
  quickAddNatural: (raw: string) => string;
  updateTask: (id: string, patch: Partial<MasterTaskItem>) => void;
  toggleTaskDone: (id: string) => void;
  setTaskStatus: (id: string, status: TaskStatus) => void;
  deleteTask: (id: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subId: string) => void;

  // Focus Timer
  startFocus: (taskId: string, minutes?: number) => void;
  toggleFocusTimer: () => void;
  stopFocusTimer: () => void;
  tickFocusTimer: () => void;

  runAiGoalBreakdown: (goal: string) => Promise<number>;
  loadBundle: (bundle: MasterTasksBundle, fileId?: string | null) => void;
  saveToCloudDrive: () => Promise<string | null>;
}

const initBundle = loadPersisted();

export const useMasterTasksStore = create<MasterTasksState>((set, get) => ({
  bundle: initBundle,
  smartFilter: 'all',
  selectedProjectId: null,
  viewMode: 'list',
  searchQuery: '',

  focusTaskId: null,
  focusSecondsLeft: 1500,
  focusRunning: false,

  isAiBusy: false,
  isSaving: false,
  toastMessage: null,

  setSmartFilter: (smartFilter) => set({ smartFilter, selectedProjectId: null }),
  setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setToastMessage: (toastMessage) => set({ toastMessage }),

  addProject: (name, icon = '📁', color = '#6366f1') => {
    const clean = name.trim();
    if (!clean) return;
    const proj: TaskProject = { id: `proj-${Date.now().toString(36)}`, name: clean, icon, color };
    set((s) => {
      const next = { ...s.bundle, projects: [...s.bundle.projects, proj], updatedAt: new Date().toISOString() };
      persist(next);
      return { bundle: next, selectedProjectId: proj.id };
    });
  },

  addTask: (opts) => {
    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const state = get();
    const projectId = opts.projectId || state.selectedProjectId || 'proj-inbox';
    const task: MasterTaskItem = {
      id,
      title: opts.title.trim() || 'Untitled Task',
      description: opts.description,
      status: 'todo',
      priority: opts.priority || 'p3',
      dueDate: opts.dueDate === undefined ? formatTaskDateIso(new Date()) : opts.dueDate,
      dueTime: opts.dueTime || null,
      projectId,
      tags: opts.tags || [],
      recurrence: opts.recurrence || 'none',
      subtasks: [],
      estimatedMinutes: opts.estimatedMinutes || 25,
      pomodorosCompleted: 0,
      createdAt: new Date().toISOString(),
    };
    const next: MasterTasksBundle = {
      ...state.bundle,
      tasks: [task, ...state.bundle.tasks],
      updatedAt: new Date().toISOString(),
    };
    persist(next);
    set({ bundle: next });
    return id;
  },

  quickAddNatural: (raw) => {
    const todayIso = formatTaskDateIso(new Date());
    const parsed = parseNaturalTaskInput(raw, todayIso);
    const matchingProj = get().bundle.projects.find((p) =>
      parsed.tags.some((t) => p.name.toLowerCase().includes(t))
    );
    const id = get().addTask({
      title: parsed.title,
      priority: parsed.priority,
      dueDate: parsed.dueDate || todayIso,
      dueTime: parsed.dueTime,
      tags: parsed.tags,
      recurrence: parsed.recurrence,
      projectId: matchingProj?.id || get().selectedProjectId || 'proj-inbox',
    });
    set({ toastMessage: `Added "${parsed.title}" (${parsed.priority.toUpperCase()}) ✅` });
    setTimeout(() => set({ toastMessage: null }), 2200);
    return id;
  },

  updateTask: (id, patch) => {
    set((s) => {
      const next: MasterTasksBundle = {
        ...s.bundle,
        tasks: s.bundle.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        updatedAt: new Date().toISOString(),
      };
      persist(next);
      return { bundle: next };
    });
  },

  toggleTaskDone: (id) => {
    const task = get().bundle.tasks.find((t) => t.id === id);
    if (!task) return;
    const isNowDone = task.status !== 'done';
    get().updateTask(id, {
      status: isNowDone ? 'done' : 'todo',
      completedAt: isNowDone ? new Date().toISOString() : null,
    });

    if (isNowDone && task.recurrence !== 'none') {
      const nextDue = computeNextRecurringDueDate(task.dueDate, task.recurrence);
      get().addTask({
        title: task.title,
        description: task.description,
        priority: task.priority,
        dueDate: nextDue,
        dueTime: task.dueTime,
        projectId: task.projectId,
        tags: task.tags,
        recurrence: task.recurrence,
      });
      set({ toastMessage: `Recurring task rescheduled for ${nextDue} 🔁` });
      setTimeout(() => set({ toastMessage: null }), 2600);
    }
  },

  setTaskStatus: (id, status) => {
    get().updateTask(id, {
      status,
      completedAt: status === 'done' ? new Date().toISOString() : null,
    });
  },

  deleteTask: (id) => {
    set((s) => {
      const next: MasterTasksBundle = {
        ...s.bundle,
        tasks: s.bundle.tasks.filter((t) => t.id !== id),
        updatedAt: new Date().toISOString(),
      };
      persist(next);
      return { bundle: next, focusTaskId: s.focusTaskId === id ? null : s.focusTaskId };
    });
  },

  addSubtask: (taskId, title) => {
    const clean = title.trim();
    if (!clean) return;
    const task = get().bundle.tasks.find((t) => t.id === taskId);
    if (!task) return;
    get().updateTask(taskId, {
      subtasks: [...task.subtasks, { id: `sub-${Date.now()}`, title: clean, done: false }],
    });
  },

  toggleSubtask: (taskId, subId) => {
    const task = get().bundle.tasks.find((t) => t.id === taskId);
    if (!task) return;
    get().updateTask(taskId, {
      subtasks: task.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)),
    });
  },

  startFocus: (taskId, minutes = 25) => {
    set({
      focusTaskId: taskId,
      focusSecondsLeft: minutes * 60,
      focusRunning: true,
    });
  },

  toggleFocusTimer: () => set((s) => ({ focusRunning: s.focusSecondsLeft > 0 ? !s.focusRunning : false })),
  stopFocusTimer: () => set({ focusTaskId: null, focusRunning: false, focusSecondsLeft: 1500 }),

  tickFocusTimer: () => {
    const state = get();
    if (!state.focusRunning) return;
    if (state.focusSecondsLeft <= 1) {
      if (state.focusTaskId) {
        const t = state.bundle.tasks.find((x) => x.id === state.focusTaskId);
        if (t) get().updateTask(t.id, { pomodorosCompleted: (t.pomodorosCompleted || 0) + 1 });
      }
      set({ focusSecondsLeft: 0, focusRunning: false, toastMessage: '🍅 Focus session complete! Great work!' });
      return;
    }
    set({ focusSecondsLeft: state.focusSecondsLeft - 1 });
  },

  runAiGoalBreakdown: async (goal) => {
    set({ isAiBusy: true });
    try {
      const res = await fetch('/api/productivity/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'task-breakdown', input: goal }),
      });
      const data = await res.json();
      const list = Array.isArray(data?.tasks) ? data.tasks : [];
      const todayIso = formatTaskDateIso(new Date());
      list.forEach((item: any) => {
        get().addTask({
          title: String(item.title || 'Sub-milestone'),
          priority: item.priority || 'p2',
          estimatedMinutes: Number(item.estimatedMinutes || 25),
          dueDate: todayIso,
          tags: ['ai-goal'],
        });
      });
      set({ isAiBusy: false, toastMessage: `AI created ${list.length} actionable tasks ✨` });
      setTimeout(() => set({ toastMessage: null }), 2800);
      return list.length;
    } catch {
      set({ isAiBusy: false, toastMessage: 'AI breakdown failed' });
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
    set({ isSaving: true, toastMessage: 'Saving .mtask list to Master Cloud...' });
    try {
      const safeName = (bundle.title || 'Master Tasks').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = safeName.toLowerCase().endsWith('.mtask') ? safeName : `${safeName}.mtask`;
      const jsonStr = serializeMtaskJson({ ...bundle, updatedAt: new Date().toISOString() });
      const blob = new Blob([jsonStr], { type: 'application/x-master-task' });
      const file = new File([blob], fileName, { type: 'application/x-master-task' });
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
      set({ isSaving: false, toastMessage: err?.message || 'Cloud login required — tasks stay saved locally!' });
      setTimeout(() => set({ toastMessage: null }), 3200);
      return null;
    }
  },
}));
