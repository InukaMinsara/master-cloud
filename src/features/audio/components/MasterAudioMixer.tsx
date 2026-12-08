import React from 'react';
import {
  Drum,
  Guitar,
  KeyboardMusic,
  Mic,
  Music,
  Radio,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { QuickMixPreset, useMasterAudioStore } from '../stores/useMasterAudioStore';
import { StemId } from '../types';

function StemIcon({ id, color }: { id: StemId; color: string }) {
  const style = { color };
  switch (id) {
    case 'vocals':
    case 'overdub':
      return <Mic className="h-3.5 w-3.5" style={style} />;
    case 'drums':
      return <Drum className="h-3.5 w-3.5" style={style} />;
    case 'bass':
      return <Guitar className="h-3.5 w-3.5" style={style} />;
    case 'piano':
      return <KeyboardMusic className="h-3.5 w-3.5" style={style} />;
    default:
      return <Music className="h-3.5 w-3.5" style={style} />;
  }
}

export const MasterAudioMixer: React.FC = () => {
  const stems = useMasterAudioStore((s) => s.stems);
  const engineMode = useMasterAudioStore((s) => s.engineMode);
  const metronomeEnabled = useMasterAudioStore((s) => s.metronomeEnabled);
  const metronomeVolume = useMasterAudioStore((s) => s.metronomeVolume);
  const currentBeatNumber = useMasterAudioStore((s) => s.currentBeatNumber);
  const isPlaying = useMasterAudioStore((s) => s.isPlaying);
  const isRecordingOverdub = useMasterAudioStore((s) => s.isRecordingOverdub);
  const hasOverdub = useMasterAudioStore((s) => s.hasOverdub);

  const setStemVolume = useMasterAudioStore((s) => s.setStemVolume);
  const setStemPan = useMasterAudioStore((s) => s.setStemPan);
  const toggleStemMute = useMasterAudioStore((s) => s.toggleStemMute);
  const toggleStemSolo = useMasterAudioStore((s) => s.toggleStemSolo);
  const applyQuickMix = useMasterAudioStore((s) => s.applyQuickMix);
  const setMetronomeEnabled = useMasterAudioStore((s) => s.setMetronomeEnabled);
  const setMetronomeVolume = useMasterAudioStore((s) => s.setMetronomeVolume);
  const startOverdubRecord = useMasterAudioStore((s) => s.startOverdubRecord);
  const stopOverdubRecord = useMasterAudioStore((s) => s.stopOverdubRecord);
  const clearOverdub = useMasterAudioStore((s) => s.clearOverdub);

  const anySolo = stems.some((st) => st.solo);

  return (
    <section className="flex flex-col border-b border-[#1c212c] bg-[#131722] p-3 gap-2.5 select-none">
      {/* Quick Moises Mix Pills + Overdub Record */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            AI Stem Mixer
          </span>
          <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-medium text-cyan-300 border border-cyan-400/20">
            {stems.length} Tracks Isolated
          </span>
          <span
            className={`hidden sm:inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
              engineMode === 'neural-mdx'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {engineMode === 'neural-mdx' ? 'UVR5 MDX-Net Neural' : engineMode === 'stft-hpss' ? '2048-pt STFT + HPSS' : 'Studio Synth'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {([
            { id: 'reset', label: 'Full Mix' },
            { id: 'karaoke', label: 'Karaoke (No Vocals)' },
            { id: 'acapella', label: 'Acapella Solo' },
            { id: 'drums_bass', label: 'Drums + Bass' },
          ] as { id: QuickMixPreset; label: string }[]).map((q) => (
            <button
              key={q.id}
              onClick={() => applyQuickMix(q.id)}
              className="rounded-full border border-[#2a3142] bg-[#191f2d] px-2.5 py-1 text-[10px] font-medium text-slate-300 hover:border-cyan-400/60 hover:text-white transition"
            >
              {q.id === 'reset' && <RotateCcw className="inline h-2.5 w-2.5 mr-1 -mt-0.5" />}
              {q.label}
            </button>
          ))}

          {/* Overdub Studio Recorder Button */}
          <button
            onClick={() => (isRecordingOverdub ? stopOverdubRecord() : startOverdubRecord())}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
              isRecordingOverdub
                ? 'border-rose-400 bg-rose-500 text-white animate-pulse'
                : 'border-pink-500/40 bg-pink-500/15 text-pink-300 hover:bg-pink-500/25'
            }`}
          >
            {isRecordingOverdub ? <Square className="h-2.5 w-2.5 fill-current" /> : <Mic className="h-2.5 w-2.5" />}
            <span>{isRecordingOverdub ? 'Stop Rec' : 'Rec Mic'}</span>
          </button>
          {hasOverdub && !isRecordingOverdub && (
            <button
              onClick={clearOverdub}
              title="Remove Mic Overdub Track"
              className="rounded-full border border-[#2a3142] bg-[#191f2d] p-1 text-slate-400 hover:text-rose-400 transition"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Stem Track Channels Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {stems.map((stem) => {
          const effectivelyMuted = stem.muted || (anySolo && !stem.solo);
          const pct = Math.round(stem.volume * 100);
          return (
            <div
              key={stem.id}
              className={`flex flex-col justify-between rounded-xl border p-2 transition ${
                effectivelyMuted
                  ? 'border-[#202634] bg-[#11151e] opacity-60'
                  : 'border-[#2a3245] bg-[#181d2a] shadow-lg'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0 mb-1.5">
                <div
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                  style={{ backgroundColor: `${stem.color}22`, border: `1px solid ${stem.color}55` }}
                >
                  <StemIcon id={stem.id} color={stem.color} />
                </div>
                <span className="truncate text-[11px] font-semibold text-white leading-tight">
                  {stem.label}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1 mb-1.5">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleStemMute(stem.id)}
                    title={`Mute ${stem.label}`}
                    className={`h-5 w-6 rounded text-[10px] font-bold transition ${
                      stem.muted
                        ? 'bg-rose-500 text-white'
                        : 'bg-[#23293a] text-slate-400 hover:text-white'
                    }`}
                  >
                    M
                  </button>
                  <button
                    onClick={() => toggleStemSolo(stem.id)}
                    title={`Solo ${stem.label}`}
                    className={`h-5 w-6 rounded text-[10px] font-bold transition ${
                      stem.solo
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#23293a] text-slate-400 hover:text-white'
                    }`}
                  >
                    S
                  </button>
                </div>
                <span className="text-[10px] font-medium text-slate-400 tabular-nums leading-none">
                  {pct}%
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Volume2 className="h-3 w-3 text-slate-500 shrink-0" />
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={stem.volume}
                  onChange={(e) => setStemVolume(stem.id, Number(e.target.value))}
                  style={{ accentColor: stem.color }}
                  className="w-full min-w-0 cursor-pointer"
                />
              </div>

              <div className="mt-1 flex items-center gap-1.5 text-[9px] text-slate-500">
                <span>L</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={stem.pan}
                  onChange={(e) => setStemPan(stem.id, Number(e.target.value))}
                  title={`Pan: ${stem.pan === 0 ? 'Center' : stem.pan < 0 ? `L ${Math.abs(Math.round(stem.pan * 100))}` : `R ${Math.round(stem.pan * 100)}`}`}
                  className="flex-1 min-w-0 accent-slate-400 opacity-70 hover:opacity-100 cursor-pointer"
                />
                <span>R</span>
              </div>
            </div>
          );
        })}

        {/* Dedicated Smart Click Channel */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-2 transition ${
            metronomeEnabled
              ? 'border-cyan-400/50 bg-[#152230] shadow-lg'
              : 'border-[#242a38] bg-[#121620]'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 mb-1.5">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-cyan-500/20 border border-cyan-400/40 text-cyan-300">
              <Radio className="h-3.5 w-3.5" />
            </div>
            <span className="truncate text-[11px] font-semibold text-white leading-tight">
              Smart Click
            </span>
          </div>

          <div className="flex items-center justify-between gap-1 mb-1.5">
            <button
              onClick={() => setMetronomeEnabled(!metronomeEnabled)}
              className={`h-5 rounded px-2 text-[10px] font-bold transition shrink-0 ${
                metronomeEnabled
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-[#23293a] text-slate-300 hover:text-white'
              }`}
            >
              {metronomeEnabled ? 'ON' : 'OFF'}
            </button>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4].map((b) => (
                <span
                  key={b}
                  className={`h-2 w-2 rounded-full transition ${
                    isPlaying && currentBeatNumber === b
                      ? b === 1
                        ? 'bg-amber-400 scale-125'
                        : 'bg-cyan-400 scale-125'
                      : 'bg-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Volume2 className="h-3 w-3 text-cyan-400 shrink-0" />
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={metronomeVolume}
              onChange={(e) => setMetronomeVolume(Number(e.target.value))}
              className="w-full min-w-0 accent-cyan-400 cursor-pointer"
            />
          </div>
          <div className="mt-1 text-[9px] text-slate-400 text-center truncate">
            Synced beat grid
          </div>
        </div>
      </div>
    </section>
  );
};
