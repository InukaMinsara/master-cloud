import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MasterDrawNavbar } from '@/features/draw/components/MasterDrawNavbar';
import { MasterDrawRibbon } from '@/features/draw/components/MasterDrawRibbon';
import { MasterDrawShapesSidebar } from '@/features/draw/components/MasterDrawShapesSidebar';
import { MasterDrawCanvasStage } from '@/features/draw/components/MasterDrawCanvasStage';
import { MasterDrawInspector } from '@/features/draw/components/MasterDrawInspector';
import { MasterDrawBottomBar } from '@/features/draw/components/MasterDrawBottomBar';
import { MasterDrawBackstage } from '@/features/draw/components/MasterDrawBackstage';
import { MasterDrawModals } from '@/features/draw/components/MasterDrawModals';
import { DrawConverters } from '@/features/draw/drawConverters';
import { DRAW_TEMPLATES } from '@/features/draw/drawTemplates';
import { useMasterDrawStore } from '@/features/draw/stores/useMasterDrawStore';
import { api } from '@/services/api';
import { DrawToolType } from '@/features/draw/types';
import { toast } from 'sonner';

const TOOL_SHORTCUTS: Record<string, DrawToolType> = {
  v: 'select',
  h: 'hand',
  r: 'rect',
  u: 'rounded-rect',
  d: 'diamond',
  o: 'ellipse',
  b: 'cylinder',
  l: 'cloud',
  c: 'connector',
  p: 'freehand',
  n: 'sticky',
  t: 'text',
  f: 'frame',
  e: 'eraser',
};

export const MasterDrawPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { drawId } = useParams();

  const fileIdParam = searchParams.get('fileId') || drawId;
  const templateIdParam = searchParams.get('template');

  const {
    tabs,
    uiSkin,
    isPresentationOpen,
    setIsPresentationOpen,
    openNewDocument,
    openImportedDocument,
    setActiveTabId,
    saveDocument,
    undo,
    redo,
    copySelected,
    cutSelected,
    pasteClipboard,
    duplicateSelected,
    deleteSelected,
    selectAllOnPage,
    groupSelected,
    moveSelectedBy,
    setActiveTool,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
  } = useMasterDrawStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // Load diagram from Master Cloud fileId or query template
  useEffect(() => {
    let isMounted = true;
    async function loadDiagram() {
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
                const text = await blob.text();
                if (file.extension.toLowerCase() === 'svg' || text.trim().startsWith('<svg')) {
                  const elements = DrawConverters.importSvgToElements(text);
                  openImportedDocument({ title: cleanTitle, elements }, file.id, cleanTitle);
                } else {
                  const data = JSON.parse(text);
                  openImportedDocument(data, file.id, cleanTitle);
                }
              } catch {
                openImportedDocument(
                  { title: cleanTitle, pages: DRAW_TEMPLATES[0].buildPages(cleanTitle) },
                  file.id,
                  cleanTitle
                );
              }
            } else {
              openImportedDocument(
                { title: cleanTitle, pages: DRAW_TEMPLATES[0].buildPages(cleanTitle) },
                file.id,
                cleanTitle
              );
            }
            toast.success(`Opened "${file.name}"`);
          }
        } catch (err) {
          console.error('Failed loading Master Draw file:', err);
          toast.error('Could not open diagram from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = DRAW_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl) openNewDocument(tpl.id);
      }
    }
    loadDiagram();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPresentationOpen) {
        setIsPresentationOpen(false);
        return;
      }
      if (isPresentationOpen) return;

      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      const lower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && lower === 's') {
        e.preventDefault();
        saveDocument();
        toast.success('Diagram saved to Master Cloud');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && lower === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
        return;
      }

      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (lower === 'y' || (lower === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'c') {
        e.preventDefault();
        copySelected();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'x') {
        e.preventDefault();
        cutSelected();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'v') {
        e.preventDefault();
        pasteClipboard();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'd') {
        e.preventDefault();
        duplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'a') {
        e.preventDefault();
        selectAllOnPage();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'g') {
        e.preventDefault();
        groupSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === '?') {
        e.preventDefault();
        setIsShortcutsOpen(true);
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') moveSelectedBy(-step, 0);
        if (e.key === 'ArrowRight') moveSelectedBy(step, 0);
        if (e.key === 'ArrowUp') moveSelectedBy(0, -step);
        if (e.key === 'ArrowDown') moveSelectedBy(0, step);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && TOOL_SHORTCUTS[lower]) {
        setActiveTool(TOOL_SHORTCUTS[lower]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isPresentationOpen,
    setIsPresentationOpen,
    saveDocument,
    undo,
    redo,
    copySelected,
    cutSelected,
    pasteClipboard,
    duplicateSelected,
    deleteSelected,
    selectAllOnPage,
    groupSelected,
    moveSelectedBy,
    setActiveTool,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
  ]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-draw-root flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      {/* Scoped WPS Rose/Magenta Vector Studio Skin Tokens */}
      <style>{`
        .master-draw-root[data-wps-skin="wps-rose"] {
          --background: 330 22% 96%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 330 81% 52%;
          --primary-foreground: 0 0% 100%;
          --secondary: 330 24% 94%;
          --secondary-foreground: 222 47% 18%;
          --muted: 330 16% 89%;
          --muted-foreground: 215 16% 42%;
          --accent: 330 35% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 330 18% 86%;
          --input: 330 18% 86%;
        }
        .master-draw-root[data-wps-skin="wps-light"] {
          --background: 215 24% 93%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 330 81% 52%;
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
        .master-draw-root[data-wps-skin="wps-dark"] {
          --background: 222 30% 10%;
          --foreground: 210 30% 95%;
          --card: 222 28% 14%;
          --card-foreground: 210 30% 95%;
          --popover: 222 28% 15%;
          --popover-foreground: 210 30% 95%;
          --primary: 330 84% 60%;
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
        .master-draw-root[data-wps-skin="wps-rose"] .wps-draw-header {
          background: linear-gradient(90deg, #fff1f6 0%, #fce7f3 100%);
        }
        .master-draw-root[data-wps-skin="wps-light"] .wps-draw-header {
          background-color: #f3f5f8;
        }
      `}</style>

      {/* Top WPS Master Draw Navbar + Multi-Tab Bar */}
      <MasterDrawNavbar />

      {/* Main Collapsible Studio Ribbon */}
      <div className="relative z-30 shrink-0">
        <MasterDrawRibbon />
      </div>

      {/* 3-Pane Infinite Vector Workspace */}
      <div className="flex-1 relative flex overflow-hidden z-10">
        {isLoadingFile ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="h-8 w-8 rounded-full border-2 border-[#ec4899] border-t-transparent animate-spin" />
            <span className="text-sm">Opening diagram from Master Cloud...</span>
          </div>
        ) : (
          <>
            <MasterDrawShapesSidebar />
            <MasterDrawCanvasStage />
            <MasterDrawInspector />
          </>
        )}
      </div>

      {/* Multi-Page Tabs & Zoom Status Bar */}
      <MasterDrawBottomBar />

      {/* Modals, Command Palette, Backstage, and Fullscreen Presentation */}
      <MasterDrawModals />
      <MasterDrawBackstage />
    </div>
  );
};

export default MasterDrawPage;
