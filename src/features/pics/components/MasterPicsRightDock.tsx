import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Wand2,
  Layers,
  Sliders,
  PenTool,
  Plus,
  Copy,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RefreshCw,
  Scissors,
  KeyRound,
  ImagePlus,
  Loader2,
  Type,
  Shapes,
} from 'lucide-react';
import { useMasterPicsStore } from '../stores/useMasterPicsStore';
import {
  BLEND_MODE_LABELS,
  LIGHTROOM_LUT_PRESETS,
  blendLightroomWithLut,
  computeColorHistogram,
} from '../picsEngine';
import {
  GOOGLE_PHOTOS_AI_ACTIONS,
  PICS_ASPECT_RATIOS,
  PICS_STYLE_PRESETS,
} from '../picsTemplates';
import {
  editPicsImage,
  enhancePicsPrompt,
  generatePicsImage,
} from '../services/picsAiService';
import { PicsBlendMode, PicsLutPreset, PicsRightTab } from '../types';
import { toast } from 'sonner';

const RIGHT_TABS: Array<{ id: PicsRightTab; label: string; icon: React.ReactNode }> = [
  { id: 'ai-studio', label: 'AI Imagen', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'layers', label: 'Layers', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'lightroom', label: 'Lightroom', icon: <Sliders className="h-3.5 w-3.5" /> },
  { id: 'vector', label: 'Vector/Type', icon: <PenTool className="h-3.5 w-3.5" /> },
];

