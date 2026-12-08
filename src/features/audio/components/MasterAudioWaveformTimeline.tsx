import React, { useEffect, useRef } from 'react';
import { getMasterAnalyserNode, useMasterAudioStore } from '../stores/useMasterAudioStore';

export const MasterAudioWaveformTimeline: React.FC = () => {
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  const specCanvasRef = useRef<HTMLCanvasElement>(null);

  const stems = useMasterAudioStore((s) => s.stems);
  const duration = useMasterAudioStore((s) => s.duration);
  const currentTime = useMasterAudioStore((s) => s.currentTime);
  const beats = useMasterAudioStore((s) => s.beats);
  const sections = useMasterAudioStore((s) => s.sections);
  const loopEnabled = useMasterAudioStore((s) => s.loopEnabled);
  const loopStart = useMasterAudioStore((s) => s.loopStart);
  const loopEnd = useMasterAudioStore((s) => s.loopEnd);
  const seek = useMasterAudioStore((s) => s.seek);

  // Draw Multi-Stem Stacked Waveforms + Beat Grid + A-B Loop + Playhead
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.parentElement?.getBoundingClientRect();
    if (rect && rect.width > 50 && rect.height > 50) {
      canvas.width = Math.floor(rect.width * (window.devicePixelRatio || 1));
      canvas.height = Math.floor(rect.height * (window.devicePixelRatio || 1));
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d1018';
    ctx.fillRect(0, 0, w, h);

    const rulerH = 22 * (window.devicePixelRatio || 1);
    const bodyH = h - rulerH;

    // 1. Beat grid lines & bar numbers
    if (duration > 0) {
      ctx.font = `${Math.round(10 * (window.devicePixelRatio || 1))}px sans-serif`;
      for (const b of beats) {
        const x = (b.time / duration) * w;
        ctx.strokeStyle = b.isDownbeat ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.08)';
        ctx.lineWidth = b.isDownbeat ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(x, rulerH);
        ctx.lineTo(x, h);
        ctx.stroke();

        if (b.isDownbeat) {
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`${b.bar}`, x + 4, rulerH - 6);
        }
      }
    }

    // 2. A-B Loop overlay region
    if (loopEnabled && duration > 0 && loopEnd > loopStart) {
      const lx1 = (loopStart / duration) * w;
      const lx2 = (loopEnd / duration) * w;
      ctx.fillStyle = 'rgba(0, 210, 255, 0.14)';
      ctx.fillRect(lx1, rulerH, lx2 - lx1, bodyH);
      ctx.strokeStyle = '#00d2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx1, rulerH);
      ctx.lineTo(lx1, h);
      ctx.moveTo(lx2, rulerH);
      ctx.lineTo(lx2, h);
      ctx.stroke();
    }

    // 3. Draw each Stem Waveform Lane
    const laneCount = Math.max(1, stems.length);
    const laneH = bodyH / laneCount;
    const anySolo = stems.some((st) => st.solo);

    stems.forEach((stem, sIdx) => {
      const topY = rulerH + sIdx * laneH;
      const midY = topY + laneH / 2;
      const muted = stem.muted || (anySolo && !stem.solo);

      // Subtle lane divider
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(w, topY);
      ctx.stroke();

      const peaks = stem.peaks || [];
      if (peaks.length === 0) return;

      ctx.fillStyle = muted ? 'rgba(100,116,139,0.28)' : `${stem.color}cc`;
      const barW = Math.max(1.5, w / peaks.length);
      for (let i = 0; i < peaks.length; i++) {
        const amp = peaks[i] * Math.min(1.3, stem.volume) * (laneH * 0.42);
        const x = (i / peaks.length) * w;
        ctx.fillRect(x, midY - amp, Math.max(1, barW - 0.8), Math.max(2, amp * 2));
      }
    });

    // 4. Playhead Needle
    if (duration > 0) {
      const px = (currentTime / duration) * w;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * (window.devicePixelRatio || 1);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();

      ctx.fillStyle = '#00d2ff';
      ctx.beginPath();
      ctx.arc(px, rulerH / 2, 5 * (window.devicePixelRatio || 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }, [stems, duration, currentTime, beats, loopEnabled, loopStart, loopEnd]);

  // Real-time 60fps Frequency Spectrum Analyzer Strip
  useEffect(() => {
    let raf = 0;
    const drawSpectrum = () => {
      raf = requestAnimationFrame(drawSpectrum);
      const canvas = specCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = getMasterAnalyserNode();
      const bars = 48;
      const bw = w / bars;
      if (analyser) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        for (let i = 0; i < bars; i++) {
          const val = data[Math.min(data.length - 1, i)] / 255;
          const bh = Math.max(2, val * h);
          const grad = ctx.createLinearGradient(0, h, 0, 0);
          grad.addColorStop(0, '#06b6d4');
          grad.addColorStop(1, '#a855f7');
          ctx.fillStyle = grad;
          ctx.fillRect(i * bw + 1, h - bh, Math.max(2, bw - 2), bh);
        }
      } else {
        ctx.fillStyle = '#1e2433';
        for (let i = 0; i < bars; i++) {
          ctx.fillRect(i * bw + 1, h - 3, Math.max(2, bw - 2), 3);
        }
      }
    };
    raf = requestAnimationFrame(drawSpectrum);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seek(pct * duration);
  };

  return (
    <div className="flex flex-1 flex-col min-h-[200px] bg-[#0b0e15] select-none overflow-hidden">
      {/* Clickable Song Sections Bar */}
      <div className="flex items-center gap-1.5 border-b border-[#1c212c] bg-[#10141e] px-3 py-1.5 overflow-x-auto">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-1 shrink-0">
          Sections
        </span>
        {sections.map((sec, idx) => {
          const active =
            currentTime >= sec.time &&
            (idx === sections.length - 1 || currentTime < sections[idx + 1].time);
          return (
            <button
              key={`${sec.label}-${sec.time}`}
              onClick={() => seek(sec.time)}
              style={{
                borderColor: active ? sec.color : '#262d3d',
                backgroundColor: active ? `${sec.color}25` : '#171c28',
              }}
              className="rounded-md border px-2.5 py-0.5 text-[11px] font-medium text-white hover:opacity-90 transition shrink-0"
            >
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Stacked Stem Waveforms Canvas */}
      <div className="relative flex-1 min-h-0">
        <canvas
          ref={waveCanvasRef}
          onClick={handleCanvasClick}
          className="block h-full w-full cursor-pointer"
        />

        {/* Subtle Left Stem Color Labels Inside Timeline */}
        <div className="pointer-events-none absolute left-2 top-6 bottom-1 flex flex-col justify-around">
          {stems.map((st) => (
            <span
              key={st.id}
              style={{ color: st.color }}
              className="rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold backdrop-blur"
            >
              {st.label}
            </span>
          ))}
        </div>
      </div>

      {/* Live Master Spectrum Strip */}
      <div className="flex h-9 items-center gap-2 border-t border-[#1c212c] bg-[#0f131c] px-3">
        <span className="text-[9px] font-semibold uppercase tracking-wider text-cyan-400 shrink-0">
          Spectrum
        </span>
        <canvas ref={specCanvasRef} width={480} height={24} className="h-6 flex-1 rounded bg-[#0a0d13]" />
      </div>
    </div>
  );
};
