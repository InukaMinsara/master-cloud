import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Cloud,
  Download,
  EyeOff,
  LayoutTemplate,
  Palette,
  PenTool,
  Play,
  Redo2,
  Sparkles,
  Square,
  Timer,
  Undo2,
  Users,
  Wand2,
} from 'lucide-react';
import { BOARD_SURFACES } from '../whiteboardTemplates';
import { useMasterWhiteboardStore } from '../stores/useMasterWhiteboardStore';

export const MasterWhiteboardNavbar: React.FC = () => {
  const navigate = useNavigate();
  const {
    doc,
    historyIndex,
    history,
    isSaving,
    spotlightEnabled,
    timerSecondsLeft,
    timerRunning,
    presentingFrameIdx,
    collaborators,
    setTitle,
    setSurface,
    undo,
    redo,
    toggleSpotlight,
    startTimer,
    toggleTimer,
    resetTimer,
    tickTimer,
    startPresentation,
    stopPresentation,
    clusterStickies,
    setTemplatesModalOpen,
    setAiModalOpen,
    setExportModalOpen,
    saveToCloudDrive,
  } = useMasterWhiteboardStore();

  const [surfaceOpen, setSurfaceOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => tickTimer(), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, tickTimer]);

  const activeCollabCount = Object.values(collaborators).filter(
    (c) => Date.now() - c.updatedAt < 15000
  ).length;

  const mins = Math.floor(timerSecondsLeft / 60);
  const secs = timerSecondsLeft % 60;
  const timerLabel = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <header className="pointer-events-none fixed top-3 left-3 right-3 z-40 flex items-center justify-between gap-3">
      {/* Top Left Floating Pill: Brand, Back, Title, Templates, Undo/Redo */}
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/95 px-2.5 py-1.5 shadow-lg shadow-slate-900/5 backdrop-blur-md">
        <button
          onClick={() => navigate('/canvas')}
          title="Back to Master Canvas Suite"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 pr-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
            <PenTool className="h-4 w-4" />
          </div>
          <input
            value={doc.title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Whiteboard title"
            className="w-36 sm:w-48 rounded-lg bg-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-800 outline-none focus:bg-slate-100 focus:ring-2 focus:ring-amber-400/50"
          />
        </div>

        <div className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:block" />

        <div className="hidden sm:flex items-center gap-0.5">
          <button
            onClick={undo}
            disabled={historyIndex <= 0}
            title="Undo (Ctrl+Z)"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={redo}
            disabled={historyIndex >= history.length - 1}
            title="Redo (Ctrl+Y)"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={() => setTemplatesModalOpen(true)}
          title="Templates (Brainstorm, Chalkboard, SWOT)"
          className="hidden md:flex items-center gap-1.5 rounded-xl bg-slate-100/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200/80"
        >
          <LayoutTemplate className="h-3.5 w-3.5 text-amber-600" />
          <span>Templates</span>
        </button>
      </div>

      {/* Top Right Floating Pill: Surface, Classroom Helpers, AI Magic, Present, Save & Export */}
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/95 px-2.5 py-1.5 shadow-lg shadow-slate-900/5 backdrop-blur-md">
        {/* Collaborator presence pill */}
        <div
          title="BroadcastChannel Multi-Tab Collaboration Active — open a second browser tab to collaborate live!"
          className="hidden lg:flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200/70"
        >
          <Users className="h-3.5 w-3.5" />
          <span>{activeCollabCount + 1} Live</span>
        </div>

        {/* Sticky Note Auto-Cluster */}
        <button
          onClick={clusterStickies}
          title="Group Sticky Notes cleanly by color"
          className="hidden xl:flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
        >
          <Wand2 className="h-3.5 w-3.5 text-violet-600" />
          <span>Cluster Notes</span>
        </button>

        {/* Surface Background Picker (Paper / Grid / Chalkboard) */}
        <div className="relative">
          <button
            onClick={() => {
              setSurfaceOpen((v) => !v);
              setTimerOpen(false);
            }}
            title="Switch Board Surface (Dot Paper, Graph, Green Chalkboard, Blackboard)"
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <Palette className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden sm:inline">Surface</span>
          </button>

          {surfaceOpen && (
            <div className="absolute right-0 top-11 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl z-50">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Canvas & Classroom Surface
              </div>
              {BOARD_SURFACES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setSurface(s.id);
                    setSurfaceOpen(false);
                  }}
                  className={`mt-1 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                    doc.surface === s.id
                      ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-slate-300 shrink-0"
                    style={{ backgroundColor: s.bg }}
                  />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Workshop Timer Popover */}
        <div className="relative">
          <button
            onClick={() => {
              setTimerOpen((v) => !v);
              setSurfaceOpen(false);
            }}
            title="Classroom / Workshop Countdown Timer"
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
              timerRunning
                ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-300'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            <span>{timerRunning || timerSecondsLeft !== 300 ? timerLabel : 'Timer'}</span>
          </button>

          {timerOpen && (
            <div className="absolute right-0 top-11 w-56 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl z-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-600">Focus Timer</span>
                <span className="font-mono text-base font-bold text-slate-900">{timerLabel}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 mb-2">
                {[60, 300, 600].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => {
                      startTimer(sec);
                      setTimerOpen(false);
                    }}
                    className="rounded-lg bg-slate-100 py-1.5 text-xs font-medium text-slate-700 hover:bg-amber-100 hover:text-amber-900"
                  >
                    {sec / 60}m
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={toggleTimer}
                  className="flex-1 rounded-xl bg-amber-500 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                >
                  {timerRunning ? 'Pause' : 'Start'}
                </button>
                <button
                  onClick={() => resetTimer(300)}
                  className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Classroom Screen Shade / Curtain Reveal */}
        <button
          onClick={toggleSpotlight}
          title="Classroom Spotlight Shade (Hide/Reveal bottom screen)"
          className={`hidden md:flex h-8 w-8 items-center justify-center rounded-xl transition ${
            spotlightEnabled ? 'bg-slate-900 text-amber-400' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <EyeOff className="h-4 w-4" />
        </button>

        {/* Present Frames */}
        <button
          onClick={() =>
            presentingFrameIdx !== null
              ? stopPresentation()
              : startPresentation(window.innerWidth, window.innerHeight)
          }
          title="Walk through Frames sequentially"
          className={`hidden sm:flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            presentingFrameIdx !== null
              ? 'bg-rose-600 text-white'
              : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
          }`}
        >
          {presentingFrameIdx !== null ? <Square className="h-3 w-3" /> : <Play className="h-3.5 w-3.5 text-emerald-600" />}
          <span>{presentingFrameIdx !== null ? 'Stop' : 'Present'}</span>
        </button>

        {/* AI Magic Board Generator */}
        <button
          onClick={() => setAiModalOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">AI Magic</span>
        </button>

        {/* Save .mboard */}
        <button
          onClick={() => saveToCloudDrive()}
          disabled={isSaving}
          title="Save .mboard to Master Cloud Drive (Ctrl+S)"
          className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-50"
        >
          <Cloud className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{isSaving ? 'Saving...' : 'Save'}</span>
        </button>

        {/* Export Menu */}
        <button
          onClick={() => setExportModalOpen(true)}
          title="Export PNG, SVG, Master Docs Notes, or Master Pics"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
