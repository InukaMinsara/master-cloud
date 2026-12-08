import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Search,
  Copy,
  Check,
  Rocket,
  Download,
  FolderArchive,
  Globe,
  Printer,
  FileText,
  Keyboard,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { SitesConverters } from '../sitesConverters';
import { SITE_TEMPLATES } from '../sitesThemes';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { toast } from 'sonner';

export const MasterSitesModals: React.FC = () => {
  const navigate = useNavigate();
  const {
    tabs,
    activeTabId,
    isPublishModalOpen,
    setIsPublishModalOpen,
    isExportModalOpen,
    setIsExportModalOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    updateSiteMeta,
    publishSite,
    saveSite,
    setModeView,
    setViewportMode,
    openNewSite,
    addPage,
    addSection,
  } = useMasterSitesStore();

  const openNewDoc = useMasterDocsStore((s) => s.openNewDocument);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = currentTab?.pages.find((p) => p.id === currentTab.activePageId) || currentTab?.pages[0];
  if (!currentTab || !activePage) return null;

  const publishedUrl = `https://master.site/${currentTab.slug || 'my-site'}`;

  const copyPublishedUrl = () => {
    navigator.clipboard?.writeText(publishedUrl).catch(() => {});
    setCopiedUrl(true);
    toast.success('Copied site URL to clipboard');
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handlePublish = async () => {
    publishSite();
    await saveSite();
    toast.success(`Site published live at ${publishedUrl}`);
  };

  const paletteActions = [
    { label: 'Publish Website to Portal', group: 'Publish', run: () => setIsPublishModalOpen(true) },
    { label: 'Export Multi-Page Static Bundle (.zip)', group: 'Export', run: () => setIsExportModalOpen(true) },
    { label: 'Toggle Live Visitor Preview Mode', group: 'View', run: () => setModeView('preview') },
    { label: 'Switch Viewport: Desktop (1160px)', group: 'Responsive', run: () => setViewportMode('desktop') },
    { label: 'Switch Viewport: Tablet (768px)', group: 'Responsive', run: () => setViewportMode('tablet') },
    { label: 'Switch Viewport: Mobile (390px)', group: 'Responsive', run: () => setViewportMode('mobile') },
    { label: 'Add Page to Site', group: 'Pages', run: () => addPage() },
    { label: 'Insert Interactive Master Form Section', group: 'Embed', run: () => addSection('embed-form') },
    { label: 'Insert Live Master Draw Architecture Diagram', group: 'Embed', run: () => addSection('embed-diagram') },
    { label: 'Insert Pricing Tiers Section', group: 'Section', run: () => addSection('pricing') },
    ...SITE_TEMPLATES.map((tpl) => ({
      label: `Template: ${tpl.name}`,
      group: 'Template',
      run: () => openNewSite(tpl.id),
    })),
  ].filter((a) => !cmdQuery.trim() || a.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  return (
    <>
      {/* 1. Publish Site Modal with Custom Slug & QR Code */}
      {isPublishModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-secondary/20">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Rocket className="h-4 w-4 text-[#0891b2]" />
                <span>Publish "{currentTab.title}"</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPublishModalOpen(false)}
                className="p-1 rounded hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <label className="block space-y-1.5">
                <span className="font-semibold text-muted-foreground">Custom Site Slug</span>
                <div className="flex items-center rounded-xl border border-border bg-background overflow-hidden">
                  <span className="px-3 py-2 bg-secondary/60 font-mono text-muted-foreground border-r border-border">
                    master.site/
                  </span>
                  <input
                    value={currentTab.slug}
                    onChange={(e) =>
                      updateSiteMeta({
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      })
                    }
                    className="flex-1 px-3 py-2 font-mono bg-transparent focus:outline-none"
                  />
                </div>
              </label>

              <div className="flex items-center gap-4 p-3 rounded-xl border border-border bg-secondary/20">
                <div className="p-2 bg-white rounded-lg border shrink-0">
                  <QRCodeSVG value={publishedUrl} size={76} />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="text-[11px] font-bold text-foreground">Instant Mobile QR & Link</div>
                  <div className="font-mono text-[11px] truncate text-[#0891b2]">{publishedUrl}</div>
                  <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={copyPublishedUrl}>
                    {copiedUrl ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => {
                    setIsPublishModalOpen(false);
                    setModeView('preview');
                  }}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Open Visitor Preview</span>
                </Button>
                <Button
                  size="sm"
                  onClick={handlePublish}
                  className="bg-[#0891b2] hover:bg-[#0e7490] text-white gap-1.5"
                >
                  <Rocket className="h-3.5 w-3.5" />
                  <span>{currentTab.isPublished ? 'Update Published Site' : 'Publish Live'}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Export Deployable Website Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-secondary/20">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Download className="h-4 w-4 text-[#0891b2]" />
                <span>Export "{currentTab.title}"</span>
              </div>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="p-1 rounded hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              <Button
                variant="outline"
                className="w-full h-12 justify-start gap-3"
                onClick={async () => {
                  const blob = await SitesConverters.exportStaticZipBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.slug || 'site'}_bundle.zip`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported Deployable Static ZIP');
                }}
              >
                <FolderArchive className="h-5 w-5 text-[#0891b2]" />
                <div className="text-left">
                  <div className="font-semibold">Multi-Page Static Bundle (.zip)</div>
                  <div className="text-[10px] text-muted-foreground">index.html, pages, styles.css & sitemap.xml</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="w-full h-12 justify-start gap-3"
                onClick={() => {
                  const html = SitesConverters.exportStandaloneHtml(currentTab);
                  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.slug || 'site'}.html`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported Portable HTML');
                }}
              >
                <Globe className="h-5 w-5 text-sky-500" />
                <div className="text-left">
                  <div className="font-semibold">Single-File Responsive HTML (.html)</div>
                  <div className="text-[10px] text-muted-foreground">Self-contained mobile-ready file</div>
                </div>
              </Button>
              <Button
                variant="outline"
                className="w-full h-12 justify-start gap-3"
                onClick={() => {
                  const blob = SitesConverters.exportMsiteBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.msite`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Downloaded .msite Source');
                }}
              >
                <Download className="h-5 w-5 text-emerald-500" />
                <div className="text-left">
                  <div className="font-semibold">Master Sites Project (.msite)</div>
                  <div className="text-[10px] text-muted-foreground">Full editable JSON archive</div>
                </div>
              </Button>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                  onClick={() => {
                    openNewDoc(`${currentTab.title} Copy`, SitesConverters.buildDocsBriefHtml(currentTab));
                    setIsExportModalOpen(false);
                    navigate('/canvas/docs');
                  }}
                >
                  <FileText className="h-3.5 w-3.5" /> Copy to Docs
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => SitesConverters.printSitePage(currentTab, activePage)}
                >
                  <Printer className="h-3.5 w-3.5" /> Print Page
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Command Palette */}
      {isCommandPaletteOpen && (
        <div
          onClick={() => setIsCommandPaletteOpen(false)}
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type a site command, section block, or template..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-secondary">Esc</kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {paletteActions.map((act, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setIsCommandPaletteOpen(false);
                    setCmdQuery('');
                    act.run();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-secondary text-xs text-left cursor-pointer"
                >
                  <span className="font-medium">{act.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                    {act.group}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Shortcuts Sheet */}
      {isShortcutsOpen && (
        <div
          onClick={() => setIsShortcutsOpen(false)}
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Keyboard className="h-4 w-4 text-[#0891b2]" />
                <span>Master Sites Shortcuts</span>
              </div>
              <button type="button" onClick={() => setIsShortcutsOpen(false)} className="p-1 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              {[
                ['Ctrl+S', 'Save .msite Project'],
                ['Ctrl+P', 'Toggle Live Visitor Preview'],
                ['Ctrl+K', 'Open Command Palette'],
                ['Ctrl+Z / Y', 'Undo / Redo Section Changes'],
                ['Double-Click Page', 'Rename Page in Tree'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-secondary font-mono text-[10px]">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
