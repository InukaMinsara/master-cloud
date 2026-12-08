import React, { useEffect, useRef, useState } from 'react';
import {
  Gauge,
  Mic,
  Music2,
  Radio,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  GUITAR_CHORD_FINGERS,
  NOTE_NAMES,
  transposeChordName,
  transposeKeyName,
} from '../audioEngine';
import { useMasterAudioStore } from '../stores/useMasterAudioStore';
import { MasteringPreset, RightToolTab } from '../types';

function GuitarChordSvg({ chord }: { chord: string }) {
  const clean = chord.replace(/7|maj|sus.*/i, (m) => (m === 'm' ? 'm' : ''));
  const shape = GUITAR_CHORD_FINGERS[clean] || GUITAR_CHORD_FINGERS[chord] || GUITAR_CHORD_FINGERS.Am;
  const strings = [0, 1, 2, 3, 4, 5];
  const frets = [1, 2, 3, 4, 5];

  return (
    <div className="flex flex-col items-center rounded-xl border border-[#252c3b] bg-[#0f131c] p-2.5">
      <div className="text-[11px] font-bold text-cyan-300 mb-1">Guitar Voicing: {chord}</div>
      <svg width="132" height="114" viewBox="0 0 132 118" className="overflow-visible">
        <line x1="16" y1="22" x2="116" y2="22" stroke="#cbd5e1" strokeWidth="3" />
        {frets.map((f) => (
          <line key={f} x1="16" y1={22 + f * 18} x2="116" y2={22 + f * 18} stroke="#334155" strokeWidth="1.2" />
        ))}
        {strings.map((s) => (
          <line key={s} x1={16 + s * 20} y1="22" x2={16 + s * 20} y2="112" stroke="#64748b" strokeWidth={1.6 - s * 0.1} />
        ))}
        {shape.frets.map((pos, sIdx) => {
          const x = 16 + sIdx * 20;
          if (pos === 'x') {
            return (
              <text key={sIdx} x={x} y="14" textAnchor="middle" fill="#f43f5e" fontSize="11" fontWeight="bold">
                x
              </text>
            );
          }
          if (pos === 0) {
            return <circle key={sIdx} cx={x} cy="11" r="4" fill="none" stroke="#22d3ee" strokeWidth="1.8" />;
          }
          const relFret = pos - shape.baseFret + 1;
          const clampedFret = Math.max(1, Math.min(5, relFret));
          const y = 22 + (clampedFret - 0.5) * 18;
          return <circle key={sIdx} cx={x} cy={y} r="6.5" fill="#00d2ff" />;
        })}
        {shape.baseFret > 1 && (
          <text x="4" y="34" fill="#94a3b8" fontSize="10" fontWeight="bold">
            {shape.baseFret}fr
          </text>
        )}
      </svg>
    </div>
  );
}

function PianoChordSvg({ chord }: { chord: string }) {
  const clean = chord.replace(/7|maj|sus.*/i, (m) => (m === 'm' ? 'm' : ''));
  const shape = GUITAR_CHORD_FINGERS[clean] || GUITAR_CHORD_FINGERS[chord] || GUITAR_CHORD_FINGERS.Am;
  const activeSet = new Set(shape.notes);
  const whites = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const blacks: { note: string; slot: number }[] = [
    { note: 'C#', slot: 0.7 },
    { note: 'D#', slot: 1.7 },
    { note: 'F#', slot: 3.7 },
    { note: 'G#', slot: 4.7 },
    { note: 'A#', slot: 5.7 },
  ];

  return (
    <div className="flex flex-col items-center rounded-xl border border-[#252c3b] bg-[#0f131c] p-2.5">
      <div className="text-[11px] font-bold text-amber-300 mb-1.5">
        Piano Keys: {chord} ({shape.notes.join(' - ')})
      </div>
      <svg width="196" height="84" viewBox="0 0 196 84">
        {whites.map((n, idx) => {
          const on = activeSet.has(n);
          return (
            <g key={n}>
              <rect
                x={idx * 28}
                y={2}
                width={26}
                height={78}
                rx={3}
                fill={on ? '#00d2ff' : '#f8fafc'}
                stroke="#1e293b"
                strokeWidth="1.5"
              />
              <text
                x={idx * 28 + 13}
                y={70}
                textAnchor="middle"
                fontSize="10"
                fontWeight="bold"
                fill={on ? '#020617' : '#64748b'}
              >
                {n}
              </text>
            </g>
          );
        })}
        {blacks.map((b) => {
          const on = activeSet.has(b.note);
          return (
            <rect
              key={b.note}
              x={b.slot * 28}
              y={2}
              width={17}
              height={46}
              rx={2}
              fill={on ? '#f97316' : '#0f172a'}
              stroke="#334155"
              strokeWidth="1"
            />
          );
        })}
      </svg>
    </div>
  );
}

