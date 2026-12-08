import React, { useEffect, useRef, useState } from 'react';
import {
  CopyPlus,
  FilePlus2,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { renderPdfPageToCanvas } from '../pdfRender';
import { useMasterPdfStore } from '../stores/useMasterPdfStore';
import {
  PdfAnnotation,
  PdfBoxAnnotation,
  PdfExtractedTextSpan,
  PdfHighlightAnnotation,
  PdfImageAnnotation,
  PdfInkAnnotation,
  PdfInkPoint,
  PdfPageInfo,
  PdfReplaceTextAnnotation,
  PdfStampAnnotation,
  PdfTextAnnotation,
} from '../types';

interface PageCanvasProps {
  page: PdfPageInfo;
  pdfBytes: Uint8Array;
  renderRevision: number;
  zoom: number;
  annotations: PdfAnnotation[];
}

const PdfSinglePageView: React.FC<PageCanvasProps> = ({
  page,
  pdfBytes,
  renderRevision,
  zoom,
  annotations,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const {
    activeTool,
    activeColor,
    fontSize,
    strokeWidth,
    activeStampLabel,
    selectedAnnId,
    savedSignatureDataUrl,
    watermark,
    pageNumbers,
    pages,
    setTool,
    setSelectedAnnId,
    setCurrentPageIndex,
    setShowSignatureModal,
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
  } = useMasterPdfStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [draftInk, setDraftInk] = useState<PdfInkPoint[] | null>(null);

  const dragRef = useRef<{
    mode: 'idle' | 'draw-box' | 'draw-ink' | 'move-ann' | 'resize-ann';
    startX: number;
    startY: number;
    targetId?: string;
    initX?: number;
    initY?: number;
    initW?: number;
    initH?: number;
  }>({ mode: 'idle', startX: 0, startY: 0 });

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await renderPdfPageToCanvas(pdfBytes, page.pageIndex, c, zoom);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, renderRevision, page.pageIndex, zoom]);

  const toPt = (e: React.PointerEvent, container: HTMLElement) => {
    const rect = container.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setCurrentPageIndex(page.pageIndex);
    const pt = toPt(e, e.currentTarget);

    if (activeTool === 'select' || activeTool === 'edit-text') {
      setSelectedAnnId(null);
      setEditingId(null);
      return;
    }

    if (activeTool === 'text') {
      const id = `ann-txt-${Date.now()}`;
      addAnnotation({
        id,
        kind: 'text',
        pageIndex: page.pageIndex,
        x: pt.x,
        y: pt.y - fontSize * 0.5,
        width: 200,
        height: 36,
        text: 'Type text...',
        color: activeColor,
        fontSize,
      });
      setEditingId(id);
      setTool('select');
      return;
    }

    if (activeTool === 'stamp') {
      addAnnotation({
        id: `ann-stamp-${Date.now()}`,
        kind: 'stamp',
        pageIndex: page.pageIndex,
        x: pt.x - 58,
        y: pt.y - 18,
        width: 124,
        height: 38,
        label: activeStampLabel,
        color: activeColor === '#0f172a' ? '#dc2626' : activeColor,
      });
      setTool('select');
      return;
    }

    if (activeTool === 'sign') {
      if (!savedSignatureDataUrl) {
        setShowSignatureModal(true);
        return;
      }
      addAnnotation({
        id: `ann-sign-${Date.now()}`,
        kind: 'signature',
        pageIndex: page.pageIndex,
        x: pt.x - 75,
        y: pt.y - 32,
        width: 150,
        height: 64,
        dataUrl: savedSignatureDataUrl,
        title: 'Signature',
      });
      setTool('select');
      return;
    }

    if (activeTool === 'ink') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { mode: 'draw-ink', startX: pt.x, startY: pt.y };
      setDraftInk([pt]);
      return;
    }

    if (['highlight', 'whiteout', 'redact', 'rect', 'circle'].includes(activeTool)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { mode: 'draw-box', startX: pt.x, startY: pt.y };
      setDraftBox({ x: pt.x, y: pt.y, w: 1, h: 1 });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const dr = dragRef.current;
    if (dr.mode === 'idle') return;
    const pt = toPt(e, e.currentTarget);

    if (dr.mode === 'draw-box') {
      const x = Math.min(dr.startX, pt.x);
      const y = Math.min(dr.startY, pt.y);
      const w = Math.max(8, Math.abs(pt.x - dr.startX));
      const h = Math.max(8, Math.abs(pt.y - dr.startY));
      setDraftBox({ x, y, w, h });
      return;
    }

    if (dr.mode === 'draw-ink') {
      setDraftInk((prev) => (prev ? [...prev, pt] : [pt]));
      return;
    }

    if (dr.mode === 'move-ann' && dr.targetId) {
      const dx = pt.x - dr.startX;
      const dy = pt.y - dr.startY;
      updateAnnotation(dr.targetId, { x: (dr.initX || 0) + dx, y: (dr.initY || 0) + dy }, false);
      return;
    }

    if (dr.mode === 'resize-ann' && dr.targetId) {
      const dx = pt.x - dr.startX;
      const dy = pt.y - dr.startY;
      updateAnnotation(
        dr.targetId,
        { width: Math.max(24, (dr.initW || 80) + dx), height: Math.max(16, (dr.initH || 30) + dy) },
        false
      );
    }
  };

  const handlePointerUp = () => {
    const dr = dragRef.current;
    if (dr.mode === 'draw-box' && draftBox) {
      if (draftBox.w > 10 && draftBox.h > 8) {
        if (activeTool === 'highlight') {
          addAnnotation({
            id: `ann-hl-${Date.now()}`,
            kind: 'highlight',
            pageIndex: page.pageIndex,
            x: draftBox.x,
            y: draftBox.y,
            width: draftBox.w,
            height: draftBox.h,
            color: activeColor === '#0f172a' ? '#facc15' : activeColor,
            opacity: 0.38,
          });
        } else if (activeTool === 'whiteout' || activeTool === 'redact' || activeTool === 'rect' || activeTool === 'circle') {
          const kind = activeTool as PdfBoxAnnotation['kind'];
          addAnnotation({
            id: `ann-box-${Date.now()}`,
            kind,
            pageIndex: page.pageIndex,
            x: draftBox.x,
            y: draftBox.y,
            width: draftBox.w,
            height: draftBox.h,
            fill: kind === 'whiteout' ? '#ffffff' : kind === 'redact' ? '#000000' : 'transparent',
            stroke: kind === 'whiteout' || kind === 'redact' ? 'transparent' : activeColor,
            strokeWidth: kind === 'whiteout' || kind === 'redact' ? 0 : strokeWidth,
          });
        }
      }
      setDraftBox(null);
    }

    if (dr.mode === 'draw-ink' && draftInk && draftInk.length >= 2) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      draftInk.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      });
      addAnnotation({
        id: `ann-ink-${Date.now()}`,
        kind: 'ink',
        pageIndex: page.pageIndex,
        x: minX,
        y: minY,
        width: Math.max(8, maxX - minX),
        height: Math.max(8, maxY - minY),
        points: draftInk,
        stroke: activeColor,
        strokeWidth,
      });
      setDraftInk(null);
    }

    dragRef.current = { mode: 'idle', startX: 0, startY: 0 };
  };

  const handleOriginalTextClick = (e: React.MouseEvent, span: PdfExtractedTextSpan) => {
    e.stopPropagation();
    const id = `ann-rep-${Date.now()}`;
    addAnnotation({
      id,
      kind: 'replace-text',
      pageIndex: page.pageIndex,
      x: span.x,
      y: span.y,
      width: Math.max(40, span.width + 6),
      height: Math.max(14, span.height + 2),
      originalText: span.text,
      text: span.text,
      color: activeColor,
      fontSize: Math.round(span.fontSize),
      bgColor: '#ffffff',
    });
    setEditingId(id);
  };

  const startAnnDrag = (e: React.PointerEvent, ann: PdfAnnotation, mode: 'move-ann' | 'resize-ann') => {
    e.stopPropagation();
    const overlay = e.currentTarget.closest('[data-pdf-overlay="true"]') as HTMLElement | null;
    if (!overlay) return;
    const pt = toPt(e, overlay);
    setSelectedAnnId(ann.id);
    overlay.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: pt.x,
      startY: pt.y,
      targetId: ann.id,
      initX: ann.x,
      initY: ann.y,
      initW: ann.width,
      initH: ann.height,
    };
  };

  const wPx = Math.round(page.widthPt * zoom);
  const hPx = Math.round(page.heightPt * zoom);

  return (
    <div
      style={{ width: wPx, height: hPx }}
      className="relative mx-auto bg-white shadow-xl ring-1 ring-slate-300/80 select-none"
    >
      <canvas ref={canvasRef} className="block pointer-events-none" />

      {/* Interactive PDF Overlay Coordinate Space */}
      <div
        data-pdf-overlay="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`absolute inset-0 ${
          activeTool === 'select' ? 'cursor-default' : activeTool === 'edit-text' ? 'cursor-text' : 'cursor-crosshair'
        }`}
      >
        {/* Original Clickable PDF Text Zones (Active cleanly in Edit Text mode!) */}
        {activeTool === 'edit-text' &&
          (page.textSpans || []).map((sp) => (
            <div
              key={sp.id}
              onClick={(e) => handleOriginalTextClick(e, sp)}
              title={`Click to edit: "${sp.text}"`}
              style={{
                left: sp.x * zoom,
                top: sp.y * zoom,
                width: sp.width * zoom,
                height: sp.height * zoom,
              }}
              className="absolute rounded border border-dashed border-blue-400/60 bg-blue-500/5 hover:border-blue-600 hover:bg-blue-500/15 transition"
            />
          ))}

        {/* SVG Ink Layer */}
        <svg className="absolute inset-0 h-full w-full pointer-events-none">
          {annotations
            .filter((a): a is PdfInkAnnotation => a.kind === 'ink')
            .map((ink) => {
              const d = ink.points
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x * zoom).toFixed(1)} ${(p.y * zoom).toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={ink.id}
                  d={d}
                  fill="none"
                  stroke={ink.stroke}
                  strokeWidth={ink.strokeWidth * zoom}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          {draftInk && draftInk.length >= 2 && (
            <path
              d={draftInk.map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x * zoom).toFixed(1)} ${(p.y * zoom).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={activeColor}
              strokeWidth={strokeWidth * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* Box Drag Draft Preview */}
        {draftBox && (
          <div
            style={{
              left: draftBox.x * zoom,
              top: draftBox.y * zoom,
              width: draftBox.w * zoom,
              height: draftBox.h * zoom,
            }}
            className="absolute border-2 border-dashed border-red-500 bg-red-500/10 pointer-events-none"
          />
        )}

        {/* Watermark Live Preview */}
        {watermark.enabled && watermark.text.trim() && (
          <div
            style={{
              color: watermark.color,
              opacity: watermark.opacity,
              transform: `rotate(-${watermark.angleDeg}deg)`,
              fontSize: Math.round(44 * zoom),
            }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center font-black tracking-widest"
          >
            {watermark.text}
          </div>
        )}

        {/* Page Number Live Preview */}
        {pageNumbers.enabled && (
          <div
            style={{ fontSize: Math.round(10 * zoom) }}
            className={`pointer-events-none absolute bottom-3 text-slate-500 font-medium ${
              pageNumbers.position === 'bottom-right' ? 'right-6' : 'left-1/2 -translate-x-1/2'
            }`}
          >
            {pageNumbers.prefix}
            {page.pageIndex + 1} of {pages.length}
          </div>
        )}

        {/* Rendered Interactive Annotations */}
        {annotations.map((ann) => {
          if (ann.kind === 'ink') return null;
          const isSel = selectedAnnId === ann.id;
          const isEditing = editingId === ann.id;

          if (ann.kind === 'highlight') {
            const hl = ann as PdfHighlightAnnotation;
            return (
              <div
                key={hl.id}
                onPointerDown={(e) => startAnnDrag(e, hl, 'move-ann')}
                style={{
                  left: hl.x * zoom,
                  top: hl.y * zoom,
                  width: hl.width * zoom,
                  height: hl.height * zoom,
                  backgroundColor: hl.color,
                  opacity: hl.opacity ?? 0.36,
                }}
                className={`absolute cursor-move ${isSel ? 'ring-2 ring-red-600' : ''}`}
              >
                {isSel && (
                  <>
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteAnnotation(hl.id)}
                      className="absolute -top-6 right-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                    >
                      Del
                    </button>
                    <div
                      onPointerDown={(e) => startAnnDrag(e, hl, 'resize-ann')}
                      className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-full bg-red-600"
                    />
                  </>
                )}
              </div>
            );
          }

          if (ann.kind === 'whiteout' || ann.kind === 'redact' || ann.kind === 'rect' || ann.kind === 'circle') {
            const bx = ann as PdfBoxAnnotation;
            return (
              <div
                key={bx.id}
                onPointerDown={(e) => startAnnDrag(e, bx, 'move-ann')}
                style={{
                  left: bx.x * zoom,
                  top: bx.y * zoom,
                  width: bx.width * zoom,
                  height: bx.height * zoom,
                  backgroundColor: bx.fill,
                  border: bx.strokeWidth > 0 ? `${bx.strokeWidth * zoom}px solid ${bx.stroke}` : 'none',
                  borderRadius: bx.kind === 'circle' ? '9999px' : '2px',
                }}
                className={`absolute cursor-move ${isSel ? 'ring-2 ring-blue-500' : ''}`}
              >
                {isSel && (
                  <>
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteAnnotation(bx.id)}
                      className="absolute -top-6 right-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                    >
                      Del
                    </button>
                    <div
                      onPointerDown={(e) => startAnnDrag(e, bx, 'resize-ann')}
                      className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-full bg-blue-600"
                    />
                  </>
                )}
              </div>
            );
          }

          if (ann.kind === 'replace-text' || ann.kind === 'text') {
            const tx = ann as PdfTextAnnotation | PdfReplaceTextAnnotation;
            const isRep = tx.kind === 'replace-text';
            return (
              <div
                key={tx.id}
                onPointerDown={(e) => !isEditing && startAnnDrag(e, tx, 'move-ann')}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingId(tx.id);
                }}
                style={{
                  left: tx.x * zoom,
                  top: tx.y * zoom,
                  minWidth: isRep ? tx.width * zoom : undefined,
                  minHeight: isRep ? tx.height * zoom : undefined,
                  backgroundColor: isRep ? (tx as PdfReplaceTextAnnotation).bgColor || '#ffffff' : 'transparent',
                }}
                className={`absolute cursor-move px-0.5 ${isSel ? 'ring-1 ring-blue-500' : ''}`}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    value={tx.text}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => updateAnnotation(tx.id, { text: e.target.value }, false)}
                    onBlur={() => setEditingId(null)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingId(null)}
                    style={{ fontSize: tx.fontSize * zoom, color: tx.color }}
                    className="rounded border border-blue-500 bg-white px-1 outline-none leading-tight min-w-[120px]"
                  />
                ) : (
                  <div
                    style={{ fontSize: tx.fontSize * zoom, color: tx.color }}
                    className="whitespace-pre font-sans leading-tight"
                  >
                    {tx.text}
                  </div>
                )}
                {isSel && !isEditing && (
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => deleteAnnotation(tx.id)}
                    className="absolute -top-6 right-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                  >
                    Del
                  </button>
                )}
              </div>
            );
          }

          if (ann.kind === 'stamp') {
            const st = ann as PdfStampAnnotation;
            return (
              <div
                key={st.id}
                onPointerDown={(e) => startAnnDrag(e, st, 'move-ann')}
                style={{
                  left: st.x * zoom,
                  top: st.y * zoom,
                  width: st.width * zoom,
                  height: st.height * zoom,
                  borderColor: st.color,
                  color: st.color,
                  fontSize: Math.round(13 * zoom),
                }}
                className={`absolute flex cursor-move items-center justify-center rounded border-2 bg-white/85 font-black tracking-wider ${
                  isSel ? 'ring-2 ring-blue-500' : ''
                }`}
              >
                {st.label}
                {isSel && (
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => deleteAnnotation(st.id)}
                    className="absolute -top-6 right-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                  >
                    Del
                  </button>
                )}
              </div>
            );
          }

          if (ann.kind === 'image' || ann.kind === 'signature') {
            const im = ann as PdfImageAnnotation;
            return (
              <div
                key={im.id}
                onPointerDown={(e) => startAnnDrag(e, im, 'move-ann')}
                style={{
                  left: im.x * zoom,
                  top: im.y * zoom,
                  width: im.width * zoom,
                  height: im.height * zoom,
                }}
                className={`absolute cursor-move ${isSel ? 'ring-2 ring-blue-500' : ''}`}
              >
                <img src={im.dataUrl} alt={im.title || 'PDF Asset'} draggable={false} className="h-full w-full object-contain pointer-events-none" />
                {isSel && (
                  <>
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteAnnotation(im.id)}
                      className="absolute -top-6 right-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                    >
                      Del
                    </button>
                    <div
                      onPointerDown={(e) => startAnnDrag(e, im, 'resize-ann')}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-blue-600 shadow"
                    />
                  </>
                )}
              </div>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
};

export const MasterPdfStage: React.FC = () => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const {
    pdfBytes,
    renderRevision,
    pages,
    currentPageIndex,
    zoom,
    annotations,
    showThumbnails,
    isLoading,
    setCurrentPageIndex,
    setZoom,
    rotatePage,
    deletePage,
    duplicatePage,
    addBlankPage,
    loadPdfBytes,
  } = useMasterPdfStore();

  const handleDropPdf = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (!f || !f.name.toLowerCase().endsWith('.pdf')) return;
    const buf = new Uint8Array(await f.arrayBuffer());
    await loadPdfBytes(buf, f.name, null);
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropPdf}
      className="relative flex flex-1 min-h-0 bg-slate-200/80 overflow-hidden"
    >
      {/* Collapsible Left Page Thumbnails Sidebar */}
      {showThumbnails && (
        <aside className="hidden sm:flex w-52 shrink-0 flex-col border-r border-slate-300/80 bg-slate-100 p-3 gap-3 overflow-y-auto">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pages ({pages.length})
            </span>
            <button
              onClick={() => addBlankPage(pages.length - 1)}
              title="Append Blank Page"
              className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-slate-700 border border-slate-200 hover:bg-slate-50"
            >
              <FilePlus2 className="h-3 w-3 text-red-600" /> +Page
            </button>
          </div>

          <div className="space-y-3">
            {pages.map((p) => {
              const isCur = p.pageIndex === currentPageIndex;
              return (
                <div
                  key={p.pageIndex}
                  onClick={() => {
                    setCurrentPageIndex(p.pageIndex);
                    document.getElementById(`pdf-page-slot-${p.pageIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className={`group relative rounded-xl p-2 cursor-pointer transition ${
                    isCur ? 'bg-red-50 ring-2 ring-red-500' : 'bg-white hover:bg-slate-50 ring-1 ring-slate-200'
                  }`}
                >
                  {p.thumbnailDataUrl ? (
                    <img src={p.thumbnailDataUrl} alt={`Page ${p.pageIndex + 1}`} className="w-full rounded border border-slate-200 bg-white" />
                  ) : (
                    <div className="h-28 w-full rounded bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                      Page {p.pageIndex + 1}
                    </div>
                  )}

                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>Page {p.pageIndex + 1}</span>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                      <button
                        onClick={(e) => { e.stopPropagation(); rotatePage(p.pageIndex, 90); }}
                        title="Rotate 90 deg"
                        className="rounded p-1 hover:bg-slate-200"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); duplicatePage(p.pageIndex); }}
                        title="Duplicate Page"
                        className="rounded p-1 hover:bg-slate-200"
                      >
                        <CopyPlus className="h-3 w-3" />
                      </button>
                      {pages.length > 1 && (
                        <button
                          onClick={(e) => { e.stopPropagation(); deletePage(p.pageIndex); }}
                          title="Delete Page"
                          className="rounded p-1 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Main Scrollable Document Pages Stage */}
      <div ref={scrollRef} className="flex-1 overflow-auto p-4 sm:p-8 pb-28 space-y-6">
        {isLoading && (
          <div className="mx-auto max-w-md rounded-2xl bg-white p-6 text-center text-sm font-semibold text-slate-600 shadow">
            Rendering crisp PDF pages...
          </div>
        )}

        {pdfBytes &&
          pages.map((p) => (
            <div key={`${renderRevision}-${p.pageIndex}`} id={`pdf-page-slot-${p.pageIndex}`} className="flex flex-col items-center">
              <PdfSinglePageView
                page={p}
                pdfBytes={pdfBytes}
                renderRevision={renderRevision}
                zoom={zoom}
                annotations={annotations.filter((a) => a.pageIndex === p.pageIndex)}
              />
            </div>
          ))}
      </div>

      {/* Bottom-Right Floating Zoom Controls */}
      <div className="fixed bottom-4 right-4 z-40 hidden sm:flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur-md">
        <button onClick={() => setZoom(zoom - 0.15)} title="Zoom Out" className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button onClick={() => setZoom(1.1)} title="Reset Zoom" className="min-w-[52px] rounded-xl px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100">
          {Math.round(zoom * 100)}%
        </button>
        <button onClick={() => setZoom(zoom + 0.15)} title="Zoom In" className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100">
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button onClick={() => setZoom(1.0)} title="Fit Width" className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100">
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
