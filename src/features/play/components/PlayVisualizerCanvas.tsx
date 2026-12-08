import React, { useEffect, useRef, useState } from 'react';
import { playAudioController } from '../playAudioEngine';
import { VisualizerMode } from '../types';

interface Props {
  mode: VisualizerMode;
  sensitivity: number;
  height?: number;
  compact?: boolean;
}

export const PlayVisualizerCanvas: React.FC<Props> = ({
  mode,
  sensitivity,
  height = 210,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [energyUi, setEnergyUi] = useState({ bass: 0, mid: 0, treble: 0, active: false, blockedReason: '' as string | null });

  useEffect(() => {
    let raf = 0;
    let tick = 0;

    const renderFrame = () => {
      const c = canvasRef.current;
      const snap = playAudioController.getRealAudioSnapshot(sensitivity);

      tick++;
      if (tick % 6 === 0) {
        setEnergyUi({
          bass: snap.energy.bass,
          mid: snap.energy.mid,
          treble: snap.energy.treble,
          active: snap.active,
          blockedReason: snap.blockedReason,
        });
      }

      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const w = c.width;
          const h = c.height;
          ctx.clearRect(0, 0, w, h);

          if (!snap.active || !snap.freq || !snap.time) {
            // Flat baseline when idle / external player (strictly ZERO fake motion!)
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
            ctx.stroke();
          } else if (mode === 'bars') {
            const bars = compact ? 36 : 64;
            const step = Math.max(1, Math.floor(snap.freq.length * 0.45 / bars));
            const barW = w / bars;
            for (let i = 0; i < bars; i++) {
              const raw = snap.freq[i * step] / 255;
              const norm = Math.min(1, raw * sensitivity);
              const bh = Math.max(3, norm * (h - 14));
              const grad = ctx.createLinearGradient(0, h, 0, h - bh);
              grad.addColorStop(0, '#6366f1');
              grad.addColorStop(0.5, '#ec4899');
              grad.addColorStop(1, '#22d3ee');
              ctx.fillStyle = grad;
              const x = i * barW + 1;
              ctx.fillRect(x, h - bh, Math.max(2, barW - 2.5), bh);
            }
          } else if (mode === 'spectrum') {
            const bins = Math.min(256, snap.freq.length);
            const grad = ctx.createLinearGradient(0, 0, w, h);
            grad.addColorStop(0, 'rgba(34, 211, 238, 0.65)');
            grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.65)');
            grad.addColorStop(1, 'rgba(236, 72, 153, 0.65)');
            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let i = 0; i < bins; i++) {
              const x = (i / (bins - 1)) * w;
              const norm = Math.min(1, (snap.freq[i] / 255) * sensitivity);
              const y = h - norm * (h - 12);
              ctx.lineTo(x, y);
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 2;
            ctx.stroke();
          } else if (mode === 'waveform') {
            ctx.beginPath();
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2.5;
            const len = snap.time.length;
            const sliceW = w / len;
            for (let i = 0; i < len; i++) {
              const v = ((snap.time[i] - 128) / 128) * sensitivity;
              const y = h / 2 + v * (h * 0.42);
              const x = i * sliceW;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          } else {
            // Circular audio-reactive visualizer
            const cx = w / 2;
            const cy = h / 2;
            const baseR = Math.min(w, h) * 0.26 * (1 + snap.energy.bass * 0.25);
            const points = 72;
            const step = Math.max(1, Math.floor((snap.freq.length * 0.4) / points));

            ctx.beginPath();
            ctx.arc(cx, cy, baseR * 0.85, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(236, 72, 153, ${0.25 + snap.energy.bass * 0.5})`;
            ctx.lineWidth = 3;
            ctx.stroke();

            for (let i = 0; i < points; i++) {
              const angle = (i / points) * Math.PI * 2 - Math.PI / 2;
              const amp = Math.min(1, (snap.freq[i * step] / 255) * sensitivity);
              const len = amp * Math.min(w, h) * 0.24;
              const x1 = cx + Math.cos(angle) * baseR;
              const y1 = cy + Math.sin(angle) * baseR;
              const x2 = cx + Math.cos(angle) * (baseR + len);
              const y2 = cy + Math.sin(angle) * (baseR + len);
              ctx.strokeStyle = i % 2 === 0 ? '#22d3ee' : '#c084fc';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }
          }
        }
      }

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [mode, sensitivity, compact]);

  return (
    <div className="relative flex flex-col rounded-2xl border border-white/10 bg-slate-950/70 p-3 backdrop-blur-xl">
      <canvas
        ref={canvasRef}
        width={compact ? 320 : 720}
        height={height}
        className="w-full rounded-xl"
        style={{ height }}
      />
      {!compact && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" style={{ transform: `scale(${1 + energyUi.bass})` }} />
              Bass: {Math.round(energyUi.bass * 100)}%
            </span>
            <span>Mid: {Math.round(energyUi.mid * 100)}%</span>
            <span>Treble: {Math.round(energyUi.treble * 100)}%</span>
          </div>
          <span className={energyUi.active ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
            {energyUi.active
              ? 'Live Web Audio API Reactive'
              : energyUi.blockedReason || 'Waiting for active Web Audio stream'}
          </span>
        </div>
      )}
    </div>
  );
};
