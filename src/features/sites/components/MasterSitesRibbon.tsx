import React from 'react';
import {
  ChevronUp,
  ChevronDown,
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
  Monitor,
  Tablet,
  Smartphone,
  Plus,
  Copy,
  Download,
  FolderArchive,
  Rocket,
  Eye,
  Layout,
  Save,
} from 'lucide-react';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { SITE_THEMES } from '../sitesThemes';
import { SitesConverters } from '../sitesConverters';
import { SiteNavLayout, SitesRibbonTab } from '../types';
import { toast } from 'sonner';

const RIBBON_TABS: Array<{ id: SitesRibbonTab; label: string }> = [
  { id: 'file', label: 'File' },
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'design', label: 'Themes & Nav' },
  { id: 'pages', label: 'Pages' },
  { id: 'publish', label: 'Publish & Export' },
];

export const MasterSitesRibbon: React.FC = () => {
  const {
    activeRibbonTab,
    setActiveRibbonTab,
    isRibbonCollapsed,
    toggleRibbonCollapsed,
    tabs,
    activeTabId,
    selectedSectionId,
    addSection,
    viewportMode,
    setViewportMode,
    modeView,
    setModeView,
    updateSiteMeta,
    addPage,
    duplicatePage,
    setIsExportModalOpen,
    setIsPublishModalOpen,
    saveSite,
  } = useMasterSitesStore();

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];
  if (!currentTab || !activePage) return null;

  return (
    <div className="border-b border-border/70 bg-card/95 backdrop-blur-md select-none">
      {/* Tabs Strip */}
      <div className="flex items-center justify-between px-3 h-8 border-b border-border/40 bg-secondary/20">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {RIBBON_TABS.map((tab) => {
            const isFile = tab.id === 'file';
            const isActive = activeRibbonTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRibbonTab(tab.id)}
                className={`px-3 py-1 rounded-t-md text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                  isFile
                    ? 'bg-[#0891b2] text-white font-semibold hover:bg-[#0e7490] mr-1 rounded-md'
                    : isActive
                    ? 'bg-card text-[#0891b2] font-semibold border-t-2 border-t-[#0891b2] shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleRibbonCollapsed}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
          title={isRibbonCollapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
        >
          {isRibbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Ribbon Panel */}
      {!isRibbonCollapsed && (
        <div className="px-3 py-1.5 flex items-center gap-3 overflow-x-auto no-scrollbar min-h-[60px] text-xs">
          {activeRibbonTab === 'home' && (
            <>
              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    saveSite();
                    toast.success('Site saved to Master Cloud');
                  }}
                  className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer"
                >
                  <Save className="h-4 w-4 text-[#0891b2]" />
                  <span className="text-[10px]">Save .msite</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModeView(modeView === 'preview' ? 'editor' : 'preview')}
                  className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer"
                >
                  <Eye className="h-4 w-4 text-sky-500" />
                  <span className="text-[10px]">{modeView === 'preview' ? 'Edit' : 'Preview'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button type="button" onClick={() => addSection('hero', selectedSectionId)} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Sparkles className="h-4 w-4 text-[#0891b2]" />
                  <span className="text-[10px]">Hero</span>
                </button>
                <button type="button" onClick={() => addSection('features', selectedSectionId)} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Grid className="h-4 w-4 text-sky-500" />
                  <span className="text-[10px]">Features</span>
                </button>
                <button type="button" onClick={() => addSection('pricing', selectedSectionId)} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <CreditCard className="h-4 w-4 text-amber-500" />
                  <span className="text-[10px]">Pricing</span>
                </button>
                <button type="button" onClick={() => addSection('embed-form', selectedSectionId)} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <CheckSquare className="h-4 w-4 text-[#7c3aed]" />
                  <span className="text-[10px]">Form</span>
                </button>
                <button type="button" onClick={() => addSection('embed-diagram', selectedSectionId)} className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer">
                  <Palette className="h-4 w-4 text-[#ec4899]" />
                  <span className="text-[10px]">Diagram</span>
                </button>
              </div>

              <div className="flex items-center gap-1 pr-3 border-r border-border/60 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewportMode('desktop')}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border cursor-pointer ${
                    viewportMode === 'desktop' ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setViewportMode('tablet')}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border cursor-pointer ${
                    viewportMode === 'tablet' ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <Tablet className="h-3.5 w-3.5" /> Tablet
                </button>
                <button
                  type="button"
                  onClick={() => setViewportMode('mobile')}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border cursor-pointer ${
                    viewportMode === 'mobile' ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-semibold' : 'border-border hover:bg-secondary'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" /> Mobile
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsPublishModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0891b2] text-white font-semibold hover:bg-[#0e7490] cursor-pointer shrink-0"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>Publish Site</span>
              </button>
            </>
          )}

          {activeRibbonTab === 'insert' && (
            <div className="flex items-center gap-1.5 shrink-0">
              {[
                { t: 'hero' as const, label: 'Hero', icon: <Sparkles className="h-4 w-4 text-[#0891b2]" /> },
                { t: 'features' as const, label: 'Feature Grid', icon: <Grid className="h-4 w-4 text-sky-500" /> },
                { t: 'metrics' as const, label: 'Metrics', icon: <BarChart3 className="h-4 w-4 text-cyan-500" /> },
                { t: 'media-split' as const, label: 'Split View', icon: <Columns className="h-4 w-4 text-indigo-500" /> },
                { t: 'rich-text' as const, label: 'Rich Text', icon: <FileText className="h-4 w-4 text-emerald-500" /> },
                { t: 'pricing' as const, label: 'Pricing', icon: <CreditCard className="h-4 w-4 text-amber-500" /> },
                { t: 'faq' as const, label: 'FAQ', icon: <HelpCircle className="h-4 w-4 text-violet-500" /> },
                { t: 'team' as const, label: 'Team', icon: <Users className="h-4 w-4 text-pink-500" /> },
                { t: 'embed-form' as const, label: 'Master Form', icon: <CheckSquare className="h-4 w-4 text-[#7c3aed]" /> },
                { t: 'embed-diagram' as const, label: 'Draw SVG', icon: <Palette className="h-4 w-4 text-[#ec4899]" /> },
                { t: 'cta-banner' as const, label: 'CTA Banner', icon: <Megaphone className="h-4 w-4 text-rose-500" /> },
              ].map((b) => (
                <button
                  key={b.t}
                  type="button"
                  onClick={() => addSection(b.t, selectedSectionId)}
                  className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-secondary cursor-pointer"
                >
                  {b.icon}
                  <span className="text-[10px] whitespace-nowrap">{b.label}</span>
                </button>
              ))}
            </div>
          )}

          {activeRibbonTab === 'design' && (
            <>
              <div className="flex items-center gap-1.5 pr-3 border-r border-border/60 shrink-0">
                <Layout className="h-4 w-4 text-muted-foreground" />
                {(
                  [
                    { id: 'top', label: 'Top Header' },
                    { id: 'sidebar', label: 'Wiki Sidebar' },
                    { id: 'minimal', label: 'Minimal' },
                  ] as Array<{ id: SiteNavLayout; label: string }>
                ).map((nav) => (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => updateSiteMeta({ navLayout: nav.id })}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                      currentTab.navLayout === nav.id
                        ? 'border-[#0891b2] bg-cyan-500/10 text-[#0891b2] font-semibold'
                        : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {nav.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {SITE_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => updateSiteMeta({ themeId: th.id })}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer ${
                      currentTab.themeId === th.id
                        ? 'border-[#0891b2] bg-cyan-500/10 font-semibold'
                        : 'border-border hover:bg-secondary'
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: th.primaryColor }} />
                    <span>{th.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {activeRibbonTab === 'pages' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => addPage()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0891b2] text-white font-semibold hover:bg-[#0e7490] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Page
              </button>
              <button
                type="button"
                onClick={() => duplicatePage(activePage.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicate Active Page ({activePage.title})
              </button>
            </div>
          )}

          {activeRibbonTab === 'publish' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsPublishModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0891b2] text-white font-semibold hover:bg-[#0e7490] cursor-pointer"
              >
                <Rocket className="h-3.5 w-3.5" /> Publish Portal URL
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = SitesConverters.exportStandaloneHtml(currentTab);
                  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.slug || 'site'}.html`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Downloaded responsive .html');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#0891b2]" /> Export Single HTML
              </button>
              <button
                type="button"
                onClick={async () => {
                  const blob = await SitesConverters.exportStaticZipBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.slug || 'site'}_bundle.zip`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported Static Site ZIP');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
              >
                <FolderArchive className="h-3.5 w-3.5 text-sky-500" /> Download Static ZIP Bundle
              </button>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="px-3 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
              >
                All Export Options...
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