export const MasterPicsRightDock: React.FC = () => {
  const {
    rightTab,
    setRightTab,
    tabs,
    activeTabId,
    selectedLayerId,
    selectLayer,
    addRasterLayer,
    addVectorLayer,
    addTextLayer,
    updateLayer,
    updateLayerLightroom,
    resetLayerLightroom,
    duplicateLayer,
    deleteLayer,
    moveLayerOrder,
    applyMagicCutoutOnLayer,
    aiModels,
    selectedAiModel,
    setSelectedAiModel,
    allowAiFailover,
    setAllowAiFailover,
    customGeminiKey,
    customPollinationsKey,
    setCustomGeminiKey,
    setCustomPollinationsKey,
    loadAiModels,
    recordAiHistory,
    beforeAfterSplit,
    setBeforeAfterSplit,
  } = useMasterPicsStore();

  const [prompt, setPrompt] = useState('Futuristic neon Sri Lanka cyber tea estate under glowing aurora sky, reflections on water');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [styleId, setStyleId] = useState('photoreal');
  const [ratioId, setRatioId] = useState('1:1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [showKeySettings, setShowKeySettings] = useState(false);
  const [showNegPrompt, setShowNegPrompt] = useState(false);
  const histCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (aiModels.length === 0) {
      loadAiModels();
    }
  }, [aiModels.length, loadAiModels]);

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const selectedLayer = proj?.layers.find((l) => l.id === selectedLayerId) || null;

  // Draw live Lightroom RGB + Luminance Histogram when Lightroom tab or layer image changes
  useEffect(() => {
    if (rightTab !== 'lightroom' || !histCanvasRef.current) return;
    const canvas = histCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderHist = (bins: { r: number[]; g: number[]; b: number[]; luma: number[] }) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, w, h);

      const drawCurve = (vals: number[], stroke: string, fill: string) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        vals.forEach((v, idx) => {
          const x = (idx / (vals.length - 1)) * w;
          const y = h - v * (h - 6);
          ctx.lineTo(x, y);
        });
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      };

      drawCurve(bins.r, 'rgba(248,113,113,0.9)', 'rgba(239,68,68,0.25)');
      drawCurve(bins.g, 'rgba(74,222,128,0.9)', 'rgba(34,197,94,0.22)');
      drawCurve(bins.b, 'rgba(96,165,250,0.9)', 'rgba(59,130,246,0.22)');
      drawCurve(bins.luma, 'rgba(241,245,249,0.75)', 'rgba(255,255,255,0.08)');
    };

    if (selectedLayer?.imageDataUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const tmp = document.createElement('canvas');
        tmp.width = 160;
        tmp.height = 120;
        const tctx = tmp.getContext('2d');
        if (!tctx) return;
        tctx.drawImage(img, 0, 0, 160, 120);
        try {
          const imgData = tctx.getImageData(0, 0, 160, 120);
          renderHist(computeColorHistogram(imgData.data));
        } catch {}
      };
      img.src = selectedLayer.imageDataUrl;
    } else {
      const fallback = Array.from({ length: 64 }, (_, i) => Math.exp(-Math.pow((i - 32) / 14, 2)) * 0.8);
      renderHist({ r: fallback, g: fallback.map((v) => v * 0.85), b: fallback.map((v) => v * 0.7), luma: fallback });
    }
  }, [rightTab, selectedLayer?.imageDataUrl, selectedLayer?.lightroom]);

  if (!proj) return null;

  const handleGenerateNew = async () => {
    if (!prompt.trim()) {
      toast.error('Enter an image prompt first');
      return;
    }
    setIsGenerating(true);
    const ratio = PICS_ASPECT_RATIOS.find((r) => r.id === ratioId) || PICS_ASPECT_RATIOS[0];
    const styleObj = PICS_STYLE_PRESETS.find((s) => s.id === styleId);

    toast.loading('Synthesizing via All-Imagen AI Engine...', { id: 'ai-gen-toast' });
    try {
      const result = await generatePicsImage({
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim(),
        model: selectedAiModel,
        width: ratio.width,
        height: ratio.height,
        stylePreset: styleObj?.suffix || '',
        allowFailover: allowAiFailover,
        customGeminiKey,
        customPollinationsKey,
      });
      toast.dismiss('ai-gen-toast');

      const fitScale = Math.min(1, proj.width / result.width, proj.height / result.height);
      const targetW = Math.round(result.width * fitScale);
      const targetH = Math.round(result.height * fitScale);
      addRasterLayer(
        `AI: ${prompt.slice(0, 20)}`,
        result.dataUrl,
        {
          x: Math.round((proj.width - targetW) / 2),
          y: Math.round((proj.height - targetH) / 2),
          width: targetW,
          height: targetH,
        },
        { kind: 'ai-generated', prompt, model: result.modelUsed }
      );
      recordAiHistory({
        id: `hist-${Date.now()}`,
        prompt,
        modelUsed: result.modelUsed,
        provider: result.provider,
        dataUrl: result.dataUrl,
        width: result.width,
        height: result.height,
        createdAt: new Date().toISOString(),
        fallbackUsed: result.fallbackUsed,
      });

      toast.success(
        result.fallbackUsed
          ? `Generated with ${result.modelUsed} (Smart Failover active) in ${result.latencyMs}ms`
          : `Generated with ${result.modelUsed} in ${result.latencyMs}ms`
      );
    } catch (err: any) {
      toast.dismiss('ai-gen-toast');
      toast.error(err?.message || 'AI image synthesis failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAiEditLayer = async (overridePrompt?: string) => {
    const activePrompt = (overridePrompt || prompt).trim();
    if (!activePrompt) {
      toast.error('Describe what you want AI to change on the selected layer');
      return;
    }
    const targetLayer =
      selectedLayer?.imageDataUrl
        ? selectedLayer
        : [...proj.layers].reverse().find((l) => Boolean(l.imageDataUrl));
    if (!targetLayer?.imageDataUrl) {
      toast.error('Select or add a photo / AI image layer to edit');
      return;
    }

    setIsGenerating(true);
    toast.loading('Applying Kontext / MAI Generative Edit...', { id: 'ai-edit-toast' });
    try {
      const editModel = aiModels.find((m) => m.id === selectedAiModel)?.supportsEdit
        ? selectedAiModel
        : 'black-forest-labs/flux.1-kontext-pro';

      const result = await editPicsImage({
        prompt: activePrompt,
        imageDataUrl: targetLayer.imageDataUrl,
        model: editModel,
        allowFailover: allowAiFailover,
        customGeminiKey,
        customPollinationsKey,
      });
      toast.dismiss('ai-edit-toast');
      updateLayer(targetLayer.id, {
        imageDataUrl: result.dataUrl,
        aiPrompt: activePrompt,
        aiModel: result.modelUsed,
        name: `${targetLayer.name} (AI Edit)`,
      });
      recordAiHistory({
        id: `hist-edit-${Date.now()}`,
        prompt: activePrompt,
        modelUsed: result.modelUsed,
        provider: result.provider,
        dataUrl: result.dataUrl,
        width: targetLayer.width,
        height: targetLayer.height,
        isEdit: true,
        createdAt: new Date().toISOString(),
        fallbackUsed: result.fallbackUsed,
      });
      toast.success(`Edited cleanly via ${result.modelUsed} in ${result.latencyMs}ms`);
    } catch (err: any) {
      toast.dismiss('ai-edit-toast');
      toast.error(err?.message || 'AI layer edit failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGooglePhotosAction = async (action: (typeof GOOGLE_PHOTOS_AI_ACTIONS)[number]) => {
    const targetLayer =
      selectedLayer?.imageDataUrl
        ? selectedLayer
        : [...proj.layers].reverse().find((l) => Boolean(l.imageDataUrl));
    if (!targetLayer) {
      toast.error('Add or select an image layer first');
      return;
    }
    if (action.mode === 'cutout') {
      toast.loading('Running Photopea Smart Edge Cutout...', { id: 'gp-cut' });
      const ok = await applyMagicCutoutOnLayer(targetLayer.id, 44);
      toast.dismiss('gp-cut');
      if (ok) toast.success('Subject background cleanly erased!');
      return;
    }
    if (action.mode === 'lightroom' && action.lut) {
      updateLayerLightroom(targetLayer.id, { lutPreset: action.lut });
      toast.success(`Applied ${action.title} RAW grade`);
      return;
    }
    if (action.prompt) {
      await handleAiEditLayer(action.prompt);
    }
  };

  const handleEnhance = async () => {
    if (!prompt.trim()) return;
    setIsEnhancing(true);
    try {
      const expanded = await enhancePicsPrompt(prompt);
      setPrompt(expanded);
      toast.success('Prompt enhanced with studio lighting & composition');
    } finally {
      setIsEnhancing(false);
    }
  };

  const activeLr = selectedLayer ? blendLightroomWithLut(selectedLayer.lightroom) : null;

  return (
    <aside className="w-[310px] sm:w-[335px] border-l border-border bg-card/95 flex flex-col shrink-0 select-none z-20 overflow-hidden">
      {/* Studio Dock Tabs */}
      <div className="grid grid-cols-4 border-b border-border bg-secondary/30 p-1 gap-1 shrink-0">
        {RIGHT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`pics-tab-${t.id}`}
            onClick={() => setRightTab(t.id)}
            className={`py-1.5 rounded-lg text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
              rightTab === t.id
                ? 'bg-background text-[#06b6d4] shadow-xs border border-border/70'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Scrollable Dock Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {/* ═══ TAB 1: ALL-IMAGEN & GOOGLE PHOTOS AI STUDIO ═══ */}
        {rightTab === 'ai-studio' && (
          <>
            <div className="p-2.5 rounded-xl border border-[#06b6d4]/30 bg-gradient-to-br from-[#06b6d4]/10 via-indigo-500/10 to-pink-500/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[11px] flex items-center gap-1.5 text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-[#06b6d4]" />
                  <span>All Imagen AI Engine (Free Unlimited)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowKeySettings((v) => !v)}
                  className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                  title="Optional Bring-Your-Own Keys"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                </button>
              </div>

              <select
                data-testid="pics-model-select"
                value={selectedAiModel}
                onChange={(e) => setSelectedAiModel(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-[11px] font-semibold focus:outline-none"
              >
                {aiModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.freeUnlimited ? '★ ' : ''}{m.name} ({m.provider.toUpperCase()})
                  </option>
                ))}
              </select>

              <label className="flex items-center justify-between text-[10px] text-muted-foreground cursor-pointer">
                <span>Smart Unlimited Auto-Failover</span>
                <input
                  type="checkbox"
                  checked={allowAiFailover}
                  onChange={(e) => setAllowAiFailover(e.target.checked)}
                  className="accent-[#06b6d4]"
                />
              </label>

              {showKeySettings && (
                <div className="pt-2 border-t border-border/50 space-y-1.5">
                  <input
                    type="password"
                    value={customGeminiKey}
                    onChange={(e) => setCustomGeminiKey(e.target.value)}
                    placeholder="Optional Gemini API Key override..."
                    className="w-full rounded border border-border bg-background px-2 py-1 text-[10px]"
                  />
                  <input
                    type="password"
                    value={customPollinationsKey}
                    onChange={(e) => setCustomPollinationsKey(e.target.value)}
                    placeholder="Optional Pollinations Token override..."
                    className="w-full rounded border border-border bg-background px-2 py-1 text-[10px]"
                  />
                </div>
              )}
            </div>

            {/* Prompt Input & Enhance */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">Creative Prompt</span>
                <button
                  type="button"
                  onClick={handleEnhance}
                  disabled={isEnhancing}
                  className="flex items-center gap-1 text-[10px] font-bold text-[#06b6d4] hover:underline cursor-pointer"
                >
                  <Wand2 className="h-3 w-3" />
                  <span>{isEnhancing ? 'Enhancing...' : 'Magic Enhance'}</span>
                </button>
              </div>
              <textarea
                data-testid="pics-prompt-input"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe anything to generate or edit on the canvas..."
                className="w-full rounded-xl border border-border bg-background p-2.5 text-xs resize-none focus:outline-none focus:border-[#06b6d4]"
              />
              <button
                type="button"
                onClick={() => setShowNegPrompt((v) => !v)}
                className="text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showNegPrompt ? 'Hide Negative Prompt ▲' : '+ Negative Prompt ▼'}
              </button>
              {showNegPrompt && (
                <input
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="blurry, watermark, lowres, text artifacts..."
                  className="w-full rounded-lg border border-border bg-background px-2 py-1 text-[11px]"
                />
              )}
            </div>

            {/* Aspect Ratio & Style Chips */}
            <div className="space-y-1.5">
              <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">Aspect Ratio</span>
              <div className="grid grid-cols-5 gap-1">
                {PICS_ASPECT_RATIOS.map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setRatioId(ar.id)}
                    className={`py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                      ratioId === ar.id
                        ? 'border-[#06b6d4] bg-[#06b6d4]/20 text-[#22d3ee]'
                        : 'border-border/70 bg-background/60 text-muted-foreground'
                    }`}
                  >
                    {ar.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">Art Style Lens</span>
              <div className="flex flex-wrap gap-1">
                {PICS_STYLE_PRESETS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyleId(st.id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                      styleId === st.id
                        ? 'border-[#06b6d4] bg-[#06b6d4]/15 text-foreground'
                        : 'border-border/60 bg-background/50 text-muted-foreground'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Generate & AI Edit Action Buttons */}
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              <button
                type="button"
                data-testid="pics-generate-btn"
                disabled={isGenerating}
                onClick={handleGenerateNew}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#06b6d4] via-[#3b82f6] to-[#6366f1] text-white font-extrabold flex items-center justify-center gap-1.5 shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                <span>{isGenerating ? 'Synthesizing...' : 'Generate New AI Layer'}</span>
              </button>

              <button
                type="button"
                data-testid="pics-ai-edit-btn"
                disabled={isGenerating}
                onClick={() => handleAiEditLayer()}
                className="w-full py-2 rounded-xl border border-[#ec4899]/50 bg-[#ec4899]/10 hover:bg-[#ec4899]/20 text-[#f472b6] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Magic Edit Selected Layer</span>
              </button>
            </div>

            {/* Google Photos AI 1-Click Magic Actions */}
            <div className="pt-2 border-t border-border/60 space-y-1.5">
              <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">
                Google Photos AI • 1-Click Magic
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {GOOGLE_PHOTOS_AI_ACTIONS.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleGooglePhotosAction(act)}
                    className="p-2 rounded-xl border border-border/70 bg-background/70 hover:border-[#06b6d4] text-left cursor-pointer disabled:opacity-50"
                  >
                    <p className="font-bold text-[10px] truncate text-foreground">{act.title}</p>
                    <p className="text-[9px] text-muted-foreground truncate mt-0.5">{act.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Session AI History Gallery */}
            {proj.aiHistory.length > 0 && (
              <div className="pt-2 border-t border-border/60 space-y-1.5">
                <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">
                  Generated AI History ({proj.aiHistory.length})
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {proj.aiHistory.slice(0, 9).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        addRasterLayer(`History AI`, h.dataUrl, undefined, {
                          kind: 'ai-generated',
                          prompt: h.prompt,
                          model: h.modelUsed,
                        });
                        toast.success(`Placed ${h.modelUsed} output onto canvas`);
                      }}
                      className="aspect-square rounded-lg overflow-hidden border border-border hover:border-[#06b6d4] relative group cursor-pointer"
                      title={`${h.modelUsed}: ${h.prompt}`}
                    >
                      <img src={h.dataUrl} alt={h.prompt} className="w-full h-full object-cover" />
                      <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-white px-1 py-0.5 truncate opacity-0 group-hover:opacity-100">
                        {h.modelUsed.split('/').pop()}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ TAB 2: PHOTOSHOP / PHOTOPEA LAYERS & BLEND MODES ═══ */}
        {rightTab === 'layers' && (
          <>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => addRasterLayer(`Paint Layer ${proj.layers.length + 1}`)}
                className="py-1.5 rounded-lg border border-border/70 bg-background/70 hover:border-[#06b6d4] font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Raster
              </button>
              <button
                type="button"
                onClick={() => addVectorLayer('rounded-rect')}
                className="py-1.5 rounded-lg border border-border/70 bg-background/70 hover:border-[#06b6d4] font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Shapes className="h-3 w-3" /> Shape
              </button>
              <button
                type="button"
                onClick={() => addTextLayer('NEW HEADLINE')}
                className="py-1.5 rounded-lg border border-border/70 bg-background/70 hover:border-[#06b6d4] font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Type className="h-3 w-3" /> Text
              </button>
            </div>

            {selectedLayer && (
              <div className="p-2.5 rounded-xl border border-border/70 bg-background/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] truncate max-w-[160px]">{selectedLayer.name}</span>
                  <div className="flex items-center gap-1">
                    {selectedLayer.imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => applyMagicCutoutOnLayer(selectedLayer.id, 44)}
                        className="p-1 rounded bg-[#06b6d4]/15 text-[#06b6d4] hover:bg-[#06b6d4]/25 cursor-pointer"
                        title="Magic Cutout Background"
                      >
                        <Scissors className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="p-1 rounded hover:bg-secondary cursor-pointer"
                      title="Duplicate Layer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLayer(selectedLayer.id)}
                      className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      title="Delete Layer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Blend Mode</span>
                    <select
                      value={selectedLayer.blendMode}
                      onChange={(e) => updateLayer(selectedLayer.id, { blendMode: e.target.value as PicsBlendMode })}
                      className="w-full rounded-lg border border-border bg-background px-1.5 py-1 text-[11px]"
                    >
                      {BLEND_MODE_LABELS.map((bm) => (
                        <option key={bm.id} value={bm.id}>
                          {bm.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">
                      Opacity ({Math.round(selectedLayer.opacity * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(selectedLayer.opacity * 100)}
                      onChange={(e) => updateLayer(selectedLayer.id, { opacity: Number(e.target.value) / 100 }, true)}
                      className="w-full accent-[#06b6d4] mt-1.5"
                    />
                  </label>
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Rotation</span>
                    <span className="font-mono">{selectedLayer.rotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selectedLayer.rotation}
                    onChange={(e) => updateLayer(selectedLayer.id, { rotation: Number(e.target.value) }, true)}
                    className="w-full accent-[#06b6d4]"
                  />
                </label>
              </div>
            )}

            {/* Top-to-Bottom Visual Layer Stack */}
            <div className="space-y-1">
              {[...proj.layers].reverse().map((l) => {
                const isSel = l.id === selectedLayerId;
                return (
                  <div
                    key={l.id}
                    onClick={() => selectLayer(l.id)}
                    className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition-all ${
                      isSel
                        ? 'border-[#06b6d4] bg-[#06b6d4]/10'
                        : 'border-border/60 bg-background/50 hover:border-border'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-900 border border-border/60 overflow-hidden flex items-center justify-center shrink-0">
                      {l.imageDataUrl ? (
                        <img src={l.imageDataUrl} alt={l.name} className="w-full h-full object-cover" />
                      ) : l.kind === 'text' ? (
                        <Type className="h-3.5 w-3.5 text-pink-400" />
                      ) : (
                        <Shapes className="h-3.5 w-3.5 text-cyan-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[11px] truncate">{l.name}</p>
                      <p className="text-[9px] text-muted-foreground uppercase">
                        {l.kind} • {Math.round(l.opacity * 100)}%
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => moveLayerOrder(l.id, 'up')}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                        title="Bring Forward"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayerOrder(l.id, 'down')}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                        title="Send Backward"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLayer(l.id, { visible: !l.visible })}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                        title="Toggle Visibility"
                      >
                        {l.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-rose-400" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLayer(l.id, { locked: !l.locked })}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
                        title="Lock Layer"
                      >
                        {l.locked ? <Lock className="h-3 w-3 text-amber-400" /> : <Unlock className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ═══ TAB 3: ADOBE LIGHTROOM RAW DEVELOP & HISTOGRAM ═══ */}
        {rightTab === 'lightroom' && (
          <>
            <div className="rounded-xl overflow-hidden border border-border/70 bg-[#090d16] p-1.5 space-y-1">
              <div className="flex items-center justify-between text-[9px] text-slate-400 px-1">
                <span className="font-bold">RGB + LUMA HISTOGRAM</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBeforeAfterSplit(beforeAfterSplit === null ? 0.5 : null)}
                    className="text-[#22d3ee] font-bold hover:underline cursor-pointer"
                  >
                    {beforeAfterSplit === null ? 'Compare Split' : 'Hide Split'}
                  </button>
                  {selectedLayer && (
                    <button
                      type="button"
                      onClick={() => resetLayerLightroom(selectedLayer.id)}
                      className="text-rose-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" /> Reset
                    </button>
                  )}
                </div>
              </div>
              <canvas ref={histCanvasRef} width={285} height={74} className="w-full h-[74px] rounded" />
            </div>

            {!selectedLayer ? (
              <p className="text-center text-muted-foreground py-6">Select a layer to grade in Lightroom Develop.</p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">
                    Film & LUT Color Presets
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LIGHTROOM_LUT_PRESETS.map((lut) => (
                      <button
                        key={lut.id}
                        type="button"
                        data-testid={`pics-lut-${lut.id}`}
                        onClick={() => updateLayerLightroom(selectedLayer.id, { lutPreset: lut.id as PicsLutPreset })}
                        className={`p-1.5 rounded-lg border flex items-center gap-2 text-left cursor-pointer ${
                          selectedLayer.lightroom.lutPreset === lut.id
                            ? 'border-[#06b6d4] bg-[#06b6d4]/15'
                            : 'border-border/60 bg-background/60 hover:border-border'
                        }`}
                      >
                        <span className="w-5 h-5 rounded shrink-0" style={{ background: lut.swatch }} />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold truncate">{lut.label}</p>
                          <p className="text-[8px] text-muted-foreground">{lut.badge}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-border/60">
                  {[
                    { key: 'exposure' as const, label: 'Exposure (EV)', min: -2, max: 2, step: 0.05 },
                    { key: 'contrast' as const, label: 'Contrast', min: -100, max: 100, step: 1 },
                    { key: 'highlights' as const, label: 'Highlights', min: -100, max: 100, step: 1 },
                    { key: 'shadows' as const, label: 'Shadows', min: -100, max: 100, step: 1 },
                    { key: 'temperature' as const, label: 'Temp (WB Warm/Cool)', min: -100, max: 100, step: 1 },
                    { key: 'tint' as const, label: 'Tint (Green/Magenta)', min: -100, max: 100, step: 1 },
                    { key: 'vibrance' as const, label: 'Vibrance', min: -100, max: 100, step: 1 },
                    { key: 'saturation' as const, label: 'Saturation', min: -100, max: 100, step: 1 },
                    { key: 'clarity' as const, label: 'Clarity / Presence', min: -100, max: 100, step: 1 },
                    { key: 'vignette' as const, label: 'Lens Vignette', min: 0, max: 100, step: 1 },
                    { key: 'grain' as const, label: '35mm Film Grain', min: 0, max: 100, step: 1 },
                    { key: 'blur' as const, label: 'Soft Focus Blur', min: 0, max: 25, step: 0.5 },
                  ].map((ctrl) => (
                    <div key={ctrl.key}>
                      <div className="flex justify-between text-[10px] mb-0.5">
                        <span className="text-muted-foreground">{ctrl.label}</span>
                        <span className="font-mono font-bold text-foreground">
                          {selectedLayer.lightroom[ctrl.key]}
                          {activeLr && selectedLayer.lightroom.lutPreset !== 'none' && activeLr[ctrl.key] !== selectedLayer.lightroom[ctrl.key]
                            ? ` → ${Number(activeLr[ctrl.key]).toFixed(ctrl.step < 1 ? 1 : 0)}`
                            : ''}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={ctrl.min}
                        max={ctrl.max}
                        step={ctrl.step}
                        value={selectedLayer.lightroom[ctrl.key]}
                        onChange={(e) =>
                          updateLayerLightroom(selectedLayer.id, { [ctrl.key]: Number(e.target.value) }, true)
                        }
                        className="w-full accent-[#06b6d4] cursor-pointer"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* ═══ TAB 4: ADOBE ILLUSTRATOR VECTOR & TYPOGRAPHY INSPECTOR ═══ */}
        {rightTab === 'vector' && (
          <>
            <div className="space-y-1.5">
              <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">
                Insert Vector & Typography Elements
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { kind: 'rounded-rect' as const, label: 'Rounded' },
                  { kind: 'ellipse' as const, label: 'Circle' },
                  { kind: 'star' as const, label: 'Starburst' },
                  { kind: 'polygon' as const, label: 'Hexagon' },
                  { kind: 'badge' as const, label: 'Badge Pill' },
                ].map((v) => (
                  <button
                    key={v.kind}
                    type="button"
                    onClick={() => addVectorLayer(v.kind)}
                    className="py-1.5 rounded-lg border border-border/70 bg-background/70 hover:border-[#06b6d4] text-[10px] font-bold cursor-pointer"
                  >
                    + {v.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addTextLayer('DESIGNER PRO')}
                  className="py-1.5 rounded-lg border border-[#ec4899]/50 bg-[#ec4899]/10 text-[#f472b6] text-[10px] font-bold cursor-pointer"
                >
                  + Text
                </button>
              </div>
            </div>

            {selectedLayer?.kind === 'vector' && (
              <div className="p-2.5 rounded-xl border border-border/70 bg-background/60 space-y-2.5">
                <span className="font-bold text-[11px] block">Illustrator Vector Style</span>
                <label className="flex items-center justify-between text-[11px]">
                  <span>Enable Gradient Fill</span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedLayer.gradient?.enabled)}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        gradient: {
                          enabled: e.target.checked,
                          from: selectedLayer.gradient?.from || '#06b6d4',
                          to: selectedLayer.gradient?.to || '#6366f1',
                          angle: selectedLayer.gradient?.angle ?? 135,
                        },
                      })
                    }
                    className="accent-[#06b6d4]"
                  />
                </label>

                {selectedLayer.gradient?.enabled ? (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-muted-foreground">Start Color</span>
                      <input
                        type="color"
                        value={selectedLayer.gradient.from}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            gradient: { ...selectedLayer.gradient!, from: e.target.value },
                          })
                        }
                        className="w-full h-7 rounded border border-border bg-transparent"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-muted-foreground">End Color</span>
                      <input
                        type="color"
                        value={selectedLayer.gradient.to}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            gradient: { ...selectedLayer.gradient!, to: e.target.value },
                          })
                        }
                        className="w-full h-7 rounded border border-border bg-transparent"
                      />
                    </label>
                  </div>
                ) : (
                  <label className="block space-y-1">
                    <span className="text-[10px] text-muted-foreground">Fill Color</span>
                    <input
                      type="color"
                      value={selectedLayer.fill || '#06b6d4'}
                      onChange={(e) => updateLayer(selectedLayer.id, { fill: e.target.value })}
                      className="w-full h-7 rounded border border-border bg-transparent"
                    />
                  </label>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Stroke Color</span>
                    <input
                      type="color"
                      value={selectedLayer.stroke || '#ffffff'}
                      onChange={(e) => updateLayer(selectedLayer.id, { stroke: e.target.value })}
                      className="w-full h-7 rounded border border-border bg-transparent"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Stroke Width</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={selectedLayer.strokeWidth ?? 3}
                      onChange={(e) => updateLayer(selectedLayer.id, { strokeWidth: Number(e.target.value) })}
                      className="w-full h-7 rounded border border-border bg-background px-2 text-xs"
                    />
                  </label>
                </div>
              </div>
            )}

            {selectedLayer?.kind === 'text' && (
              <div className="p-2.5 rounded-xl border border-border/70 bg-background/60 space-y-2.5">
                <span className="font-bold text-[11px] block">Designer Typography</span>
                <textarea
                  rows={2}
                  value={selectedLayer.text || ''}
                  onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background p-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Font Size</span>
                    <input
                      type="number"
                      min={12}
                      max={180}
                      value={selectedLayer.fontSize || 48}
                      onChange={(e) => updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })}
                      className="w-full h-7 rounded border border-border bg-background px-2 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Text Color</span>
                    <input
                      type="color"
                      value={selectedLayer.textColor || '#ffffff'}
                      onChange={(e) => updateLayer(selectedLayer.id, { textColor: e.target.value })}
                      className="w-full h-7 rounded border border-border bg-transparent"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Badge Pill Fill</span>
                    <div className="flex gap-1">
                      <input
                        type="color"
                        value={selectedLayer.bgPillColor === 'transparent' ? '#06b6d4' : selectedLayer.bgPillColor || '#06b6d4'}
                        onChange={(e) => updateLayer(selectedLayer.id, { bgPillColor: e.target.value })}
                        className="flex-1 h-7 rounded border border-border bg-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => updateLayer(selectedLayer.id, { bgPillColor: 'transparent' })}
                        className="px-1.5 text-[9px] border border-border rounded hover:bg-secondary cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Alignment</span>
                    <select
                      value={selectedLayer.textAlign || 'center'}
                      onChange={(e) => updateLayer(selectedLayer.id, { textAlign: e.target.value as 'left' | 'center' | 'right' })}
                      className="w-full h-7 rounded border border-border bg-background px-1.5 text-xs"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            {selectedLayer && selectedLayer.kind !== 'vector' && selectedLayer.kind !== 'text' && (
              <div className="p-3 rounded-xl border border-border/60 bg-background/40 text-center space-y-2 text-muted-foreground">
                <p>Selected layer is a Raster / AI image. Use Vector/Text buttons above to add Illustrator shapes or Microsoft Designer headlines above it.</p>
                <button
                  type="button"
                  onClick={() => loadAiModels()}
                  className="inline-flex items-center gap-1 text-[10px] text-[#06b6d4] font-bold hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh AI Models
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
