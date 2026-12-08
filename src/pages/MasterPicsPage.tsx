import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MasterPicsNavbar } from '@/features/pics/components/MasterPicsNavbar';
import { MasterPicsToolbar } from '@/features/pics/components/MasterPicsToolbar';
import { MasterPicsCanvasStage, sharedPicsImageCache } from '@/features/pics/components/MasterPicsCanvasStage';
import { MasterPicsRightDock } from '@/features/pics/components/MasterPicsRightDock';
import { MasterPicsModals } from '@/features/pics/components/MasterPicsModals';
import { parsePicsProjectJson } from '@/features/pics/picsEngine';
import { useMasterPicsStore } from '@/features/pics/stores/useMasterPicsStore';
import { api } from '@/services/api';
import { PicsToolType } from '@/features/pics/types';
import { toast } from 'sonner';

const TOOL_KEYS: Record<string, PicsToolType> = {
  v: 'select',
  m: 'marquee',
  b: 'brush',
  e: 'eraser',
  g: 'bucket',
  i: 'eyedropper',
  p: 'pen-vector',
  u: 'shape',
  t: 'text',
  c: 'crop',
  w: 'cutout',
  h: 'hand',
};

export const MasterPicsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { picId } = useParams();
  const fileIdParam = searchParams.get('fileId') || picId;
  const templateParam = searchParams.get('template');
  const modeParam = searchParams.get('mode');

  const {
    uiSkin,
    tabs,
    selectedLayerId,
    setActiveTabId,
    openNewProject,
    openImportedProject,
    openImageAssetAsProject,
    setWorkspaceMode,
    loadAiModels,
    setActiveTool,
    setBrushColor,
    setSecondaryColor,
    brushColor,
    secondaryColor,
    undo,
    redo,
    deleteLayer,
    saveProject,
    setIsCommandPaletteOpen,
    setIsShortcutsOpen,
  } = useMasterPicsStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);

  useEffect(() => {
    loadAiModels();
  }, [loadAiModels]);

  useEffect(() => {
    if (modeParam === 'lightroom' || modeParam === 'illustrator' || modeParam === 'designer' || modeParam === 'photos-ai') {
      setWorkspaceMode(modeParam);
    }
  }, [modeParam, setWorkspaceMode]);

  useEffect(() => {
    let mounted = true;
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
          if (!mounted || !file || !blob) return;
          const cleanName = file.name.replace(/\.[^/.]+$/, '');
          const ext = (file.extension || '').toLowerCase();
          if (ext === 'mpic' || blob.type.includes('json')) {
            const parsed = parsePicsProjectJson(await blob.text());
            if (parsed) {
              openImportedProject(parsed, file.id, cleanName);
              toast.success(`Opened Master Pics project "${file.name}"`);
              return;
            }
          }
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result || '');
            const img = new Image();
            img.onload = () => {
              openImageAssetAsProject(file.name, dataUrl, img.naturalWidth, img.naturalHeight, file.id);
              toast.success(`Loaded "${file.name}" into Master Pics Studio`);
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(blob);
        } catch (err: any) {
          toast.error(err?.message || 'Failed to load photo');
        } finally {
          if (mounted) setIsLoadingFile(false);
        }
      } else if (templateParam) {
        openNewProject(templateParam);
      }
    }
    loadFile();
    return () => {
      mounted = false;
    };
  }, [fileIdParam, templateParam]);

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveProject('mpic', sharedPicsImageCache);
        toast.success('Saved .mpic design to Master Cloud');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
        return;
      }
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        setIsShortcutsOpen(true);
        return;
      }
      if (e.key.toLowerCase() === 'x' && !e.ctrlKey && !e.metaKey) {
        const tmp = brushColor;
        setBrushColor(secondaryColor);
        setSecondaryColor(tmp);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerId) {
        e.preventDefault();
        deleteLayer(selectedLayerId);
        return;
      }
      const mapped = TOOL_KEYS[e.key.toLowerCase()];
      if (mapped && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setActiveTool(mapped);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [brushColor, secondaryColor, selectedLayerId, undo, redo, deleteLayer, saveProject, setActiveTool, setBrushColor, setSecondaryColor, setIsCommandPaletteOpen, setIsShortcutsOpen]);

  const skinRootClass =
    uiSkin === 'wps-light'
      ? 'pics-skin-light'
      : uiSkin === 'lightroom-slate'
      ? 'pics-skin-lightroom'
      : uiSkin === 'designer-glass'
      ? 'pics-skin-designer'
      : 'pics-skin-photoshop';

  return (
    <div className={`master-pics-studio-root ${skinRootClass} flex flex-col h-screen w-full overflow-hidden bg-background text-foreground antialiased`}>
      <style>{`
        .pics-skin-photoshop {
          --background: 222 47% 6%;
          --foreground: 210 40% 96%;
          --card: 222 40% 9%;
          --secondary: 220 32% 14%;
          --border: 217 26% 18%;
          color-scheme: dark;
        }
        .pics-skin-lightroom {
          --background: 218 22% 11%;
          --foreground: 210 30% 95%;
          --card: 218 22% 14%;
          --secondary: 217 20% 20%;
          --border: 215 18% 24%;
          color-scheme: dark;
        }
        .pics-skin-designer {
          --background: 245 45% 8%;
          --foreground: 210 40% 97%;
          --card: 245 38% 12%;
          --secondary: 244 34% 18%;
          --border: 244 28% 24%;
          color-scheme: dark;
        }
        .pics-skin-light {
          --background: 210 25% 97%;
          --foreground: 222 47% 11%;
          --card: 0 0% 100%;
          --secondary: 210 20% 93%;
          --border: 214 20% 85%;
          color-scheme: light;
        }
      `}</style>

      <MasterPicsNavbar />

      {isLoadingFile ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <div className="h-9 w-9 rounded-full border-2 border-[#06b6d4]/30 border-t-[#06b6d4] animate-spin" />
          <p className="text-xs font-semibold">Loading photo / .mpic layer stack...</p>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <MasterPicsToolbar />
          <MasterPicsCanvasStage />
          <MasterPicsRightDock />
        </div>
      )}

      <MasterPicsModals />
    </div>
  );
};
