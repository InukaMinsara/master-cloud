import React from 'react';
import {
  KeyRound,
  Pause,
  Play,
  RotateCw,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { useMaster3dStore } from '../stores/useMaster3dStore';

export const Master3dTimeline: React.FC = () => {
  const timeline = useMaster3dStore((s) => s.timeline);
  const selectedId = useMaster3dStore((s) => s.selectedId);
  const selectedNode = useMaster3dStore((s) => s.nodes.find((n) => n.id === s.selectedId));

  const setCurrentFrame = useMaster3dStore((s) => s.setCurrentFrame);
  const setTimelinePlaying = useMaster3dStore((s) => s.setTimelinePlaying);
  const setTimelineRange = useMaster3dStore((s) => s.setTimelineRange);
  const insertKeyframe = useMaster3dStore((s) => s.insertKeyframeAtCurrentFrame);
  const deleteKeyframe = useMaster3dStore((s) => s.deleteKeyframeAtCurrentFrame);
  const generateTurntable = useMaster3dStore((s) => s.generateTurntableKeyframes);

  const keyframes = selectedNode?.keyframes || [];
  const totalSpan = Math.max(1, timeline.endFrame - timeline.startFrame);
  const hasKfAtCurrent = keyframes.some((k) => k.frame === timeline.currentFrame);

  return (
    <section className="flex h-24 shrink-0 flex-col border-t border-[#111317] bg-[#1b1d23] text-xs text-slate-200 select-none">
      {/* Controls Bar */}
      <div className="flex items-center justify-between border-b border-[#14161b] px-3 py-1.5 gap-2">
        <div className="flex items-center gap-1.5">
          <button
            disabled={!selectedId}
            onClick={() => insertKeyframe(selectedId || undefined)}
            title="Insert Keyframe at Current Frame (I)"
            className="flex items-center gap-1 rounded bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 disabled:opacity-40 transition"
          >
            <KeyRound className="h-3 w-3" /> Keyframe (I)
          </button>
          {hasKfAtCurrent && selectedId && (
            <button
              onClick={() => deleteKeyframe(selectedId)}
              title="Delete Keyframe at Current Frame"
              className="rounded bg-rose-500/20 p-1 text-rose-300 hover:bg-rose-500/30 transition"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
          <button
            disabled={!selectedId}
            onClick={() => selectedId && generateTurntable(selectedId)}
            title="Generate 360° Smooth Turntable Animation"
            className="hidden sm:flex items-center gap-1 rounded bg-[#2a2e38] px-2 py-1 text-[11px] text-slate-200 hover:bg-[#373c4a] disabled:opacity-40 transition"
          >
            <RotateCw className="h-3 w-3 text-sky-400" /> 360° Turntable
          </button>
        </div>

        {/* Play Transport */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentFrame(timeline.startFrame)}
            title="Jump to Start"
            className="rounded p-1 hover:bg-[#2d313c]"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setTimelinePlaying(!timeline.isPlaying)}
            title="Play / Pause (Space)"
            className={`flex items-center gap-1 rounded px-3 py-1 font-medium transition ${
              timeline.isPlaying
                ? 'bg-[#f97316] text-white'
                : 'bg-[#2c313b] text-slate-100 hover:bg-[#3a404d]'
            }`}
          >
            {timeline.isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{timeline.isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            onClick={() => setCurrentFrame(timeline.endFrame)}
            title="Jump to End"
            className="rounded p-1 hover:bg-[#2d313c]"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Frame Readout */}
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <label className="flex items-center gap-1">
            <span>Frame</span>
            <input
              type="number"
              value={timeline.currentFrame}
              min={timeline.startFrame}
              max={timeline.endFrame}
              onChange={(e) => setCurrentFrame(Number(e.target.value) || timeline.startFrame)}
              className="w-12 rounded bg-[#14161b] px-1.5 py-0.5 text-center text-white border border-[#2f333e] outline-none"
            />
          </label>
          <label className="hidden md:flex items-center gap-1">
            <span>End</span>
            <input
              type="number"
              value={timeline.endFrame}
              min={timeline.startFrame + 10}
              max={1000}
              onChange={(e) => setTimelineRange(timeline.startFrame, Number(e.target.value) || 120)}
              className="w-14 rounded bg-[#14161b] px-1.5 py-0.5 text-center text-slate-300 border border-[#2f333e] outline-none"
            />
          </label>
          <span className="hidden lg:inline text-[10px]">{timeline.fps} fps</span>
        </div>
      </div>

      {/* Interactive Scrubber Track + Keyframe Diamonds */}
      <div className="relative flex-1 flex flex-col justify-center px-4 bg-[#17191e]">
        <input
          type="range"
          min={timeline.startFrame}
          max={timeline.endFrame}
          value={timeline.currentFrame}
          onChange={(e) => {
            setTimelinePlaying(false);
            setCurrentFrame(Number(e.target.value));
          }}
          className="relative z-10 w-full accent-[#f97316] cursor-pointer"
        />

        {/* Keyframe Diamond Markers */}
        <div className="relative h-4 mt-0.5 mx-2">
          {keyframes.map((kf) => {
            const pct = ((kf.frame - timeline.startFrame) / totalSpan) * 100;
            return (
              <button
                key={kf.frame}
                title={`Keyframe Frame ${kf.frame}`}
                onClick={() => setCurrentFrame(kf.frame)}
                style={{ left: `${pct}%` }}
                className="absolute top-0.5 -translate-x-1/2 h-2.5 w-2.5 rotate-45 bg-amber-400 hover:bg-amber-300 border border-[#17191e] shadow"
              />
            );
          })}
          {keyframes.length === 0 && (
            <span className="text-[10px] text-slate-500">
              {selectedNode
                ? `No keyframes on "${selectedNode.name}" — press I or click Keyframe to animate`
                : 'Select an object to add animation keyframes'}
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