function detectPitchHz(buf: Float32Array, sampleRate: number): number | null {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.015) return null;

  const minLag = Math.floor(sampleRate / 1000);
  const maxLag = Math.min(Math.floor(buf.length / 2), Math.ceil(sampleRate / 65));
  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < buf.length - lag; i++) {
      corr += buf[i] * buf[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  if (bestLag <= 0) return null;
  return sampleRate / bestLag;
}

const GUITAR_REF_STRINGS = [
  { label: 'E2', hz: 82.41 },
  { label: 'A2', hz: 110.0 },
  { label: 'D3', hz: 146.83 },
  { label: 'G3', hz: 196.0 },
  { label: 'B3', hz: 246.94 },
  { label: 'E4', hz: 329.63 },
];

export const MasterAudioChordsAndTools: React.FC = () => {
  const [chordView, setChordView] = useState<'guitar' | 'piano'>('guitar');

  const rightTab = useMasterAudioStore((s) => s.rightTab);
  const currentTime = useMasterAudioStore((s) => s.currentTime);
  const chords = useMasterAudioStore((s) => s.chords);
  const lyrics = useMasterAudioStore((s) => s.lyrics);
  const bpm = useMasterAudioStore((s) => s.bpm);
  const musicalKey = useMasterAudioStore((s) => s.musicalKey);
  const transposeSemitones = useMasterAudioStore((s) => s.transposeSemitones);
  const tempoScale = useMasterAudioStore((s) => s.tempoScale);
  const preservePitch = useMasterAudioStore((s) => s.preservePitch);
  const metronomeEnabled = useMasterAudioStore((s) => s.metronomeEnabled);
  const metronomeVolume = useMasterAudioStore((s) => s.metronomeVolume);
  const countInEnabled = useMasterAudioStore((s) => s.countInEnabled);
  const autoSpeedTrainer = useMasterAudioStore((s) => s.autoSpeedTrainer);
  const currentBeatNumber = useMasterAudioStore((s) => s.currentBeatNumber);
  const masteringPreset = useMasterAudioStore((s) => s.masteringPreset);
  const isPlaying = useMasterAudioStore((s) => s.isPlaying);

  const setRightTab = useMasterAudioStore((s) => s.setRightTab);
  const seek = useMasterAudioStore((s) => s.seek);
  const setTranspose = useMasterAudioStore((s) => s.setTranspose);
  const setTempoScale = useMasterAudioStore((s) => s.setTempoScale);
  const setPreservePitch = useMasterAudioStore((s) => s.setPreservePitch);
  const setBpmManual = useMasterAudioStore((s) => s.setBpmManual);
  const setMetronomeEnabled = useMasterAudioStore((s) => s.setMetronomeEnabled);
  const setMetronomeVolume = useMasterAudioStore((s) => s.setMetronomeVolume);
  const setCountInEnabled = useMasterAudioStore((s) => s.setCountInEnabled);
  const setAutoSpeedTrainer = useMasterAudioStore((s) => s.setAutoSpeedTrainer);
  const setMasteringPreset = useMasterAudioStore((s) => s.setMasteringPreset);
  const playTuningReferenceTone = useMasterAudioStore((s) => s.playTuningReferenceTone);
  const setToast = useMasterAudioStore((s) => s.setToast);

  const tapTimesRef = useRef<number[]>([]);
  const [tunerOn, setTunerOn] = useState(false);
  const [tunerReadout, setTunerReadout] = useState<{ note: string; cents: number; hz: number } | null>(null);
  const tunerStreamRef = useRef<MediaStream | null>(null);
  const tunerCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!tunerOn) {
      tunerStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      tunerStreamRef.current = null;
      tunerCtxRef.current?.close().catch(() => {});
      tunerCtxRef.current = null;
      setTunerReadout(null);
      return;
    }

    let cancelled = false;
    let raf = 0;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        tunerStreamRef.current = stream;
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new Ctx();
        tunerCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        src.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);

        const poll = () => {
          if (cancelled) return;
          analyser.getFloatTimeDomainData(buf);
          const hz = detectPitchHz(buf, ctx.sampleRate);
          if (hz && hz > 55 && hz < 1100) {
            const midiFloat = 69 + 12 * Math.log2(hz / 440);
            const midi = Math.round(midiFloat);
            const cents = Math.round((midiFloat - midi) * 100);
            const note = `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
            setTunerReadout({ note, cents, hz: Number(hz.toFixed(1)) });
          }
          raf = requestAnimationFrame(poll);
        };
        raf = requestAnimationFrame(poll);
      } catch {
        setTunerOn(false);
        setToast('Mic access denied — use E2-E4 reference tones below to tune by ear!');
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      tunerStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      tunerCtxRef.current?.close().catch(() => {});
    };
  }, [tunerOn]);

  const handleTapTempo = () => {
    const now = performance.now();
    const list = tapTimesRef.current.filter((t) => now - t < 2500);
    list.push(now);
    tapTimesRef.current = list;
    if (list.length >= 2) {
      let sum = 0;
      for (let i = 1; i < list.length; i++) sum += list[i] - list[i - 1];
      const avgMs = sum / (list.length - 1);
      setBpmManual(Math.round(60000 / avgMs));
    }
  };

  const activeChordIdx = Math.max(
    0,
    chords.findIndex((c) => currentTime >= c.time && currentTime < c.endTime)
  );
  const currentChordObj = chords[activeChordIdx];
  const nextChordObj = chords[activeChordIdx + 1];
  const currentChordName = currentChordObj
    ? transposeChordName(currentChordObj.chord, transposeSemitones)
    : 'N';
  const nextChordName = nextChordObj
    ? transposeChordName(nextChordObj.chord, transposeSemitones)
    : '—';
  const shiftedKey = transposeKeyName(musicalKey, transposeSemitones);

  const tabs: { id: RightToolTab; label: string; icon: any }[] = [
    { id: 'chords', label: 'Chords', icon: Music2 },
    { id: 'pitch_speed', label: 'Key/Speed', icon: Gauge },
    { id: 'metronome', label: 'Click', icon: Radio },
    { id: 'lyrics_tuner', label: 'Lyrics/Tuner', icon: Mic },
  ];

  return (
    <aside className="flex w-64 xl:w-80 shrink-0 flex-col border-l border-[#1c212c] bg-[#11151f] text-xs text-slate-200 select-none">
      <div className="grid grid-cols-4 gap-1 border-b border-[#1c212c] bg-[#0e1118] p-1.5">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          const active = rightTab === tb.id;
          return (
            <button
              key={tb.id}
              onClick={() => setRightTab(tb.id)}
              className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition ${
                active
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                  : 'text-slate-400 hover:bg-[#191e2b] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate max-w-full px-0.5">{tb.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {rightTab === 'chords' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/15 to-blue-600/10 p-3 text-center">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  Now
                </div>
                <div className="mt-1 text-3xl font-black text-white tracking-tight">
                  {currentChordName}
                </div>
              </div>
              <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-3 text-center">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Next
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-300">{nextChordName}</div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-[#161b26] px-3 py-2 border border-[#232a39]">
              <span className="text-[11px] text-slate-400">Detected Key</span>
              <span className="font-bold text-amber-300">{shiftedKey}</span>
            </div>

            {/* Guitar vs Piano Voicing Switcher */}
            <div className="flex items-center gap-1 rounded-lg bg-[#0d1017] p-0.5 border border-[#232a39]">
              <button
                onClick={() => setChordView('guitar')}
                className={`flex-1 rounded-md py-1 text-[10px] font-semibold transition ${
                  chordView === 'guitar' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Guitar Fretboard
              </button>
              <button
                onClick={() => setChordView('piano')}
                className={`flex-1 rounded-md py-1 text-[10px] font-semibold transition ${
                  chordView === 'piano' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Piano Keys
              </button>
            </div>

            {chordView === 'guitar' ? (
              <GuitarChordSvg chord={currentChordName === 'N' ? 'Am' : currentChordName} />
            ) : (
              <PianoChordSvg chord={currentChordName === 'N' ? 'Am' : currentChordName} />
            )}

            <div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                Chord Progression (Click to jump)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {chords.map((c, idx) => {
                  const isCurr = idx === activeChordIdx;
                  const label = transposeChordName(c.chord, transposeSemitones);
                  return (
                    <button
                      key={`${c.time}-${idx}`}
                      onClick={() => seek(c.time)}
                      className={`rounded-lg border py-2 text-center font-bold transition ${
                        isCurr
                          ? 'border-cyan-400 bg-cyan-500/25 text-white shadow'
                          : 'border-[#252c3c] bg-[#161b26] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {rightTab === 'pitch_speed' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Live Key Transpose</span>
                <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  {shiftedKey}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => setTranspose(transposeSemitones - 1)}
                  className="flex-1 rounded-lg bg-[#222837] py-2 font-bold text-white hover:bg-[#2c3447]"
                >
                  -1 Semitone
                </button>
                <div className="w-12 text-center text-base font-black text-cyan-300 tabular-nums">
                  {transposeSemitones > 0 ? `+${transposeSemitones}` : transposeSemitones}
                </div>
                <button
                  onClick={() => setTranspose(transposeSemitones + 1)}
                  className="flex-1 rounded-lg bg-[#222837] py-2 font-bold text-white hover:bg-[#2c3447]"
                >
                  +1 Semitone
                </button>
              </div>
              <button
                onClick={() => setTranspose(0)}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#1d2230] py-1 text-[10px] text-slate-400 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" /> Reset Original Pitch
              </button>
            </div>

            <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Speed Changer</span>
                <span className="font-bold text-cyan-300 tabular-nums">
                  {Math.round(bpm * tempoScale)} BPM ({tempoScale.toFixed(2)}x)
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.75}
                step={0.05}
                value={tempoScale}
                onChange={(e) => setTempoScale(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="grid grid-cols-4 gap-1">
                {[0.75, 0.85, 1.0, 1.25].map((sp) => (
                  <button
                    key={sp}
                    onClick={() => setTempoScale(sp)}
                    className={`rounded py-1 text-[10px] font-bold transition ${
                      Math.abs(tempoScale - sp) < 0.02
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-[#222837] text-slate-300 hover:text-white'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-slate-300">Preserve Original Pitch</span>
                <input
                  type="checkbox"
                  checked={preservePitch}
                  onChange={(e) => setPreservePitch(e.target.checked)}
                  className="accent-cyan-400"
                />
              </label>
              <label className="flex items-center justify-between text-[11px]">
                <span className="text-emerald-300 font-medium">Speed Trainer (+5% per Loop)</span>
                <input
                  type="checkbox"
                  checked={autoSpeedTrainer}
                  onChange={(e) => setAutoSpeedTrainer(e.target.checked)}
                  className="accent-emerald-400"
                />
              </label>
            </div>

            <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <Sliders className="h-3.5 w-3.5 text-violet-400" /> AI Mastering EQ
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { id: 'flat', label: 'Flat Reference' },
                  { id: 'punchy', label: 'Punchy Master' },
                  { id: 'vocal_boost', label: 'Vocal Presence' },
                  { id: 'warm_club', label: 'Warm Club Bass' },
                  { id: 'karaoke', label: 'Karaoke Backing' },
                ] as { id: MasteringPreset; label: string }[]).map((eq) => (
                  <button
                    key={eq.id}
                    onClick={() => setMasteringPreset(eq.id)}
                    className={`rounded-lg px-2 py-1.5 text-[10px] font-medium border transition ${
                      masteringPreset === eq.id
                        ? 'border-violet-400 bg-violet-500/25 text-white'
                        : 'border-[#252c3c] bg-[#1c2230] text-slate-300 hover:text-white'
                    }`}
                  >
                    {eq.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {rightTab === 'metronome' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-4 text-center space-y-3">
              <div className="text-3xl font-black text-cyan-300 tabular-nums">
                {Math.round(bpm * tempoScale)} <span className="text-sm font-semibold text-slate-400">BPM</span>
              </div>
              <div className="flex items-center justify-center gap-3 py-2">
                {[1, 2, 3, 4].map((b) => (
                  <div
                    key={b}
                    className={`flex h-10 w-10 items-center justify-center rounded-full font-black text-sm border transition ${
                      isPlaying && currentBeatNumber === b
                        ? b === 1
                          ? 'bg-amber-400 text-slate-950 border-amber-300 scale-110 shadow-lg shadow-amber-400/30'
                          : 'bg-cyan-400 text-slate-950 border-cyan-300 scale-110 shadow-lg shadow-cyan-400/30'
                        : 'bg-[#10131c] text-slate-500 border-[#283042]'
                    }`}
                  >
                    {b}
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setMetronomeEnabled(!metronomeEnabled)}
                  className={`flex-1 rounded-lg py-2 font-bold transition ${
                    metronomeEnabled
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-[#222837] text-slate-200 hover:bg-[#2c3447]'
                  }`}
                >
                  {metronomeEnabled ? 'Click ON' : 'Click OFF'}
                </button>
                <button
                  onClick={handleTapTempo}
                  className="flex-1 rounded-lg bg-violet-600/80 py-2 font-bold text-white hover:bg-violet-500 transition"
                >
                  Tap Tempo
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span>Metronome Click Volume</span>
                <span className="text-cyan-300 tabular-nums">{Math.round(metronomeVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={metronomeVolume}
                onChange={(e) => setMetronomeVolume(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <label className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-amber-300 font-medium">Pre-roll Count-In (1-2-3-4)</span>
                <input
                  type="checkbox"
                  checked={countInEnabled}
                  onChange={(e) => setCountInEnabled(e.target.checked)}
                  className="accent-amber-400"
                />
              </label>
            </div>
          </div>
        )}

        {rightTab === 'lyrics_tuner' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#252c3c] bg-[#161b26] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Chromatic Tuner (Mic)</span>
                <button
                  onClick={() => setTunerOn(!tunerOn)}
                  className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                    tunerOn ? 'bg-emerald-500 text-slate-950' : 'bg-[#222837] text-slate-200 hover:bg-[#2d3548]'
                  }`}
                >
                  {tunerOn ? 'Stop Mic' : 'Start Tuner'}
                </button>
              </div>

              {tunerReadout ? (
                <div className="text-center py-2 space-y-1">
                  <div className="text-3xl font-black text-white">{tunerReadout.note}</div>
                  <div className="text-[11px] text-cyan-300 tabular-nums">
                    {tunerReadout.hz} Hz •{' '}
                    <span
                      className={
                        Math.abs(tunerReadout.cents) <= 8 ? 'text-emerald-400 font-bold' : 'text-amber-300'
                      }
                    >
                      {tunerReadout.cents > 0 ? `+${tunerReadout.cents}` : tunerReadout.cents} cents
                    </span>
                  </div>
                  <div className="relative h-2 w-full rounded-full bg-[#0c0f16] overflow-hidden mt-1">
                    <div
                      style={{ left: `${Math.max(5, Math.min(95, 50 + tunerReadout.cents))}%` }}
                      className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-cyan-400"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  {tunerOn
                    ? 'Listening... play a note on guitar or sing cleanly.'
                    : 'Enable Mic OR click string buttons below to tune by ear:'}
                </p>
              )}

              {/* Clickable Guitar String Reference Tones */}
              <div className="grid grid-cols-6 gap-1 pt-1">
                {GUITAR_REF_STRINGS.map((st) => (
                  <button
                    key={st.label}
                    onClick={() => playTuningReferenceTone(st.hz)}
                    title={`Play Reference ${st.label} (${st.hz} Hz)`}
                    className="rounded bg-[#222837] py-1 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500 hover:text-slate-950 transition"
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400">Synced Lyrics / Practice Cues</div>
              {lyrics.map((ln, i) => {
                const active = currentTime >= ln.startTime && currentTime < ln.endTime;
                return (
                  <button
                    key={i}
                    onClick={() => seek(ln.startTime)}
                    className={`w-full rounded-lg border p-2.5 text-left text-[11px] leading-relaxed transition ${
                      active
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-white font-semibold'
                        : 'border-[#202636] bg-[#151a25] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ln.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
