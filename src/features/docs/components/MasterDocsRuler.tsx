import React, { useState, useRef, useEffect } from 'react';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { PAGE_DIMENSIONS } from '../types';
import { EditorEngine } from '../editorEngine';

// CSS mm -> px conversion factor at 96 DPI (3.7795275591 px per mm)
const PX_PER_MM = 96 / 25.4;

interface HorizontalRulerProps {
  pageW: number;
  left: number;
  right: number;
  onDragGuide?: (guide: { axis: 'x' | 'y'; mm: number; label: string } | null) => void;
}

export const MasterDocsHorizontalRuler: React.FC<HorizontalRulerProps> = ({
  pageW,
  left,
  right,
  onDragGuide,
}) => {
  const { tabs, activeTabId, setMargins, zoomLevel } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);
  const rulerRef = useRef<HTMLDivElement>(null);

  const [firstLineIndentMm, setFirstLineIndentMm] = useState(0);
  const [paraLeftIndentMm, setParaLeftIndentMm] = useState(0);
  const [draggingHandle, setDraggingHandle] = useState<
    null | 'left-margin' | 'right-margin' | 'first-line' | 'left-indent'
  >(null);

  const scale = zoomLevel / 100;
  const bodyW = Math.max(20, pageW - left - right);
  const totalCm = Math.floor(bodyW / 10);
  const cmMarks = Array.from({ length: totalCm }, (_, i) => i + 1);

  useEffect(() => {
    if (!draggingHandle || !currentTab) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!rulerRef.current) return;
      const rect = rulerRef.current.getBoundingClientRect();
      const relPx = (e.clientX - rect.left) / scale;
      const relMm = relPx / PX_PER_MM;

      if (draggingHandle === 'left-margin') {
        const clamped = Math.round(Math.max(8, Math.min(pageW - right - 30, relMm)) * 10) / 10;
        setMargins({ ...currentTab.metadata.margins, left: clamped, name: 'custom' });
        onDragGuide?.({ axis: 'x', mm: clamped, label: `Left Margin: ${clamped} mm` });
      } else if (draggingHandle === 'right-margin') {
        const fromRightMm = pageW - relMm;
        const clamped = Math.round(Math.max(8, Math.min(pageW - left - 30, fromRightMm)) * 10) / 10;
        setMargins({ ...currentTab.metadata.margins, right: clamped, name: 'custom' });
        onDragGuide?.({ axis: 'x', mm: pageW - clamped, label: `Right Margin: ${clamped} mm` });
      } else if (draggingHandle === 'first-line') {
        const indentMm = Math.round(Math.max(-15, Math.min(60, relMm - left)) * 10) / 10;
        setFirstLineIndentMm(indentMm);
        EditorEngine.setParagraphIndentMm(undefined, indentMm);
        onDragGuide?.({ axis: 'x', mm: left + indentMm, label: `First Line Indent: ${indentMm} mm` });
      } else if (draggingHandle === 'left-indent') {
        const indentMm = Math.round(Math.max(0, Math.min(60, relMm - left)) * 10) / 10;
        setParaLeftIndentMm(indentMm);
        EditorEngine.setParagraphIndentMm(indentMm, undefined);
        onDragGuide?.({ axis: 'x', mm: left + indentMm, label: `Left Indent: ${indentMm} mm` });
      }
    };

    const handleMouseUp = () => {
      setDraggingHandle(null);
      onDragGuide?.(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingHandle, currentTab, left, right, pageW, scale, setMargins, onDragGuide]);

  return (
    <div
      ref={rulerRef}
      style={{ width: `${pageW}mm` }}
      className="h-5 flex items-stretch border border-border/90 rounded-2xs shadow-2xs text-[9px] font-mono text-muted-foreground bg-card select-none overflow-visible shrink-0 relative"
    >
      {/* Shaded Left Margin */}
      <div
        style={{ width: `${left}mm` }}
        className="wps-ruler-margin relative bg-slate-300/80 dark:bg-slate-700/85 border-r border-slate-400/70 dark:border-slate-500/60 flex items-center justify-end shrink-0"
        title={`Drag Left Margin (${left}mm)`}
      >
        <span className="text-[7px] text-slate-600 dark:text-slate-300 pr-1.5 opacity-70 pointer-events-none">
          {Math.round(left)}
        </span>
        {/* Interactive Left Margin Drag Edge */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDraggingHandle('left-margin');
          }}
          className="absolute right-0 top-0 bottom-0 w-2 translate-x-1/2 cursor-ew-resize hover:bg-blue-500/30 z-20"
          title={`Drag to resize Left Margin (${left}mm)`}
        />
      </div>

      {/* Printable Body with Centimeter Numbers & Half-cm / Quarter-cm Ticks */}
      <div
        style={{ width: `${bodyW}mm` }}
        className="wps-ruler-scale relative flex items-end bg-white dark:bg-zinc-900 shrink-0 overflow-visible"
      >
        {/* Draggable First Line Indent (Top Downward Triangle) */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDraggingHandle('first-line');
          }}
          style={{ left: `${firstLineIndentMm}mm` }}
          className="absolute -top-0.5 -translate-x-1/2 cursor-ew-resize z-30 group p-0.5"
          title={`First Line Indent (${firstLineIndentMm}mm) — Drag to indent paragraph`}
        >
          <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-blue-600 dark:border-t-blue-400 group-hover:scale-125 transition-transform" />
        </div>

        {/* Draggable Left Paragraph Indent (Bottom Upward Triangle + Base) */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDraggingHandle('left-indent');
          }}
          style={{ left: `${paraLeftIndentMm}mm` }}
          className="absolute -bottom-0.5 -translate-x-1/2 cursor-ew-resize z-30 group flex flex-col items-center p-0.5"
          title={`Left Indent (${paraLeftIndentMm}mm) — Drag to adjust block indent`}
        >
          <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[5px] border-b-blue-600 dark:border-b-blue-400 group-hover:scale-125 transition-transform" />
          <div className="w-2.5 h-1 bg-blue-600 dark:bg-blue-400 rounded-2xs" />
        </div>

        {/* Scale Marks (cm intervals) */}
        {cmMarks.map((num) => (
          <div
            key={num}
            style={{ width: '10mm' }}
            className="flex flex-col justify-end items-end relative h-full shrink-0"
          >
            <span className="leading-none mb-0.5 text-[8px] font-bold text-slate-600 dark:text-slate-300 translate-x-1/2 pr-px">
              {num}
            </span>
            {/* 1cm Tick */}
            <div className="w-px h-2 bg-slate-500 dark:bg-slate-400" />
            {/* 0.25cm, 0.5cm, 0.75cm ticks */}
            <div className="absolute left-[2.5mm] bottom-0 w-px h-1 bg-slate-300 dark:bg-zinc-700" />
            <div className="absolute left-[5mm] bottom-0 w-px h-1.5 bg-slate-400 dark:bg-zinc-600" />
            <div className="absolute left-[7.5mm] bottom-0 w-px h-1 bg-slate-300 dark:bg-zinc-700" />
          </div>
        ))}
      </div>

      {/* Shaded Right Margin */}
      <div
        style={{ width: `${right}mm` }}
        className="wps-ruler-margin relative bg-slate-300/80 dark:bg-slate-700/85 border-l border-slate-400/70 dark:border-slate-500/60 flex items-center justify-start shrink-0"
        title={`Drag Right Margin (${right}mm)`}
      >
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDraggingHandle('right-margin');
          }}
          className="absolute left-0 top-0 bottom-0 w-2 -translate-x-1/2 cursor-ew-resize hover:bg-blue-500/30 z-20 flex items-end justify-center"
          title={`Drag to resize Right Margin (${right}mm)`}
        >
          <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[5px] border-b-blue-600 dark:border-b-blue-400" />
        </div>
        <span className="text-[7px] text-slate-600 dark:text-slate-300 pl-1.5 opacity-70 pointer-events-none">
          {Math.round(right)}
        </span>
      </div>
    </div>
  );
};

