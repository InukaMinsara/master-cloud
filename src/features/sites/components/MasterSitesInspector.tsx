import React from 'react';
import {
  Sliders,
  Globe,
  Plus,
  Trash2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { genSiteId, SITE_THEMES } from '../sitesThemes';
import { DRAW_TEMPLATES } from '@/features/draw/drawTemplates';
import { SiteNavLayout, SiteSectionTone } from '../types';

export const MasterSitesInspector: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedSectionId,
    selectSection,
    updateSiteMeta,
    updateSection,
    updateSectionProps,
    modeView,
  } = useMasterSitesStore();

  if (modeView === 'preview') return null;

  const activeSite = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = activeSite?.pages.find((p) => p.id === activeSite.activePageId) || activeSite?.pages[0];
  if (!activeSite || !activePage) return null;

  const section = selectedSectionId
    ? activePage.sections.find((s) => s.id === selectedSectionId) || null
    : null;

  return (
    <aside className="w-[290px] border-l border-border bg-card/95 backdrop-blur-sm flex flex-col shrink-0 select-none z-20">
      <div className="px-3 py-2 border-b border-border/60 bg-secondary/20 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
          {section ? (
            <>
              <Sliders className="h-3.5 w-3.5 text-[#0891b2]" />
              <span>{section.label}</span>
            </>
          ) : (
            <>
              <Globe className="h-3.5 w-3.5 text-[#0891b2]" />
              <span>Site & SEO Settings</span>
            </>
          )}
        </div>
        {section && (
          <button
            type="button"
            onClick={() => selectSection(null)}
            className="text-[11px] font-semibold text-[#0891b2] hover:underline cursor-pointer"
          >
            Site Settings
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {!section ? (
          /* Global Site, Navigation, Theme & SEO Settings */
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Website Title</span>
                <input
                  value={activeSite.title}
                  onChange={(e) => updateSiteMeta({ title: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Published URL Slug</span>
                <div className="flex items-center rounded-lg border border-border bg-background overflow-hidden">
                  <span className="px-2 py-1.5 bg-secondary/60 text-[10px] font-mono text-muted-foreground border-r border-border">
                    master.site/
                  </span>
                  <input
                    value={activeSite.slug}
                    onChange={(e) =>
                      updateSiteMeta({
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      })
                    }
                    className="flex-1 px-2 py-1.5 text-xs font-mono bg-transparent focus:outline-none"
                  />
                </div>
              </label>

              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Favicon Emblem</span>
                <div className="flex gap-1.5">
                  {['🌐', '🚀', '⚡', '☁️', '📘', '✨'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => updateSiteMeta({ faviconEmoji: em })}
                      className={`h-8 w-8 rounded-lg border text-sm cursor-pointer ${
                        activeSite.faviconEmoji === em
                          ? 'border-[#0891b2] bg-cyan-500/15'
                          : 'border-border hover:bg-secondary'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Navigation Layout
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'top', label: 'Top Header' },
                    { id: 'sidebar', label: 'Wiki Side' },
                    { id: 'minimal', label: 'Minimal' },
                  ] as Array<{ id: SiteNavLayout; label: string }>
                ).map((nav) => (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => updateSiteMeta({ navLayout: nav.id })}
                    className={`py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                      activeSite.navLayout === nav.id
                        ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-semibold'
                        : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {nav.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Site Theme Palette
              </div>
              <div className="space-y-1.5">
                {SITE_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => updateSiteMeta({ themeId: th.id })}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl border text-left cursor-pointer ${
                      activeSite.themeId === th.id
                        ? 'border-[#0891b2] bg-cyan-500/10 font-semibold'
                        : 'border-border/70 hover:bg-secondary/60'
                    }`}
                  >
                    <span className="truncate">{th.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: th.bgColor }} />
                      <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: th.primaryColor }} />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                SEO & Footer
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] text-muted-foreground">SEO Meta Description</span>
                <textarea
                  rows={2}
                  value={activeSite.seoDescription}
                  onChange={(e) => updateSiteMeta({ seoDescription: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background p-2 text-xs resize-none"
                />
              </label>
              <label className="flex items-center justify-between py-1 cursor-pointer">
                <span>Show Global Footer</span>
                <input
                  type="checkbox"
                  checked={activeSite.showFooter}
                  onChange={(e) => updateSiteMeta({ showFooter: e.target.checked })}
                  className="accent-cyan-600"
                />
              </label>
              {activeSite.showFooter && (
                <input
                  value={activeSite.footerText}
                  onChange={(e) => updateSiteMeta({ footerText: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                />
              )}
            </div>
          </div>
        ) : (
          /* Selected Section Properties */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                Section Style
              </span>
              <button
                type="button"
                onClick={() => updateSection(section.id, { visible: section.visible === false ? true : false })}
                className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {section.visible === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{section.visible === false ? 'Hidden' : 'Visible'}</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(['surface', 'subtle', 'accent', 'contrast'] as SiteSectionTone[]).map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => updateSectionProps(section.id, { tone })}
                  className={`py-1 rounded-lg border text-[10px] capitalize cursor-pointer ${
                    (section.props.tone || 'surface') === tone
                      ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-bold'
                      : 'border-border hover:bg-secondary'
                  }`}
                >
                  {tone}
                </button>
              ))}
            </div>

            {section.type !== 'divider' && (
              <div className="space-y-2.5 border-t border-border/60 pt-3">
                {section.props.eyebrow !== undefined && (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-muted-foreground">Eyebrow / Badge</span>
                    <input
                      value={section.props.eyebrow || ''}
                      onChange={(e) => updateSectionProps(section.id, { eyebrow: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] text-muted-foreground">Heading</span>
                  <input
                    value={section.props.heading || ''}
                    onChange={(e) => updateSectionProps(section.id, { heading: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                  />
                </label>

                {section.type === 'rich-text' ? (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-muted-foreground">Article Paragraphs</span>
                    <textarea
                      rows={5}
                      value={section.props.body || ''}
                      onChange={(e) => updateSectionProps(section.id, { body: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background p-2 text-xs"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-muted-foreground">Subheading / Summary</span>
                    <textarea
                      rows={3}
                      value={section.props.subheading || ''}
                      onChange={(e) => updateSectionProps(section.id, { subheading: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background p-2 text-xs resize-none"
                    />
                  </label>
                )}

                {section.type === 'embed-diagram' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-muted-foreground">Master Draw Source Diagram</span>
                    <select
                      value={section.props.embedTemplateId || 'cloud-architecture'}
                      onChange={(e) => updateSectionProps(section.id, { embedTemplateId: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
                    >
                      {DRAW_TEMPLATES.filter((t) => t.id !== 'blank-canvas').map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {(section.type === 'hero' || section.type === 'media-split' || section.type === 'cta-banner' || section.type === 'embed-form') && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[10px] text-muted-foreground">Primary Button</span>
                      <input
                        value={section.props.primaryCtaLabel || ''}
                        onChange={(e) => updateSectionProps(section.id, { primaryCtaLabel: e.target.value })}
                        className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                      />
                    </label>
                    {section.type !== 'embed-form' && (
                      <label className="block space-y-1">
                        <span className="text-[10px] text-muted-foreground">Link Page Slug</span>
                        <select
                          value={section.props.primaryCtaTarget || 'home'}
                          onChange={(e) => updateSectionProps(section.id, { primaryCtaTarget: e.target.value })}
                          className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                        >
                          {activeSite.pages.map((pg) => (
                            <option key={pg.id} value={pg.slug}>
                              /{pg.slug} ({pg.title})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                {(section.type === 'features' || section.type === 'metrics' || section.type === 'pricing' || section.type === 'team') && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-muted-foreground">Grid Columns</span>
                    <div className="flex gap-1">
                      {([2, 3, 4] as const).map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => updateSectionProps(section.id, { columns: col })}
                          className={`px-2.5 py-0.5 rounded border cursor-pointer ${
                            (section.props.columns || 3) === col
                              ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-bold'
                              : 'border-border'
                          }`}
                        >
                          {col}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Repeatable Items Editor (Cards / Metrics / Pricing / FAQ / Form Fields) */}
            {Array.isArray(section.props.items) && (
              <div className="space-y-2 border-t border-border/60 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-muted-foreground">
                    Items ({section.props.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSectionProps(section.id, {
                        items: [
                          ...(section.props.items || []),
                          {
                            id: genSiteId('item'),
                            title: section.type === 'pricing' ? 'Custom' : 'New Block Item',
                            price: section.type === 'pricing' ? '$49' : undefined,
                            description: 'Describe key highlights here.',
                          },
                        ],
                      })
                    }
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#0891b2] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add Item
                  </button>
                </div>

                <div className="space-y-2">
                  {section.props.items.map((it, idx) => (
                    <div key={it.id} className="p-2.5 rounded-xl border border-border/70 bg-background space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <input
                          value={it.title}
                          onChange={(e) => {
                            const next = [...(section.props.items || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateSectionProps(section.id, { items: next });
                          }}
                          className="flex-1 text-xs font-semibold bg-transparent border-b border-border/50 pb-0.5 focus:outline-none focus:border-[#0891b2]"
                        />
                        {(section.props.items || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = (section.props.items || []).filter((x) => x.id !== it.id);
                              updateSectionProps(section.id, { items: next });
                            }}
                            className="p-1 text-muted-foreground hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {section.type === 'pricing' && (
                        <input
                          value={it.price || ''}
                          onChange={(e) => {
                            const next = [...(section.props.items || [])];
                            next[idx] = { ...next[idx], price: e.target.value };
                            updateSectionProps(section.id, { items: next });
                          }}
                          placeholder="$19"
                          className="w-full text-[11px] font-mono rounded border border-border px-2 py-0.5 bg-secondary/20"
                        />
                      )}
                      <textarea
                        rows={2}
                        value={it.description}
                        onChange={(e) => {
                          const next = [...(section.props.items || [])];
                          next[idx] = { ...next[idx], description: e.target.value };
                          updateSectionProps(section.id, { items: next });
                        }}
                        className="w-full text-[11px] text-muted-foreground rounded border border-border px-2 py-1 bg-background resize-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
