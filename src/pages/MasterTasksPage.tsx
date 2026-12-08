import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Cloud,
  Columns3,
  Download,
  Flag,
  FolderPlus,
  List,
  ListTodo,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import {
  computeProductivityStats,
  formatTaskDateIso,
  parseMtaskJson,
  parseNaturalTaskInput,
  serializeMtaskJson,
  sortTasksSmart,
} from '@/features/tasks/tasksEngine';
import { useMasterTasksStore } from '@/features/tasks/stores/useMasterTasksStore';
import { MasterTaskItem, TaskPriority } from '@/features/tasks/types';

const PRIO_META: Record<TaskPriority, { label: string; badge: string; ring: string }> = {
  p1: { label: 'P1 Urgent', badge: 'bg-rose-100 text-rose-700 border-rose-200', ring: 'text-rose-500' },
  p2: { label: 'P2 High', badge: 'bg-amber-100 text-amber-800 border-amber-200', ring: 'text-amber-500' },
  p3: { label: 'P3 Normal', badge: 'bg-sky-100 text-sky-700 border-sky-200', ring: 'text-sky-500' },
  p4: { label: 'P4 Low', badge: 'bg-slate-100 text-slate-600 border-slate-200', ring: 'text-slate-400' },
};

export const MasterTasksPage: React.FC = () => {
  const navigate = useNavigate();
  const { taskId } = useParams<{ taskId?: string }>();
  const [searchParams] = useSearchParams();
  const fileId = searchParams.get('fileId') || (taskId && taskId !== 'new' ? taskId : null);

  const {
    bundle,
    smartFilter,
    selectedProjectId,
    viewMode,
    searchQuery,
    focusTaskId,
    focusSecondsLeft,
    focusRunning,
    isAiBusy,
    isSaving,
    toastMessage,
    setSmartFilter,
    setSelectedProjectId,
    setViewMode,
    setSearchQuery,
    addProject,
    quickAddNatural,
    toggleTaskDone,
    setTaskStatus,
    deleteTask,
    addSubtask,
    toggleSubtask,
    startFocus,
    toggleFocusTimer,
    stopFocusTimer,
    tickFocusTimer,
    runAiGoalBreakdown,
    loadBundle,
    saveToCloudDrive,
  } = useMasterTasksStore();

  const [quickInput, setQuickInput] = useState('');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [subInput, setSubInput] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [showProjInput, setShowProjInput] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiGoal, setAiGoal] = useState('');

  useEffect(() => {
    if (!focusRunning) return;
    const t = window.setInterval(() => tickFocusTimer(), 1000);
    return () => window.clearInterval(t);
  }, [focusRunning, tickFocusTimer]);

  // Load .mtask file if opened from Master Cloud Drive
  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    (async () => {
      try {
        const [, blob] = await Promise.all([api.getFileById(fileId), api.getFileBlob(fileId)]);
        if (cancelled || !blob) return;
        const parsed = parseMtaskJson(await blob.text());
        if (parsed) loadBundle(parsed, fileId);
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [fileId, loadBundle]);

  const todayIso = formatTaskDateIso(new Date());
  const nextWeekIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return formatTaskDateIso(d);
  }, []);

  const stats = useMemo(() => computeProductivityStats(bundle.tasks, todayIso), [bundle.tasks, todayIso]);

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseNaturalTaskInput(quickInput, todayIso);
  }, [quickInput, todayIso]);

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = bundle.tasks.filter((t) => {
      if (selectedProjectId && t.projectId !== selectedProjectId) return false;
      if (!selectedProjectId) {
        if (smartFilter === 'completed' && t.status !== 'done') return false;
        if (smartFilter === 'today' && (t.status === 'done' || t.dueDate !== todayIso)) return false;
        if (smartFilter === 'upcoming' && (t.status === 'done' || !t.dueDate || t.dueDate < todayIso || t.dueDate > nextWeekIso)) return false;
        if (smartFilter === 'all' && viewMode === 'list' && t.status === 'done' && q === '') return true;
      }
      if (q) {
        const hay = `${t.title} ${t.description || ''} ${t.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortTasksSmart(list);
  }, [bundle.tasks, selectedProjectId, smartFilter, searchQuery, todayIso, nextWeekIso, viewMode]);

  const focusTask = bundle.tasks.find((t) => t.id === focusTaskId);
  const fMins = Math.floor(focusSecondsLeft / 60);
  const fSecs = focusSecondsLeft % 60;
  const focusClock = `${fMins}:${fSecs.toString().padStart(2, '0')}`;

  const handleDownloadMtask = () => {
    const blob = new Blob([serializeMtaskJson(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.title || 'Master Tasks'}.mtask`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderTaskRow = (t: MasterTaskItem, compact = false) => {
    const prio = PRIO_META[t.priority];
    const proj = bundle.projects.find((p) => p.id === t.projectId);
    const isExpanded = expandedTaskId === t.id;
    const isDone = t.status === 'done';

    return (
      <div
        key={t.id}
        className={`group rounded-2xl border bg-white p-3.5 transition ${
          isDone ? 'border-slate-200/70 opacity-70' : 'border-slate-200 hover:border-teal-300 shadow-sm'
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            onClick={() => toggleTaskDone(t.id)}
            title={isDone ? 'Mark Open' : 'Complete Task'}
            className="mt-0.5 shrink-0 transition hover:scale-110"
          >
            {isDone ? (
              <CheckCircle2 className="h-5 w-5 text-teal-600" />
            ) : (
              <Circle className={`h-5 w-5 ${prio.ring}`} />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                onClick={() => setExpandedTaskId(isExpanded ? null : t.id)}
                className={`cursor-pointer text-sm font-semibold ${isDone ? 'line-through text-slate-400' : 'text-slate-900'}`}
              >
                {t.title}
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${prio.badge}`}>
                {prio.label}
              </span>
              {t.recurrence !== 'none' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                  <Repeat className="h-2.5 w-2.5" /> {t.recurrence}
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
              {t.dueDate && (
                <span className={`inline-flex items-center gap-1 font-medium ${!isDone && t.dueDate < todayIso ? 'text-rose-600 font-bold' : 'text-teal-700'}`}>
                  <Calendar className="h-3 w-3" />
                  {t.dueDate === todayIso ? 'Today' : t.dueDate} {t.dueTime || ''}
                </span>
              )}
              {proj && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  {proj.icon} {proj.name}
                </span>
              )}
              {t.subtasks.length > 0 && (
                <button
                  onClick={() => setExpandedTaskId(isExpanded ? null : t.id)}
                  className="text-slate-600 font-medium hover:text-teal-700"
                >
                  ✓ {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length} subtasks
                </button>
              )}
              {t.tags.map((tag) => (
                <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">#{tag}</span>
              ))}
            </div>

            {/* Expandable Subtasks Drawer */}
            {isExpanded && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                {t.subtasks.map((st) => (
                  <label key={st.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={st.done}
                      onChange={() => toggleSubtask(t.id, st.id)}
                      className="h-3.5 w-3.5 rounded accent-teal-600"
                    />
                    <span className={st.done ? 'line-through text-slate-400' : ''}>{st.title}</span>
                  </label>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addSubtask(t.id, subInput);
                    setSubInput('');
                  }}
                  className="flex gap-1.5 pt-1"
                >
                  <input
                    value={subInput}
                    onChange={(e) => setSubInput(e.target.value)}
                    placeholder="+ Add subtask..."
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs outline-none focus:border-teal-500"
                  />
                  <button type="submit" className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white">
                    Add
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Quick Task Actions */}
          {!compact && (
            <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
              {!isDone && (
                <button
                  onClick={() => startFocus(t.id, t.estimatedMinutes || 25)}
                  title="Start Focus Timer"
                  className="flex items-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Clock className="h-3 w-3" /> Focus
                </button>
              )}
              <button
                onClick={() => deleteTask(t.id)}
                title="Delete Task"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Standalone Master Tasks Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 gap-3">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/canvas')}
            title="Back to Master Canvas Suite"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <ListTodo className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 leading-tight">Master Tasks</h1>
              <p className="text-[10px] text-slate-400 leading-none hidden sm:block">Quick-Add, Kanban &amp; Focus Timer</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center rounded-xl bg-slate-100 p-0.5">
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              onClick={() => setViewMode('board')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${viewMode === 'board' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
            >
              <Columns3 className="h-3.5 w-3.5" /> Board
            </button>
          </div>

          <button
            onClick={() => setAiModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:brightness-110"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden md:inline">AI Goal Breakdown</span>
          </button>

          <button onClick={handleDownloadMtask} title="Download .mtask" className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100">
            <Download className="h-4 w-4" />
          </button>

          <button
            onClick={() => saveToCloudDrive()}
            disabled={isSaving}
            className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save .mtask'}</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Clean Left Sidebar */}
        <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 gap-5 overflow-y-auto">
          {/* Progress Card */}
          <div className="rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-teal-900">
              <span>Daily Progress</span>
              <span>{stats.completionPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-teal-200/70 overflow-hidden">
              <div className="h-full bg-teal-600 transition-all" style={{ width: `${stats.completionPct}%` }} />
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1 text-center text-[10px] font-semibold">
              <div className="rounded-lg bg-white/80 py-1 text-slate-700">Today: {stats.dueToday}</div>
              <div className="rounded-lg bg-white/80 py-1 text-rose-600">Overdue: {stats.overdue}</div>
              <div className="rounded-lg bg-white/80 py-1 text-teal-700">Done: {stats.completed}</div>
            </div>
          </div>

          {/* Smart Views */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Views</div>
            {[
              { id: 'today', label: '☀️ Today', count: stats.dueToday },
              { id: 'upcoming', label: '📆 Next 7 Days', count: bundle.tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate >= todayIso && t.dueDate <= nextWeekIso).length },
              { id: 'all', label: '📥 All Open & Tasks', count: bundle.tasks.length },
              { id: 'completed', label: '✅ Completed', count: stats.completed },
            ].map((v) => (
              <button
                key={v.id}
                onClick={() => setSmartFilter(v.id as any)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  !selectedProjectId && smartFilter === v.id
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{v.label}</span>
                <span className="text-[11px] opacity-70">{v.count}</span>
              </button>
            ))}
          </div>

          {/* Projects */}
          <div>
            <div className="flex items-center justify-between px-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Projects</span>
              <button onClick={() => setShowProjInput((v) => !v)} className="text-slate-400 hover:text-teal-600">
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
            {showProjInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addProject(newProjName);
                  setNewProjName('');
                  setShowProjInput(false);
                }}
                className="mb-2"
              >
                <input
                  autoFocus
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="Project name..."
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs outline-none"
                />
              </form>
            )}
            <div className="space-y-1">
              {bundle.projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium ${
                    selectedProjectId === p.id ? 'bg-slate-100 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{p.icon} {p.name}</span>
                  <span className="text-[11px] opacity-60">{bundle.tasks.filter((t) => t.projectId === p.id && t.status !== 'done').length}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Focus Pomodoro Timer Widget */}
          <div className="mt-auto rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">🍅 Focus Timer</span>
              <span className="font-mono text-lg font-extrabold text-amber-950">{focusClock}</span>
            </div>
            <p className="mt-1 truncate text-xs font-medium text-amber-900">
              {focusTask ? focusTask.title : 'Pick any task & click Focus'}
            </p>
            <div className="mt-2.5 flex gap-1.5">
              <button
                onClick={toggleFocusTimer}
                disabled={!focusTaskId && !focusRunning}
                className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-amber-500 py-1.5 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-40"
              >
                {focusRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{focusRunning ? 'Pause' : 'Start'}</span>
              </button>
              {focusTaskId && (
                <button onClick={stopFocusTimer} className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 border border-amber-200">
                  <Square className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 flex flex-col min-w-0 p-4 sm:p-6 overflow-y-auto">
          <div className="max-w-5xl w-full mx-auto space-y-5">
            {/* Smart Natural Language Quick-Add Box */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickInput.trim()) return;
                  quickAddNatural(quickInput);
                  setQuickInput('');
                }}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <Plus className="h-5 w-5 text-teal-600 shrink-0 hidden sm:block" />
                <input
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder='Quick Add: "Submit proposal tomorrow 2pm !p1 #work" — press Enter'
                  className="flex-1 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 transition"
                >
                  Add Task
                </button>
              </form>

              {parsedPreview && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-400 font-medium">Smart Detected:</span>
                  <span className={`rounded-full border px-2 py-0.5 font-bold ${PRIO_META[parsedPreview.priority].badge}`}>
                    <Flag className="inline h-2.5 w-2.5 mr-1" />{parsedPreview.priority.toUpperCase()}
                  </span>
                  {parsedPreview.dueDate && (
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
                      📅 {parsedPreview.dueDate} {parsedPreview.dueTime || ''}
                    </span>
                  )}
                  {parsedPreview.recurrence !== 'none' && (
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">
                      🔁 {parsedPreview.recurrence}
                    </span>
                  )}
                  {parsedPreview.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">#{tag}</span>
                  ))}
                </div>
              )}
            </div>

            {/* Search & Mobile Filter Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-xs">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter tasks..."
                  className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs outline-none focus:border-teal-400"
                />
              </div>
              <span className="text-xs font-semibold text-slate-500">{visibleTasks.length} tasks shown</span>
            </div>

            {/* List View vs Kanban Board View */}
            {viewMode === 'list' ? (
              <div className="space-y-2.5">
                {visibleTasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-10 text-center text-sm text-slate-500">
                    Nothing here right now — type above or click <strong>AI Goal Breakdown</strong> to plan your day!
                  </div>
                ) : (
                  visibleTasks.map((t) => renderTaskRow(t, false))
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { id: 'todo', title: '📋 To Do', accent: 'border-slate-300 bg-slate-100/70' },
                  { id: 'in_progress', title: '⚡ In Progress', accent: 'border-amber-300 bg-amber-50/50' },
                  { id: 'done', title: '✅ Done', accent: 'border-teal-300 bg-teal-50/50' },
                ].map((col) => {
                  const colTasks = visibleTasks.filter((t) => t.status === col.id);
                  return (
                    <div key={col.id} className={`rounded-2xl border p-3.5 space-y-2.5 ${col.accent}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">{col.title}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600">{colTasks.length}</span>
                      </div>
                      {colTasks.map((t) => (
                        <div key={t.id} className="space-y-1.5">
                          {renderTaskRow(t, true)}
                          <div className="flex justify-end gap-1 px-1">
                            {col.id !== 'todo' && (
                              <button onClick={() => setTaskStatus(t.id, col.id === 'done' ? 'in_progress' : 'todo')} className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border hover:bg-slate-50">
                                ← Back
                              </button>
                            )}
                            {col.id !== 'done' && (
                              <button onClick={() => setTaskStatus(t.id, col.id === 'todo' ? 'in_progress' : 'done')} className="rounded-lg bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-teal-700">
                                Move →
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* AI Goal Breakdown Modal */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-violet-600" />
                <h2 className="text-base font-bold text-slate-900">AI Goal Breakdown</h2>
              </div>
              <button onClick={() => setAiModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">Enter a project or goal and AI will create prioritized, time-estimated steps automatically.</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!aiGoal.trim()) return;
                await runAiGoalBreakdown(aiGoal.trim());
                setAiGoal('');
                setAiModalOpen(false);
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                autoFocus
                value={aiGoal}
                onChange={(e) => setAiGoal(e.target.value)}
                placeholder="e.g. Prepare Final Year Engineering Thesis Defense, or Launch Online Bakery Shop..."
                className="w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-violet-500"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAiModalOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAiBusy || !aiGoal.trim()}
                  className="rounded-xl bg-violet-600 px-5 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  {isAiBusy ? 'Breaking down...' : 'Generate Tasks'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default MasterTasksPage;
