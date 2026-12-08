import React, { useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart2,
  Circle,
  Diamond,
  Eraser,
  Frame,
  Hand,
  Highlighter,
  ImagePlus,
  Mic,
  MousePointer2,
  Pen,
  Plus,
  Ruler,
  Shapes,
  Smile,
  Sparkles,
  Square,
  StickyNote,
  Triangle,
  Type,
  Wand2,
} from 'lucide-react';
import { PEN_PALETTE, REACTION_EMOJIS, STICKY_COLORS } from '../whiteboardTemplates';
import { useMasterWhiteboardStore } from '../stores/useMasterWhiteboardStore';
import { WhiteboardShapeKind } from '../types';

const SHAPE_OPTIONS: { id: WhiteboardShapeKind; label: string; icon: React.ReactNode }[] = [
  { id: 'rounded', label: 'Rounded Box', icon: <Square className="h-4 w-4 rounded" /> },
  { id: 'circle', label: 'Circle / Oval', icon: <Circle className="h-4 w-4" /> },
  { id: 'diamond', label: 'Decision Diamond', icon: <Diamond className="h-4 w-4" /> },
  { id: 'triangle', label: 'Triangle', icon: <Triangle className="h-4 w-4" /> },
  { id: 'rect', label: 'Rectangle', icon: <Square className="h-4 w-4" /> },
  { id: 'callout', label: 'Speech Bubble', icon: <StickyNote className="h-4 w-4" /> },
];

