import React, { useRef } from 'react';
import {
  Film,
  Music,
  Type,
  Smile,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Plus,
  CircleDot,
  Wand2,
} from 'lucide-react';
import { useMasterVidsStore } from '../stores/useMasterVidsStore';
import { FILTER_PRESET_INFO } from '../vidsEngine';
import { VIDS_STICKERS } from '../vidsTemplates';
import { VidsAssetTab, VidsFilterPreset, VidsTransitionType } from '../types';
import { toast } from 'sonner';

const LEFT_RAILS: Array<{ id: VidsAssetTab; label: string; icon: React.ReactNode }> = [
  { id: 'media', label: 'Media', icon: <Film className="h-4 w-4" /> },
  { id: 'audio', label: 'Audio', icon: <Music className="h-4 w-4" /> },
  { id: 'text', label: 'Text', icon: <Type className="h-4 w-4" /> },
  { id: 'stickers', label: 'Stickers', icon: <Smile className="h-4 w-4" /> },
  { id: 'filters', label: 'Filters', icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: 'transitions', label: 'Trans.', icon: <Sparkles className="h-4 w-4" /> },
];

const TEXT_PRESETS = [
  { label: 'Default Title', text: 'Your Headline Here', fontSize: 52, textColor: '#ffffff', bgColor: 'transparent', animation: 'fade' as const },
  { label: 'Cyan Shorts Hook', text: 'WATCH THIS FIRST', fontSize: 54, textColor: '#0f172a', bgColor: '#06b6d4', animation: 'pop' as const },
  { label: 'Yellow Viral Tag', text: '3 PRO TIPS FOR 2027', fontSize: 56, textColor: '#0f172a', bgColor: '#fde047', animation: 'pop' as const },
  { label: 'Dark Subtitle Pill', text: 'Synced crisp captions below', fontSize: 36, textColor: '#ffffff', bgColor: 'rgba(15, 23, 42, 0.88)', animation: 'slide-up' as const },
  { label: 'Typewriter Reveal', text: 'Typing kinetic intro...', fontSize: 44, textColor: '#38bdf8', bgColor: 'rgba(9, 13, 22, 0.78)', animation: 'typewriter' as const },
];

const TRANSITIONS: Array<{ type: VidsTransitionType; label: string; desc: string }> = [
  { type: 'none', label: 'Cut (None)', desc: 'Instant hard frame cut' },
  { type: 'fade', label: 'Crossfade', desc: 'Smooth opacity dissolve' },
  { type: 'slide-left', label: 'Slide Whip', desc: 'Slide entrance from right' },
  { type: 'zoom-in', label: 'Zoom Pop', desc: 'CapCut energetic zoom-in' },
  { type: 'wipe', label: 'Linear Wipe', desc: 'Clean horizontal reveal' },
];

