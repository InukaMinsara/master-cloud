import React, { useState } from 'react';
import {
  X,
  Download,
  Wand2,
  Sparkles,
  CloudUpload,
  LayoutTemplate,
  Keyboard,
  Loader2,
  Check,
} from 'lucide-react';
import { useMasterPicsStore } from '../stores/useMasterPicsStore';
import {
  compositeDocumentToCanvas,
  exportDocumentAsSvg,
  serializePicsProjectJson,
} from '../picsEngine';
import { PICS_ASPECT_RATIOS, PICS_TEMPLATES } from '../picsTemplates';
import { generateDesignerCopy, generatePicsImage } from '../services/picsAiService';
import { sharedPicsImageCache } from './MasterPicsCanvasStage';
import { toast } from 'sonner';

export const MasterPicsModals: React.FC = () => {
  const {
    tabs,
    activeTabId,
    isExportModalOpen,
    setIsExportModalOpen,
    isDesignerWizardOpen,
    setIsDesignerWizardOpen,
    isTemplatesModalOpen,
    setIsTemplatesModalOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    openNewProject,
    resizeCanvas,
    addRasterLayer,
    addVectorLayer,
    addTextLayer,
    updateLayer,
    selectedAiModel,
    allowAiFailover,
    customGeminiKey,
    customPollinationsKey,
    recordAiHistory,
    saveProject,
    setWorkspaceMode,
    undo,
    redo,
  } = useMasterPicsStore();

  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp' | 'svg' | 'mpic'>('png');
  const [exportQuality, setExportQuality] = useState(0.92);
  const [designerTopic, setDesignerTopic] = useState('Master Cloud Cyber Sale — 500GB Free Cloud & AI Studio');
  const [designerRatio, setDesignerRatio] = useState('1:1');
  const [designerBusy, setDesignerBusy] = useState(false);

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  if (!proj) return null;

  const handleDownloadExport = () => {
    const cleanName = proj.title.replace(/\.[^/.]+$/, '') || 'MasterPics';
    if (exportFormat === 'svg') {
      const svg = exportDocumentAsSvg(proj);
      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${cleanName}.svg`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported Illustrator-ready SVG');
      setIsExportModalOpen(false);
      return;
    }
    if (exportFormat === 'mpic') {
      const payload = serializePicsProjectJson({
        version: 1,
        title: cleanName,
        width: proj.width,
        height: proj.height,
        backgroundColor: proj.backgroundColor,
        layers: proj.layers,
        aiHistory: proj.aiHistory,
      });
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${cleanName}.mpic`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported layered .mpic project');
      setIsExportModalOpen(false);
      return;
    }

    const c = document.createElement('canvas');
    c.width = proj.width;
    c.height = proj.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    compositeDocumentToCanvas(ctx, proj.width, proj.height, proj, sharedPicsImageCache, { drawCheckerboard: false });
    const mime = exportFormat === 'jpeg' ? 'image/jpeg' : exportFormat === 'webp' ? 'image/webp' : 'image/png';
    const dataUrl = c.toDataURL(mime, exportQuality);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${cleanName}.${exportFormat === 'jpeg' ? 'jpg' : exportFormat}`;
    a.click();
    toast.success(`Downloaded ${cleanName}.${exportFormat}`);
    setIsExportModalOpen(false);
  };

  const handleRunDesignerWizard = async () => {
    if (!designerTopic.trim()) return;
    setDesignerBusy(true);
    toast.loading('Microsoft Designer AI composing hero layout & typography...', { id: 'designer-wiz' });
    try {
      const ratio = PICS_ASPECT_RATIOS.find((r) => r.id === designerRatio) || PICS_ASPECT_RATIOS[0];
      const copy = await generateDesignerCopy(designerTopic);
      const gen = await generatePicsImage({
        prompt: copy.imagePrompt,
        model: selectedAiModel,
        width: ratio.width,
        height: ratio.height,
        allowFailover: allowAiFailover,
        customGeminiKey,
        customPollinationsKey,
      });

      resizeCanvas(ratio.width, ratio.height, '#070b14');
      addRasterLayer('Designer AI Backdrop', gen.dataUrl, { x: 0, y: 0, width: ratio.width, height: ratio.height }, { kind: 'ai-generated', prompt: copy.imagePrompt, model: gen.modelUsed });
      const scrim = addVectorLayer('rect', { x: 0, y: Math.round(ratio.height * 0.45), width: ratio.width, height: Math.round(ratio.height * 0.55) });
      updateLayer(scrim, { fill: '#070b14', opacity: 0.58, name: 'Designer Readability Scrim' }, true);
      addTextLayer(copy.badge, {
        name: 'Top Badge',
        x: Math.round(ratio.width * 0.5 - 170),
        y: Math.round(ratio.height * 0.08),
        width: 340,
        height: 48,
        fontSize: 18,
        textColor: '#090d16',
        bgPillColor: '#06b6d4',
        bgPillRadius: 99,
      });
      addTextLayer(copy.headline, {
        name: 'Hero Headline',
        x: Math.round(ratio.width * 0.08),
        y: Math.round(ratio.height * 0.56),
        width: Math.round(ratio.width * 0.84),
        height: 130,
        fontSize: Math.round(ratio.width * 0.056),
        textColor: '#ffffff',
      });
      addTextLayer(copy.subtitle, {
        name: 'Subtitle Copy',
        x: Math.round(ratio.width * 0.1),
        y: Math.round(ratio.height * 0.72),
        width: Math.round(ratio.width * 0.8),
        height: 60,
        fontSize: 22,
        fontWeight: '600',
        textColor: '#cbd5e1',
      });
      addTextLayer(copy.cta, {
        name: 'Designer CTA Pill',
        x: Math.round(ratio.width * 0.5 - 160),
        y: Math.round(ratio.height * 0.84),
        width: 320,
        height: 58,
        fontSize: 22,
        textColor: '#ffffff',
        bgPillColor: '#6366f1',
        bgPillRadius: 18,
      });

      recordAiHistory({
        id: `hist-wiz-${Date.now()}`,
        prompt: copy.imagePrompt,
        modelUsed: gen.modelUsed,
        provider: gen.provider,
        dataUrl: gen.dataUrl,
        width: ratio.width,
        height: ratio.height,
        createdAt: new Date().toISOString(),
      });

      toast.dismiss('designer-wiz');
      toast.success('Microsoft Designer layered layout created cleanly!');
      setIsDesignerWizardOpen(false);
    } catch (err: any) {
      toast.dismiss('designer-wiz');
      toast.error(err?.message || 'Designer Wizard failed');
    } finally {
      setDesignerBusy(false);
    }
  };

  return (
    <>
      {/* 1. EXPORT MODAL */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Download className="h-4 w-4 text-[#06b6d4]" />
                <span>Export Master Pics Design</span>
              </h3>
              <button type="button" onClick={() => setIsExportModalOpen(false)} className="p-1 rounded hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'png' as const, label: 'PNG (Lossless Alpha)' },
                { id: 'jpeg' as const, label: 'JPG (Photo)' },
                { id: 'webp' as const, label: 'WebP (Web Ready)' },
                { id: 'svg' as const, label: 'SVG (Illustrator Vector)' },
                { id: 'mpic' as const, label: '.MPIC (Layered Project)' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setExportFormat(fmt.id)}
                  className={`p-2.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                    exportFormat === fmt.id ? 'border-[#06b6d4] bg-[#06b6d4]/15 text-[#22d3ee]' : 'border-border bg-background/60'
                  }`}
                >
                  <span>{fmt.label}</span>
                  {exportFormat === fmt.id && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>

            {(exportFormat === 'jpeg' || exportFormat === 'webp') && (
              <label className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span>Compression Quality</span>
                  <span className="font-mono font-bold">{Math.round(exportQuality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1}
                  step={0.02}
                  value={exportQuality}
                  onChange={(e) => setExportQuality(Number(e.target.value))}
                  className="w-full accent-[#06b6d4]"
                />
              </label>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await saveProject('png', sharedPicsImageCache);
                  toast.success('Saved PNG straight into Master Cloud Drive!');
                  setIsExportModalOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-border hover:bg-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CloudUpload className="h-4 w-4 text-emerald-400" />
                <span>Save PNG to Drive</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadExport}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#06b6d4] to-[#6366f1] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download File</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. MICROSOFT DESIGNER AI WIZARD */}
      {isDesignerWizardOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-violet-500/40 bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-violet-400" />
                <span>Microsoft Designer • One-Prompt Poster Studio</span>
              </h3>
              <button type="button" onClick={() => setIsDesignerWizardOpen(false)} className="p-1 rounded hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              rows={3}
              value={designerTopic}
              onChange={(e) => setDesignerTopic(e.target.value)}
              placeholder="e.g. Cyberpunk Gaming Tournament Neon Flyer, or Artisan Sri Lanka Tea Packaging..."
              className="w-full rounded-xl border border-border bg-background p-3 text-xs focus:outline-none focus:border-violet-400"
            />

            <div className="grid grid-cols-5 gap-1.5">
              {PICS_ASPECT_RATIOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setDesignerRatio(r.id)}
                  className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    designerRatio === r.id ? 'border-violet-400 bg-violet-500/20 text-violet-300' : 'border-border'
                  }`}
                >
                  {r.id}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={designerBusy}
              onClick={handleRunDesignerWizard}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-[#06b6d4] text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {designerBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{designerBusy ? 'Generating Artwork & Layout...' : 'Generate Complete Layered Design'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. TEMPLATES GALLERY */}
      {isTemplatesModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <LayoutTemplate className="h-4 w-4 text-[#06b6d4]" />
                <span>Master Pics Pro Starter Templates</span>
              </h3>
              <button type="button" onClick={() => setIsTemplatesModalOpen(false)} className="p-1 rounded hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto">
              {PICS_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    openNewProject(tpl.id);
                    setIsTemplatesModalOpen(false);
                    toast.success(`Opened "${tpl.title}"`);
                  }}
                  className="p-3 rounded-xl border border-border/70 bg-background/60 hover:border-[#06b6d4] text-left space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#06b6d4]/15 text-[#22d3ee]">
                      {tpl.category}
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground">{tpl.width}×{tpl.height}</span>
                  </div>
                  <p className="font-bold text-xs text-foreground pt-1">{tpl.title}</p>
                  <p className="text-[11px] text-muted-foreground line-clamp-2">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. SHORTCUTS */}
      {isShortcutsOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setIsShortcutsOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#06b6d4]" /> Master Pics Shortcuts
              </h3>
              <button type="button" onClick={() => setIsShortcutsOpen(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {[
                ['V', 'Move Tool'],
                ['B / E', 'Brush / Eraser'],
                ['P / U', 'Vector Pen / Shape'],
                ['T', 'Add Text'],
                ['I / G', 'Eyedropper / Bucket'],
                ['C / W', 'Crop / Cutout'],
                ['Ctrl + Z / Y', 'Undo / Redo'],
                ['Ctrl + S', 'Save .mpic'],
              ].map(([k, d]) => (
                <div key={k} className="flex items-center justify-between p-1.5 rounded bg-background/60 border border-border/50">
                  <span className="text-muted-foreground">{d}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-secondary font-mono font-bold text-[10px]">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. COMMAND PALETTE */}
      {isCommandPaletteOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-20 p-4" onClick={() => setIsCommandPaletteOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-3 space-y-1.5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-2 pb-1 border-b border-border/60 text-xs font-bold">
              <span>Quick Studio Actions</span>
              <button type="button" onClick={() => setIsCommandPaletteOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            {[
              { label: 'Switch to Photoshop Retouch Workspace', run: () => setWorkspaceMode('photoshop') },
              { label: 'Switch to Adobe Lightroom RAW Develop', run: () => setWorkspaceMode('lightroom') },
              { label: 'Switch to Illustrator Vector Mode', run: () => setWorkspaceMode('illustrator') },
              { label: 'Open Microsoft Designer AI Poster Wizard', run: () => setIsDesignerWizardOpen(true) },
              { label: 'Undo Last Change', run: () => undo() },
              { label: 'Redo Change', run: () => redo() },
              { label: 'Export PNG / JPG / SVG', run: () => setIsExportModalOpen(true) },
            ].map((cmd) => (
              <button
                key={cmd.label}
                type="button"
                onClick={() => {
                  cmd.run();
                  setIsCommandPaletteOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-secondary text-xs font-semibold cursor-pointer"
              >
                {cmd.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
