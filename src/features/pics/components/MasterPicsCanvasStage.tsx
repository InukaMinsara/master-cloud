import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  FlipHorizontal,
  FlipVertical,
  Copy,
  Trash2,
  Scissors,
  Sparkles,
  Check,
  X,
  Magnet,
} from 'lucide-react';
import { useMasterPicsStore } from '../stores/useMasterPicsStore';
import {
  DEFAULT_LIGHTROOM_SETTINGS,
  compositeDocumentToCanvas,
  snapLayerToGuides,
} from '../picsEngine';
import { PicsLayer, PicsSnapGuide, PicsVectorPoint } from '../types';
import { toast } from 'sonner';

export const sharedPicsImageCache = new Map<string, HTMLImageElement>();

type DragMode =
  | { kind: 'move'; layerId: string; startX: number; startY: number; initX: number; initY: number }
  | { kind: 'resize'; layerId: string; startX: number; startY: number; initW: number; initH: number }
  | { kind: 'pan'; startClientX: number; startClientY: number; initPanX: number; initPanY: number }
  | { kind: 'draw-shape'; startX: number; startY: number; currX: number; currY: number }
  | { kind: 'crop-rect'; startX: number; startY: number; currX: number; currY: number }
  | { kind: 'paint'; layerId: string; paintCanvas: HTMLCanvasElement; lastX: number; lastY: number; erasing: boolean }
  | { kind: 'pen'; points: PicsVectorPoint[] }
  | { kind: 'split-wipe' };