export const MasterVidsAssetPanel: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    activeAssetTab,
    setActiveAssetTab,
    tabs,
    activeTabId,
    importMediaFile,
    addAssetToTimeline,
    addTextClip,
    addStickerClip,
    generateAutoCaptions,
    applyFilterPresetToSelected,
    applyTransitionToSelected,
    setIsRecorderOpen,
  } = useMasterVidsStore();

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  if (!proj) return null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    for (const file of files) {
      const asset = await importMediaFile(file);
      addAssetToTimeline(asset.id);
      toast.success(`Imported "${asset.name}" (${asset.durationSec}s)`);
    }
    e.target.value = '';
  };

  const visualAssets = proj.assets.filter((a) => a.kind !== 'audio');
  const audioAssets = proj.assets.filter((a) => a.kind === 'audio');

  return (
    <div className="flex border-r border-border bg-card/95 shrink-0 select-none z-20">
      {/* Narrow CapCut Category Icon Rail */}
      <div className="w-16 border-r border-border/60 bg-secondary/30 flex flex-col items-center py-2 gap-1.5">
        {LEFT_RAILS.map((rail) => {
          const active = activeAssetTab === rail.id;
          return (
            <button
              key={rail.id}
              type="button"
              onClick={() => setActiveAssetTab(rail.id)}
              className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                active
                  ? 'bg-[#06b6d4]/15 text-[#06b6d4] font-bold'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
              }`}
            >
              {rail.icon}
              <span className="text-[9px]">{rail.label}</span>
            </button>
          );
        })}
      </div>

      {/* Expanded Asset Content Drawer */}
      <div className="w-60 flex flex-col bg-card/90 overflow-hidden">
        <div className="px-3 py-2 border-b border-border/60 text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
          <span>{LEFT_RAILS.find((r) => r.id === activeAssetTab)?.label}</span>
          {activeAssetTab === 'media' && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[10px] font-bold text-[#06b6d4] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Upload className="h-3 w-3" /> Import
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,image/*,audio/*"
          className="hidden"
          onChange={handleUpload}
        />

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 text-xs">
          {activeAssetTab === 'media' && (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 rounded-xl border border-dashed border-[#06b6d4]/50 hover:bg-[#06b6d4]/10 flex flex-col items-center justify-center gap-1 text-[#06b6d4] font-semibold cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span className="text-[10px]">Upload Media</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsRecorderOpen(true)}
                  className="p-2.5 rounded-xl border border-dashed border-rose-500/50 hover:bg-rose-500/10 flex flex-col items-center justify-center gap-1 text-rose-500 font-semibold cursor-pointer"
                >
                  <CircleDot className="h-4 w-4" />
                  <span className="text-[10px]">Record Clip</span>
                </button>
              </div>

              <div className="text-[10px] font-bold text-muted-foreground uppercase pt-1">
                Project Clips ({visualAssets.length})
              </div>
              <div className="grid grid-cols-2 gap-2">
                {visualAssets.map((asset) => (
                  <div
                    key={asset.id}
                    onClick={() => {
                      addAssetToTimeline(asset.id);
                      toast.success(`Added "${asset.name}" to timeline`);
                    }}
                    className="group relative rounded-xl border border-border/70 bg-background/80 hover:border-[#06b6d4] overflow-hidden cursor-pointer transition-all"
                  >
                    <div
                      className="h-16 flex items-center justify-center relative"
                      style={{
                        background:
                          asset.accentColor
                            ? `linear-gradient(135deg, #090d16, ${asset.accentColor})`
                            : '#1e293b',
                      }}
                    >
                      {asset.kind === 'image' && asset.srcUrl ? (
                        <img src={asset.srcUrl} alt={asset.name} className="w-full h-full object-cover" />
                      ) : (
                        <Film className="h-5 w-5 text-white/80" />
                      )}
                      <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-black/75 text-[9px] font-mono text-white">
                        {asset.durationSec.toFixed(1)}s
                      </span>
                      <span className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 h-5 w-5 rounded-full bg-[#06b6d4] text-slate-950 flex items-center justify-center shadow">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div className="p-1.5 text-[10px] font-medium truncate">{asset.name}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeAssetTab === 'audio' && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2 rounded-xl border border-dashed border-[#06b6d4]/50 text-[#06b6d4] font-semibold hover:bg-[#06b6d4]/10 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" /> Import Audio (.mp3 / .wav)
              </button>
              <div className="space-y-1.5 pt-1">
                {audioAssets.map((au) => (
                  <div
                    key={au.id}
                    onClick={() => {
                      addAssetToTimeline(au.id);
                      toast.success(`Added audio track "${au.name}"`);
                    }}
                    className="p-2.5 rounded-xl border border-border/70 bg-background/70 hover:border-[#06b6d4] cursor-pointer space-y-1.5 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Music className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span className="font-semibold truncate text-[11px]">{au.name}</span>
                      </div>
                      <Plus className="h-3.5 w-3.5 text-[#06b6d4] opacity-70 group-hover:opacity-100 shrink-0" />
                    </div>
                    <div className="flex items-end gap-[2px] h-4 opacity-70">
                      {(au.waveform || []).slice(0, 28).map((v, i) => (
                        <div
                          key={i}
                          className="flex-1 bg-emerald-400/70 rounded-t-xs"
                          style={{ height: `${Math.round(v * 100)}%` }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeAssetTab === 'text' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const n = generateAutoCaptions();
                  if (n > 0) toast.success(`Generated ${n} synced auto-caption(s)`);
                  else toast.error('Add video clips first to auto-caption');
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#06b6d4] to-[#0891b2] text-slate-950 font-extrabold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Auto-Generate Captions</span>
              </button>

              <div className="space-y-1.5 pt-1">
                {TEXT_PRESETS.map((tp) => (
                  <button
                    key={tp.label}
                    type="button"
                    onClick={() => {
                      addTextClip(tp.text, tp);
                      toast.success(`Added "${tp.label}" at playhead`);
                    }}
                    className="w-full p-2.5 rounded-xl border border-border/70 bg-background/70 hover:border-[#06b6d4] text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[11px]">{tp.label}</span>
                      <Plus className="h-3.5 w-3.5 text-[#06b6d4]" />
                    </div>
                    <div
                      className="text-[11px] px-2 py-1 rounded truncate font-bold"
                      style={{ color: tp.textColor, backgroundColor: tp.bgColor === 'transparent' ? '#1e293b' : tp.bgColor }}
                    >
                      {tp.text}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {activeAssetTab === 'stickers' && (
            <div className="grid grid-cols-2 gap-2">
              {VIDS_STICKERS.map((st) => (
                <button
                  key={st.label}
                  type="button"
                  onClick={() => {
                    addStickerClip(st.emoji, st.label);
                    toast.success(`Added sticker ${st.emoji}`);
                  }}
                  className="p-3 rounded-xl border border-border/70 bg-background/70 hover:border-[#06b6d4] flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span className="text-2xl">{st.emoji}</span>
                  <span className="text-[10px] font-semibold">{st.label}</span>
                </button>
              ))}
            </div>
          )}

          {activeAssetTab === 'filters' && (
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(FILTER_PRESET_INFO) as VidsFilterPreset[]).map((preset) => {
                const info = FILTER_PRESET_INFO[preset];
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      applyFilterPresetToSelected(preset);
                      toast.success(`Applied "${info.label}" LUT`);
                    }}
                    className="p-2 rounded-xl border border-border/70 bg-background/70 hover:border-[#06b6d4] text-left space-y-1.5 cursor-pointer"
                  >
                    <div
                      className="h-12 rounded-lg bg-gradient-to-br from-cyan-500 via-indigo-600 to-pink-500"
                      style={{ filter: info.cssFilter }}
                    />
                    <div className="text-[10px] font-bold truncate">{info.label}</div>
                  </button>
                );
              })}
            </div>
          )}

          {activeAssetTab === 'transitions' && (
            <div className="space-y-1.5">
              {TRANSITIONS.map((tr) => (
                <button
                  key={tr.type}
                  type="button"
                  onClick={() => {
                    applyTransitionToSelected(tr.type);
                    toast.success(`Set entrance transition: ${tr.label}`);
                  }}
                  className="w-full p-2.5 rounded-xl border border-border/70 bg-background/70 hover:border-[#06b6d4] text-left flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-[11px]">{tr.label}</div>
                    <div className="text-[10px] text-muted-foreground">{tr.desc}</div>
                  </div>
                  <Sparkles className="h-3.5 w-3.5 text-[#06b6d4]" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
