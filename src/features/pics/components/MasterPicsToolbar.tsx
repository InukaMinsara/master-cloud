import React from 'react';
import {
  MousePointer2,
  SquareDashed,
  Paintbrush,
  Eraser,
  PaintBucket,
  Pipette,
  PenTool,
  Shapes,
  Type,
  Crop,
  Scissors,
  Hand,
  ArrowLeftRight,
} from 'lucide-react';
import { useMasterPicsStore } from '../stores/useMasterPicsStore';
import { PicsShapeKind, PicsToolType } from '../types';
import { toast } from 'sonner';

const TOOLS: Array<{ id: PicsToolType; label: string; keyHint: string; icon: React.ReactNode }> = [
  { id: 'select', label: 'Move & Transform', keyHint: 'V', icon: <MousePointer2 className="h-4 w-4" /> },
  { id: 'marquee', label: 'Marquee Guide', keyHint: 'M', icon: <SquareDashed className="h-4 w-4" /> },
  { id: 'brush', label: 'Photoshop Brush', keyHint: 'B', icon: <Paintbrush className="h-4 w-4" /> },
  { id: 'eraser', label: 'Pixel Eraser', keyHint: 'E', icon: <Eraser className="h-4 w-4" /> },
  { id: 'bucket', label: 'Color Fill Bucket', keyHint: 'G', icon: <PaintBucket className="h-4 w-4" /> },
  { id: 'eyedropper', label: 'Eyedropper Sample', keyHint: 'I', icon: <Pipette className="h-4 w-4" /> },
  { id: 'pen-vector', label: 'Illustrator Vector Pen', keyHint: 'P', icon: <PenTool className="h-4 w-4" /> },
  { id: 'shape', label: 'Vector Shapes', keyHint: 'U', icon: <Shapes className="h-4 w-4" /> },
  { id: 'text', label: 'Typography & Pills', keyHint: 'T', icon: <Type className="h-4 w-4" /> },
  { id: 'crop', label: 'Canvas Crop', keyHint: 'C', icon: <Crop className="h-4 w-4" /> },
  { id: 'cutout', label: 'Magic Subject Cutout', keyHint: 'W', icon: <Scissors className="h-4 w-4" /> },
  { id: 'hand', label: 'Pan View', keyHint: 'H', icon: <Hand className="h-4 w-4" /> },
];

const QUICK_SHAPES: Array<{ id: PicsShapeKind; label: string }> = [
  { id: 'rounded-rect', label: 'Rounded Box' },
  { id: 'ellipse', label: 'Circle' },
  { id: 'star', label: 'Starburst' },
  { id: 'polygon', label: 'Hexagon' },
  { id: 'badge', label: 'Pill Badge' },
];

export const MasterPicsToolbar: React.FC = () => {
  const {
    activeTool,
    setActiveTool,
    activeShapeKind,
    setActiveShapeKind,
    brushColor,
    secondaryColor,
    setBrushColor,
    setSecondaryColor,
    brushSize,
    setBrushSize,
    selectedLayerId,
    applyMagicCutoutOnLayer,
    setRightTab,
  } = useMasterPicsStore();

  const handleToolClick = async (tool: PicsToolType) => {
    setActiveTool(tool);
    if (tool === 'pen-vector' || tool === 'shape' || tool === 'text') {
      setRightTab('vector');
    }
    if (tool === 'cutout') {
      if (!selectedLayerId) {
        toast.info('Select a raster or AI image layer first to run Magic Cutout');
        return;
      }
      toast.loading('Removing background via Photopea Smart Edge Matte...', { id: 'cutout-op' });
      const ok = await applyMagicCutoutOnLayer(selectedLayerId, 44);
      toast.dismiss('cutout-op');
      if (ok) toast.success('Subject background removed cleanly!');
      else toast.error('Select a raster/photo image layer to remove background');
    }
  };

  return (
    <aside className="w-12 sm:w-14 border-r border-border bg-card/95 flex flex-col items-center py-2 gap-1 shrink-0 select-none z-20 overflow-y-auto no-scrollbar">
      {TOOLS.map((t) => {
        const active = activeTool === t.id;
        return (
          <button
            key={t.id}
            type="button"
            data-testid={`pics-tool-${t.id}`}
            onClick={() => handleToolClick(t.id)}
            title={`${t.label} (${t.keyHint})`}
            className={`w-9 h-9 rounded-xl flex items-center justify-center relative transition-all cursor-pointer ${
              active
                ? 'bg-gradient-to-br from-[#06b6d4] to-[#6366f1] text-white shadow-md scale-105'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            {t.icon}
            <span className="text-[7px] font-bold opacity-60 absolute bottom-0.5 right-1">{t.keyHint}</span>
          </button>
        );
      })}

      {/* Shape quick picker when shape tool is active */}
      {activeTool === 'shape' && (
        <div className="w-10 pt-1.5 border-t border-border/60 flex flex-col items-center gap-1">
          {QUICK_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveShapeKind(s.id)}
              className={`w-9 py-1 rounded text-[8px] font-bold cursor-pointer ${
                activeShapeKind === s.id ? 'bg-[#06b6d4] text-slate-950' : 'bg-secondary/60 text-muted-foreground'
              }`}
              title={s.label}
            >
              {s.label.slice(0, 4).toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {/* Photoshop Foreground / Background Color Swatches */}
      <div className="mt-auto pt-2 border-t border-border/60 flex flex-col items-center gap-1.5 w-full px-1">
        {(activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'pen-vector') && (
          <div className="w-full px-1 space-y-0.5 text-center">
            <span className="text-[8px] font-mono text-muted-foreground">{brushSize}px</span>
            <input
              type="range"
              min={2}
              max={100}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-[#06b6d4] cursor-pointer"
              title="Brush Size"
            />
          </div>
        )}

        <div className="relative w-9 h-9">
          <input
            type="color"
            value={secondaryColor}
            onChange={(e) => setSecondaryColor(e.target.value)}
            title="Secondary Color"
            className="absolute bottom-0 right-0 w-5 h-5 rounded border border-border cursor-pointer bg-transparent p-0"
          />
          <input
            type="color"
            value={brushColor}
            onChange={(e) => setBrushColor(e.target.value)}
            title="Primary Foreground Color"
            className="absolute top-0 left-0 w-6 h-6 rounded-md border-2 border-white/80 cursor-pointer bg-transparent p-0 shadow"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            const tmp = brushColor;
            setBrushColor(secondaryColor);
            setSecondaryColor(tmp);
          }}
          className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
          title="Swap Foreground / Background Colors (X)"
        >
          <ArrowLeftRight className="h-3 w-3" />
        </button>
      </div>
    </aside>
  );
};
