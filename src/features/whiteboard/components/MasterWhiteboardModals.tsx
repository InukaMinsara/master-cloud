import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Network,
  Sparkles,
  SquareStack,
  X,
} from 'lucide-react';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { useMasterPicsStore } from '@/features/pics/stores/useMasterPicsStore';
import {
  exportBoardToMarkdown,
  exportBoardToSvg,
  serializeMboardJson,
} from '../whiteboardEngine';
import { WHITEBOARD_TEMPLATES } from '../whiteboardTemplates';
import { useMasterWhiteboardStore } from '../stores/useMasterWhiteboardStore';

function downloadBlob(filename: string, content: BlobPart, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function svgToPngDataUrl(svgMarkup: string): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const w = Math.max(800, img.width || 1280);
      const h = Math.max(600, img.height || 800);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve({ dataUrl: canvas.toDataURL('image/png'), width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ dataUrl: '', width: 1280, height: 800 });
    };
    img.src = url;
  });
}

export const MasterWhiteboardModals: React.FC = () => {
  const navigate = useNavigate();
  const {
    doc,
    isAiModalOpen,
    isTemplatesModalOpen,
    isExportModalOpen,
    isGeneratingAi,
    saveMessage,
    setAiModalOpen,
    setTemplatesModalOpen,
    setExportModalOpen,
    applyTemplate,
    generateWithAi,
  } = useMasterWhiteboardStore();

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLayout, setAiLayout] = useState<'mindmap' | 'kanban' | 'swot' | 'brainstorm'>('mindmap');
  const [aiError, setAiError] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiError(null);
    const res = await generateWithAi(aiPrompt.trim(), aiLayout, window.innerWidth, window.innerHeight);
    if (!res.ok) setAiError(res.error || 'Could not generate board');
  };

  const handleExportPng = async () => {
    const svg = exportBoardToSvg(doc);
    const { dataUrl } = await svgToPngDataUrl(svg);
    if (dataUrl) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${doc.title || 'whiteboard'}.png`;
      a.click();
    }
    setExportModalOpen(false);
  };

  const handleSendToDocs = () => {
    const md = exportBoardToMarkdown(doc);
    const html = `<h1>${doc.title} — Whiteboard Notes</h1><pre style="white-space:pre-wrap;font-family:inherit;">${md.replace(/</g, '&lt;')}</pre>`;
    useMasterDocsStore.getState().openNewDocument(`${doc.title} Notes`, html);
    setExportModalOpen(false);
    navigate('/canvas/docs');
  };

  const handleSendToPics = async () => {
    const svg = exportBoardToSvg(doc);
    const { dataUrl, width, height } = await svgToPngDataUrl(svg);
    if (dataUrl) {
      useMasterPicsStore.getState().openImageAssetAsProject(`${doc.title} Snapshot`, dataUrl, width, height);
      setExportModalOpen(false);
      navigate('/canvas/pics');
    }
  };

  return (
    <>
      {/* Live Status Toast */}
      {saveMessage && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md">
          {saveMessage}
        </div>
      )}

      {/* 1. AI Magic Board Generator Modal */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">AI Magic Board Generator</h2>
                  <p className="text-xs text-slate-500">Turn any idea into a ready-to-edit visual board in seconds</p>
                </div>
              </div>
              <button onClick={() => setAiModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">What should the board be about?</label>
                <textarea
                  rows={3}
                  autoFocus
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. Mobile food delivery startup roadmap, Biology Photosynthesis study map, or Q4 Marketing campaign..."
                  className="w-full rounded-2xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['AI Study App Launch', 'Climate Change Mindmap', '2026 Product SWOT'].map((chip) => (
                    <button
                      type="button"
                      key={chip}
                      onClick={() => setAiPrompt(chip)}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-violet-50 hover:text-violet-700"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Choose Visual Layout</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'mindmap', label: 'Mindmap', icon: <Network className="h-4 w-4" /> },
                    { id: 'kanban', label: 'Kanban', icon: <SquareStack className="h-4 w-4" /> },
                    { id: 'swot', label: 'SWOT Grid', icon: <LayoutGrid className="h-4 w-4" /> },
                    { id: 'brainstorm', label: 'Stickies', icon: <Sparkles className="h-4 w-4" /> },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setAiLayout(opt.id as any)}
                      className={`flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-xs font-semibold transition ${
                        aiLayout === opt.id
                          ? 'border-violet-500 bg-violet-50 text-violet-800'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {aiError && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{aiError}</div>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAiModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isGeneratingAi || !aiPrompt.trim()}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:brightness-110 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{isGeneratingAi ? 'Generating...' : 'Generate on Board'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Templates Gallery Modal */}
      {isTemplatesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Start with a Clean Template</h2>
                <p className="text-xs text-slate-500">Pick a workspace layout tailored for brainstorming or teaching</p>
              </div>
              <button onClick={() => setTemplatesModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {WHITEBOARD_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => applyTemplate(tpl.id)}
                  className="flex flex-col items-start rounded-2xl border border-slate-200 p-4 text-left transition hover:border-amber-400 hover:bg-amber-50/40"
                >
                  <span className="mb-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                    {tpl.surface}
                  </span>
                  <div className="text-sm font-bold text-slate-900">{tpl.title}</div>
                  <div className="mt-1 text-xs text-slate-500">{tpl.subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Export & Suite Bridge Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Export & Send to Suite</h2>
                <p className="text-xs text-slate-500">Save crisp visuals, vectors, or handoff notes to Master Docs & Pics</p>
              </div>
              <button onClick={() => setExportModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                onClick={handleExportPng}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left hover:bg-slate-50 transition"
              >
                <ImageIcon className="h-5 w-5 text-amber-500" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Download High-Res PNG</div>
                  <div className="text-xs text-slate-500">Clean image snapshot of entire board</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadBlob(`${doc.title || 'whiteboard'}.svg`, exportBoardToSvg(doc), 'image/svg+xml');
                  setExportModalOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left hover:bg-slate-50 transition"
              >
                <FileCode2 className="h-5 w-5 text-sky-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Download Scalable SVG</div>
                  <div className="text-xs text-slate-500">Crisp vector artwork for Illustrator / Web</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadBlob(`${doc.title || 'whiteboard'}.mboard`, serializeMboardJson(doc), 'application/json');
                  setExportModalOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left hover:bg-slate-50 transition"
              >
                <Download className="h-5 w-5 text-emerald-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Download .mboard Project</div>
                  <div className="text-xs text-slate-500">Full editable Master Whiteboard file</div>
                </div>
              </button>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <button
                  onClick={handleSendToDocs}
                  className="flex w-full items-center gap-3 rounded-2xl bg-indigo-50 p-3 text-left text-indigo-950 hover:bg-indigo-100 transition"
                >
                  <FileText className="h-5 w-5 text-indigo-600" />
                  <div>
                    <div className="text-sm font-semibold">Export Notes to Master Docs</div>
                    <div className="text-xs text-indigo-700">Converts sticky notes & frames into clean ranked document</div>
                  </div>
                </button>

                <button
                  onClick={handleSendToPics}
                  className="flex w-full items-center gap-3 rounded-2xl bg-amber-50 p-3 text-left text-amber-950 hover:bg-amber-100 transition"
                >
                  <Sparkles className="h-5 w-5 text-amber-600" />
                  <div>
                    <div className="text-sm font-semibold">Edit Snapshot in Master Pics AI</div>
                    <div className="text-xs text-amber-700">Open board capture in Master Pics Studio</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
