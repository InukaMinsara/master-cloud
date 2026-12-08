import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MasterVidsNavbar } from '@/features/vids/components/MasterVidsNavbar';
import { MasterVidsAssetPanel } from '@/features/vids/components/MasterVidsAssetPanel';
import { MasterVidsPreviewMonitor } from '@/features/vids/components/MasterVidsPreviewMonitor';
import { MasterVidsInspector } from '@/features/vids/components/MasterVidsInspector';
import { MasterVidsTimeline } from '@/features/vids/components/MasterVidsTimeline';
import { MasterVidsModals } from '@/features/vids/components/MasterVidsModals';
import { VIDS_TEMPLATES } from '@/features/vids/vidsTemplates';
import { useMasterVidsStore } from '@/features/vids/stores/useMasterVidsStore';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterVidsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { vidId } = useParams();

  const fileIdParam = searchParams.get('fileId') || vidId;
  const templateIdParam = searchParams.get('template');

  const {
    tabs,
    activeTabId,
    uiSkin,
    openNewProject,
    openImportedProject,
    importMediaFile,
    addAssetToTimeline,
    setActiveTabId,
    saveProject,
    togglePlay,
    splitClipAtPlayhead,
    duplicateClip,
    deleteClip,
    undo,
    redo,
    setCurrentTimeSec,
    currentTimeSec,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
  } = useMasterVidsStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  useEffect(() => {
    let isMounted = true;
    async function loadFile() {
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
            const ext = file.extension.toLowerCase();
            if (ext === 'mvid' || ext === 'json') {
              const json = JSON.parse(await blob.text());
              openImportedProject(json, file.id, file.name.replace(/\.[^/.]+$/, ''));
            } else {
              // Video / audio opened straight into CapCut timeline!
              openNewProject('blank-timeline', file.name.replace(/\.[^/.]+$/, ''));
              const f = new File([blob], file.name, { type: file.mime_type || 'video/mp4' });
              const asset = await importMediaFile(f);
              addAssetToTimeline(asset.id, 0);
            }
            toast.success(`Opened "${file.name}" in Master Vids`);
          }
        } catch (err) {
          console.error('Failed loading Master Vids project:', err);
          toast.error('Could not load video asset from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = VIDS_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl) openNewProject(tpl.id);
      }
    }
    loadFile();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      const lower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && lower === 's') {
        e.preventDefault();
        saveProject();
        toast.success('Project saved');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && lower === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
        return;
      }
      if (inInput) return;

      if (e.code === 'Space' || lower === 'k') {
        e.preventDefault();
        togglePlay();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'b') {
        e.preventDefault();
        splitClipAtPlayhead();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'd') {
        e.preventDefault();
        duplicateClip();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (lower === 'y' || (lower === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteClip();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTimeSec(currentTimeSec - 1 / (currentTab?.fps || 30));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentTimeSec(currentTimeSec + 1 / (currentTab?.fps || 30));
      } else if (e.key === '?') {
        e.preventDefault();
        setIsShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    saveProject,
    togglePlay,
    splitClipAtPlayhead,
    duplicateClip,
    deleteClip,
    undo,
    redo,
    setCurrentTimeSec,
    currentTimeSec,
    currentTab?.fps,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
  ]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-vids-root flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      {/* Scoped CapCut Obsidian Pro & Daylight Skins */}
      <style>{`
        .master-vids-root[data-wps-skin="capcut-dark"] {
          --background: 226 30% 8%;
          --foreground: 210 35% 96%;
          --card: 226 26% 12%;
          --card-foreground: 210 35% 96%;
          --popover: 226 26% 13%;
          --popover-foreground: 210 35% 96%;
          --primary: 189 94% 43%;
          --primary-foreground: 222 47% 11%;
          --secondary: 225 22% 17%;
          --secondary-foreground: 210 30% 94%;
          --muted: 225 20% 22%;
          --muted-foreground: 215 16% 65%;
          --accent: 225 22% 20%;
          --accent-foreground: 210 35% 96%;
          --border: 224 20% 21%;
          --input: 224 20% 21%;
        }
        .master-vids-root[data-wps-skin="capcut-teal"] {
          --background: 218 42% 8%;
          --foreground: 190 100% 96%;
          --card: 216 36% 12%;
          --card-foreground: 190 100% 96%;
          --popover: 216 36% 13%;
          --popover-foreground: 190 100% 96%;
          --primary: 187 95% 45%;
          --primary-foreground: 222 47% 11%;
          --secondary: 214 30% 17%;
          --secondary-foreground: 190 60% 92%;
          --muted: 214 25% 22%;
          --muted-foreground: 200 20% 66%;
          --accent: 190 40% 20%;
          --accent-foreground: 190 100% 96%;
          --border: 204 32% 22%;
          --input: 204 32% 22%;
        }
        .master-vids-root[data-wps-skin="wps-light"] {
          --background: 215 24% 94%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 189 94% 38%;
          --primary-foreground: 0 0% 100%;
          --secondary: 214 24% 94%;
          --secondary-foreground: 222 47% 18%;
          --muted: 214 20% 88%;
          --muted-foreground: 215 16% 42%;
          --accent: 214 30% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 214 22% 85%;
          --input: 214 22% 85%;
        }
      `}</style>

      {/* Top CapCut Studio Navbar */}
      <MasterVidsNavbar />

      {/* Main 3-Pane Top Studio + Bottom NLE Multi-Track Timeline */}
      {isLoadingFile ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 rounded-full border-2 border-[#06b6d4] border-t-transparent animate-spin" />
          <span className="text-sm">Loading timeline & media into Master Vids...</span>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <MasterVidsAssetPanel />
            <MasterVidsPreviewMonitor />
            <MasterVidsInspector />
          </div>
          <MasterVidsTimeline />
        </div>
      )}

      {/* Export, Screen/Webcam Recorder, Backstage & Shortcuts */}
      <MasterVidsModals />
    </div>
  );
};

export default MasterVidsPage;