export const MasterWhiteboardToolbar: React.FC = () => {
  const {
    activeTool,
    activeShape,
    activeStampEmoji,
    penColor,
    penWidth,
    stickyColor,
    inkToShapeEnabled,
    showRuler,
    doc,
    setTool,
    setActiveShape,
    setActiveStampEmoji,
    setPenColor,
    setPenWidth,
    setStickyColor,
    setInkToShapeEnabled,
    toggleRuler,
    addElement,
    setSaveMessage,
  } = useMasterWhiteboardStore();

  const [openDrawer, setOpenDrawer] = useState<'pen' | 'sticky' | 'shape' | 'stamp' | 'more' | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const centerWorld = () => {
    const cx = (window.innerWidth / 2 - doc.panX) / doc.zoom;
    const cy = (window.innerHeight / 2 - doc.panY) / doc.zoom;
    return { cx, cy };
  };

  const handleImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 420 / Math.max(img.width, img.height, 1));
        const { cx, cy } = centerWorld();
        addElement(
          {
            id: `img-${Date.now()}`,
            kind: 'image',
            x: cx - (img.width * scale) / 2,
            y: cy - (img.height * scale) / 2,
            width: Math.max(120, Math.round(img.width * scale)),
            height: Math.max(90, Math.round(img.height * scale)),
            src,
            title: file.name,
            zIndex: doc.elements.length + 5,
          },
          true
        );
        setTool('select');
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const handleAddPoll = () => {
    const { cx, cy } = centerWorld();
    addElement(
      {
        id: `poll-${Date.now()}`,
        kind: 'poll',
        x: cx - 140,
        y: cy - 105,
        width: 280,
        height: 215,
        question: 'Which idea should we prioritize next?',
        options: [
          { id: 'opt-1', label: 'Option A — Fast Ship', votes: 1 },
          { id: 'opt-2', label: 'Option B — Deep Polish', votes: 0 },
          { id: 'opt-3', label: 'Option C — AI Automation', votes: 2 },
        ],
        zIndex: doc.elements.length + 5,
      },
      true
    );
    setTool('select');
    setOpenDrawer(null);
  };

  const handleVoiceMemo = async () => {
    if (isRecording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      const startedAt = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const { cx, cy } = centerWorld();
          const sec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          addElement(
            {
              id: `audio-${Date.now()}`,
              kind: 'audio',
              x: cx - 125,
              y: cy - 44,
              width: 250,
              height: 88,
              title: `Voice Note (${sec}s)`,
              audioDataUrl: String(reader.result || ''),
              durationSec: sec,
              zIndex: doc.elements.length + 5,
            },
            true
          );
          setTool('select');
        };
        reader.readAsDataURL(blob);
      };
      mediaRecRef.current = rec;
      rec.start();
      setIsRecording(true);
      setOpenDrawer(null);
      setSaveMessage('Recording Voice Memo... Click Mic again to stop & place on board');
    } catch {
      setSaveMessage('Microphone permission denied or unavailable');
      setTimeout(() => setSaveMessage(null), 2600);
    }
  };

  const toolBtn = (
    id: string,
    active: boolean,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    badge?: string
  ) => (
    <button
      key={id}
      onClick={onClick}
      title={label}
      className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
        active
          ? 'bg-amber-500 text-white shadow-md shadow-amber-500/25 -translate-y-0.5 scale-105'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {icon}
      {badge && (
        <span className="absolute bottom-0.5 right-1 text-[8px] font-bold opacity-60">{badge}</span>
      )}
    </button>
  );

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-40 -translate-x-1/2 flex flex-col items-center gap-2">
      {/* Contextual Compact Sub-Popover above Dock */}
      {openDrawer === 'pen' && (
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-1">
            {PEN_PALETTE.map((hex) => (
              <button
                key={hex}
                onClick={() => setPenColor(hex)}
                className={`h-6 w-6 rounded-full border transition ${
                  penColor === hex ? 'scale-110 ring-2 ring-amber-500 ring-offset-1' : 'border-slate-300'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <div className="h-5 w-px bg-slate-200" />
          <div className="flex items-center gap-1">
            {[2, 4, 8, 14].map((w) => (
              <button
                key={w}
                onClick={() => setPenWidth(w)}
                className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                  penWidth === w ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400' : 'hover:bg-slate-100'
                }`}
              >
                <span className="rounded-full bg-slate-800" style={{ width: Math.min(14, w + 2), height: Math.min(14, w + 2) }} />
              </button>
            ))}
          </div>
          <div className="h-5 w-px bg-slate-200" />
          <button
            onClick={() => setInkToShapeEnabled(!inkToShapeEnabled)}
            title="Auto-snap rough hand-drawn circles, lines, boxes & triangles into crisp geometry"
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
              inkToShapeEnabled ? 'bg-violet-100 text-violet-800 ring-1 ring-violet-300' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Ink-to-Shape: {inkToShapeEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      )}

      {openDrawer === 'sticky' && (
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md">
          <span className="text-xs font-medium text-slate-500 mr-1">Note Color:</span>
          {STICKY_COLORS.map((c) => (
            <button
              key={c.hex}
              onClick={() => {
                setStickyColor(c.hex);
                setTool('sticky');
                setOpenDrawer(null);
              }}
              title={c.label}
              className={`h-7 w-7 rounded-lg border shadow-sm transition ${
                stickyColor === c.hex ? 'scale-110 ring-2 ring-amber-500' : 'border-slate-300 hover:scale-105'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
      )}

      {openDrawer === 'shape' && (
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 px-2.5 py-2 shadow-xl backdrop-blur-md">
          {SHAPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                setActiveShape(opt.id);
                setOpenDrawer(null);
              }}
              title={opt.label}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                activeShape === opt.id ? 'bg-amber-100 text-amber-900' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {opt.icon}
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          ))}
        </div>
      )}

      {openDrawer === 'stamp' && (
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md">
          {REACTION_EMOJIS.map((em) => (
            <button
              key={em}
              onClick={() => {
                setActiveStampEmoji(em);
                setOpenDrawer(null);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-xl text-lg transition hover:scale-125 ${
                activeStampEmoji === em ? 'bg-amber-100 ring-1 ring-amber-400' : 'hover:bg-slate-100'
              }`}
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {openDrawer === 'more' && (
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <ImagePlus className="h-4 w-4 text-sky-600" />
            <span>Image</span>
          </button>
          <button
            onClick={handleAddPoll}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <BarChart2 className="h-4 w-4 text-emerald-600" />
            <span>Team Poll</span>
          </button>
          <button
            onClick={handleVoiceMemo}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
              isRecording ? 'bg-rose-100 text-rose-700 animate-pulse' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Mic className="h-4 w-4 text-rose-500" />
            <span>{isRecording ? 'Stop Mic' : 'Voice Note'}</span>
          </button>
          <button
            onClick={() => {
              toggleRuler();
              setOpenDrawer(null);
            }}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
              showRuler ? 'bg-amber-100 text-amber-900' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Ruler className="h-4 w-4 text-amber-600" />
            <span>Ruler</span>
          </button>
        </div>
      )}

      {/* Main FigJam-Style Bottom Floating Dock */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl shadow-slate-900/10 backdrop-blur-md max-w-[96vw] overflow-x-auto">
        {toolBtn('select', activeTool === 'select', 'Select & Move (V)', <MousePointer2 className="h-4 w-4" />, () => {
          setTool('select');
          setOpenDrawer(null);
        }, 'V')}

        {toolBtn('hand', activeTool === 'hand', 'Pan Canvas (H / Hold Space)', <Hand className="h-4 w-4" />, () => {
          setTool('hand');
          setOpenDrawer(null);
        }, 'H')}

        <div className="h-6 w-px bg-slate-200 mx-0.5" />

        {toolBtn('pen', activeTool === 'pen', 'Pen & Smart Ink-to-Shape (P)', <Pen className="h-4 w-4" style={{ color: activeTool === 'pen' ? '#fff' : penColor }} />, () => {
          setTool('pen');
          setOpenDrawer((d) => (d === 'pen' ? null : 'pen'));
        }, 'P')}

        {toolBtn('highlighter', activeTool === 'highlighter', 'Highlighter Marker (G)', <Highlighter className="h-4 w-4" />, () => {
          setTool('highlighter');
          setOpenDrawer((d) => (d === 'pen' ? null : 'pen'));
        }, 'G')}

        {toolBtn('laser', activeTool === 'laser', 'Fading Laser Pointer (K)', <Sparkles className="h-4 w-4 text-rose-500" />, () => {
          setTool('laser');
          setOpenDrawer(null);
        }, 'K')}

        {toolBtn('eraser', activeTool === 'eraser', 'Eraser (E)', <Eraser className="h-4 w-4" />, () => {
          setTool('eraser');
          setOpenDrawer(null);
        }, 'E')}

        <div className="h-6 w-px bg-slate-200 mx-0.5" />

        {toolBtn('sticky', activeTool === 'sticky', 'Drop Sticky Note (N)', <StickyNote className="h-4 w-4" />, () => {
          setTool('sticky');
          setOpenDrawer((d) => (d === 'sticky' ? null : 'sticky'));
        }, 'N')}

        {toolBtn('shape', activeTool === 'shape', 'Quick Shapes (S)', <Shapes className="h-4 w-4" />, () => {
          setTool('shape');
          setOpenDrawer((d) => (d === 'shape' ? null : 'shape'));
        }, 'S')}

        {toolBtn('connector', activeTool === 'connector', 'Smart Arrow Connector (C)', <ArrowUpRight className="h-4 w-4" />, () => {
          setTool('connector');
          setOpenDrawer(null);
        }, 'C')}

        {toolBtn('text', activeTool === 'text', 'Text / Math Formula Block (T)', <Type className="h-4 w-4" />, () => {
          setTool('text');
          setOpenDrawer(null);
        }, 'T')}

        {toolBtn('frame', activeTool === 'frame', 'Presentation Section Frame (F)', <Frame className="h-4 w-4" />, () => {
          setTool('frame');
          setOpenDrawer(null);
        }, 'F')}

        {toolBtn('stamp', activeTool === 'stamp', 'Emoji Voting Stamp', <Smile className="h-4 w-4" />, () => {
          setTool('stamp');
          setOpenDrawer((d) => (d === 'stamp' ? null : 'stamp'));
        })}

        <div className="h-6 w-px bg-slate-200 mx-0.5" />

        {toolBtn(
          'more',
          openDrawer === 'more' || isRecording,
          'Insert Image, Live Team Poll, Voice Memo, or Classroom Ruler',
          isRecording ? <Mic className="h-4 w-4 text-rose-600 animate-pulse" /> : <Plus className="h-4 w-4" />,
          () => setOpenDrawer((d) => (d === 'more' ? null : 'more'))
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
};