interface VerticalRulerProps {
  pageH: number;
  top: number;
  bottom: number;
  onDragGuide?: (guide: { axis: 'x' | 'y'; mm: number; label: string } | null) => void;
}

export const MasterDocsVerticalRuler: React.FC<VerticalRulerProps> = ({
  pageH,
  top,
  bottom,
  onDragGuide,
}) => {
  const { tabs, activeTabId, setMargins, zoomLevel } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);
  const vRulerRef = useRef<HTMLDivElement>(null);
  const [draggingEdge, setDraggingEdge] = useState<null | 'top-margin' | 'bottom-margin'>(null);

  const scale = zoomLevel / 100;
  const bodyH = Math.max(20, pageH - top - bottom);
  const totalCm = Math.floor(bodyH / 10);
  const cmMarks = Array.from({ length: totalCm }, (_, i) => i + 1);

  useEffect(() => {
    if (!draggingEdge || !currentTab) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!vRulerRef.current) return;
      const rect = vRulerRef.current.getBoundingClientRect();
      const relPx = (e.clientY - rect.top) / scale;
      const relMm = relPx / PX_PER_MM;

      if (draggingEdge === 'top-margin') {
        const clamped = Math.round(Math.max(8, Math.min(pageH - bottom - 40, relMm)) * 10) / 10;
        setMargins({ ...currentTab.metadata.margins, top: clamped, name: 'custom' });
        onDragGuide?.({ axis: 'y', mm: clamped, label: `Top Margin: ${clamped} mm` });
      } else if (draggingEdge === 'bottom-margin') {
        const fromBottomMm = pageH - relMm;
        const clamped = Math.round(Math.max(8, Math.min(pageH - top - 40, fromBottomMm)) * 10) / 10;
        setMargins({ ...currentTab.metadata.margins, bottom: clamped, name: 'custom' });
        onDragGuide?.({ axis: 'y', mm: pageH - clamped, label: `Bottom Margin: ${clamped} mm` });
      }
    };

    const handleMouseUp = () => {
      setDraggingEdge(null);
      onDragGuide?.(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingEdge, currentTab, top, bottom, pageH, scale, setMargins, onDragGuide]);

  return (
    <div
      ref={vRulerRef}
      style={{ height: `${pageH}mm` }}
      className="w-5 flex flex-col items-stretch border border-border/90 rounded-2xs shadow-2xs text-[8px] font-mono text-muted-foreground bg-card select-none overflow-visible shrink-0 relative"
    >
      {/* Shaded Top Margin */}
      <div
        style={{ height: `${top}mm` }}
        className="wps-ruler-margin relative bg-slate-300/80 dark:bg-slate-700/85 border-b border-slate-400/70 dark:border-slate-500/60 flex items-center justify-center shrink-0"
        title={`Drag Top Margin (${top}mm)`}
      >
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDraggingEdge('top-margin');
          }}
          className="absolute bottom-0 left-0 right-0 h-2 translate-y-1/2 cursor-ns-resize hover:bg-blue-500/30 z-20 flex items-center justify-end"
          title={`Drag to resize Top Margin (${top}mm)`}
        >
          <div className="w-0 h-0 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent border-r-[5px] border-r-blue-600 dark:border-r-blue-400" />
        </div>
      </div>

      {/* Printable Body with Vertical Centimeter Numbers */}
      <div
        style={{ height: `${bodyH}mm` }}
        className="wps-ruler-scale relative flex flex-col justify-start items-end bg-white dark:bg-zinc-900 shrink-0 overflow-hidden"
      >
        {cmMarks.map((num) => (
          <div
            key={num}
            style={{ height: '10mm' }}
            className="flex flex-col justify-end items-end w-full relative shrink-0"
          >
            <span className="leading-none text-[8px] font-bold text-slate-600 dark:text-slate-300 pr-0.5 pb-0.5">
              {num}
            </span>
            <div className="h-px w-2 bg-slate-500 dark:bg-slate-400" />
            <div className="absolute top-[5mm] right-0 h-px w-1.5 bg-slate-300 dark:bg-zinc-600" />
          </div>
        ))}
      </div>

      {/* Shaded Bottom Margin */}
      <div
        style={{ height: `${bottom}mm` }}
        className="wps-ruler-margin relative bg-slate-300/80 dark:bg-slate-700/85 border-t border-slate-400/70 dark:border-slate-500/60 flex items-center justify-center shrink-0"
        title={`Drag Bottom Margin (${bottom}mm)`}
      >
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDraggingEdge('bottom-margin');
          }}
          className="absolute top-0 left-0 right-0 h-2 -translate-y-1/2 cursor-ns-resize hover:bg-blue-500/30 z-20 flex items-center justify-end"
          title={`Drag to resize Bottom Margin (${bottom}mm)`}
        >
          <div className="w-0 h-0 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent border-r-[5px] border-r-blue-600 dark:border-r-blue-400" />
        </div>
      </div>
    </div>
  );
};

export const MasterDocsRuler: React.FC = () => {
  const { showRuler, tabs, activeTabId, zoomLevel } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);

  if (!showRuler || !currentTab) return null;

  const dim = PAGE_DIMENSIONS[currentTab.metadata.pageSize] || PAGE_DIMENSIONS.A4;
  const isLandscape = currentTab.metadata.orientation === 'landscape';
  const pageW = isLandscape ? dim.heightMm : dim.widthMm;
  const left = currentTab.metadata.margins.left;
  const right = currentTab.metadata.margins.right;

  return (
    <div className="w-full flex justify-center bg-secondary/30 border-b border-border/40 py-1 overflow-hidden select-none">
      <div
        style={{
          transform: `scale(${zoomLevel / 100})`,
          transformOrigin: 'top center',
        }}
      >
        <MasterDocsHorizontalRuler pageW={pageW} left={left} right={right} />
      </div>
    </div>
  );
};
