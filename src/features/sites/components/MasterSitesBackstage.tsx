import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Info,
  FilePlus2,
  FolderOpen,
  Palette,
  Download,
  FileText,
  Presentation,
  Upload,
  FolderArchive,
  Printer,
  Globe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { SITE_TEMPLATES, SITE_THEMES } from '../sitesThemes';
import { SitesConverters } from '../sitesConverters';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { toast } from 'sonner';

export const MasterSitesBackstage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    isBackstageOpen,
    closeBackstage,
    backstageSection,
    openBackstage,
    tabs,
    activeTabId,
    openNewSite,
    openImportedSite,
    updateSiteMeta,
    saveSite,
  } = useMasterSitesStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);

  if (!isBackstageOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      openImportedSite(json, null, file.name.replace(/\.[^/.]+$/, ''));
      toast.success(`Opened website "${json.title || file.name}"`);
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-[90] flex bg-background text-foreground animate-in fade-in duration-150">
      {/* Left WPS Ocean Teal Backstage Sidebar */}
      <div className="w-60 bg-gradient-to-b from-[#155e75] via-[#0e7490] to-[#083344] text-white flex flex-col justify-between p-4 shrink-0 shadow-2xl">
        <div className="space-y-6">
          <button
            type="button"
            onClick={closeBackstage}
            className="flex items-center gap-2.5 text-white/90 hover:text-white font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back to Site Studio</span>
          </button>

          <div className="flex items-center gap-2.5 px-2">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center font-serif font-black text-lg">
              W
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Master Sites</div>
              <div className="text-[10px] text-white/75">Web & Portal Studio</div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {[
              { id: 'info' as const, label: 'Site Info & SEO', icon: Info },
              { id: 'new' as const, label: 'New from Template', icon: FilePlus2 },
              { id: 'open' as const, label: 'Open Local (.msite)', icon: FolderOpen },
              { id: 'themes' as const, label: 'Themes Gallery', icon: Palette },
              { id: 'export' as const, label: 'Export HTML & ZIP', icon: Download },
            ].map((item) => {
              const Icon = item.icon;
              const active = backstageSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openBackstage(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
                    active ? 'bg-white text-[#0e7490] font-bold shadow-sm' : 'text-white/90 hover:bg-white/15'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-white/20 pt-3 text-xs">
          <button
            type="button"
            onClick={() => {
              closeBackstage();
              navigate('/canvas/draw');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <Palette className="h-4 w-4" />
            <span>Open Master Draw</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeBackstage();
              navigate('/canvas/slides');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <Presentation className="h-4 w-4" />
            <span>Open Master Slides</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeBackstage();
              navigate('/canvas');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Master Canvas Hub</span>
          </button>
        </div>
      </div>

      {/* Right Content */}
      <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-card">
        {backstageSection === 'info' && currentTab && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <span>{currentTab.faviconEmoji}</span>
                <span>{currentTab.title}</span>
              </h2>
              <p className="text-sm text-muted-foreground mt-1 font-mono">
                https://master.site/{currentTab.slug} · {currentTab.isPublished ? 'Published Live' : 'Draft'}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Pages</div>
                <div className="text-xl font-bold mt-1">{currentTab.pages.length}</div>
              </div>
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Total Sections</div>
                <div className="text-xl font-bold mt-1">
                  {currentTab.pages.reduce((acc, p) => acc + p.sections.length, 0)}
                </div>
              </div>
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Nav Layout</div>
                <div className="text-xl font-bold mt-1 capitalize">{currentTab.navLayout}</div>
              </div>
              <div className="p-4 rounded-xl border border-border bg-background">
                <div className="text-xs text-muted-foreground">Format</div>
                <div className="text-xl font-bold mt-1">.msite</div>
              </div>
            </div>
            <Button
              onClick={() => {
                saveSite();
                toast.success('Site saved to Master Cloud');
                closeBackstage();
              }}
              className="bg-[#0891b2] hover:bg-[#0e7490] text-white"
            >
              Save .msite Archive to Drive
            </Button>
          </div>
        )}

        {backstageSection === 'new' && (
          <div className="max-w-5xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">New Website from Template</h2>
              <p className="text-sm text-muted-foreground mt-1">
                SaaS product launches, dark creator portfolios, company wiki portals, and event hubs.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SITE_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => openNewSite(tpl.id)}
                  className="rounded-2xl border border-border p-4 bg-background hover:border-[#0891b2] hover:shadow-lg transition-all cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                      style={{ backgroundColor: tpl.accent }}
                    >
                      {tpl.category}
                    </span>
                    <span className="text-[10px] text-muted-foreground uppercase">{tpl.navLayout} nav</span>
                  </div>
                  <h3 className="font-bold text-sm">{tpl.name}</h3>
                  <p className="text-xs text-muted-foreground">{tpl.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'open' && (
          <div className="max-w-2xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Open Local Master Site</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Load saved <code className="font-mono">.msite</code> website project packages from disk.
              </p>
            </div>
            <input ref={fileInputRef} type="file" accept=".msite,.json" className="hidden" onChange={handleImport} />
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-border hover:border-[#0891b2] rounded-2xl p-10 text-center cursor-pointer transition-colors bg-background"
            >
              <Upload className="h-10 w-10 text-[#0891b2] mx-auto mb-3" />
              <div className="font-semibold text-sm">Browse Local .msite File</div>
            </div>
          </div>
        )}

        {backstageSection === 'themes' && (
          <div className="max-w-4xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Website Design Systems</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Switch color tokens, typography pairing, and card borders globally.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SITE_THEMES.map((th) => (
                <div
                  key={th.id}
                  onClick={() => {
                    updateSiteMeta({ themeId: th.id });
                    closeBackstage();
                    toast.success(`Applied "${th.name}" theme`);
                  }}
                  className="rounded-2xl border p-4 cursor-pointer hover:ring-2 hover:ring-[#0891b2] space-y-3"
                  style={{ backgroundColor: th.bgColor, color: th.textColor, borderColor: th.borderColor }}
                >
                  <div className="font-bold text-sm">{th.name}</div>
                  <div className="flex gap-2">
                    <span className="px-3 py-1 rounded-md text-white text-xs font-semibold" style={{ backgroundColor: th.primaryColor }}>
                      Primary CTA
                    </span>
                    <span className="px-3 py-1 rounded-md border text-xs" style={{ borderColor: th.borderColor }}>
                      Surface
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'export' && currentTab && activePage && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Export Deployable Website</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Generate standalone responsive HTML5/CSS3 bundles ready for Cloudflare Pages, Netlify, Vercel, or Drive hosting.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={async () => {
                  const blob = await SitesConverters.exportStaticZipBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.slug || 'site'}_bundle.zip`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported Multi-Page Static ZIP');
                }}
              >
                <FolderArchive className="h-5 w-5 text-[#0891b2]" />
                <div className="text-left">
                  <div className="font-semibold">Static Multi-Page Bundle (.zip)</div>
                  <div className="text-[11px] text-muted-foreground">index.html, pages, styles.css & sitemap.xml</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => {
                  const html = SitesConverters.exportStandaloneHtml(currentTab);
                  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.slug || 'site'}.html`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported Single HTML');
                }}
              >
                <Globe className="h-5 w-5 text-sky-500" />
                <div className="text-left">
                  <div className="font-semibold">Portable Single HTML (.html)</div>
                  <div className="text-[11px] text-muted-foreground">Self-contained responsive webpage</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => {
                  openNewDoc(`${currentTab.title} Content Brief`, SitesConverters.buildDocsBriefHtml(currentTab));
                  closeBackstage();
                  navigate('/canvas/docs');
                }}
              >
                <FileText className="h-5 w-5 text-blue-500" />
                <div className="text-left">
                  <div className="font-semibold">Export Copy Brief to Master Docs</div>
                  <div className="text-[11px] text-muted-foreground">Edit full website copy inside Master Docs</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-14 justify-start gap-3"
                onClick={() => SitesConverters.printSitePage(currentTab, activePage)}
              >
                <Printer className="h-5 w-5 text-muted-foreground" />
                <div className="text-left">
                  <div className="font-semibold">Print / Save as PDF</div>
                  <div className="text-[11px] text-muted-foreground">Print active website page</div>
                </div>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
