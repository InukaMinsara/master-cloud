import {
  VidsAspectRatio,
  VidsClip,
  VidsColorGrade,
  VidsFilterPreset,
  VidsMediaAsset,
  VidsTrack,
} from './types';

export function getResolutionForAspectRatio(ratio: VidsAspectRatio): { width: number; height: number } {
  switch (ratio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 960, height: 960 };
    case '4:5':
      return { width: 864, height: 1080 };
    case '16:9':
    default:
      return { width: 1280, height: 720 };
  }
}

export function formatTimecode(seconds: number, fps: number = 30): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function getProjectTotalDuration(clips: VidsClip[]): number {
  if (clips.length === 0) return 5;
  const maxEnd = clips.reduce((acc, c) => Math.max(acc, c.startSec + c.durationSec), 0);
  return Math.max(2, Math.round(maxEnd * 100) / 100);
}

export function getActiveVisualClipsAtTime(
  clips: VidsClip[],
  tracks: VidsTrack[],
  t: number
): VidsClip[] {
  const trackMap = new Map(tracks.map((tr, idx) => [tr.id, { tr, idx }]));
  // Track priority: video bottom -> overlay -> sticker -> text top
  const typeOrder: Record<VidsClip['type'], number> = {
    video: 1,
    image: 2,
    sticker: 3,
    text: 4,
    audio: 0,
  };

  return clips
    .filter((c) => {
      if (c.type === 'audio') return false;
      const trInfo = trackMap.get(c.trackId);
      if (trInfo && trInfo.tr.visible === false) return false;
      return t >= c.startSec && t < c.startSec + c.durationSec;
    })
    .sort((a, b) => {
      const oa = typeOrder[a.type] || 1;
      const ob = typeOrder[b.type] || 1;
      if (oa !== ob) return oa - ob;
      const ia = trackMap.get(a.trackId)?.idx ?? 0;
      const ib = trackMap.get(b.trackId)?.idx ?? 0;
      return ib - ia;
    });
}

export function splitClipAtTime(clip: VidsClip, cutTimeSec: number): [VidsClip, VidsClip] | null {
  const minSlice = 0.15;
  const end = clip.startSec + clip.durationSec;
  if (cutTimeSec <= clip.startSec + minSlice || cutTimeSec >= end - minSlice) {
    return null;
  }

  const leftDur = Number((cutTimeSec - clip.startSec).toFixed(3));
  const rightDur = Number((end - cutTimeSec).toFixed(3));
  const rightOffset = Number((clip.sourceOffsetSec + leftDur * clip.speed).toFixed(3));

  const leftClip: VidsClip = {
    ...JSON.parse(JSON.stringify(clip)),
    durationSec: leftDur,
    fadeOutSec: 0,
  };

  const rightClip: VidsClip = {
    ...JSON.parse(JSON.stringify(clip)),
    id: `${clip.id}_split_${Math.random().toString(36).slice(2, 6)}`,
    startSec: Number(cutTimeSec.toFixed(3)),
    durationSec: rightDur,
    sourceOffsetSec: rightOffset,
    fadeInSec: 0,
    transitionIn: { type: 'none', durationSec: 0 },
  };

  return [leftClip, rightClip];
}

export function trimClipEdges(
  clip: VidsClip,
  nextStartSec: number,
  nextDurationSec: number,
  nextOffsetSec: number
): Pick<VidsClip, 'startSec' | 'durationSec' | 'sourceOffsetSec'> {
  const minDur = 0.25;
  const safeOffset = Math.max(0, nextOffsetSec);
  const maxTimelineDur = Math.max(
    minDur,
    (clip.sourceDurationSec - safeOffset) / Math.max(0.25, clip.speed)
  );
  const safeDur = Math.max(minDur, Math.min(maxTimelineDur, nextDurationSec));
  const safeStart = Math.max(0, nextStartSec);
  return {
    startSec: Number(safeStart.toFixed(3)),
    durationSec: Number(safeDur.toFixed(3)),
    sourceOffsetSec: Number(safeOffset.toFixed(3)),
  };
}

