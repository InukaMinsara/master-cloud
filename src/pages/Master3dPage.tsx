import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/services/api';
import { Master3dHeader } from '@/features/studio3d/components/Master3dHeader';
import { Master3dOutliner } from '@/features/studio3d/components/Master3dOutliner';
import { Master3dProperties } from '@/features/studio3d/components/Master3dProperties';
import { Master3dModals } from '@/features/studio3d/components/Master3dRenderModal';
import { Master3dTimeline } from '@/features/studio3d/components/Master3dTimeline';
import { Master3dViewport } from '@/features/studio3d/components/Master3dViewport';
import {
  importGlbToNodes,
  importObjToNodes,
  importStlToNodes,
  parseM3dBundle,
} from '@/features/studio3d/meshEngine';
import { useMaster3dStore } from '@/features/studio3d/stores/useMaster3dStore';

export function Master3dPage() {
  const [searchParams] = useSearchParams();
  const { projectId } = useParams();
  const activeFileId = searchParams.get('fileId') || projectId || null;

  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const toastMessage = useMaster3dStore((s) => s.toastMessage);
  const loadBundle = useMaster3dStore((s) => s.loadBundle);
  const importNodes = useMaster3dStore((s) => s.importNodes);
  const setToast = useMaster3dStore((s) => s.setToast);

  // Load cloud project or 3D asset when fileId/projectId is in URL
  useEffect(() => {
    if (!activeFileId) return;
    let cancelled = false;

    (async () => {
      setIsLoadingCloud(true);
      try {
        const meta = await api.getFileById(activeFileId);
        const blob = meta?.storage_path ? await api.getFileBlob(meta.storage_path) : null;
        if (cancelled || !blob) {
          setIsLoadingCloud(false);
          return;
        }
        const name = meta?.name || 'Cloud 3D File';
        const ext = (meta?.extension || name.split('.').pop() || '').toLowerCase();

        if (ext === 'm3d' || ext === 'json') {
          const text = await blob.text();
          const bundle = parseM3dBundle(text);
          if (bundle) {
            loadBundle(bundle, { fileId: activeFileId, isCloudM3d: true });
            setToast(`Loaded "${bundle.title}" from Master Cloud`);
          }
        } else if (ext === 'obj') {
          const text = await blob.text();
          const nodes = importObjToNodes(text, name.replace(/\.obj$/i, ''));
          useMaster3dStore.setState({ title: name.replace(/\.obj$/i, ''), fileId: activeFileId, isCloudM3d: false, nodes: [], selectedId: null });
          importNodes(nodes, name);
        } else if (ext === 'stl') {
          const buf = await blob.arrayBuffer();
          const nodes = importStlToNodes(buf, name.replace(/\.stl$/i, ''));
          useMaster3dStore.setState({ title: name.replace(/\.stl$/i, ''), fileId: activeFileId, isCloudM3d: false, nodes: [], selectedId: null });
          importNodes(nodes, name);
        } else if (ext === 'glb' || ext === 'gltf') {
          const buf = await blob.arrayBuffer();
          const nodes = await importGlbToNodes(buf, name.replace(/\.(glb|gltf)$/i, ''));
          useMaster3dStore.setState({ title: name.replace(/\.(glb|gltf)$/i, ''), fileId: activeFileId, isCloudM3d: false, nodes: [], selectedId: null });
          importNodes(nodes, name);
        }
      } catch (err: any) {
        setToast(err?.message || 'Could not load 3D file from Master Cloud');
      } finally {
        if (!cancelled) setIsLoadingCloud(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeFileId]);

  // Blender-authentic keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const s = useMaster3dStore.getState();

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        s.saveM3dToCloud();
        return;
      }

      if (e.key === 'F12') {
        e.preventDefault();
        s.triggerRender();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        s.setMode(s.mode === 'edit' ? 'object' : 'edit');
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        s.duplicateSelected();
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'g':
          s.setGizmo('translate');
          break;
        case 'r':
          s.setGizmo('rotate');
          break;
        case 's':
          s.setGizmo('scale');
          break;
        case 'x':
        case 'delete':
        case 'backspace':
          if (s.mode === 'object') s.deleteSelected();
          break;
        case 'i':
          s.insertKeyframeAtCurrentFrame();
          break;
        case ' ':
          e.preventDefault();
          s.setTimelinePlaying(!s.timeline.isPlaying);
          break;
        case '[':
          s.setSculptRadius(s.sculptRadius - 0.1);
          break;
        case ']':
          s.setSculptRadius(s.sculptRadius + 0.1);
          break;
        case '1':
          s.triggerCameraCommand('front');
          break;
        case '3':
          s.triggerCameraCommand('right');
          break;
        case '7':
          s.triggerCameraCommand('top');
          break;
        case '0':
          s.triggerCameraCommand('camera');
          break;
        case '.':
          s.triggerCameraCommand('frame');
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'm3d') {
        const bundle = parseM3dBundle(await file.text());
        if (bundle) loadBundle(bundle);
      } else if (ext === 'obj') {
        importNodes(importObjToNodes(await file.text(), file.name), file.name);
      } else if (ext === 'stl') {
        importNodes(importStlToNodes(await file.arrayBuffer(), file.name), file.name);
      } else if (ext === 'glb' || ext === 'gltf') {
        importNodes(await importGlbToNodes(await file.arrayBuffer(), file.name), file.name);
      }
    } catch (err: any) {
      setToast(err?.message || 'Failed to drop 3D file');
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className="flex h-screen w-full flex-col overflow-hidden bg-[#181a20] text-slate-100"
    >
      <Master3dHeader />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="hidden md:flex">
          <Master3dOutliner />
        </div>

        <main className="relative flex flex-1 flex-col min-w-0">
          <Master3dViewport />
          <Master3dTimeline />

          {isLoadingCloud && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
              <div className="rounded-lg border border-[#3a3f4c] bg-[#1e2027] px-5 py-3 text-xs font-medium text-white shadow-xl">
                Loading 3D Scene from Master Cloud...
              </div>
            </div>
          )}

          {toastMessage && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-40 rounded-full border border-[#f97316]/40 bg-[#1a1c22]/95 px-4 py-1.5 text-xs font-medium text-white shadow-2xl backdrop-blur">
              {toastMessage}
            </div>
          )}
        </main>

        <div className="hidden sm:flex">
          <Master3dProperties />
        </div>
      </div>

      <Master3dModals />
    </div>
  );
}
