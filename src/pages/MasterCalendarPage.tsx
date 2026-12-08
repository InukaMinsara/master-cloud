import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import {
  buildMonthGrid,
  buildWeekDays,
  exportEventsToIcs,
  formatDateIsoLocal,
  getBuiltInHolidays,
  importEventsFromIcs,
  parseMcalJson,
  serializeMcalJson,
} from '@/features/calendar/calendarEngine';
import { useMasterCalendarStore } from '@/features/calendar/stores/useMasterCalendarStore';
import { CalendarCategory, CalendarViewMode } from '@/features/calendar/types';

const CATEGORY_COLORS: Record<CalendarCategory, { label: string; chip: string; dot: string }> = {
  work: { label: 'Work', chip: 'bg-indigo-100 text-indigo-800 border-indigo-200', dot: 'bg-indigo-500' },
  personal: { label: 'Personal', chip: 'bg-pink-100 text-pink-800 border-pink-200', dot: 'bg-pink-500' },
  study: { label: 'Study & Tasks', chip: 'bg-teal-100 text-teal-800 border-teal-200', dot: 'bg-teal-500' },
  health: { label: 'Health', chip: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  holiday: { label: 'Holidays', chip: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
};

export const MasterCalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const { calId } = useParams<{ calId?: string }>();
  const [searchParams] = useSearchParams();
  const fileId = searchParams.get('fileId') || (calId && calId !== 'new' ? calId : null);

  const {
    bundle,
    viewMode,
    selectedDate,
    visibleCategories,
    isAiBusy,
    isSaving,
    toastMessage,
    setViewMode,
    setSelectedDate,
    navigatePeriod,
    jumpToToday,
    toggleCategory,
    addEvent,
    quickAddNatural,
    deleteEvent,
    importEventsBatch,
    runAiDayPlanner,
    loadBundle,
    saveToCloudDrive,
  } = useMasterCalendarStore();

  const [quickInput, setQuickInput] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPlanGoal, setAiPlanGoal] = useState('');

  // Form states for modal
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(selectedDate);
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('10:00');
  const [evCat, setEvCat] = useState<CalendarCategory>('work');
  const [evLoc, setEvLoc] = useState('');
  const icsInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    (async () => {
      try {
        const [meta, blob] = await Promise.all([api.getFileById(fileId), api.getFileBlob(fileId)]);
        if (cancelled || !blob) return;
        const text = await blob.text();
        if ((meta?.extension || '').toLowerCase() === 'ics') {
          importEventsBatch(importEventsFromIcs(text));
        } else {
          const parsed = parseMcalJson(text);
          if (parsed) loadBundle(parsed, fileId);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [fileId, loadBundle, importEventsBatch]);

  const [selYear, selMonth] = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return [y || new Date().getFullYear(), (m || 1) - 1];
  }, [selectedDate]);

  const monthCells = useMemo(
    () => buildMonthGrid(selYear, selMonth, formatDateIsoLocal(new Date())),
    [selYear, selMonth]
  );

  const weekDays = useMemo(() => buildWeekDays(selectedDate), [selectedDate]);

  const allMergedEvents = useMemo(() => {
    const holidays = visibleCategories.holiday ? getBuiltInHolidays(selYear) : [];
    return [...bundle.events, ...holidays]
      .filter((e) => visibleCategories[e.category])
      .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startTime.localeCompare(b.startTime)));
  }, [bundle.events, selYear, visibleCategories]);

  const selectedDayEvents = useMemo(
    () => allMergedEvents.filter((e) => e.date === selectedDate),
    [allMergedEvents, selectedDate]
  );

  const openCreateModal = (dateIso: string) => {
    setEvDate(dateIso);
    setEvTitle('');
    setEvStart('09:00');
    setEvEnd('10:00');
    setEvCat('work');
    setEvLoc('');
    setModalOpen(true);
  };

  const handleExportIcs = () => {
    const ics = exportEventsToIcs(bundle.events, bundle.title);
    const blob = new Blob([ics], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.title || 'Master Calendar'}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportMcal = () => {
    const blob = new Blob([serializeMcalJson(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.title || 'Master Calendar'}.mcal`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const monthNameLabel = new Date(selYear, selMonth, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Standalone Master Calendar Top Bar */}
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
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 leading-tight">Master Calendar</h1>
              <p className="text-[10px] text-slate-400 leading-none hidden sm:block">Month, Week &amp; .ics Planner</p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-1 ml-2">
            <button onClick={jumpToToday} className="rounded-xl border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              Today
            </button>
            <button onClick={() => navigatePeriod(-1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={() => navigatePeriod(1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100">
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="ml-1 text-sm font-bold text-slate-800">{monthNameLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden sm:flex items-center rounded-xl bg-slate-100 p-0.5">
            {(['month', 'week', 'day', 'agenda'] as CalendarViewMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize ${viewMode === m ? 'bg-white shadow-sm text-rose-600' : 'text-slate-500'}`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            onClick={() => setAiModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:brightness-110"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden md:inline">AI Day Plan</span>
          </button>

          <button onClick={() => icsInputRef.current?.click()} title="Import .ics file" className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100">
            <Upload className="h-4 w-4" />
          </button>
          <button onClick={handleExportIcs} title="Export Google/Apple .ics Calendar" className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100">
            <Download className="h-4 w-4" />
          </button>

          <button
            onClick={() => saveToCloudDrive()}
            disabled={isSaving}
            className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save .mcal'}</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Clean Left Sidebar: Create, Layers, Selected Day Details */}
        <aside className="hidden md:flex w-68 shrink-0 flex-col border-r border-slate-200 bg-white p-4 gap-4 overflow-y-auto">
          <button
            onClick={() => openCreateModal(selectedDate)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 py-2.5 text-xs font-bold text-white shadow-md shadow-rose-500/20 hover:bg-rose-700 transition"
          >
            <CalendarPlus className="h-4 w-4" /> Create Event
          </button>

          {/* Calendar Layers */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Calendars &amp; Categories</div>
            <div className="space-y-1">
              {(Object.keys(CATEGORY_COLORS) as CalendarCategory[]).map((cat) => (
                <label key={cat} className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleCategories[cat]}
                    onChange={() => toggleCategory(cat)}
                    className="h-3.5 w-3.5 rounded accent-rose-600"
                  />
                  <span className={`h-2.5 w-2.5 rounded-full ${CATEGORY_COLORS[cat].dot}`} />
                  <span>{CATEGORY_COLORS[cat].label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Selected Day Schedule Summary */}
          <div className="flex-1 min-h-0 flex flex-col pt-3 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-800 mb-2">Agenda · {selectedDate}</div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-400">Free day! Type above or click Create Event.</div>
              ) : (
                selectedDayEvents.map((ev) => (
                  <div key={ev.id} className={`rounded-xl border p-2.5 text-xs ${CATEGORY_COLORS[ev.category].chip}`}>
                    <div className="flex items-start justify-between gap-1 font-bold">
                      <span>{ev.title}</span>
                      {!ev.isVirtualTask && !ev.isHoliday && (
                        <button onClick={() => deleteEvent(ev.id)} className="opacity-50 hover:opacity-100 hover:text-rose-700">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] opacity-80">
                      <Clock className="h-3 w-3" />
                      <span>{ev.allDay ? 'All Day' : `${ev.startTime} – ${ev.endTime}`}</span>
                    </div>
                    {ev.location && (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] opacity-80">
                        <MapPin className="h-3 w-3" /> {ev.location}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <button onClick={handleExportMcal} className="text-left text-[11px] font-medium text-slate-400 hover:text-slate-700">
            ↓ Download .mcal Backup
          </button>
        </aside>

        {/* Main Calendar Canvas */}
        <main className="flex-1 flex flex-col min-w-0 p-3 sm:p-5 overflow-hidden">
          {/* Natural Language Magic Quick-Schedule Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickInput.trim()) return;
              quickAddNatural(quickInput);
              setQuickInput('');
            }}
            className="mb-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm"
          >
            <Plus className="h-4 w-4 text-rose-500 shrink-0" />
            <input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder='Quick Schedule: "Team Sync tomorrow 10am-11:30am @Zoom #work"'
              className="flex-1 text-xs sm:text-sm outline-none placeholder:text-slate-400"
            />
            <button type="submit" className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700">
              Schedule
            </button>
          </form>

          {/* View 1: Clean 7-Column Month Grid */}
          {viewMode === 'month' && (
            <div className="flex-1 flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 py-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="flex-1 grid grid-cols-7 grid-rows-6 divide-x divide-y divide-slate-100 overflow-y-auto">
                {monthCells.map((cell) => {
                  const dayEvents = allMergedEvents.filter((e) => e.date === cell.dateIso);
                  const isSel = selectedDate === cell.dateIso;
                  return (
                    <div
                      key={cell.dateIso}
                      onClick={() => setSelectedDate(cell.dateIso)}
                      onDoubleClick={() => openCreateModal(cell.dateIso)}
                      className={`p-1.5 min-h-[84px] flex flex-col cursor-pointer transition ${
                        isSel ? 'bg-rose-50/60' : cell.isCurrentMonth ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/60 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            cell.isToday
                              ? 'bg-rose-600 text-white'
                              : isSel
                              ? 'bg-rose-100 text-rose-800'
                              : ''
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                      </div>
                      <div className="space-y-1 overflow-hidden">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={ev.id}
                            className={`truncate rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${CATEGORY_COLORS[ev.category].chip}`}
                          >
                            {ev.allDay ? '' : `${ev.startTime} `}
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <div className="text-[10px] font-bold text-slate-400 px-1">+{dayEvents.length - 3} more</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* View 2: Clean 7-Column Week View */}
          {viewMode === 'week' && (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-7 gap-2 overflow-y-auto">
              {weekDays.map((wd) => {
                const dayEvents = allMergedEvents.filter((e) => e.date === wd.dateIso);
                const isSel = selectedDate === wd.dateIso;
                return (
                  <div
                    key={wd.dateIso}
                    onClick={() => setSelectedDate(wd.dateIso)}
                    className={`flex flex-col rounded-2xl border bg-white p-2.5 ${isSel ? 'border-rose-400 ring-2 ring-rose-100' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-500">{wd.label}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${wd.dateIso === formatDateIsoLocal(new Date()) ? 'bg-rose-600 text-white' : 'text-slate-900'}`}>
                        {wd.dayNum}
                      </span>
                    </div>
                    <div className="space-y-1.5 flex-1">
                      {dayEvents.map((ev) => (
                        <div key={ev.id} className={`rounded-xl border p-2 text-xs ${CATEGORY_COLORS[ev.category].chip}`}>
                          <div className="font-bold">{ev.title}</div>
                          <div className="text-[10px] opacity-80">{ev.allDay ? 'All Day' : `${ev.startTime} - ${ev.endTime}`}</div>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); openCreateModal(wd.dateIso); }}
                      className="mt-2 rounded-xl border border-dashed border-slate-200 py-1 text-[11px] font-semibold text-slate-400 hover:border-rose-300 hover:text-rose-600"
                    >
                      + Add
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* View 3 & 4: Day or Agenda Timeline View */}
          {(viewMode === 'day' || viewMode === 'agenda') && (
            <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  {viewMode === 'day' ? `Schedule for ${selectedDate}` : 'All Upcoming Events & Deadlines'}
                </h2>
                <button onClick={() => openCreateModal(selectedDate)} className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100">
                  + Add Event
                </button>
              </div>
              {(viewMode === 'day' ? selectedDayEvents : allMergedEvents.filter((e) => e.date >= formatDateIsoLocal(new Date()))).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 hover:border-rose-300 transition">
                  <div className="flex items-center gap-3">
                    <span className={`h-10 w-1.5 rounded-full ${CATEGORY_COLORS[ev.category].dot}`} />
                    <div>
                      <div className="text-sm font-bold text-slate-900">{ev.title}</div>
                      <div className="text-xs text-slate-500">
                        {ev.date} · {ev.allDay ? 'All Day' : `${ev.startTime} – ${ev.endTime}`}
                        {ev.location ? ` · 📍 ${ev.location}` : ''}
                      </div>
                    </div>
                  </div>
                  {!ev.isVirtualTask && !ev.isHoliday && (
                    <button onClick={() => deleteEvent(ev.id)} className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      <input
        ref={icsInputRef}
        type="file"
        accept=".ics,.mcal"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const text = await f.text();
          if (f.name.endsWith('.ics')) importEventsBatch(importEventsFromIcs(text));
          else {
            const p = parseMcalJson(text);
            if (p) loadBundle(p);
          }
          e.target.value = '';
        }}
      />

      {/* Create Event Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Create Calendar Event</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!evTitle.trim()) return;
                addEvent({ title: evTitle.trim(), date: evDate, startTime: evStart, endTime: evEnd, category: evCat, location: evLoc.trim() || undefined });
                setModalOpen(false);
              }}
              className="space-y-3"
            >
              <input
                autoFocus
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Event title..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
              />
              <div className="grid grid-cols-3 gap-2">
                <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
                <input type="time" value={evStart} onChange={(e) => setEvStart(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
                <input type="time" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={evCat} onChange={(e) => setEvCat(e.target.value as CalendarCategory)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="work">Work</option>
                  <option value="personal">Personal</option>
                  <option value="study">Study</option>
                  <option value="health">Health</option>
                </select>
                <input value={evLoc} onChange={(e) => setEvLoc(e.target.value)} placeholder="Location / Link" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700">Save Event</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Smart Day Planner Modal */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-violet-600" />
                <h2 className="text-base font-bold text-slate-900">AI Smart Day Planner</h2>
              </div>
              <button onClick={() => setAiModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-slate-500 mb-3">Tell AI what you want to accomplish on <strong>{selectedDate}</strong> and it will schedule balanced time blocks.</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!aiPlanGoal.trim()) return;
                await runAiDayPlanner(aiPlanGoal.trim());
                setAiPlanGoal('');
                setAiModalOpen(false);
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                autoFocus
                value={aiPlanGoal}
                onChange={(e) => setAiPlanGoal(e.target.value)}
                placeholder="e.g. 2h coding project, 1h Algorithms study, dentist at 3pm, evening gym"
                className="w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-violet-500"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAiModalOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={isAiBusy || !aiPlanGoal.trim()} className="rounded-xl bg-violet-600 px-5 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50">
                  {isAiBusy ? 'Planning...' : 'Schedule Day'}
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

export default MasterCalendarPage;
