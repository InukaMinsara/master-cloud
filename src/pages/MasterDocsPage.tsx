import React, { useEffect, useState } from 'react';
import { useSearchParams, useParams, useNavigate } from 'react-router-dom';
import { MasterDocsNavbar } from '@/features/docs/components/MasterDocsNavbar';
import { MasterDocsRibbon } from '@/features/docs/components/MasterDocsRibbon';
import { MasterDocsTaskPaneStrip } from '@/features/docs/components/MasterDocsTaskPaneStrip';
import { MasterDocsPageCanvas } from '@/features/docs/components/MasterDocsPageCanvas';
import { MasterDocsNavigationSidebar } from '@/features/docs/components/MasterDocsNavigationSidebar';
import { MasterDocsCommentsSidebar } from '@/features/docs/components/MasterDocsCommentsSidebar';
import { MasterDocsRecoveryBanner } from '@/features/docs/components/MasterDocsRecoveryBanner';
import { MasterDocsFindReplaceModal } from '@/features/docs/components/MasterDocsFindReplaceModal';
import { MasterDocsPropertiesModal } from '@/features/docs/components/MasterDocsPropertiesModal';
import { MasterDocsInsertImageModal } from '@/features/docs/components/MasterDocsInsertImageModal';
import { MasterDocsInsertLinkModal } from '@/features/docs/components/MasterDocsInsertLinkModal';
import { MasterDocsModals } from '@/features/docs/components/MasterDocsModals';
import { MasterDocsBackstage } from '@/features/docs/components/MasterDocsBackstage';
import { MasterDocsWordCountModal } from '@/features/docs/components/MasterDocsWordCountModal';
import { MasterDocsGoToModal } from '@/features/docs/components/MasterDocsGoToModal';
import { MasterDocsShortcutsModal } from '@/features/docs/components/MasterDocsShortcutsModal';
import { MasterDocsMiniToolbar } from '@/features/docs/components/MasterDocsMiniToolbar';
import { MasterDocsContextMenu } from '@/features/docs/components/MasterDocsContextMenu';
import { MasterDocsFontModal } from '@/features/docs/components/MasterDocsFontModal';
import { MasterDocsCommandPalette } from '@/features/docs/components/MasterDocsCommandPalette';
import { FontService } from '@/features/docs/services/fontService';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { DOCUMENT_TEMPLATES } from '@/features/canvas/templates';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterDocsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { docId } = useParams();
  const navigate = useNavigate();

  const fileIdParam = searchParams.get('fileId') || docId;
  const templateIdParam = searchParams.get('template');

  const {
    openExistingDocument,
    openNewDocument,
    tabs,
    activeTabId,
    uiSkin,
  } = useMasterDocsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // Load document if fileId or template is provided in URL
  useEffect(() => {
    let isMounted = true;

    async function loadInitial() {
      if (fileIdParam) {
        // Check if already open
        const alreadyOpen = tabs.find((t) => t.fileId === fileIdParam);
        if (alreadyOpen) return;

        setIsLoadingFile(true);
        try {
          const [file, content] = await Promise.all([
            api.getFileById(fileIdParam),
            api.getFileContentText(fileIdParam),
          ]);

          if (isMounted && file && content !== null) {
            openExistingDocument(file.id, file.name, content);
            toast.success(`Opened "${file.name}"`);
          }
        } catch (err) {
          console.error('Failed loading file into Master Docs:', err);
          toast.error('Could not load file from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = DOCUMENT_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl && isMounted) {
          openNewDocument(tpl.initialTitle, tpl.initialContent);
          toast.success(`Created from "${tpl.title}" template`);
        }
      }
    }

    loadInitial();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  // Rehydrate custom uploaded fonts on startup
  useEffect(() => {
    FontService.rehydrateCustomFonts();
  }, []);

  // Safeguard against accidental tab closing with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasUnsaved = tabs.some((t) => t.isDirty);
      if (hasUnsaved) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [tabs]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-docs-root flex flex-col h-screen w-full bg-background text-foreground overflow-hidden"
    >
      {/* Scoped WPS Office Desktop Skin Tokens */}
      <style>{`
        .master-docs-root[data-wps-skin="wps-light"] {
          --background: 215 24% 92%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 217 85% 45%;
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
        .master-docs-root[data-wps-skin="wps-blue"] {
          --background: 214 32% 90%;
          --foreground: 222 47% 14%;
          --card: 210 38% 98%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 216 86% 42%;
          --primary-foreground: 0 0% 100%;
          --secondary: 214 36% 93%;
          --secondary-foreground: 222 47% 18%;
          --muted: 214 24% 86%;
          --muted-foreground: 215 20% 40%;
          --accent: 213 42% 89%;
          --accent-foreground: 222 47% 14%;
          --border: 214 30% 82%;
          --input: 214 30% 82%;
        }
        .master-docs-root[data-wps-skin="wps-dark"] {
          --background: 222 30% 10%;
          --foreground: 210 30% 95%;
          --card: 222 28% 14%;
          --card-foreground: 210 30% 95%;
          --popover: 222 28% 15%;
          --popover-foreground: 210 30% 95%;
          --primary: 217 91% 60%;
          --primary-foreground: 222 47% 11%;
          --secondary: 222 24% 20%;
          --secondary-foreground: 210 30% 94%;
          --muted: 222 22% 24%;
          --muted-foreground: 215 16% 68%;
          --accent: 222 24% 22%;
          --accent-foreground: 210 30% 95%;
          --border: 222 20% 24%;
          --input: 222 20% 24%;
        }
        .master-docs-root[data-wps-skin="wps-light"] .wps-title-header {
          background-color: #f3f5f8;
          color: #1e293b;
        }
        .master-docs-root[data-wps-skin="wps-blue"] .wps-title-header {
          background: linear-gradient(90deg, #1b4b91 0%, #2b579a 100%);
          color: #ffffff;
        }
        .master-docs-root[data-wps-skin="wps-blue"] .wps-title-header button,
        .master-docs-root[data-wps-skin="wps-blue"] .wps-title-header span {
          color: inherit;
        }
        .master-docs-root[data-wps-skin="wps-light"] .wps-ruler-scale,
        .master-docs-root[data-wps-skin="wps-blue"] .wps-ruler-scale {
          background-color: #ffffff !important;
          color: #475569 !important;
        }
        .master-docs-root[data-wps-skin="wps-light"] .wps-ruler-margin,
        .master-docs-root[data-wps-skin="wps-blue"] .wps-ruler-margin {
          background-color: #dce2ec !important;
          color: #475569 !important;
        }
      `}</style>
      {/* Top Navigation & Multi-Tab Strip */}
      <MasterDocsNavbar />

      {/* Crash/Autosave Recovery Banner */}
      {currentTab && <MasterDocsRecoveryBanner tabId={currentTab.id} />}

      {/* Main Formatting Ribbon */}
      <div className="relative z-30 shrink-0">
        <MasterDocsRibbon />
      </div>

      {/* Main Document Workspace with Sidebars, Canvas, and WPS Task Pane */}
      <div className="flex-1 relative flex overflow-hidden z-10">
        {/* Left Navigation Outline Sidebar */}
        <MasterDocsNavigationSidebar />

        {/* Scaled Multi-Page Canvas Area with Integrated WPS Dual Ruler */}
        <div className="flex-1 relative flex overflow-hidden">
          {isLoadingFile ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              <span className="text-sm">Loading document from Master Cloud...</span>
            </div>
          ) : (
            <MasterDocsPageCanvas />
          )}
        </div>

        {/* Right Comments & Revisions Sidebar */}
        <MasterDocsCommentsSidebar />

        {/* WPS Right Docked Task Pane Strip */}
        <MasterDocsTaskPaneStrip />
      </div>

      {/* Global Modals & Overlays (Outside z-10 stacking context for seamless overlay) */}
      <MasterDocsFindReplaceModal />
      <MasterDocsPropertiesModal />
      <MasterDocsInsertImageModal />
      <MasterDocsInsertLinkModal />
      <MasterDocsModals />
      <MasterDocsWordCountModal />
      <MasterDocsGoToModal />
      <MasterDocsShortcutsModal />
      <MasterDocsMiniToolbar />
      <MasterDocsContextMenu />
      <MasterDocsFontModal />
      <MasterDocsCommandPalette />

      {/* Microsoft Word / WPS Backstage View (File Tab) */}
      <MasterDocsBackstage />
    </div>
  );
};

export default MasterDocsPage;
