import React, { useRef, useState } from 'react';
import {
  Circle,
  Edit3,
  Eraser,
  Highlighter,
  ImagePlus,
  MousePointer2,
  Pen,
  PenTool,
  ShieldAlert,
  Square,
  Stamp,
  Type,
} from 'lucide-react';
import { useMasterPdfStore } from '../stores/useMasterPdfStore';
import { PdfEditTool } from '../types';

const PDF_COLORS = ['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#d97706', '#facc15', '#9333ea'];
const STAMP_PRESETS = [
  { label: 'APPROVED', color: '#16a34a' },
  { label: 'CONFIDENTIAL', color: '#dc2626' },
  { label: 'DRAFT', color: '#d97706' },
  { label: 'PAID', color: '#2563eb' },
  { label: 'REVIEWED', color: '#7c3aed' },
];

export const MasterPdfToolbar: React.FC = () => {
  const {
    activeTool,
    activeColor,
    fontSize,
    strokeWidth,
    activeStampLabel,
    savedSignatureDataUrl,
    currentPageIndex,
    pages,
    setTool,
    setColor,
    setFontSize,
    setStrokeWidth,
    setActiveStampLabel,
    setShowSignatureModal,
    addAnnotation,
  } = useMasterPdfStore();

  const [showStampDrawer, setShowStampDrawer] = useState(false);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageInsert = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const page = pages[currentPageIndex] || { widthPt: 595, heightPt: 842 };
        const w = Math.min(220, Math.max(80, img.width * 0.4));
        const h = Math.round(w * (img.height / Math.max(1, img.width)));
        addAnnotation({
          id: `pdf-img-${Date.now()}`,
          kind: 'image',
          pageIndex: currentPageIndex,
          x: Math.max(40, (page.widthPt - w) / 2),
          y: Math.max(60, (page.heightPt - h) / 2),
          width: w,
          height: h,
          dataUrl,
          title: file.name,
        });
        setTool('select');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const btn = (tool: PdfEditTool, label: string, icon: React.ReactNode, onClickOverride?: () => void) => {
    const active = activeTool === tool;
    return (
      <button
        key={tool}
        onClick={() => {
          setShowStampDrawer(false);
          if (onClickOverride) onClickOverride();
          else setTool(tool);
        }}
        title={label}
        className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
          active
            ? 'bg-red-600 text-white shadow-md shadow-red-600/25 -translate-y-0.5'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        {icon}
        <span className="hidden lg:inline">{label}</span>
      </button>
    );
  };

  const showStyleBar = ['text', 'edit-text', 'highlight', 'ink', 'rect', 'circle'].includes(activeTool);

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-40 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[96vw]">
      {/* Quick Stamp Presets Pill */}
      {showStampDrawer && (
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md">
          {STAMP_PRESETS.map((st) => (
            <button
              key={st.label}
              onClick={() => {
                setActiveStampLabel(st.label);
                setColor(st.color);
                setShowStampDrawer(false);
              }}
              style={{ borderColor: st.color, color: st.color }}
              className={`rounded-lg border-2 px-2.5 py-1 text-[11px] font-extrabold tracking-wide transition ${
                activeStampLabel === st.label ? 'bg-slate-900/5 scale-105' : 'hover:bg-slate-50'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      )}

      {/* Contextual Color & Size Pill */}
      {showStyleBar && !showStampDrawer && (
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3 py-1.5 shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-1">
            {PDF_COLORS.map((hex) => (
              <button
                key={hex}
                onClick={() => setColor(hex)}
                className={`h-5 w-5 rounded-full border transition ${
                  activeColor === hex ? 'scale-110 ring-2 ring-red-500 ring-offset-1' : 'border-slate-300'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          {(activeTool === 'text' || activeTool === 'edit-text') && (
            <>
              <div className="h-4 w-px bg-slate-200" />
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <span>Size</span>
                <select
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="rounded-lg bg-slate-100 px-1.5 py-0.5 outline-none"
                >
                  {[9, 11, 13, 16, 20, 26, 34].map((s) => (
                    <option key={s} value={s}>{s}pt</option>
                  ))}
                </select>
              </div>
            </>
          )}
          {(activeTool === 'ink' || activeTool === 'rect' || activeTool === 'circle') && (
            <>
              <div className="h-4 w-px bg-slate-200" />
              <div className="flex items-center gap-1">
                {[2, 4, 7].map((w) => (
                  <button
                    key={w}
                    onClick={() => setStrokeWidth(w)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                      strokeWidth === w ? 'bg-red-100 text-red-700' : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {w}px
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Main Bottom Acrobat/Sejda Floating Dock */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl shadow-slate-900/15 backdrop-blur-md overflow-x-auto max-w-full">
        {btn('select', 'Select', <MousePointer2 className="h-4 w-4" />)}
        {btn('edit-text', 'Edit Text', <Edit3 className="h-4 w-4 text-blue-600" />)}
        {btn('text', 'Add Text', <Type className="h-4 w-4" />)}
        {btn('highlight', 'Highlight', <Highlighter className="h-4 w-4 text-amber-500" />)}
        {btn('ink', 'Draw', <Pen className="h-4 w-4" />)}

        <div className="h-5 w-px bg-slate-200 mx-0.5" />

        {btn('whiteout', 'Whiteout', <Eraser className="h-4 w-4 text-slate-600" />)}
        {btn('redact', 'Redact', <ShieldAlert className="h-4 w-4 text-slate-900" />)}
        {btn('rect', 'Box', <Square className="h-4 w-4" />)}
        {btn('circle', 'Circle', <Circle className="h-4 w-4" />)}

        <div className="h-5 w-px bg-slate-200 mx-0.5" />

        {btn(
          'sign',
          savedSignatureDataUrl ? 'Place Sign' : 'Sign',
          <PenTool className="h-4 w-4 text-indigo-600" />,
          () => {
            if (savedSignatureDataUrl && activeTool !== 'sign') setTool('sign');
            else setShowSignatureModal(true);
          }
        )}

        {btn('stamp', 'Stamp', <Stamp className="h-4 w-4 text-emerald-600" />, () => {
          setTool('stamp');
          setShowStampDrawer((v) => !v);
        })}

        <button
          onClick={() => imgInputRef.current?.click()}
          title="Insert PNG/JPEG Image onto PDF"
          className="flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
        >
          <ImagePlus className="h-4 w-4 text-sky-600" />
          <span className="hidden lg:inline">Image</span>
        </button>
      </div>

      <input ref={imgInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImageInsert} />
    </div>
  );
};
