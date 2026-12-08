import React, { useState } from 'react';
import {
  LayoutTemplate,
  Sparkles,
  Grid,
  BarChart3,
  FileText,
  Columns,
  CreditCard,
  HelpCircle,
  Users,
  CheckSquare,
  Palette,
  Megaphone,
  Minus,
  Plus,
  Copy,
  Trash2,
  Eye,
  EyeOff,
  File,
} from 'lucide-react';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { SiteSectionType } from '../types';

const SECTION_BLOCKS: Array<{
  group: string;
  items: Array<{ type: SiteSectionType; label: string; desc: string; icon: React.ReactNode }>;
}> = [
  {
    group: 'Hero & Layout',
    items: [
      { type: 'hero', label: 'Hero Banner', desc: 'Headline + dual CTAs', icon: <Sparkles className="h-4 w-4 text-[#0891b2]" /> },
      { type: 'features', label: 'Feature Grid', desc: '2–4 responsive cards', icon: <Grid className="h-4 w-4 text-sky-500" /> },
      { type: 'media-split', label: 'Split Showcase', desc: 'Copy + visual showcase', icon: <Columns className="h-4 w-4 text-indigo-500" /> },
      { type: 'rich-text', label: 'Rich Article', desc: 'Longform copy section', icon: <FileText className="h-4 w-4 text-emerald-500" /> },
    ],
  },
  {
    group: 'Commerce & Social',
    items: [
      { type: 'metrics', label: 'KPI Metrics', desc: 'Big impact counters', icon: <BarChart3 className="h-4 w-4 text-cyan-500" /> },
      { type: 'pricing', label: 'Pricing Tiers', desc: 'Multi-plan comparison', icon: <CreditCard className="h-4 w-4 text-amber-500" /> },
      { type: 'faq', label: 'FAQ Accordion', desc: 'Interactive Q&A list', icon: <HelpCircle className="h-4 w-4 text-violet-500" /> },
      { type: 'team', label: 'Team Grid', desc: 'Members & speakers', icon: <Users className="h-4 w-4 text-pink-500" /> },
      { type: 'cta-banner', label: 'CTA Banner', desc: 'Full-contrast banner', icon: <Megaphone className="h-4 w-4 text-rose-500" /> },
      { type: 'divider', label: 'Divider', desc: 'Clean horizontal line', icon: <Minus className="h-4 w-4 text-muted-foreground" /> },
    ],
  },
  {
    group: 'Master Suite Embeds',
    items: [
      { type: 'embed-form', label: 'Master Form Embed', desc: 'Interactive lead/contact form', icon: <CheckSquare className="h-4 w-4 text-[#7c3aed]" /> },
      { type: 'embed-diagram', label: 'Master Draw SVG', desc: 'Live architecture diagram', icon: <Palette className="h-4 w-4 text-[#ec4899]" /> },
    ],
  },
];

export const MasterSitesLeftPanel: React.FC = () => {
  const {
    leftTab,
    setLeftTab,
    tabs,
    activeTabId,
    selectedSectionId,
    addSection,
    switchPage,
    addPage,
    duplicatePage,
    deletePage,
    updatePageMeta,
    modeView,
  } = useMasterSitesStore();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  if (modeView === 'preview') return null;

  const activeSite = tabs.find((t) => t.id === activeTabId) || tabs[0];
  if (!activeSite) return null;

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      updatePageMeta(renamingId, {
        title: renameDraft.trim(),
        slug: renameDraft
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'page',
      });
    }
    setRenamingId(null);
  };

  return (
    <aside className="w-64 border-r border-border bg-card/95 backdrop-blur-sm flex flex-col shrink-0 select-none z-20">
      {/* Switch Tabs: Insert | Pages */}
      <div className="p-2 border-b border-border/60 grid grid-cols-2 gap-1 bg-secondary/20">
        <button
          type="button"
          onClick={() => setLeftTab('insert')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            leftTab === 'insert'
              ? 'bg-[#0891b2] text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          }`}
        >
          <LayoutTemplate className="h-3.5 w-3.5" />
          <span>Insert</span>
        </button>
        <button
          type="button"
          onClick={() => setLeftTab('pages')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            leftTab === 'pages'
              ? 'bg-[#0891b2] text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          }`}
        >
          <File className="h-3.5 w-3.5" />
          <span>Pages ({activeSite.pages.length})</span>
        </button>
      </div>

      {leftTab === 'insert' ? (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {SECTION_BLOCKS.map((grp) => (
            <div key={grp.group} className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                {grp.group}
              </div>
              <div className="space-y-1">
                {grp.items.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addSection(item.type, selectedSectionId)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-border/60 bg-background/80 hover:border-[#0891b2] hover:bg-cyan-500/5 text-left transition-all cursor-pointer group"
                  >
                    <div className="p-1.5 rounded-lg bg-secondary/70 group-hover:bg-background shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">{item.label}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{item.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            {activeSite.pages.map((pg) => {
              const isActive = pg.id === activeSite.activePageId;
              return (
                <div
                  key={pg.id}
                  onClick={() => switchPage(pg.id)}
                  onDoubleClick={() => {
                    setRenamingId(pg.id);
                    setRenameDraft(pg.title);
                  }}
                  className={`group rounded-xl border p-2.5 cursor-pointer transition-all ${
                    isActive
                      ? 'border-[#0891b2] bg-cyan-500/10 shadow-xs'
                      : 'border-border/60 bg-background/70 hover:bg-secondary/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    {renamingId === pg.id ? (
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename();
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        className="w-full text-xs px-1.5 py-0.5 rounded border border-[#0891b2] bg-background focus:outline-none"
                      />
                    ) : (
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{pg.title}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">/{pg.slug}</div>
                      </div>
                    )}
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => updatePageMeta(pg.id, { showInNav: !pg.showInNav })}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                        title={pg.showInNav ? 'Hide from Nav Bar' : 'Show in Nav Bar'}
                      >
                        {pg.showInNav ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePage(pg.id)}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Duplicate Page"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      {activeSite.pages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deletePage(pg.id)}
                          className="p-1 rounded hover:bg-rose-500/15 text-muted-foreground hover:text-rose-500 cursor-pointer"
                          title="Delete Page"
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

          <button
            type="button"
            onClick={() => addPage()}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-[#0891b2]/50 text-[#0891b2] hover:bg-cyan-500/10 text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add New Page</span>
          </button>
        </div>
      )}
    </aside>
  );
};