export function autoSnapTime(
  candidateSec: number,
  otherClips: VidsClip[],
  playheadSec: number,
  snapEnabled: boolean,
  thresholdSec: number = 0.18
): number {
  const clamped = Math.max(0, candidateSec);
  if (!snapEnabled) return Number(clamped.toFixed(3));

  const points: number[] = [0, playheadSec];
  otherClips.forEach((c) => {
    points.push(c.startSec, c.startSec + c.durationSec);
  });

  let best = clamped;
  let minDiff = thresholdSec;
  for (const pt of points) {
    const diff = Math.abs(clamped - pt);
    if (diff < minDiff) {
      minDiff = diff;
      best = pt;
    }
  }
  return Number(best.toFixed(3));
}

export const FILTER_PRESET_INFO: Record<
  VidsFilterPreset,
  { label: string; cssFilter: string; tint?: string }
> = {
  none: { label: 'Original', cssFilter: '' },
  'teal-orange': {
    label: 'Teal & Orange',
    cssFilter: 'contrast(1.12) saturate(1.25)',
    tint: 'rgba(6, 182, 212, 0.10)',
  },
  cinematic: {
    label: 'Cinematic',
    cssFilter: 'contrast(1.16) brightness(0.96) saturate(0.92)',
    tint: 'rgba(15, 23, 42, 0.12)',
  },
  vintage: {
    label: 'Retro Warm',
    cssFilter: 'sepia(0.35) contrast(1.06) brightness(1.04)',
    tint: 'rgba(245, 158, 11, 0.10)',
  },
  'bw-noir': {
    label: 'B&W Noir',
    cssFilter: 'grayscale(1) contrast(1.28)',
  },
  vivid: {
    label: 'Vivid HDR',
    cssFilter: 'saturate(1.45) contrast(1.12) brightness(1.04)',
  },
  cyber: {
    label: 'Cyber Neon',
    cssFilter: 'contrast(1.22) saturate(1.4) hue-rotate(14deg)',
    tint: 'rgba(236, 72, 153, 0.11)',
  },
};

export function buildCssFilterString(color: VidsColorGrade): string {
  const b = 1 + color.brightness / 100;
  const c = 1 + color.contrast / 100;
  const s = 1 + color.saturation / 100;
  const base = `brightness(${b.toFixed(2)}) contrast(${c.toFixed(2)}) saturate(${s.toFixed(2)})`;
  const preset = FILTER_PRESET_INFO[color.filterPreset]?.cssFilter || '';
  return `${base} ${preset}`.trim();
}

export function generateWaveformBars(seedStr: string, count: number = 48): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (i * 97), 16777619);
    const norm = ((h >>> 0) % 100) / 100;
    bars.push(Number((0.22 + norm * 0.72).toFixed(2)));
  }
  return bars;
}

function drawProceduralScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: VidsMediaAsset['presetKind'],
  localSec: number,
  accent: string
) {
  if (preset === 'cyber-grid') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#09090b');
    grad.addColorStop(0.6, '#1e1b4b');
    grad.addColorStop(1, '#311042');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
    ctx.lineWidth = 1.5;
    const step = 48;
    const shift = (localSec * 42) % step;
    for (let x = -step + shift; x < w + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = -step + shift * 0.6; y < h + step; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Glowing orb
    const cx = w * 0.5 + Math.cos(localSec * 1.1) * (w * 0.14);
    const cy = h * 0.48 + Math.sin(localSec * 1.4) * (h * 0.08);
    const orb = ctx.createRadialGradient(cx, cy, 12, cx, cy, w * 0.25);
    orb.addColorStop(0, 'rgba(236, 72, 153, 0.65)');
    orb.addColorStop(1, 'rgba(236, 72, 153, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (preset === 'product-showcase') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#083344');
    grad.addColorStop(0.55, '#0e7490');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const r = w * (0.14 + i * 0.08) + Math.sin(localSec * 2 + i) * 14;
      ctx.strokeStyle = `rgba(255,255,255,${0.18 - i * 0.03})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, Math.max(20, r), 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  // Default: 'aurora'
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, accent || '#0891b2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 3; i++) {
    const waveY = h * (0.38 + i * 0.14) + Math.sin(localSec * 1.4 + i * 1.3) * 28;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(6, 182, 212, 0.18)' : 'rgba(139, 92, 246, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, waveY);
    ctx.bezierCurveTo(w * 0.33, waveY - 60, w * 0.66, waveY + 60, w, waveY - 12);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Renders one composite frame of the timeline onto a 2D Canvas.
 */
export function renderTimelineFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clips: VidsClip[],
  tracks: VidsTrack[],
  assetsMap: Map<string, VidsMediaAsset>,
  mediaCache: Map<string, HTMLVideoElement | HTMLImageElement>,
  t: number,
  bgColor: string = '#090d16'
) {
  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  const active = getActiveVisualClipsAtTime(clips, tracks, t);

  for (const clip of active) {
    const elapsed = Math.max(0, t - clip.startSec);
    const tr = clip.transitionIn;
    let transAlpha = 1;
    let transOffsetX = 0;
    let transScale = 1;

    if (tr && tr.type !== 'none' && tr.durationSec > 0 && elapsed < tr.durationSec) {
      const p = Math.max(0, Math.min(1, elapsed / tr.durationSec));
      const eased = 1 - Math.pow(1 - p, 3);
      if (tr.type === 'fade') transAlpha = eased;
      else if (tr.type === 'slide-left') transOffsetX = (1 - eased) * width * 0.4;
      else if (tr.type === 'zoom-in') {
        transScale = 0.72 + 0.28 * eased;
        transAlpha = eased;
      } else if (tr.type === 'wipe') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width * eased, height);
        ctx.clip();
      }
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, clip.transform.opacity * transAlpha));
    ctx.filter = buildCssFilterString(clip.color);

    const cx = width / 2 + clip.transform.x + transOffsetX;
    const cy = height / 2 + clip.transform.y;
    ctx.translate(cx, cy);
    if (clip.transform.rotation) ctx.rotate((clip.transform.rotation * Math.PI) / 180);
    const effScale = clip.transform.scale * transScale;
    ctx.scale(effScale, effScale);

    if (clip.type === 'text') {
      ctx.filter = 'none';
      const fontSize = Math.round((clip.fontSize || 48) * (width / 1280));
      ctx.font = `800 ${Math.max(18, fontSize)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let displayTxt = clip.text || 'Caption';
      if (clip.textAnimation === 'typewriter') {
        const chars = Math.max(1, Math.floor(Math.min(1, elapsed / 0.85) * displayTxt.length));
        displayTxt = displayTxt.slice(0, chars);
      } else if (clip.textAnimation === 'pop' && elapsed < 0.35) {
        const s = 0.65 + 0.35 * (elapsed / 0.35);
        ctx.scale(s, s);
      } else if (clip.textAnimation === 'slide-up' && elapsed < 0.35) {
        ctx.translate(0, (1 - elapsed / 0.35) * 32);
      } else if (clip.textAnimation === 'fade' && elapsed < 0.35) {
        ctx.globalAlpha *= Math.max(0.05, elapsed / 0.35);
      }

      const lines = displayTxt.split('\n');
      const lineHeight = fontSize * 1.28;
      const maxTextW = Math.max(...lines.map((ln) => ctx.measureText(ln).width), 80);

      if (clip.bgColor && clip.bgColor !== 'transparent') {
        const boxW = maxTextW + 44;
        const boxH = lines.length * lineHeight + 26;
        ctx.fillStyle = clip.bgColor;
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 14);
        ctx.fill();
      }

      ctx.fillStyle = clip.textColor || '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 12;
      lines.forEach((ln, idx) => {
        const yOff = (idx - (lines.length - 1) / 2) * lineHeight;
        ctx.fillText(ln, 0, yOff);
      });
    } else if (clip.type === 'sticker') {
      ctx.filter = 'none';
      const sz = Math.round(78 * (width / 1280));
      ctx.font = `${sz}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clip.emoji || '🚀', 0, -14);
      if (clip.text) {
        ctx.font = `700 ${Math.round(22 * (width / 1280))}px Inter, sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(clip.text, 0, sz * 0.56);
      }
    } else {
      const asset = assetsMap.get(clip.assetId);
      const mediaEl = asset ? mediaCache.get(asset.id) : undefined;
      if (mediaEl && asset?.kind === 'video') {
        const vEl = mediaEl as HTMLVideoElement;
        if (vEl.readyState >= 2) {
          const vw = vEl.videoWidth || width;
          const vh = vEl.videoHeight || height;
          const fit = Math.min(width / vw, height / vh);
          ctx.drawImage(vEl, (-vw * fit) / 2, (-vh * fit) / 2, vw * fit, vh * fit);
        }
      } else if (mediaEl && asset?.kind === 'image') {
        const imgEl = mediaEl as HTMLImageElement;
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          const iw = imgEl.naturalWidth;
          const ih = imgEl.naturalHeight;
          const fit = clip.type === 'image' && clip.transform.scale < 0.7 ? 1 : Math.min(width / iw, height / ih);
          const drawW = iw * fit;
          const drawH = ih * fit;
          ctx.drawImage(imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
        }
      } else {
        ctx.save();
        ctx.translate(-width / 2, -height / 2);
        drawProceduralScene(
          ctx,
          width,
          height,
          asset?.presetKind || 'aurora',
          clip.sourceOffsetSec + elapsed * clip.speed,
          clip.accentColor || asset?.accentColor || '#0891b2'
        );
        const tint = FILTER_PRESET_INFO[clip.color.filterPreset]?.tint;
        if (tint) {
          ctx.fillStyle = tint;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();
      }
    }

    ctx.restore();
    if (tr && tr.type === 'wipe' && tr.durationSec > 0 && elapsed < tr.durationSec) {
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Renders the active project into a real playable WebM video Blob using MediaRecorder.
 */
export async function exportProjectWebm(
  project: {
    aspectRatio: VidsAspectRatio;
    fps: number;
    bgColor: string;
    assets: VidsMediaAsset[];
    tracks: VidsTrack[];
    clips: VidsClip[];
  },
  mediaCache: Map<string, HTMLVideoElement | HTMLImageElement>,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const { width, height } = getResolutionForAspectRatio(project.aspectRatio);
  const totalDur = getProjectTotalDuration(project.clips);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const assetsMap = new Map(project.assets.map((a) => [a.id, a]));
  const stream = canvas.captureStream(project.fps || 30);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start(100);

  const stepSec = 1 / Math.min(30, project.fps || 30);
  let t = 0;
  while (t <= totalDur) {
    // Sync any uploaded videos before drawing
    for (const c of project.clips) {
      if (t >= c.startSec && t < c.startSec + c.durationSec) {
        const el = mediaCache.get(c.assetId);
        if (el && el instanceof HTMLVideoElement) {
          const targetT = c.sourceOffsetSec + (t - c.startSec) * c.speed;
          if (Math.abs(el.currentTime - targetT) > 0.08) {
            el.currentTime = Math.max(0, Math.min(el.duration || targetT, targetT));
          }
        }
      }
    }

    renderTimelineFrame(ctx, width, height, project.clips, project.tracks, assetsMap, mediaCache, t, project.bgColor);
    onProgress?.(Math.min(99, Math.round((t / totalDur) * 100)));
    t += stepSec;
    await new Promise((r) => setTimeout(r, 18));
  }

  onProgress?.(100);
  recorder.stop();
  return await donePromise;
}
