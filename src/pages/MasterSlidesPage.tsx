import React, { useEffect, useState } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import { MasterSlidesNavbar } from '@/features/slides/components/MasterSlidesNavbar';
import { MasterSlidesRibbon } from '@/features/slides/components/MasterSlidesRibbon';
import { MasterSlidesThumbnails } from '@/features/slides/components/MasterSlidesThumbnails';
import { MasterSlidesStage } from '@/features/slides/components/MasterSlidesStage';
import { MasterSlidesSorterView } from '@/features/slides/components/MasterSlidesSorterView';
import { MasterSlidesInspector } from '@/features/slides/components/MasterSlidesInspector';
import { MasterSlidesModals } from '@/features/slides/components/MasterSlidesModals';
import { MasterSlidesBackstage } from '@/features/slides/components/MasterSlidesBackstage';
import { MasterSlidesPresenterOverlay } from '@/features/slides/components/MasterSlidesPresenterOverlay';
import { SlidesConverters } from '@/features/slides/slidesConverters';
import { SLIDE_TEMPLATES } from '@/features/slides/slidesThemes';
import { useMasterSlidesStore } from '@/features/slides/stores/useMasterSlidesStore';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterSlidesPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { deckId } = useParams();

  const fileIdParam = searchParams.get('fileId') || deckId;
  const templateIdParam = searchParams.get('template');

  const {
    tabs,
    uiSkin,
    viewMode,
    openNewDeck,
    openImportedDeck,
    setActiveTabId,
    saveDeck,
    undo,
    redo,
    startSlideshow,
    duplicateSlide,
    duplicateElement,
    deleteElement,
    selectedElementId,
    isSlideshowOpen,
  } = useMasterSlidesStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // Load deck from Master Cloud fileId or query template
  useEffect(() => {
    let isMounted = true;
    async function loadDeck() {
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
          if (isMounted && file && blob) {
            if (file.extension.toLowerCase() === 'pptx') {
              const parsed = await SlidesConverters.importPptx(blob);
              openImportedDeck(file.name.replace(/\.[^/.]+$/, ''), parsed.slides, file.id);
            } else {
              const text = await blob.text();
              const data = JSON.parse(text);
              openImportedDeck(
                data.title || file.name.replace(/\.[^/.]+$/, ''),
                Array.isArray(data.slides) ? data.slides : [],
                file.id,
                data.themeId || 'swiss-light'
              );
            }
            toast.success(`Opened "${file.name}"`);
          }
        } catch (err) {
          console.error('Failed loading Master Slides deck:', err);
          toast.error('Could not load presentation from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = SLIDE_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl) {
          openNewDeck(tpl.id);
        }
      }
    }
    loadDeck();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isSlideshowOpen) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveDeck();
        toast.success('Presentation saved');
      } else if (e.key === 'F5') {
        e.preventDefault();
        startSlideshow(e.shiftKey, false);
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selectedElementId) duplicateElement(selectedElementId);
        else duplicateSlide();
      } else if (!inInput && (e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
        e.preventDefault();
        deleteElement(selectedElementId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSlideshowOpen,
    selectedElementId,
    saveDeck,
    startSlideshow,
    undo,
    redo,
    duplicateElement,
    duplicateSlide,
    deleteElement,
  ]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-slides-root flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      {/* Scoped WPS Presentation Office Desktop Skin Tokens */}
      <style>{`
        .master-slides-root[data-wps-skin="wps-presentation"] {
          --background: 24 20% 94%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 11 70% 49%;
          --primary-foreground: 0 0% 100%;
          --secondary: 22 25% 94%;
          --secondary-foreground: 222 47% 18%;
          --muted: 24 18% 89%;
          --muted-foreground: 215 16% 42%;
          --accent: 20 35% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 22 20% 85%;
          --input: 22 20% 85%;
        }
        .master-slides-root[data-wps-skin="wps-light"] {
          --background: 215 24% 92%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 11 70% 49%;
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
        .master-slides-root[data-wps-skin="wps-dark"] {
          --background: 222 30% 10%;
          --foreground: 210 30% 95%;
          --card: 222 28% 14%;
          --card-foreground: 210 30% 95%;
          --popover: 222 28% 15%;
          --popover-foreground: 210 30% 95%;
          --primary: 14 82% 56%;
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
        .master-slides-root[data-wps-skin="wps-presentation"] .wps-slides-header {
          background: linear-gradient(90deg, #fff5f2 0%, #f8ece8 100%);
        }
        .master-slides-root[data-wps-skin="wps-light"] .wps-slides-header {
          background-color: #f3f5f8;
        }
      `}</style>

      {/* Top WPS Presentation Navbar + Document Tabs */}
      <MasterSlidesNavbar />

      {/* Main Formatting Ribbon (z-30) */}
      <div className="relative z-30 shrink-0">
        <MasterSlidesRibbon />
      </div>

      {/* 4-Pane Workspace: Filmstrip + Vector Stage/Sorter + Inspector Strip */}
      <div className="flex-1 relative flex overflow-hidden z-10">
        {isLoadingFile ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="h-8 w-8 rounded-full border-2 border-[#d24726] border-t-transparent animate-spin" />
            <span className="text-sm">Opening presentation from Master Cloud...</span>
          </div>
        ) : viewMode === 'sorter' ? (
          <MasterSlidesSorterView />
        ) : (
          <>
            <MasterSlidesThumbnails />
            <MasterSlidesStage />
            <MasterSlidesInspector />
          </>
        )}
      </div>

      {/* Modals, Command Palette, Backstage, and Fullscreen Slideshow */}
      <MasterSlidesModals />
      <MasterSlidesBackstage />
      <MasterSlidesPresenterOverlay />
    </div>
  );
};

export default MasterSlidesPage;
