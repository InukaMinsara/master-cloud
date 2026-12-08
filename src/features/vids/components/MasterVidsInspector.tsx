import React, { useState } from 'react';
import {
  Sliders,
  Gauge,
  Sparkles,
  Sun,
  Film,
  Trash2,
  Copy,
} from 'lucide-react';
import { useMasterVidsStore } from '../stores/useMasterVidsStore';
import { FILTER_PRESET_INFO } from '../vidsEngine';
import { VidsFilterPreset, VidsTextAnimation, VidsTransitionType } from '../types';

type InspectorSubTab = 'basic' | 'color' | 'audio-speed' | 'effects';

export const MasterVidsInspector: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedClipId,
    setFps,
    updateClipProps,
    updateClipTransform,
    updateClipColor,
    duplicateClip,
    deleteClip,
  } = useMasterVidsStore();

  const [tab, setTab] = useState<InspectorSubTab>('basic');

  const proj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  if (!proj) return null;

  const clip = selectedClipId ? proj.clips.find((c) => c.id === selectedClipId) || null : null;

  return (
    <aside className="w-[272px] border-l border-border bg-card/95 flex flex-col shrink-0 select-none z-20">
      <div className="p-2 border-b border-border/60 bg-secondary/20 flex items-center gap-1">
        {(
          [
            { id: 'basic', label: 'Basic', icon: <Sliders className="h-3 w-3" /> },
            { id: 'color', label: 'Color', icon: <Sun className="h-3 w-3" /> },
            { id: 'audio-speed', label: 'Speed', icon: <Gauge className="h-3 w-3" /> },
            { id: 'effects', label: 'Trans.', icon: <Sparkles className="h-3 w-3" /> },
          ] as Array<{ id: InspectorSubTab; label: string; icon: React.ReactNode }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#06b6d4] text-slate-950 font-bold'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {!clip ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Film className="h-4 w-4 text-[#06b6d4]" />
              <span>Project Properties</span>
            </div>
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between p-2.5 rounded-xl border border-border bg-background/60">
                <span className="text-muted-foreground">Total Clips</span>
                <span className="font-bold">{proj.clips.length}</span>
              </div>
              <div className="flex justify-between p-2.5 rounded-xl border border-border bg-background/60">
                <span className="text-muted-foreground">Aspect Ratio</span>
                <span className="font-bold">{proj.aspectRatio}</span>
              </div>
              <div className="space-y-1 pt-1">
                <span className="text-muted-foreground font-semibold">Frame Rate (FPS)</span>
                <div className="grid grid-cols-3 gap-1">
                  {([24, 30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFps(f)}
                      className={`py-1.5 rounded-lg border font-mono font-bold cursor-pointer ${
                        proj.fps === f
                          ? 'border-[#06b6d4] bg-[#06b6d4]/15 text-[#06b6d4]'
                          : 'border-border hover:bg-secondary'
                      }`}
                    >
                      {f}fps
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Click any video, text, sticker, or audio clip on the timeline to edit transform, speed, color LUTs, and transitions.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-[#06b6d4]">{clip.type} clip</div>
                <div className="font-bold truncate">{clip.name}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => duplicateClip(clip.id)}
                  className="p-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
                  title="Duplicate Clip"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteClip(clip.id)}
                  className="p-1.5 rounded-lg border border-border hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                  title="Delete Clip"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {tab === 'basic' && (
              <div className="space-y-3 border-t border-border/60 pt-3">
                {clip.type === 'text' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-muted-foreground">Caption Text</span>
                      <textarea
                        rows={3}
                        value={clip.text || ''}
                        onChange={(e) => updateClipProps(clip.id, { text: e.target.value, name: e.target.value.slice(0, 22) })}
                        className="w-full rounded-lg border border-border bg-background p-2 text-xs font-semibold"
                      />
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[10px] text-muted-foreground">Size</span>
                        <input
                          type="number"
                          min={16}
                          max={120}
                          value={clip.fontSize || 48}
                          onChange={(e) => updateClipProps(clip.id, { fontSize: Number(e.target.value) || 48 })}
                          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] text-muted-foreground">Text</span>
                        <input
                          type="color"
                          value={clip.textColor || '#ffffff'}
                          onChange={(e) => updateClipProps(clip.id, { textColor: e.target.value })}
                          className="w-full h-7 rounded border border-border bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] text-muted-foreground">Pill Bg</span>
                        <input
                          type="color"
                          value={clip.bgColor && clip.bgColor.startsWith('#') ? clip.bgColor : '#06b6d4'}
                          onChange={(e) => updateClipProps(clip.id, { bgColor: e.target.value })}
                          className="w-full h-7 rounded border border-border bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[10px] text-muted-foreground">Text Animation</span>
                      <select
                        value={clip.textAnimation || 'none'}
                        onChange={(e) => updateClipProps(clip.id, { textAnimation: e.target.value as VidsTextAnimation })}
                        className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
                      >
                        <option value="none">None</option>
                        <option value="fade">Fade In</option>
                        <option value="pop">CapCut Pop In</option>
                        <option value="slide-up">Slide Up</option>
                        <option value="typewriter">Typewriter</option>
                      </select>
                    </label>
                  </>
                )}

                {clip.type !== 'audio' && (
                  <>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-muted-foreground">Scale</span>
                        <span className="font-mono">{Math.round(clip.transform.scale * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={2.5}
                        step={0.05}
                        value={clip.transform.scale}
                        onChange={(e) => updateClipTransform(clip.id, { scale: Number(e.target.value) })}
                        className="w-full accent-cyan-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-muted-foreground">Opacity</span>
                        <span className="font-mono">{Math.round(clip.transform.opacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={clip.transform.opacity}
                        onChange={(e) => updateClipTransform(clip.id, { opacity: Number(e.target.value) })}
                        className="w-full accent-cyan-500"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <label className="rounded border border-border px-2 py-1 text-[10px]">
                        <span className="text-muted-foreground block">Pos X</span>
                        <input
                          type="number"
                          value={Math.round(clip.transform.x)}
                          onChange={(e) => updateClipTransform(clip.id, { x: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono focus:outline-none"
                        />
                      </label>
                      <label className="rounded border border-border px-2 py-1 text-[10px]">
                        <span className="text-muted-foreground block">Pos Y</span>
                        <input
                          type="number"
                          value={Math.round(clip.transform.y)}
                          onChange={(e) => updateClipTransform(clip.id, { y: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono focus:outline-none"
                        />
                      </label>
                      <label className="rounded border border-border px-2 py-1 text-[10px]">
                        <span className="text-muted-foreground block">Rot°</span>
                        <input
                          type="number"
                          value={Math.round(clip.transform.rotation)}
                          onChange={(e) => updateClipTransform(clip.id, { rotation: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono focus:outline-none"
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'color' && (
              <div className="space-y-3 border-t border-border/60 pt-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground">Color LUT Preset</span>
                  <select
                    value={clip.color.filterPreset}
                    onChange={(e) => updateClipColor(clip.id, { filterPreset: e.target.value as VidsFilterPreset })}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                  >
                    {(Object.keys(FILTER_PRESET_INFO) as VidsFilterPreset[]).map((k) => (
                      <option key={k} value={k}>
                        {FILTER_PRESET_INFO[k].label}
                      </option>
                    ))}
                  </select>
                </label>

                {[
                  { key: 'brightness' as const, label: 'Brightness', min: -50, max: 50 },
                  { key: 'contrast' as const, label: 'Contrast', min: -50, max: 50 },
                  { key: 'saturation' as const, label: 'Saturation', min: -100, max: 100 },
                ].map((sl) => (
                  <div key={sl.key}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-muted-foreground">{sl.label}</span>
                      <span className="font-mono">{clip.color[sl.key]}</span>
                    </div>
                    <input
                      type="range"
                      min={sl.min}
                      max={sl.max}
                      value={clip.color[sl.key]}
                      onChange={(e) => updateClipColor(clip.id, { [sl.key]: Number(e.target.value) })}
                      className="w-full accent-cyan-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {tab === 'audio-speed' && (
              <div className="space-y-3 border-t border-border/60 pt-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-muted-foreground">Playback Speed</span>
                    <span className="font-mono font-bold text-[#06b6d4]">{clip.speed}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={4}
                    step={0.05}
                    value={clip.speed}
                    onChange={(e) => updateClipProps(clip.id, { speed: Number(e.target.value) })}
                    className="w-full accent-cyan-500"
                  />
                  <div className="grid grid-cols-4 gap-1 pt-1">
                    {[0.5, 1, 1.5, 2].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => updateClipProps(clip.id, { speed: sp })}
                        className={`py-1 rounded border text-[10px] font-mono cursor-pointer ${
                          clip.speed === sp ? 'border-[#06b6d4] bg-[#06b6d4]/15 font-bold' : 'border-border'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-muted-foreground">Volume</span>
                    <span className="font-mono">{Math.round(clip.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={clip.volume}
                    onChange={(e) => updateClipProps(clip.id, { volume: Number(e.target.value) })}
                    className="w-full accent-cyan-500"
                  />
                </div>
              </div>
            )}

            {tab === 'effects' && (
              <div className="space-y-3 border-t border-border/60 pt-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground">Entrance Transition</span>
                  <select
                    value={clip.transitionIn.type}
                    onChange={(e) =>
                      updateClipProps(clip.id, {
                        transitionIn: { ...clip.transitionIn, type: e.target.value as VidsTransitionType },
                      })
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                  >
                    <option value="none">Cut (None)</option>
                    <option value="fade">Crossfade</option>
                    <option value="slide-left">Slide Whip</option>
                    <option value="zoom-in">Zoom Pop</option>
                    <option value="wipe">Linear Wipe</option>
                  </select>
                </label>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-muted-foreground">Transition Duration</span>
                    <span className="font-mono">{clip.transitionIn.durationSec}s</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={clip.transitionIn.durationSec || 0.45}
                    onChange={(e) =>
                      updateClipProps(clip.id, {
                        transitionIn: { ...clip.transitionIn, durationSec: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-cyan-500"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
