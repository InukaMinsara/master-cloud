import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MasterSitesNavbar } from '@/features/sites/components/MasterSitesNavbar';
import { MasterSitesRibbon } from '@/features/sites/components/MasterSitesRibbon';
import { MasterSitesLeftPanel } from '@/features/sites/components/MasterSitesLeftPanel';
import { MasterSitesStage } from '@/features/sites/components/MasterSitesStage';
import { MasterSitesInspector } from '@/features/sites/components/MasterSitesInspector';
import { MasterSitesBackstage } from '@/features/sites/components/MasterSitesBackstage';
import { MasterSitesModals } from '@/features/sites/components/MasterSitesModals';
import { SITE_TEMPLATES } from '@/features/sites/sitesThemes';
import { useMasterSitesStore } from '@/features/sites/stores/useMasterSitesStore';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterSitesPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { siteId } = useParams();

  const fileIdParam = searchParams.get('fileId') || siteId;
  const templateIdParam = searchParams.get('template');

  const {
    tabs,
    uiSkin,
    modeView,
    setModeView,
    openNewSite,
    openImportedSite,
    setActiveTabId,
    saveSite,
    undo,
    redo,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
  } = useMasterSitesStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadSite() {
      if (fileIdParam) {
        const existing = tabs.find((t) => t.fileId === fileIdParam);
        if (existing) {
          setActiveTabId(existing.id);
          return;
        }
        setIsLoadingFile(true);
        try {
          const [file, blob] = await Promise.all([
            api.getFileById(fileIdParam),
            api.getFileBlob(fileIdParam),
          ]);
          if (isMounted && file) {
            const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
            if (blob) {
              try {
                const json = JSON.parse(await blob.text());
                openImportedSite(json, file.id, cleanTitle);
              } catch {
                openNewSite('saas-launch', cleanTitle);
              }
            } else {
              openNewSite('saas-launch', cleanTitle);
            }
            toast.success(`Opened "${file.name}"`);
          }
        } catch (err) {
          console.error('Failed loading Master Site:', err);
          toast.error('Could not load website project from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = SITE_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl) openNewSite(tpl.id);
      }
    }
    loadSite();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      const lower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && lower === 's') {
        e.preventDefault();
        saveSite();
        toast.success('Site saved to Master Cloud');
      } else if ((e.ctrlKey || e.metaKey) && lower === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && lower === 'p') {
        e.preventDefault();
        setModeView(modeView === 'preview' ? 'editor' : 'preview');
      } else if (!inInput && (e.ctrlKey || e.metaKey) && lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && (lower === 'y' || (lower === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (!inInput && e.key === '?') {
        e.preventDefault();
        setIsShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveSite, undo, redo, modeView, setModeView, setIsCommandPaletteOpen, setIsShortcutsOpen]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-sites-root flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      {/* Scoped WPS Ocean Teal Site Studio Skin Tokens */}
      <style>{`
        .master-sites-root[data-wps-skin="wps-teal"] {
          --background: 192 26% 95%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 192 91% 36%;
          --primary-foreground: 0 0% 100%;
          --secondary: 192 24% 93%;
          --secondary-foreground: 222 47% 18%;
          --muted: 192 18% 89%;
          --muted-foreground: 215 16% 42%;
          --accent: 192 32% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 192 20% 85%;
          --input: 192 20% 85%;
        }
        .master-sites-root[data-wps-skin="wps-light"] {
          --background: 215 24% 93%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 192 91% 36%;
          --primary-foreground: 0 0% 100%;
          --secondary: 214 24% 95%;
          --secondary-foreground: 222 47% 18%;
          --muted: 214 20% 88%;
          --muted-foreground: 215 16% 42%;
          --accent: 214 30% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 214 22% 85%;
          --input: 214 22% 85%;
        }
        .master-sites-root[data-wps-skin="wps-dark"] {
          --background: 222 30% 10%;
          --foreground: 210 30% 95%;
          --card: 222 28% 14%;
          --card-foreground: 210 30% 95%;
          --popover: 222 28% 15%;
          --popover-foreground: 210 30% 95%;
          --primary: 189 94% 43%;
          --primary-foreground: 0 0% 100%;
          --secondary: 222 24% 20%;
          --secondary-foreground: 210 30% 94%;
          --muted: 222 22% 24%;
          --muted-foreground: 215 16% 68%;
          --accent: 222 24% 22%;
          --accent-foreground: 210 30% 95%;
          --border: 222 20% 24%;
          --input: 222 20% 24%;
        }
        .master-sites-root[data-wps-skin="wps-teal"] .wps-sites-header {
          background: linear-gradient(90deg, #ecfeff 0%, #e0f2fe 100%);
        }
        .master-sites-root[data-wps-skin="wps-light"] .wps-sites-header {
          background-color: #f3f5f8;
        }
      `}</style>

      {/* Top Desktop Studio Navbar */}
      <MasterSitesNavbar />

      {/* Main Collapsible Studio Ribbon */}
      {modeView === 'editor' && (
        <div className="relative z-30 shrink-0">
          <MasterSitesRibbon />
        </div>
      )}

      {/* 3-Pane Responsive Site Studio */}
      <div className="flex-1 relative flex overflow-hidden z-10">
        {isLoadingFile ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="h-8 w-8 rounded-full border-2 border-[#0891b2] border-t-transparent animate-spin" />
            <span className="text-sm">Opening website from Master Cloud...</span>
          </div>
        ) : (
          <>
            <MasterSitesLeftPanel />
            <MasterSitesStage />
            <MasterSitesInspector />
          </>
        )}
      </div>

      {/* Publish, Export, Command Palette, Backstage & Shortcuts */}
      <MasterSitesModals />
      <MasterSitesBackstage />
    </div>
  );
};

export default MasterSitesPage;
