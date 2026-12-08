import React, { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/services/api';
import { MasterWhiteboardNavbar } from '@/features/whiteboard/components/MasterWhiteboardNavbar';
import { MasterWhiteboardStage } from '@/features/whiteboard/components/MasterWhiteboardStage';
import { MasterWhiteboardToolbar } from '@/features/whiteboard/components/MasterWhiteboardToolbar';
import { MasterWhiteboardModals } from '@/features/whiteboard/components/MasterWhiteboardModals';
import { useMasterWhiteboardStore } from '@/features/whiteboard/stores/useMasterWhiteboardStore';
import { parseMboardJson } from '@/features/whiteboard/whiteboardEngine';

export const MasterWhiteboardPage: React.FC = () => {
  const { boardId } = useParams<{ boardId?: string }>();
  const [searchParams] = useSearchParams();
  const fileId = searchParams.get('fileId') || (boardId && boardId !== 'new' ? boardId : null);
  const templateParam = searchParams.get('template');

  const {
    loadBoardDoc,
    applyTemplate,
    initCollabSync,
    addElement,
    setTool,
    undo,
    redo,
    deleteSelected,
    duplicateSelected,
    saveToCloudDrive,
    setSaveMessage,
  } = useMasterWhiteboardStore();

  useEffect(() => {
    initCollabSync();
  }, [initCollabSync]);

  // Apply starter template if requested via ?template=
  useEffect(() => {
    if (!fileId && templateParam) {
      applyTemplate(templateParam);
    }
  }, [fileId, templateParam, applyTemplate]);

  // Load .mboard or image asset from Master Cloud Drive
  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;

    const loadCloudFile = async () => {
      try {
        setSaveMessage('Loading whiteboard from Master Cloud...');
        const [meta, blob] = await Promise.all([api.getFileById(fileId), api.getFileBlob(fileId)]);
        if (cancelled) return;
        if (!blob) {
          setSaveMessage('Could not read file contents from Cloud');
          setTimeout(() => setSaveMessage(null), 2500);
          return;
        }

        const ext = (meta?.extension || meta?.name?.split('.').pop() || '').toLowerCase();
        if (ext === 'mboard' || ext === 'json') {
          const text = await blob.text();
          const parsed = parseMboardJson(text);
          if (parsed) {
            loadBoardDoc({
              ...parsed,
              fileId,
              title: meta?.name?.replace(/\.mboard$/i, '') || parsed.title,
            });
            setSaveMessage(`Opened "${meta?.name || parsed.title}"`);
            setTimeout(() => setSaveMessage(null), 2200);
            return;
          }
        }

        if (['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) {
          const reader = new FileReader();
          reader.onload = () => {
            const src = String(reader.result || '');
            const img = new Image();
            img.onload = () => {
              const scale = Math.min(1, 520 / Math.max(img.width, img.height, 1));
              addElement(
                {
                  id: `cloud-img-${Date.now()}`,
                  kind: 'image',
                  x: 160,
                  y: 120,
                  width: Math.max(160, Math.round(img.width * scale)),
                  height: Math.max(120, Math.round(img.height * scale)),
                  src,
                  title: meta?.name || 'Cloud Image',
                  zIndex: 20,
                },
                true
              );
              setSaveMessage(`Pinned "${meta?.name}" onto whiteboard`);
              setTimeout(() => setSaveMessage(null), 2400);
            };
            img.src = src;
          };
          reader.readAsDataURL(blob);
          return;
        }

        setSaveMessage(null);
      } catch (err: any) {
        if (!cancelled) {
          setSaveMessage(err?.message || 'Could not load board file');
          setTimeout(() => setSaveMessage(null), 3000);
        }
      }
    };

    loadCloudFile();
    return () => {
      cancelled = true;
    };
  }, [fileId, loadBoardDoc, addElement, setSaveMessage]);

  // Global clean FigJam-style keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;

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
        saveToCloudDrive();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelected();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case 'v':
          setTool('select');
          break;
        case 'h':
          setTool('hand');
          break;
        case 'p':
          setTool('pen');
          break;
        case 'g':
          setTool('highlighter');
          break;
        case 'k':
          setTool('laser');
          break;
        case 'e':
          setTool('eraser');
          break;
        case 'n':
          setTool('sticky');
          break;
        case 's':
          setTool('shape');
          break;
        case 'c':
          setTool('connector');
          break;
        case 't':
          setTool('text');
          break;
        case 'f':
          setTool('frame');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, saveToCloudDrive, duplicateSelected, deleteSelected, setTool]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-50">
      <MasterWhiteboardNavbar />
      <MasterWhiteboardStage />
      <MasterWhiteboardToolbar />
      <MasterWhiteboardModals />
    </main>
  );
};

export default MasterWhiteboardPage;
