import React, { useState } from 'react';
import { Camera, Cloud, Download, Loader2, Sparkles, X } from 'lucide-react';
import { useMaster3dStore } from '../stores/useMaster3dStore';

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export const Master3dModals: React.FC = () => {
  const [prompt, setPrompt] = useState('Glowing solar system with ringed planet');
  const title = useMaster3dStore((s) => s.title);
  const showRenderModal = useMaster3dStore((s) => s.showRenderModal);
  const lastRenderDataUrl = useMaster3dStore((s) => s.lastRenderDataUrl);
  const showAiModal = useMaster3dStore((s) => s.showAiModal);
  const isAiBusy = useMaster3dStore((s) => s.isAiBusy);
  const isSaving = useMaster3dStore((s) => s.isSaving);

  const setShowRenderModal = useMaster3dStore((s) => s.setShowRenderModal);
  const setShowAiModal = useMaster3dStore((s) => s.setShowAiModal);
  const saveAssetToCloud = useMaster3dStore((s) => s.saveAssetToCloud);
  const generateAiScene = useMaster3dStore((s) => s.generateAiScene);

  const handleDownloadRender = () => {
    if (!lastRenderDataUrl) return;
    const a = document.createElement('a');
    a.href = lastRenderDataUrl;
    a.download = `${(title || 'render').replace(/[\\/:*?"<>|]/g, '_')}.png`;
    a.click();
  };

  const handleSaveRenderCloud = async () => {
    if (!lastRenderDataUrl) return;
    const blob = dataUrlToBlob(lastRenderDataUrl);
    const fileName = `${(title || 'Master3D_Render').replace(/[\\/:*?"<>|]/g, '_')}.png`;
    await saveAssetToCloud(blob, fileName, 'image/png');
  };

  return (
    <>
      {showRenderModal && lastRenderDataUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-w-4xl w-full flex-col overflow-hidden rounded-xl border border-[#363b47] bg-[#1e2027] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2b2f39] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Camera className="h-4 w-4 text-[#f97316]" />
                <span>Master 3D Render Result — {title}</span>
              </div>
              <button
                onClick={() => setShowRenderModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-[#2d313d] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-[#121317] p-4 max-h-[70vh] overflow-auto">
              <img
                src={lastRenderDataUrl}
                alt="3D Render Preview"
                className="max-h-[62vh] rounded border border-[#2a2e38] object-contain shadow-xl"
              />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#2b2f39] bg-[#1a1c22] px-4 py-3">
              <button
                onClick={handleDownloadRender}
                className="flex items-center gap-1.5 rounded-lg bg-[#2d323e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#3a404e]"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" /> Download PNG
              </button>
              <button
                disabled={isSaving}
                onClick={handleSaveRenderCloud}
                className="flex items-center gap-1.5 rounded-lg bg-[#f97316] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#ea580c] disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" /> Save PNG to Master Cloud
              </button>
            </div>
          </div>
        </div>
      )}

      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#3a3f4c] bg-[#1e2027] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-violet-400" />
                <span>AI 3D Scene Builder</span>
              </div>
              <button
                onClick={() => setShowAiModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-[#2d313d] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Describe any 3D scene and Master AI will compose primitives, PBR materials, lights, and keyframes.
            </p>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Futuristic metallic sculpture on marble pedestal with cyan studio lighting"
              className="w-full rounded-lg border border-[#343946] bg-[#14161b] p-2.5 text-xs text-white outline-none focus:border-violet-500"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[
                'Glowing solar system with ringed planet',
                'Cute winter snowman character with hat',
                'Modern chrome centerpiece on marble pedestal',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setPrompt(suggestion)}
                  className="rounded-full bg-[#292d38] px-2.5 py-1 text-[10px] text-slate-300 hover:bg-[#343947]"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowAiModal(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-300 hover:bg-[#2c303b]"
              >
                Cancel
              </button>
              <button
                disabled={isAiBusy || !prompt.trim()}
                onClick={() => generateAiScene(prompt)}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50"
              >
                {isAiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>{isAiBusy ? 'Generating 3D Scene...' : 'Generate Scene'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
