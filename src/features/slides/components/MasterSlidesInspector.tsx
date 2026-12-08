import React, { useState } from 'react';
import {
  SlidersHorizontal,
  Palette,
  MessageSquare,
  Sparkles,
  Maximize2,
  X,
  Check,
  Trash2,
  Send,
} from 'lucide-react';
import { useMasterSlidesStore } from '../stores/useMasterSlidesStore';
import { SLIDE_THEMES } from '../slidesThemes';
import { toast } from 'sonner';

const INSPECTOR_COLORS = [
  '#ffffff',
  '#f8fafc',
  '#0f172a',
  '#1e293b',
  '#d24726',
  '#2563eb',
  '#4f46e5',
  '#059669',
  '#eab308',
  '#ec4899',
];

export const MasterSlidesInspector: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedElementId,
    inspectorTab,
    setInspectorTab,
    updateElement,
    updateElementStyle,
    applyThemeToAll,
    setSlideBackground,
    addComment,
    toggleResolveComment,
    deleteComment,
    startSlideshow,
  } = useMasterSlidesStore();

  const [commentDraft, setCommentDraft] = useState('');

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const currentSlide = currentTab?.slides.find((s) => s.id === currentTab.activeSlideId);
  const selectedEl = currentSlide?.elements.find((e) => e.id === selectedElementId) || null;

  const slideComments = currentTab
    ? currentTab.comments.filter((c) => c.slideId === currentSlide?.id)
    : [];

  return (
    <div className="flex shrink-0 z-20">
      {/* Expandable Docked Task Pane */}
      {inspectorTab !== 'none' && (
        <div className="w-64 border-l border-border/80 bg-card/95 backdrop-blur-md flex flex-col pb-8 overflow-y-auto shadow-xl">
          <div className="px-3 py-2.5 border-b border-border/60 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
              {inspectorTab === 'format'
                ? 'Format Object'
                : inspectorTab === 'design'
                ? 'Slide Design'
                : inspectorTab === 'animations'
                ? 'Animations'
                : 'Slide Comments'}
            </span>
            <button
              type="button"
              onClick={() => setInspectorTab('none')}
              className="p-1 rounded hover:bg-secondary text-muted-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* ── FORMAT OBJECT TAB ── */}
          {inspectorTab === 'format' && (
            <div className="p-3 space-y-4 text-xs">
              {!selectedEl ? (
                <div className="text-muted-foreground text-center py-8">
                  Click any text box, shape, chart, or table on the slide to customize its properties.
                </div>
              ) : (
                <>
                  <div>
                    <div className="text-[10.5px] font-bold uppercase text-muted-foreground mb-1.5">
                      Position & Dimensions
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'X', key: 'x' as const, val: selectedEl.x },
                        { label: 'Y', key: 'y' as const, val: selectedEl.y },
                        { label: 'W', key: 'width' as const, val: selectedEl.width },
                        { label: 'H', key: 'height' as const, val: selectedEl.height },
                      ].map((f) => (
                        <label key={f.key} className="flex items-center gap-1.5 bg-secondary/40 px-2 py-1 rounded border border-border/60">
                          <span className="text-muted-foreground font-mono w-3">{f.label}</span>
                          <input
                            type="number"
                            value={Math.round(f.val)}
                            onChange={(e) =>
                              updateElement(selectedEl.id, { [f.key]: Number(e.target.value) || 0 })
                            }
                            className="w-full bg-transparent outline-none font-mono text-right"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10.5px] font-bold uppercase text-muted-foreground mb-1.5">
                      Rotation & Opacity
                    </div>
                    <div className="space-y-2">
                      <label className="flex items-center justify-between gap-2">
                        <span>Rotation ({selectedEl.rotation || 0}°)</span>
                        <input
                          type="range"
                          min="0"
                          max="360"
                          value={selectedEl.rotation || 0}
                          onChange={(e) =>
                            updateElement(selectedEl.id, { rotation: Number(e.target.value) })
                          }
                          className="w-28 accent-[#d24726]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2">
                        <span>Opacity ({Math.round((selectedEl.style.opacity ?? 1) * 100)}%)</span>
                        <input
                          type="range"
                          min="0.1"
                          max="1"
                          step="0.05"
                          value={selectedEl.style.opacity ?? 1}
                          onChange={(e) =>
                            updateElementStyle(selectedEl.id, { opacity: Number(e.target.value) })
                          }
                          className="w-28 accent-[#d24726]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2">
                        <span>Corner ({selectedEl.style.borderRadius ?? 0}px)</span>
                        <input
                          type="range"
                          min="0"
                          max="48"
                          value={selectedEl.style.borderRadius ?? 0}
                          onChange={(e) =>
                            updateElementStyle(selectedEl.id, { borderRadius: Number(e.target.value) })
                          }
                          className="w-28 accent-[#d24726]"
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <div className="text-[10.5px] font-bold uppercase text-muted-foreground mb-1.5">
                      Fill Color
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {INSPECTOR_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateElementStyle(selectedEl.id, { backgroundColor: hex })}
                          className="h-6 rounded border border-border cursor-pointer hover:scale-105"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => updateElementStyle(selectedEl.id, { backgroundColor: undefined })}
                      className="mt-1.5 w-full py-1 rounded border border-border text-[11px] hover:bg-secondary cursor-pointer"
                    >
                      Transparent Fill
                    </button>
                  </div>

                  <div>
                    <div className="text-[10.5px] font-bold uppercase text-muted-foreground mb-1.5">
                      Drop Shadow
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(['none', 'sm', 'md', 'lg'] as const).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => updateElementStyle(selectedEl.id, { shadow: sh })}
                          className={`py-1 rounded border text-[11px] capitalize cursor-pointer ${
                            (selectedEl.style.shadow || 'none') === sh
                              ? 'border-[#d24726] bg-[#d24726]/10 text-[#d24726] font-bold'
                              : 'border-border hover:bg-secondary'
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── DESIGN / THEME TAB ── */}
          {inspectorTab === 'design' && (
            <div className="p-3 space-y-4 text-xs">
              <div className="text-[10.5px] font-bold uppercase text-muted-foreground">
                Deck Color Themes
              </div>
              <div className="space-y-2">
                {SLIDE_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => {
                      applyThemeToAll(th.id);
                      toast.success(`Applied "${th.name}"`);
                    }}
                    style={{ background: th.bgGradient || th.bgColor }}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                      currentTab?.themeId === th.id ? 'ring-2 ring-[#d24726]' : 'border-border'
                    }`}
                  >
                    <span className="font-bold text-xs" style={{ color: th.titleColor }}>
                      {th.name}
                    </span>
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: th.accentColor }} />
                  </button>
                ))}
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase text-muted-foreground mb-1.5">
                  Current Slide Custom Solid Fill
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {INSPECTOR_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSlideBackground({ mode: 'solid', color: hex, gradient: undefined })}
                      className="h-6 rounded border border-border cursor-pointer"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── ANIMATIONS SUMMARY TAB ── */}
          {inspectorTab === 'animations' && currentSlide && (
            <div className="p-3 space-y-3 text-xs">
              <div className="text-[10.5px] font-bold uppercase text-muted-foreground">
                Slide Animation Sequence
              </div>
              {currentSlide.elements.filter((e) => e.animation && e.animation !== 'none').length === 0 ? (
                <div className="text-muted-foreground text-center py-6">
                  No object entrance animations on this slide yet. Select an object and open the Animations tab.
                </div>
              ) : (
                currentSlide.elements
                  .filter((e) => e.animation && e.animation !== 'none')
                  .sort((a, b) => (a.animationOrder || 1) - (b.animationOrder || 1))
                  .map((el) => (
                    <div key={el.id} className="p-2 rounded-lg border border-border bg-secondary/30 flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-5 w-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {el.animationOrder || 1}
                        </span>
                        <div className="truncate">
                          <div className="font-semibold capitalize">{el.animation}</div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {el.text || el.chartTitle || el.type}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
              )}
            </div>
          )}

          {/* ── SLIDE COMMENTS TAB ── */}
          {inspectorTab === 'comments' && (
            <div className="p-3 flex-1 flex flex-col justify-between gap-3 text-xs">
              <div className="space-y-2">
                {slideComments.length === 0 ? (
                  <div className="text-muted-foreground text-center py-6">
                    No comments on this slide yet.
                  </div>
                ) : (
                  slideComments.map((cmt) => (
                    <div
                      key={cmt.id}
                      className={`p-2.5 rounded-xl border border-border ${
                        cmt.resolved ? 'opacity-60 bg-secondary/20' : 'bg-secondary/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                        <span className="font-bold text-foreground">{cmt.author}</span>
                        <span>{cmt.createdAt}</span>
                      </div>
                      <p className={cmt.resolved ? 'line-through' : ''}>{cmt.text}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => toggleResolveComment(cmt.id)}
                          className="text-[10px] text-emerald-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Check className="h-3 w-3" /> {cmt.resolved ? 'Reopen' : 'Resolve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteComment(cmt.id)}
                          className="text-[10px] text-rose-500 hover:underline flex items-center gap-0.5 cursor-pointer ml-auto"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentDraft.trim()) return;
                  addComment(commentDraft.trim());
                  setCommentDraft('');
                }}
                className="flex gap-1.5"
              >
                <input
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Add slide comment..."
                  className="flex-1 h-8 px-2.5 rounded-lg border border-border bg-background text-xs outline-none focus:border-[#d24726]"
                />
                <button
                  type="submit"
                  className="h-8 w-8 rounded-lg bg-[#d24726] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Slim WPS Presentation Right Quick Tool Strip */}
      <aside className="w-10 border-l border-border/70 bg-card/90 backdrop-blur-md flex flex-col items-center py-2 pb-10 gap-1.5 select-none shrink-0">
        {[
          { id: 'format' as const, icon: SlidersHorizontal, title: 'Format Object & Transform' },
          { id: 'design' as const, icon: Palette, title: 'Themes & Slide Background' },
          { id: 'animations' as const, icon: Sparkles, title: 'Animation Sequence Pane' },
          { id: 'comments' as const, icon: MessageSquare, title: 'Slide Review Comments' },
        ].map((item) => {
          const Icon = item.icon;
          const active = inspectorTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setInspectorTab(active ? 'none' : item.id)}
              title={item.title}
              className={`h-7 w-7 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                active
                  ? 'bg-[#d24726] text-white shadow-2xs'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}

        <div className="w-5 h-px bg-border/60 my-1" />

        <button
          type="button"
          onClick={() => startSlideshow(true, false)}
          className="h-7 w-7 rounded-md flex items-center justify-center text-[#d24726] hover:bg-secondary transition-all cursor-pointer"
          title="Quick Play From Current Slide"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </aside>
    </div>
  );
};
