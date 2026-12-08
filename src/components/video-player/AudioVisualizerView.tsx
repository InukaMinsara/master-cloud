import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Music,
  Disc3,
  Sliders,
  BarChart2,
  Activity,
  Radio,
  EyeOff,
  Sparkles,
  Zap,
  Layers,
  Volume2,
  VolumeX,
  Flame,
  Waves,
} from 'lucide-react';
import { useVideoPlayerStore } from '@/stores/videoPlayerStore';
import { audioStudioEngine } from '@/services/audioStudioEngine';
import { MediaFormatDetector, DetectedMediaFormat } from '@/services/mediaFormatDetector';
import { formatBytes } from '@/lib/utils';

export type VisualizerStyle =
  | 'neon-bars'
  | 'circular-ring'
  | 'fluid-waves'
  | 'particles'
  | 'iso-3d'
  | 'aurora'
  | 'album-vinyl'
  | 'cinematic'
  | 'minimal-scope'
  | 'ai-adaptive';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  baseSize: number;
  color: string;
  alpha: number;
}

export function AudioVisualizerView() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const videoFile = useVideoPlayerStore((s) => s.videoFile);
  const fileName = useVideoPlayerStore((s) => s.fileName);
  const fileSize = useVideoPlayerStore((s) => s.fileSize);
  const isPlaying = useVideoPlayerStore((s) => s.isPlaying);
  const currentTime = useVideoPlayerStore((s) => s.currentTime);
  const duration = useVideoPlayerStore((s) => s.duration);
  const setActivePanel = useVideoPlayerStore((s) => s.setActivePanel);

  // Active visualizer style
  const [style, setStyle] = useState<VisualizerStyle>('ai-adaptive');
  const [isControlsMenuOpen, setIsControlsMenuOpen] = useState(false);

  // Extracted metadata & album art (Feature 41)
  const [mediaDetails, setMediaDetails] = useState<DetectedMediaFormat | null>(null);

  // Particles state for particle mode
  const particlesRef = useRef<Particle[]>([]);
  // Peak caps smoothing for bars
  const peakCapsRef = useRef<number[]>([]);
  // Vinyl rotation angle
  const vinylAngleRef = useRef(0);
  // Beat pulse animation state
  const beatPulseRef = useRef(0);
  // AI Adaptive mood
  const [aiMoodInfo, setAiMoodInfo] = useState<{
    mood: string;
    intensity: number;
    dominantBand: string;
  }>({ mood: 'calm', intensity: 0, dominantBand: 'mid' });

  // Format badge detection
  const ext = (fileName || '').split('.').pop()?.toUpperCase() || 'AUDIO';
  const isLossless = ['FLAC', 'WAV', 'ALAC', 'AIFF'].includes(ext);

  // Inspect file for metadata & embedded artwork
  useEffect(() => {
    if (videoFile) {
      MediaFormatDetector.inspectFile(videoFile).then((details) => {
        setMediaDetails(details);
      });
    } else {
      setMediaDetails(null);
    }
  }, [videoFile]);

  // Init particles
  const initParticles = useCallback((count = 80, width = 800, height = 600) => {
    const list: Particle[] = [];
    const colors = ['#06b6d4', '#8b5cf6', '#ec4899', '#3b82f6', '#10b981', '#f59e0b'];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 1.5,
        vy: (Math.random() - 0.5) * 1.5,
        size: Math.random() * 3 + 1.5,
        baseSize: Math.random() * 3 + 1.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: Math.random() * 0.7 + 0.3,
      });
    }
    particlesRef.current = list;
  }, []);

  // Real-time canvas rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = audioStudioEngine.getAnalyserNode();
    const bufferLength = analyser ? analyser.frequencyBinCount : 128;
    const dataArray = new Uint8Array(bufferLength);
    const timeDomainArray = new Uint8Array(bufferLength);

    initParticles(100, canvas.clientWidth || 800, canvas.clientHeight || 600);

    let lastMoodCheck = 0;

    const render = (time: number) => {
      animFrameRef.current = requestAnimationFrame(render);

      // Handle canvas resizing for device pixel ratio
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        initParticles(Math.min(120, Math.floor(width / 8)), width, height);
      }

      ctx.clearRect(0, 0, width, height);

      // Capture audio frequency & waveform
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
        analyser.getByteTimeDomainData(timeDomainArray);
      } else {
        // Subtle ambient idle breathing when paused
        const idlePulse = Math.sin(time / 800) * 8;
        for (let i = 0; i < bufferLength; i++) {
          dataArray[i] = Math.max(0, 10 + Math.sin(i * 0.2 + time / 1000) * 12 + idlePulse);
          timeDomainArray[i] = 128 + Math.sin(i * 0.3 + time / 500) * 8;
        }
      }

      // Real-time beat & mood evaluation (Features 48, 49, 50)
      const beat = isPlaying ? audioStudioEngine.detectBeat() : { isBeat: false, beatStrength: 0, bassEnergy: 0 };
      if (beat.isBeat) {
        beatPulseRef.current = Math.max(beatPulseRef.current, beat.beatStrength);
      } else {
        beatPulseRef.current = Math.max(0, beatPulseRef.current - 0.04);
      }

      if (time - lastMoodCheck > 250) {
        lastMoodCheck = time;
        const mood = audioStudioEngine.getAudioMood();
        setAiMoodInfo(mood);
      }

      const effectiveStyle = style === 'ai-adaptive' ? getAdaptiveActiveSubstyle(aiMoodInfo.mood) : style;

      // ─── STYLES RENDERING ──────────────────────────────────────────────

      if (effectiveStyle === 'neon-bars') {
        renderNeonBars(ctx, width, height, dataArray, bufferLength);
      } else if (effectiveStyle === 'circular-ring') {
        renderCircularRing(ctx, width, height, dataArray, bufferLength, beatPulseRef.current);
      } else if (effectiveStyle === 'fluid-waves') {
        renderFluidWaves(ctx, width, height, timeDomainArray, bufferLength, time);
      } else if (effectiveStyle === 'particles') {
        renderParticles(ctx, width, height, dataArray, beatPulseRef.current);
      } else if (effectiveStyle === 'iso-3d') {
        renderIso3dGrid(ctx, width, height, dataArray, bufferLength);
      } else if (effectiveStyle === 'aurora') {
        renderAurora(ctx, width, height, dataArray, timeDomainArray, time);
      } else if (effectiveStyle === 'album-vinyl') {
        renderVinylTurntable(ctx, width, height, dataArray, isPlaying, beatPulseRef.current);
      } else if (effectiveStyle === 'cinematic') {
        renderCinematicMode(ctx, width, height, dataArray, bufferLength, time);
      } else if (effectiveStyle === 'minimal-scope') {
        renderMinimalScope(ctx, width, height, timeDomainArray, bufferLength);
      }
    };

    animFrameRef.current = requestAnimationFrame(render);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, style, initParticles]);

  // AI Adaptive helper: maps audio mood to dynamic visual style
  function getAdaptiveActiveSubstyle(mood: string): VisualizerStyle {
    switch (mood) {
      case 'intense':
        return 'circular-ring';
      case 'energetic':
        return 'particles';
      case 'ambient':
        return 'aurora';
      case 'calm':
      default:
        return 'fluid-waves';
    }
  }

  // ── Render 1: Neon Spectrum Equalizer ──────────────────────────────────
  function renderNeonBars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    bufferLength: number,
  ) {
    const barCount = Math.min(48, Math.floor(width / 14));
    const barWidth = Math.max(4, (width - (barCount - 1) * 4) / barCount);
    const maxHeight = height * 0.45;

    if (peakCapsRef.current.length !== barCount) {
      peakCapsRef.current = new Array(barCount).fill(0);
    }

    const gradient = ctx.createLinearGradient(0, height, 0, height - maxHeight);
    gradient.addColorStop(0, '#06b6d4');
    gradient.addColorStop(0.5, '#8b5cf6');
    gradient.addColorStop(1, '#ec4899');

    for (let i = 0; i < barCount; i++) {
      const binIndex = Math.floor((i / barCount) * (bufferLength * 0.85));
      const val = data[binIndex] || 0;
      const barHeight = Math.max(4, (val / 255) * maxHeight);
      const x = i * (barWidth + 4);
      const y = height - barHeight;

      // Update peak caps
      if (val > (peakCapsRef.current[i] || 0)) {
        peakCapsRef.current[i] = val;
      } else {
        peakCapsRef.current[i] = Math.max(0, (peakCapsRef.current[i] || 0) - 2.5);
      }

      // Bar
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, [4, 4, 0, 0]);
      ctx.fill();

      // Floating peak cap
      const capY = height - Math.max(6, ((peakCapsRef.current[i] || 0) / 255) * maxHeight) - 4;
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(x, capY, barWidth, 2);
    }
  }

  // ── Render 2: Circular Energy Ring ─────────────────────────────────────
  function renderCircularRing(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    bufferLength: number,
    beatStrength: number,
  ) {
    const cx = width / 2;
    const cy = height / 2;
    const baseRadius = Math.min(width, height) * 0.22 + beatStrength * 16;
    const segments = 72;

    // Glowing core
    const radialGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.2, cx, cy, baseRadius * 1.8);
    radialGrad.addColorStop(0, `rgba(139, 92, 246, ${0.15 + beatStrength * 0.25})`);
    radialGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radialGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Spikes ring
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const bin = Math.floor((i / segments) * (bufferLength * 0.7));
      const val = (data[bin] || 0) / 255;
      const spikeLen = val * (Math.min(width, height) * 0.25) + 6;

      const x1 = cx + Math.cos(angle) * baseRadius;
      const y1 = cy + Math.sin(angle) * baseRadius;
      const x2 = cx + Math.cos(angle) * (baseRadius + spikeLen);
      const y2 = cy + Math.sin(angle) * (baseRadius + spikeLen);

      ctx.strokeStyle = `hsl(${(i / segments) * 280 + 160}, 100%, ${50 + val * 25}%)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Inner circle
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 2 + beatStrength * 3;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ── Render 3: Fluid Ribbon Waves ───────────────────────────────────────
  function renderFluidWaves(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timeData: Uint8Array,
    bufferLength: number,
    time: number,
  ) {
    const layers = [
      { color: 'rgba(6, 182, 212, 0.4)', speed: 0.002, amp: 40, offset: 0 },
      { color: 'rgba(139, 92, 246, 0.4)', speed: 0.003, amp: 55, offset: 1.5 },
      { color: 'rgba(236, 72, 153, 0.35)', speed: 0.0015, amp: 30, offset: 3.0 },
    ];

    layers.forEach((layer) => {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, height);

      for (let x = 0; x <= width; x += 15) {
        const bin = Math.floor((x / width) * bufferLength);
        const audioOffset = ((timeData[bin] || 128) - 128) * 0.6;
        const wave =
          Math.sin(x * 0.01 + time * layer.speed + layer.offset) * layer.amp +
          Math.cos(x * 0.005 + time * layer.speed * 0.8) * (layer.amp * 0.5);
        const y = height * 0.65 + wave + audioOffset;
        ctx.lineTo(x, y);
      }

      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    });
  }

  // ── Render 4: Audio-Reactive Particle Starfield ────────────────────────
  function renderParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    beatStrength: number,
  ) {
    const treble = (data[Math.floor(data.length * 0.7)] || 0) / 255;
    const speedBoost = 1 + beatStrength * 3;

    particlesRef.current.forEach((p) => {
      p.x += p.vx * speedBoost;
      p.y += p.vy * speedBoost;

      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;
      if (p.y < 0) p.y = height;
      if (p.y > height) p.y = 0;

      const size = p.baseSize + beatStrength * 6 + treble * 4;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.min(1.0, p.alpha + beatStrength * 0.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1.0;
  }

  // ── Render 5: 3D Equalizer Grid ────────────────────────────────────────
  function renderIso3dGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    bufferLength: number,
  ) {
    const rows = 12;
    const cols = 24;
    const cellW = width / (cols + 4);
    const originY = height * 0.78;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bin = Math.floor((c / cols) * (bufferLength * 0.6));
        const val = ((data[bin] || 0) / 255) * Math.max(0.2, (rows - r) / rows);
        const barH = val * (height * 0.35);

        // Isometric projection
        const isoX = width * 0.15 + c * cellW + r * 6;
        const isoY = originY - r * 14 - barH;

        ctx.fillStyle = `hsl(${220 + c * 4}, 80%, ${30 + r * 3 + val * 30}%)`;
        ctx.fillRect(isoX, isoY, cellW * 0.75, barH + 4);
      }
    }
  }

  // ── Render 6: Aurora Borealis Curtains ─────────────────────────────────
  function renderAurora(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    timeData: Uint8Array,
    time: number,
  ) {
    const bands = 4;
    for (let b = 0; b < bands; b++) {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, `hsla(${140 + b * 40}, 100%, 50%, 0.15)`);
      grad.addColorStop(0.5, `hsla(${200 + b * 40}, 100%, 60%, 0.25)`);
      grad.addColorStop(1, `hsla(${280 + b * 30}, 100%, 50%, 0.1)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, height);

      for (let x = 0; x <= width; x += 20) {
        const bin = Math.floor((x / width) * 40);
        const audioPulse = ((data[bin] || 0) / 255) * 50;
        const wave = Math.sin(x * 0.004 + time * 0.001 + b * 1.2) * 60;
        const y = height * 0.4 + wave - audioPulse;
        ctx.lineTo(x, y);
      }

      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ── Render 7: Dynamic Album Art Vinyl ──────────────────────────────────
  function renderVinylTurntable(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    playing: boolean,
    beatStrength: number,
  ) {
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.28 + beatStrength * 10;

    if (playing) {
      vinylAngleRef.current += 0.015;
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(vinylAngleRef.current);

    // Vinyl black record body
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Grooves
    ctx.strokeStyle = '#222';
    for (let r = radius * 0.45; r < radius * 0.95; r += 8) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center Label
    ctx.fillStyle = '#8b5cf6';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Spindle hole
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ── Render 8: Cinematic Music Mode ────────────────────────────────────
  function renderCinematicMode(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: Uint8Array,
    bufferLength: number,
    time: number,
  ) {
    // Letterbox bars
    const barHeight = height * 0.12;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, barHeight);
    ctx.fillRect(0, height - barHeight, width, barHeight);

    // Center ambient glow
    const bass = (data[2] || 0) / 255;
    const glow = ctx.createRadialGradient(width / 2, height / 2, 50, width / 2, height / 2, width * 0.4);
    glow.addColorStop(0, `rgba(139, 92, 246, ${0.1 + bass * 0.3})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, barHeight, width, height - barHeight * 2);

    // Subtle horizontal spectrum line
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < width; x += 8) {
      const bin = Math.floor((x / width) * (bufferLength * 0.5));
      const val = ((data[bin] || 0) / 255) * 30;
      const y = height / 2 + (x % 16 === 0 ? -val : val * 0.5);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // ── Render 9: Minimal Laser Oscilloscope ───────────────────────────────
  function renderMinimalScope(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timeData: Uint8Array,
    bufferLength: number,
  ) {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#06b6d4';
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 12;

    ctx.beginPath();
    const sliceWidth = width / bufferLength;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const v = (timeData[i] || 128) / 128.0;
      const y = (v * height) / 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      x += sliceWidth;
    }

    ctx.lineTo(width, height / 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Visualizer styles definition
  const STYLES_LIST: { id: VisualizerStyle; label: string; icon: any }[] = [
    { id: 'ai-adaptive', label: 'AI Adaptive Mode', icon: Sparkles },
    { id: 'neon-bars', label: 'Neon Spectrum', icon: BarChart2 },
    { id: 'circular-ring', label: 'Circular Energy', icon: Radio },
    { id: 'fluid-waves', label: 'Fluid Waves', icon: Waves },
    { id: 'particles', label: 'Reactive Particles', icon: Zap },
    { id: 'iso-3d', label: '3D Equalizer Grid', icon: Layers },
    { id: 'aurora', label: 'Aurora Borealis', icon: Activity },
    { id: 'album-vinyl', label: 'Album Vinyl', icon: Disc3 },
    { id: 'cinematic', label: 'Cinematic Mode', icon: Flame },
    { id: 'minimal-scope', label: 'Laser Oscilloscope', icon: Music },
  ];

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-neutral-950 via-black to-neutral-950 pointer-events-auto select-none">
      {/* Background Interactive Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Album Artwork & Metadata Card (Feature 41) */}
      <div className="relative z-10 flex flex-col items-center text-center p-6 max-w-md animate-in fade-in zoom-in-95 pointer-events-none">
        {mediaDetails?.metadata?.artworkUrl ? (
          <img
            src={mediaDetails.metadata.artworkUrl}
            alt="Album Cover"
            className="w-36 h-36 rounded-2xl object-cover shadow-2xl border border-white/10 mb-4 pointer-events-auto"
          />
        ) : (
          <div className="w-28 h-28 rounded-2xl bg-neutral-900/80 border border-white/10 flex items-center justify-center text-purple-400 mb-4 shadow-2xl backdrop-blur-md">
            <Disc3 className={`w-14 h-14 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
          </div>
        )}

        <h2 className="text-xl font-bold text-white tracking-wide truncate max-w-full drop-shadow">
          {mediaDetails?.metadata?.title || fileName || 'Audio Track'}
        </h2>
        <p className="text-sm text-neutral-400 mt-1 truncate max-w-full">
          {mediaDetails?.metadata?.artist || 'Master Cloud High-Fidelity Audio'}
          {mediaDetails?.metadata?.album ? ` • ${mediaDetails.metadata.album}` : ''}
        </p>

        {/* Format & Codec Pill Badges */}
        <div className="flex items-center gap-2 mt-3">
          <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-950/80 text-cyan-400 border border-cyan-500/30">
            {mediaDetails?.container || ext}
          </span>
          {isLossless && (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-500/30">
              LOSSLESS
            </span>
          )}
          {style === 'ai-adaptive' && (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-500/30 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-purple-400" /> AI {aiMoodInfo.mood.toUpperCase()}
            </span>
          )}
        </div>
      </div>

      {/* Floating Visualizer Mode Selector Pill */}
      <div className="absolute top-16 right-4 z-20 flex flex-col items-end">
        <button
          onClick={() => setIsControlsMenuOpen(!isControlsMenuOpen)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700/60 text-xs font-medium text-neutral-200 backdrop-blur-md shadow-lg transition-all"
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          <span>{STYLES_LIST.find((s) => s.id === style)?.label || 'Visualizer'}</span>
        </button>

        {isControlsMenuOpen && (
          <div className="mt-2 w-52 p-1.5 rounded-xl bg-neutral-900/95 border border-neutral-700 shadow-2xl backdrop-blur-xl space-y-0.5 animate-in fade-in slide-in-from-top-2">
            <div className="px-2.5 py-1 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
              10 AI Music Visualizers
            </div>
            {STYLES_LIST.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setStyle(item.id);
                    setIsControlsMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors ${
                    style === item.id
                      ? 'bg-purple-600 text-white font-medium'
                      : 'text-neutral-300 hover:bg-neutral-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Equalizer Quick Access Button (Bottom Left) */}
      <div className="absolute bottom-24 left-4 z-20">
        <button
          onClick={() => setActivePanel('audio')}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-800 border border-neutral-700/60 text-xs text-neutral-300 backdrop-blur-md transition-colors"
        >
          <Sliders className="w-3.5 h-3.5 text-cyan-400" />
          <span>Audio Studio & 10-Band EQ</span>
        </button>
      </div>
    </div>
  );
}
