import React from 'react';
import {
  Pause,
  Play,
  Radio,
  Repeat,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
} from 'lucide-react';
import { transposeKeyName } from '../audioEngine';
import { useMasterAudioStore } from '../stores/useMasterAudioStore';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const MasterAudioTransport: React.FC = () => {
  const isPlaying = useMasterAudioStore((s) => s.isPlaying);
  const currentTime = useMasterAudioStore((s) => s.currentTime);
  const duration = useMasterAudioStore((s) => s.duration);
  const bpm = useMasterAudioStore((s) => s.bpm);
  const tempoScale = useMasterAudioStore((s) => s.tempoScale);
  const musicalKey = useMasterAudioStore((s) => s.musicalKey);
  const transposeSemitones = useMasterAudioStore((s) => s.transposeSemitones);
  const metronomeEnabled = useMasterAudioStore((s) => s.metronomeEnabled);
  const loopEnabled = useMasterAudioStore((s) => s.loopEnabled);
  const masterVolume = useMasterAudioStore((s) => s.masterVolume);

  const togglePlay = useMasterAudioStore((s) => s.togglePlay);
  const stop = useMasterAudioStore((s) => s.stop);
  const seek = useMasterAudioStore((s) => s.seek);
  const setMetronomeEnabled = useMasterAudioStore((s) => s.setMetronomeEnabled);
  const toggleLoop = useMasterAudioStore((s) => s.toggleLoop);
  const setLoopRegion = useMasterAudioStore((s) => s.setLoopRegion);
  const setMasterVolume = useMasterAudioStore((s) => s.setMasterVolume);

  const effectiveBpm = Math.round(bpm * tempoScale);
  const effectiveKey = transposeKeyName(musicalKey, transposeSemitones);

  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2430] bg-[#0e1118] px-3 pr-3 md:pr-52 py-2 text-xs text-slate-200 select-none">
      {/* Left: Time & A-B Loop Quick Controls */}
      <div className="flex items-center gap-2">
        <div className="font-mono text-xs font-semibold tabular-nums text-white bg-[#171c27] px-2.5 py-1 rounded-lg border border-[#262d3d]">
          {formatClock(currentTime)} <span className="text-slate-500">/ {formatClock(duration)}</span>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#242b3a] bg-[#151a24] p-0.5">
          <button
            onClick={() => setLoopRegion(currentTime, Math.max(currentTime + 4, useMasterAudioStore.getState().loopEnd), true)}
            title="Set Loop Start A ([)"
            className="rounded px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-[#232a3a] hover:text-cyan-300"
          >
            Set A
          </button>
          <button
            onClick={() => setLoopRegion(useMasterAudioStore.getState().loopStart, currentTime, true)}
            title="Set Loop End B (])"
            className="rounded px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-[#232a3a] hover:text-cyan-300"
          >
            Set B
          </button>
          <button
            onClick={toggleLoop}
            title="Toggle A-B Loop (L)"
            className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold transition ${
              loopEnabled ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Repeat className="h-3 w-3" /> Loop
          </button>
        </div>
      </div>

      {/* Center: Playback Transport */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => seek(currentTime - 5)}
          title="Back 5s (Left Arrow)"
          className="rounded-lg p-2 text-slate-300 hover:bg-[#1f2533] hover:text-white transition"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          onClick={stop}
          title="Stop & Reset"
          className="rounded-lg p-2 text-slate-300 hover:bg-[#1f2533] hover:text-white transition"
        >
          <Square className="h-4 w-4" />
        </button>

        <button
          onClick={togglePlay}
          title="Play / Pause (Space)"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 shadow-lg shadow-cyan-500/25 hover:scale-105 transition"
        >
          {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current ml-0.5" />}
        </button>

        <button
          onClick={() => seek(currentTime + 5)}
          title="Forward 5s (Right Arrow)"
          className="rounded-lg p-2 text-slate-300 hover:bg-[#1f2533] hover:text-white transition"
        >
          <RotateCw className="h-4 w-4" />
        </button>
      </div>

      {/* Right: Key / Speed Badges, Metronome, Master Gain */}
      <div className="flex items-center gap-2">
        <span className="hidden md:inline rounded-md bg-[#171c27] px-2 py-1 text-[11px] font-semibold text-amber-300 border border-[#262d3d]">
          Key: {effectiveKey} {transposeSemitones !== 0 && `(${transposeSemitones > 0 ? `+${transposeSemitones}` : transposeSemitones})`}
        </span>
        <span className="hidden md:inline rounded-md bg-[#171c27] px-2 py-1 text-[11px] font-semibold text-cyan-300 border border-[#262d3d]">
          {effectiveBpm} BPM ({tempoScale.toFixed(2)}x)
        </span>

        <button
          onClick={() => setMetronomeEnabled(!metronomeEnabled)}
          title="Toggle Smart Metronome (M)"
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition ${
            metronomeEnabled
              ? 'border-cyan-400 bg-cyan-400/20 text-cyan-300'
              : 'border-[#262d3d] bg-[#171c27] text-slate-400 hover:text-white'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Click</span>
        </button>

        <div className="hidden sm:flex items-center gap-1.5 bg-[#171c27] px-2.5 py-1 rounded-lg border border-[#262d3d]">
          <Volume2 className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="range"
            min={0}
            max={1.3}
            step={0.05}
            value={masterVolume}
            onChange={(e) => setMasterVolume(Number(e.target.value))}
            aria-label="Master Volume"
            className="w-16 accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>
    </footer>
  );
};