export const MasterPicsCanvasStage: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paintOverlayRef = useRef<HTMLCanvasElement>(null);

  const {
    tabs,
    activeTabId,
    selectedLayerId,
    selectLayer,
    activeTool,
    setActiveTool,
    activeShapeKind,
    brushColor,
    setBrushColor,
    brushSize,
    brushOpacity,
    zoom,
    setZoom,
    snapEnabled,
    setSnapEnabled,
    beforeAfterSplit,
    setBeforeAfterSplit,
    updateLayer,
    addRasterLayer,
    addVectorLayer,
    addTextLayer,
    duplicateLayer,
    deleteLayer,
    flipLayer,
    applyMagicCutoutOnLayer,
    cropCanvas,
    pushUndoSnapshot,
    setRightTab,
  } = useMasterPicsStore();

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<DragMode | null>(null);
  const [guides, setGuides] = useState<PicsSnapGuide[]>([]);
  const [cacheTick, setCacheTick] = useState(0);
  const [pendingCrop, setPendingCrop] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];

  // Preload all raster/AI layer imageDataUrls cleanly
  useEffect(() => {
    if (!proj) return;
    proj.layers.forEach((l) => {
      if (!l.imageDataUrl) return;
      const existing = sharedPicsImageCache.get(l.imageDataUrl);
      if (existing) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => setCacheTick((t) => t + 1);
      img.src = l.imageDataUrl;
      sharedPicsImageCache.set(l.imageDataUrl, img);
    });
  }, [proj?.layers]);

  // Main Canvas Compositor (supports Lightroom Before/After Split Curtain)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !proj) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (beforeAfterSplit === null) {
      compositeDocumentToCanvas(ctx, proj.width, proj.height, proj, sharedPicsImageCache, {
        drawCheckerboard: true,
      });
      return;
    }

    const splitX = Math.round(proj.width * Math.max(0.02, Math.min(0.98, beforeAfterSplit)));
    // Left half: BEFORE RAW (neutral Lightroom settings)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, proj.height);
    ctx.clip();
    const rawDoc = {
      backgroundColor: proj.backgroundColor,
      layers: proj.layers.map((l) => ({ ...l, lightroom: { ...DEFAULT_LIGHTROOM_SETTINGS } })),
    };
    compositeDocumentToCanvas(ctx, proj.width, proj.height, rawDoc, sharedPicsImageCache, {
      drawCheckerboard: true,
    });
    ctx.restore();

    // Right half: AFTER EDIT (graded)
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, proj.width - splitX, proj.height);
    ctx.clip();
    compositeDocumentToCanvas(ctx, proj.width, proj.height, proj, sharedPicsImageCache, {
      drawCheckerboard: true,
    });
    ctx.restore();
  }, [proj, proj?.layers, proj?.width, proj?.height, proj?.backgroundColor, beforeAfterSplit, cacheTick]);

  const selectedLayer = useMemo(
    () => (proj && selectedLayerId ? proj.layers.find((l) => l.id === selectedLayerId) || null : null),
    [proj, selectedLayerId]
  );

  if (!proj) return null;

  const clientToCanvas = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * proj.width,
      y: ((clientY - rect.top) / rect.height) * proj.height,
    };
  };

  const hitTestLayer = (cx: number, cy: number): PicsLayer | null => {
    for (let i = proj.layers.length - 1; i >= 0; i--) {
      const l = proj.layers[i];
      if (!l.visible) continue;
      if (cx >= l.x && cx <= l.x + l.width && cy >= l.y && cy <= l.y + l.height) {
        return l;
      }
    }
    return null;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    const pt = clientToCanvas(e.clientX, e.clientY);

    if (activeTool === 'hand' || e.button === 1) {
      setDrag({ kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, initPanX: pan.x, initPanY: pan.y });
      return;
    }

    if (activeTool === 'eyedropper') {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        try {
          const px = ctx.getImageData(Math.max(0, Math.min(proj.width - 1, Math.round(pt.x))), Math.max(0, Math.min(proj.height - 1, Math.round(pt.y))), 1, 1).data;
          const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          setBrushColor(hex);
          toast.success(`Sampled color ${hex}`);
        } catch {}
      }
      return;
    }

    if (activeTool === 'text') {
      addTextLayer('DOUBLE CLICK OR EDIT TEXT', { x: Math.round(pt.x - 200), y: Math.round(pt.y - 45), width: 420, height: 90 });
      setActiveTool('select');
      setRightTab('vector');
      return;
    }

    if (activeTool === 'shape' || activeTool === 'marquee') {
      setDrag({ kind: 'draw-shape', startX: pt.x, startY: pt.y, currX: pt.x, currY: pt.y });
      return;
    }

    if (activeTool === 'crop') {
      setDrag({ kind: 'crop-rect', startX: pt.x, startY: pt.y, currX: pt.x, currY: pt.y });
      return;
    }

    if (activeTool === 'pen-vector') {
      setDrag({ kind: 'pen', points: [{ x: pt.x, y: pt.y }] });
      return;
    }

    if (activeTool === 'bucket') {
      const target = selectedLayer || hitTestLayer(pt.x, pt.y);
      if (target && target.kind === 'vector') {
        updateLayer(target.id, { fill: brushColor, gradient: target.gradient ? { ...target.gradient, enabled: false } : undefined });
        toast.success(`Filled "${target.name}" with ${brushColor}`);
      } else {
        const lid = addVectorLayer('rect', { x: 0, y: 0, width: proj.width, height: proj.height });
        updateLayer(lid, { fill: brushColor, name: 'Solid Fill Layer' }, true);
      }
      return;
    }

    if (activeTool === 'brush' || activeTool === 'eraser') {
      let target = selectedLayer && (selectedLayer.kind === 'raster' || selectedLayer.kind === 'ai-generated') && !selectedLayer.locked
        ? selectedLayer
        : [...proj.layers].reverse().find((l) => (l.kind === 'raster' || l.kind === 'ai-generated') && l.visible && !l.locked);

      if (!target) {
        const newId = addRasterLayer('Paint Layer');
        target = useMasterPicsStore.getState().tabs.find((t) => t.id === activeTabId)?.layers.find((l) => l.id === newId);
      }
      if (!target) return;

      const pc = document.createElement('canvas');
      pc.width = Math.max(64, target.width);
      pc.height = Math.max(64, target.height);
      const pctx = pc.getContext('2d');
      if (pctx) {
        if (target.imageDataUrl) {
          const cached = sharedPicsImageCache.get(target.imageDataUrl);
          if (cached && cached.complete) pctx.drawImage(cached, 0, 0, pc.width, pc.height);
        }
        const lx = pt.x - target.x;
        const ly = pt.y - target.y;
        pctx.save();
        pctx.globalAlpha = brushOpacity;
        pctx.globalCompositeOperation = activeTool === 'eraser' ? 'destination-out' : 'source-over';
        pctx.fillStyle = brushColor;
        pctx.beginPath();
        pctx.arc(lx, ly, brushSize / 2, 0, Math.PI * 2);
        pctx.fill();
        pctx.restore();
      }
      pushUndoSnapshot();
      setDrag({ kind: 'paint', layerId: target.id, paintCanvas: pc, lastX: pt.x - target.x, lastY: pt.y - target.y, erasing: activeTool === 'eraser' });
      selectLayer(target.id);
      return;
    }

    // Default Select / Move Tool
    const hit = hitTestLayer(pt.x, pt.y);
    if (hit) {
      selectLayer(hit.id);
      if (!hit.locked) {
        pushUndoSnapshot();
        setDrag({ kind: 'move', layerId: hit.id, startX: pt.x, startY: pt.y, initX: hit.x, initY: hit.y });
      }
    } else {
      selectLayer(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.kind === 'pan') {
      setPan({ x: drag.initPanX + (e.clientX - drag.startClientX), y: drag.initPanY + (e.clientY - drag.startClientY) });
      return;
    }
    if (drag.kind === 'split-wipe') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0) {
        setBeforeAfterSplit(Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / rect.width)));
      }
      return;
    }

    const pt = clientToCanvas(e.clientX, e.clientY);

    if (drag.kind === 'move') {
      const target = proj.layers.find((l) => l.id === drag.layerId);
      if (!target) return;
      const rawX = drag.initX + (pt.x - drag.startX);
      const rawY = drag.initY + (pt.y - drag.startY);
      const others = proj.layers.filter((l) => l.id !== drag.layerId && l.visible);
      const snapped = snapLayerToGuides(rawX, rawY, target.width, target.height, proj.width, proj.height, others, snapEnabled);
      setGuides(snapped.guides);
      updateLayer(drag.layerId, { x: snapped.x, y: snapped.y }, true);
      return;
    }

    if (drag.kind === 'resize') {
      const nw = Math.max(24, Math.round(drag.initW + (pt.x - drag.startX)));
      const nh = Math.max(24, Math.round(drag.initH + (pt.y - drag.startY)));
      updateLayer(drag.layerId, { width: nw, height: nh }, true);
      return;
    }

    if (drag.kind === 'draw-shape' || drag.kind === 'crop-rect') {
      setDrag({ ...drag, currX: pt.x, currY: pt.y });
      return;
    }

    if (drag.kind === 'pen') {
      setDrag({ ...drag, points: [...drag.points, { x: pt.x, y: pt.y }] });
      return;
    }

    if (drag.kind === 'paint') {
      const target = proj.layers.find((l) => l.id === drag.layerId);
      if (!target) return;
      const lx = pt.x - target.x;
      const ly = pt.y - target.y;
      const pctx = drag.paintCanvas.getContext('2d');
      if (pctx) {
        pctx.save();
        pctx.globalAlpha = brushOpacity;
        pctx.globalCompositeOperation = drag.erasing ? 'destination-out' : 'source-over';
        pctx.strokeStyle = brushColor;
        pctx.lineWidth = brushSize;
        pctx.lineCap = 'round';
        pctx.lineJoin = 'round';
        pctx.beginPath();
        pctx.moveTo(drag.lastX, drag.lastY);
        pctx.lineTo(lx, ly);
        pctx.stroke();
        pctx.restore();
      }
      const octx = paintOverlayRef.current?.getContext('2d');
      if (octx) {
        octx.clearRect(0, 0, proj.width, proj.height);
        octx.drawImage(drag.paintCanvas, target.x, target.y, target.width, target.height);
      }
      setDrag({ ...drag, lastX: lx, lastY: ly });
    }
  };

  const handlePointerUp = () => {
    if (!drag) return;
    if (drag.kind === 'paint') {
      const octx = paintOverlayRef.current?.getContext('2d');
      if (octx) octx.clearRect(0, 0, proj.width, proj.height);
      const dataUrl = drag.paintCanvas.toDataURL('image/png');
      updateLayer(drag.layerId, { imageDataUrl: dataUrl }, true);
    } else if (drag.kind === 'draw-shape') {
      const x = Math.round(Math.min(drag.startX, drag.currX));
      const y = Math.round(Math.min(drag.startY, drag.currY));
      const w = Math.max(40, Math.round(Math.abs(drag.currX - drag.startX)));
      const h = Math.max(40, Math.round(Math.abs(drag.currY - drag.startY)));
      addVectorLayer(activeTool === 'marquee' ? 'rect' : activeShapeKind, { x, y, width: w, height: h });
      setActiveTool('select');
    } else if (drag.kind === 'crop-rect') {
      const x = Math.round(Math.min(drag.startX, drag.currX));
      const y = Math.round(Math.min(drag.startY, drag.currY));
      const w = Math.max(64, Math.round(Math.abs(drag.currX - drag.startX)));
      const h = Math.max(64, Math.round(Math.abs(drag.currY - drag.startY)));
      setPendingCrop({ x, y, width: w, height: h });
    } else if (drag.kind === 'pen' && drag.points.length > 2) {
      const xs = drag.points.map((p) => p.x);
      const ys = drag.points.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const maxX = Math.max(...xs);
      const maxY = Math.max(...ys);
      const rel = drag.points.map((p) => ({ x: p.x - minX, y: p.y - minY }));
      addVectorLayer('path', { x: Math.round(minX), y: Math.round(minY), width: Math.max(30, Math.round(maxX - minX)), height: Math.max(30, Math.round(maxY - minY)) }, rel);
      setActiveTool('select');
    }
    setGuides([]);
    setDrag(null);
  };

  const handleDropImage = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, proj.width / Math.max(1, img.naturalWidth), proj.height / Math.max(1, img.naturalHeight));
        addRasterLayer(file.name.replace(/\.[^/.]+$/, ''), dataUrl, {
          x: Math.round((proj.width - img.naturalWidth * s) / 2),
          y: Math.round((proj.height - img.naturalHeight * s) / 2),
          width: Math.round(img.naturalWidth * s),
          height: Math.round(img.naturalHeight * s),
        });
        toast.success(`Dropped "${file.name}" into layer stack`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="flex-1 relative flex flex-col bg-[#0b101b]/95 overflow-hidden select-none min-w-0 min-h-0"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropImage}
    >
      {/* Interactive Stage Viewport */}
      <div className="flex-1 flex items-center justify-center overflow-hidden p-6">
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            width: proj.width,
            height: proj.height,
          }}
          className="relative shrink-0 shadow-[0_25px_70px_rgba(0,0,0,0.75)] ring-1 ring-white/15 origin-center"
        >
          <canvas
            ref={canvasRef}
            data-testid="master-pics-canvas"
            width={proj.width}
            height={proj.height}
            onPointerDown={handleCanvasPointerDown}
            className="w-full h-full block cursor-crosshair"
          />

          {/* Live Brush Preview Overlay */}
          <canvas
            ref={paintOverlayRef}
            width={proj.width}
            height={proj.height}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Live Vector Pen / Shape Preview SVG Overlay */}
          {(drag?.kind === 'draw-shape' || drag?.kind === 'crop-rect' || drag?.kind === 'pen') && (
            <svg viewBox={`0 0 ${proj.width} ${proj.height}`} className="absolute inset-0 w-full h-full pointer-events-none">
              {(drag.kind === 'draw-shape' || drag.kind === 'crop-rect') && (
                <rect
                  x={Math.min(drag.startX, drag.currX)}
                  y={Math.min(drag.startY, drag.currY)}
                  width={Math.abs(drag.currX - drag.startX)}
                  height={Math.abs(drag.currY - drag.startY)}
                  fill="rgba(6, 182, 212, 0.14)"
                  stroke="#06b6d4"
                  strokeWidth={3 / zoom}
                  strokeDasharray="10 6"
                />
              )}
              {drag.kind === 'pen' && drag.points.length > 1 && (
                <polyline
                  points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={brushColor}
                  strokeWidth={Math.max(4, brushSize)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          )}

          {/* Snap Alignment Guides */}
          {guides.map((g, idx) =>
            g.axis === 'x' ? (
              <div
                key={idx}
                style={{ left: g.pos }}
                className="absolute inset-y-0 w-px bg-[#ec4899] pointer-events-none z-30"
              />
            ) : (
              <div
                key={idx}
                style={{ top: g.pos }}
                className="absolute inset-x-0 h-px bg-[#ec4899] pointer-events-none z-30"
              />
            )
          )}

          {/* Pending Crop Overlay */}
          {pendingCrop && (
            <div
              style={{
                left: pendingCrop.x,
                top: pendingCrop.y,
                width: pendingCrop.width,
                height: pendingCrop.height,
              }}
              className="absolute border-2 border-[#06b6d4] bg-[#06b6d4]/10 z-40"
            >
              <div className="flex items-center gap-1 -mt-10 bg-slate-900 text-white px-2 py-1 rounded-lg shadow border border-white/20 w-max">
                <button
                  type="button"
                  onClick={() => {
                    cropCanvas(pendingCrop.x, pendingCrop.y, pendingCrop.width, pendingCrop.height);
                    setPendingCrop(null);
                    setActiveTool('select');
                    toast.success(`Cropped canvas to ${pendingCrop.width}×${pendingCrop.height}`);
                  }}
                  className="flex items-center gap-1 text-emerald-400 font-bold text-xs cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" /> Apply Crop
                </button>
                <button
                  type="button"
                  onClick={() => setPendingCrop(null)}
                  className="flex items-center gap-1 text-rose-400 font-bold text-xs ml-2 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            </div>
          )}

          {/* Selection Bounding Box + Resize Handle */}
          {selectedLayer && selectedLayer.visible && activeTool === 'select' && (
            <div
              style={{
                left: selectedLayer.x,
                top: selectedLayer.y,
                width: selectedLayer.width,
                height: selectedLayer.height,
                transform: `rotate(${selectedLayer.rotation}deg)`,
              }}
              className="absolute border-2 border-[#06b6d4] pointer-events-none z-20"
            >
              <div className="absolute -top-7 left-0 bg-[#06b6d4] text-slate-950 text-[10px] font-extrabold px-1.5 py-0.5 rounded shadow whitespace-nowrap">
                {selectedLayer.name} • {Math.round(selectedLayer.width)}×{Math.round(selectedLayer.height)}
              </div>
              {!selectedLayer.locked && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const pt = clientToCanvas(e.clientX, e.clientY);
                    pushUndoSnapshot();
                    setDrag({
                      kind: 'resize',
                      layerId: selectedLayer.id,
                      startX: pt.x,
                      startY: pt.y,
                      initW: selectedLayer.width,
                      initH: selectedLayer.height,
                    });
                  }}
                  className="absolute -bottom-2 -right-2 w-4 h-4 rounded-sm bg-white border-2 border-[#06b6d4] cursor-nwse-resize pointer-events-auto shadow"
                  title="Drag to resize layer"
                />
              )}
            </div>
          )}

          {/* Lightroom Before / After Draggable Split Handle */}
          {beforeAfterSplit !== null && (
            <div
              style={{ left: `${beforeAfterSplit * 100}%` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDrag({ kind: 'split-wipe' });
              }}
              className="absolute inset-y-0 w-0.5 bg-[#06b6d4] cursor-ew-resize z-40"
            >
              <div className="absolute top-4 -translate-x-1/2 flex items-center gap-1.5 bg-slate-950/90 border border-[#06b6d4] text-white text-[10px] font-extrabold px-2 py-1 rounded-full shadow-lg whitespace-nowrap">
                <span className="text-slate-400">RAW BEFORE</span>
                <span className="text-[#06b6d4]">|</span>
                <span className="text-[#22d3ee]">EDITED AFTER</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Context Action & Zoom Bar */}
      <div className="h-10 border-t border-border/60 bg-card/90 px-3 flex items-center justify-between gap-2 text-xs shrink-0 z-20">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-mono font-bold text-foreground">{proj.width}×{proj.height} px</span>
          <span className="hidden sm:inline">• {proj.layers.length} layer(s)</span>
          <button
            type="button"
            onClick={() => setSnapEnabled(!snapEnabled)}
            className={`hidden md:flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
              snapEnabled ? 'border-[#ec4899]/50 text-[#ec4899] bg-[#ec4899]/10' : 'border-border'
            }`}
          >
            <Magnet className="h-3 w-3" /> Snap
          </button>
        </div>

        {/* Selected Layer Quick Actions */}
        {selectedLayer && (
          <div className="hidden lg:flex items-center gap-1 bg-secondary/60 px-2 py-0.5 rounded-xl border border-border/70">
            {selectedLayer.imageDataUrl && (
              <>
                <button
                  type="button"
                  onClick={() => setRightTab('ai-studio')}
                  className="px-2 py-0.5 rounded hover:bg-background text-[10px] font-bold text-[#06b6d4] flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" /> AI Edit
                </button>
                <button
                  type="button"
                  onClick={() => applyMagicCutoutOnLayer(selectedLayer.id, 44)}
                  className="px-2 py-0.5 rounded hover:bg-background text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Scissors className="h-3 w-3" /> Cutout BG
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => flipLayer(selectedLayer.id, 'x')}
              className="p-1 rounded hover:bg-background cursor-pointer"
              title="Flip Horizontal"
            >
              <FlipHorizontal className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => flipLayer(selectedLayer.id, 'y')}
              className="p-1 rounded hover:bg-background cursor-pointer"
              title="Flip Vertical"
            >
              <FlipVertical className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => duplicateLayer(selectedLayer.id)}
              className="p-1 rounded hover:bg-background cursor-pointer"
              title="Duplicate"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => deleteLayer(selectedLayer.id)}
              className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
              title="Delete"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom(zoom - 0.1)}
            className="p-1 rounded hover:bg-secondary cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] font-bold w-11 text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom(zoom + 0.1)}
            className="p-1 rounded hover:bg-secondary cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              setZoom(0.65);
            }}
            className="px-2 py-0.5 rounded border border-border text-[10px] font-bold hover:bg-secondary cursor-pointer"
          >
            Fit
          </button>
        </div>
      </div>
    </div>
  );
};
