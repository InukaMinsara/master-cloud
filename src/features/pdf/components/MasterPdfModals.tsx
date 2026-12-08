import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CopyPlus,
  Download,
  Droplets,
  FileText,
  PenTool,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { parsePageRangeExpression } from '../pdfEngine';
import { useMasterPdfStore } from '../stores/useMasterPdfStore';

export const MasterPdfModals: React.FC = () => {
  const navigate = useNavigate();
  const {
    title,
    pages,
    fullText,
    watermark,
    pageNumbers,
    showOrganizeModal,
    showSignatureModal,
    showWatermarkModal,
    showSplitModal,
    showAiDrawer,
    aiAnswer,
    isAiBusy,
    toastMessage,
    setShowOrganizeModal,
    setShowSignatureModal,
    setShowWatermarkModal,
    setShowSplitModal,
    setShowAiDrawer,
    setWatermark,
    setPageNumbers,
    setSavedSignature,
    rotatePage,
    deletePage,
    duplicatePage,
    movePage,
    addBlankPage,
    splitExtractPages,
    askPdfAi,
  } = useMasterPdfStore();

  // Signature Pad state
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigDrawingRef = useRef(false);
  const [sigColor, setSigColor] = useState('#0f172a');
  const [typedSig, setTypedSig] = useState('');

  // Split range state
  const [splitExpr, setSplitExpr] = useState('1');

  // AI Question state
  const [aiQuestion, setAiQuestion] = useState('');

  const clearSig = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
    setTypedSig('');
  };

  const applyTypedSignature = (name: string) => {
    setTypedSig(name);
    const c = sigCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!name.trim()) return;
    ctx.fillStyle = sigColor;
    ctx.font = 'italic 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, c.width / 2, c.height / 2);
  };

  const saveSig = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    setSavedSignature(c.toDataURL('image/png'));
    setShowSignatureModal(false);
  };

  const handleSplitDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    const indices = parsePageRangeExpression(splitExpr, pages.length);
    if (indices.length === 0) return;
    const bytes = await splitExtractPages(indices);
    if (!bytes) return;
    const buf = new Uint8Array(bytes).buffer;
    const blob = new Blob([buf], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/\.pdf$/i, '')}_pages_${splitExpr.replace(/\s+/g, '')}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setShowSplitModal(false);
  };

  const sendTextToMasterDocs = () => {
    const html = `<h1>${title} — Extracted PDF Text</h1><pre style="white-space:pre-wrap;font-family:inherit;">${(fullText || 'No embedded text found.').replace(/</g, '&lt;')}</pre>`;
    useMasterDocsStore.getState().openNewDocument(`${title.replace(/\.pdf$/i, '')} Text`, html);
    setShowAiDrawer(false);
    navigate('/canvas/docs');
  };

  return (
    <>
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/95 px-4 py-2 text-xs font-semibold text-white shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* 1. Digital Signature Pad Modal */}
      {showSignatureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <PenTool className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">Create Digital Signature</h2>
              </div>
              <button onClick={() => setShowSignatureModal(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>

            <div className="mb-2 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5">
                {['#0f172a', '#1d4ed8', '#dc2626'].map((col) => (
                  <button
                    key={col}
                    onClick={() => setSigColor(col)}
                    className={`h-5 w-5 rounded-full border ${sigColor === col ? 'ring-2 ring-indigo-500 ring-offset-1' : 'border-slate-300'}`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
              <button onClick={clearSig} className="text-xs font-semibold text-rose-600 hover:underline">Clear Pad</button>
            </div>

            <canvas
              ref={sigCanvasRef}
              width={390}
              height={150}
              onPointerDown={(e) => {
                const c = sigCanvasRef.current;
                if (!c) return;
                const ctx = c.getContext('2d');
                if (!ctx) return;
                const rect = c.getBoundingClientRect();
                sigDrawingRef.current = true;
                ctx.strokeStyle = sigColor;
                ctx.lineWidth = 3;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
              }}
              onPointerMove={(e) => {
                if (!sigDrawingRef.current) return;
                const c = sigCanvasRef.current;
                if (!c) return;
                const ctx = c.getContext('2d');
                if (!ctx) return;
                const rect = c.getBoundingClientRect();
                ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                ctx.stroke();
              }}
              onPointerUp={() => { sigDrawingRef.current = false; }}
              className="w-full rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 cursor-crosshair touch-none"
            />

            <div className="mt-3">
              <input
                value={typedSig}
                onChange={(e) => applyTypedSignature(e.target.value)}
                placeholder="Or type your name to auto-generate cursive signature..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowSignatureModal(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button onClick={saveSig} className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700">Save &amp; Place on PDF</button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Organize Pages Grid Modal */}
      {showOrganizeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Organize PDF Pages ({pages.length} pages)</h2>
                <p className="text-xs text-slate-500">Reorder, rotate, duplicate, insert blank pages, or remove unwanted pages</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => addBlankPage(pages.length - 1)} className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100">
                  + Blank Page
                </button>
                <button onClick={() => setShowOrganizeModal(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 p-1">
              {pages.map((p) => (
                <div key={p.pageIndex} className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
                  {p.thumbnailDataUrl && (
                    <img src={p.thumbnailDataUrl} alt={`Page ${p.pageIndex + 1}`} className="w-full h-40 object-contain rounded-xl bg-white border border-slate-200 mb-2" />
                  )}
                  <div className="text-center text-xs font-bold text-slate-800 mb-2">Page {p.pageIndex + 1}</div>
                  <div className="flex items-center justify-center gap-1">
                    <button onClick={() => movePage(p.pageIndex, p.pageIndex - 1)} disabled={p.pageIndex === 0} title="Move Earlier" className="rounded-lg bg-white p-1.5 border hover:bg-slate-100 disabled:opacity-30">
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button onClick={() => rotatePage(p.pageIndex, -90)} title="Rotate Left" className="rounded-lg bg-white p-1.5 border hover:bg-slate-100">
                      <RotateCcw className="h-3 w-3" />
                    </button>
                    <button onClick={() => rotatePage(p.pageIndex, 90)} title="Rotate Right" className="rounded-lg bg-white p-1.5 border hover:bg-slate-100">
                      <RotateCw className="h-3 w-3" />
                    </button>
                    <button onClick={() => duplicatePage(p.pageIndex)} title="Duplicate" className="rounded-lg bg-white p-1.5 border hover:bg-slate-100">
                      <CopyPlus className="h-3 w-3" />
                    </button>
                    {pages.length > 1 && (
                      <button onClick={() => deletePage(p.pageIndex)} title="Delete Page" className="rounded-lg bg-white p-1.5 border text-rose-600 hover:bg-rose-50">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                    <button onClick={() => movePage(p.pageIndex, p.pageIndex + 1)} disabled={p.pageIndex === pages.length - 1} title="Move Later" className="rounded-lg bg-white p-1.5 border hover:bg-slate-100 disabled:opacity-30">
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Split / Extract Pages Modal */}
      {showSplitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Scissors className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">Split &amp; Extract PDF Pages</h2>
              </div>
              <button onClick={() => setShowSplitModal(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-slate-500 mb-3">Enter 1-based page numbers or ranges (total {pages.length} pages):</p>
            <form onSubmit={handleSplitDownload} className="space-y-3">
              <input
                autoFocus
                value={splitExpr}
                onChange={(e) => setSplitExpr(e.target.value)}
                placeholder="e.g. 1, 3-5"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setSplitExpr('1')} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium">Page 1 Only</button>
                {pages.length >= 2 && (
                  <button type="button" onClick={() => setSplitExpr(`1-${Math.ceil(pages.length / 2)}`)} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium">First Half</button>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowSplitModal(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                  <Download className="h-3.5 w-3.5" /> Extract &amp; Download
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Watermark & Page Numbers Modal */}
      {showWatermarkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">Watermark &amp; Page Numbers</h2>
              </div>
              <button onClick={() => setShowWatermarkModal(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <label className="flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer">
                <span>Diagonal Watermark Stamp</span>
                <input type="checkbox" checked={watermark.enabled} onChange={(e) => setWatermark({ enabled: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
              </label>
              <input
                value={watermark.text}
                onChange={(e) => setWatermark({ text: e.target.value })}
                placeholder="CONFIDENTIAL / DRAFT / COPY"
                className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none"
              />
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex gap-1.5">
                  {['#dc2626', '#2563eb', '#64748b'].map((c) => (
                    <button key={c} onClick={() => setWatermark({ color: c })} className={`h-5 w-5 rounded-full border ${watermark.color === c ? 'ring-2 ring-indigo-500' : ''}`} style={{ backgroundColor: c }} />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span>Opacity</span>
                  <input type="range" min="0.08" max="0.6" step="0.04" value={watermark.opacity} onChange={(e) => setWatermark({ opacity: Number(e.target.value) })} className="w-24" />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <label className="flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer">
                <span>Automatic Page Numbers</span>
                <input type="checkbox" checked={pageNumbers.enabled} onChange={(e) => setPageNumbers({ enabled: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input value={pageNumbers.prefix} onChange={(e) => setPageNumbers({ prefix: e.target.value })} className="rounded-xl border border-slate-200 px-2.5 py-1.5" placeholder="Prefix (Page )" />
                <select value={pageNumbers.position} onChange={(e) => setPageNumbers({ position: e.target.value as any })} className="rounded-xl border border-slate-200 px-2.5 py-1.5">
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button onClick={() => setShowWatermarkModal(false)} className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white">Done</button>
            </div>
          </div>
        </div>
      )}

      {/* 5. AI PDF Copilot Drawer */}
      {showAiDrawer && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md border-l border-slate-200 bg-white p-5 shadow-2xl flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-violet-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Ask Master PDF AI</h2>
                <p className="text-[11px] text-slate-500">{pages.length} pages indexed</p>
              </div>
            </div>
            <button onClick={() => setShowAiDrawer(false)} className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              'Summarize this PDF concisely',
              'Extract key dates, amounts & action items',
              'Explain main points simply in Sinhala & English',
            ].map((q) => (
              <button
                key={q}
                onClick={() => askPdfAi(q)}
                className="rounded-full bg-violet-50 px-3 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="mt-4 flex-1 overflow-y-auto rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
            {isAiBusy ? 'Analyzing PDF content with AI...' : aiAnswer || 'Click a quick button above or ask any question about this PDF document below.'}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!aiQuestion.trim()) return;
              askPdfAi(aiQuestion.trim());
              setAiQuestion('');
            }}
            className="mt-3 flex gap-2"
          >
            <input
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Ask anything about this PDF..."
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-violet-500"
            />
            <button type="submit" disabled={isAiBusy} className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50">
              Ask
            </button>
          </form>

          <div className="mt-3 pt-3 border-t border-slate-100 flex gap-2">
            <button onClick={sendTextToMasterDocs} className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
              <FileText className="h-3.5 w-3.5" /> Convert Text → Master Docs
            </button>
          </div>
        </div>
      )}
    </>
  );
};
