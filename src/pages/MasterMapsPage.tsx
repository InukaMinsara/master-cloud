import React, { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import { MasterMapsNavbar } from '@/features/maps/components/MasterMapsNavbar';
import { MasterMapsStage, masterMapsRuntime } from '@/features/maps/components/MasterMapsStage';
import { MasterMapsLeftDock } from '@/features/maps/components/MasterMapsLeftDock';
import { MasterMapsRightPanel } from '@/features/maps/components/MasterMapsRightPanel';
import { MasterMapsModals } from '@/features/maps/components/MasterMapsModals';
import { parseBulkGeoCsv, parseMmapProjectJson } from '@/features/maps/mapsEngine';
import { useMasterMapsStore } from '@/features/maps/stores/useMasterMapsStore';

export const MasterMapsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { mapId } = useParams();
  const fileIdParam = searchParams.get('fileId') || mapId;
  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const qParam = searchParams.get('q');

  const {
    project,
    setToolMode,
    saveToCloudDrive,
    loadMmapProject,
    flyTo,
    inspectCoordinates,
    runOmniSearch,
    addExifPhotos,
    setBulkDataset,
  } = useMasterMapsStore();

  // Deep-link coordinates or query search params
  useEffect(() => {
    if (latParam && lngParam && !Number.isNaN(Number(latParam)) && !Number.isNaN(Number(lngParam))) {
      const lat = Number(latParam);
      const lng = Number(lngParam);
      flyTo([lng, lat], 16, 55);
      inspectCoordinates(lat, lng, qParam || undefined);
    } else if (qParam) {
      runOmniSearch(qParam);
    }
  }, [latParam, lngParam, qParam]);

  // Load .mmap / .csv / .geojson / geo-image file from Master Cloud Drive
  useEffect(() => {
    let mounted = true;
    async function loadCloudFile() {
      if (!fileIdParam) return;
      if (project.fileId === fileIdParam) return;
      try {
        const [file, blob] = await Promise.all([api.getFileById(fileIdParam), api.getFileBlob(fileIdParam)]);
        if (!mounted || !file || !blob) return;
        const ext = (file.extension || '').toLowerCase();

        if (ext === 'mmap' || blob.type.includes('master-map')) {
          const parsed = parseMmapProjectJson(await blob.text());
          if (parsed) {
            loadMmapProject(parsed, file.id);
            toast.success(`Loaded "${file.name}" from Cloud Drive`);
          }
        } else if (ext === 'csv') {
          const pts = parseBulkGeoCsv(await blob.text());
          if (pts.length) {
            setBulkDataset(pts, 'heatmap');
            flyTo([pts[0].lng, pts[0].lat], 11, 25);
            toast.success(`Plotted ${pts.length} rows from "${file.name}"`);
          }
        } else if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
          const imgFile = new File([blob], file.name, { type: blob.type || `image/${ext}` });
          await addExifPhotos([imgFile]);
        }
      } catch (err) {
        console.error('[MasterMaps] Failed loading cloud file:', err);
      }
    }
    loadCloudFile();
    return () => {
      mounted = false;
    };
  }, [fileIdParam]);

  // Global keyboard shortcuts (ESC cancels active drawing/picking tool, Ctrl+S saves .mmap)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolMode('browse');
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveToCloudDrive();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setToolMode, saveToCloudDrive]);

  const handleRecordFlyover = async () => {
    toast.loading('Recording 3D WebGL Flyover video (~4.5s)...', { id: 'flyover-rec' });
    const blob = await masterMapsRuntime.startFlyoverVideo();
    if (!blob) {
      toast.error('Flyover capture not supported on this canvas', { id: 'flyover-rec' });
      return;
    }
    try {
      const cleanName = (project.title || 'flyover').replace(/[^a-zA-Z0-9-_ ]/g, '').trim();
      const videoFile = new File([blob], `${cleanName}-3d-flyover.webm`, { type: 'video/webm' });
      const uploaded = await api.uploadFile(videoFile, null);
      await useFileStore.getState().fetchItems();
      toast.success('3D Flyover saved to Cloud Drive! Opening in Master Vids...', { id: 'flyover-rec' });
      if (uploaded?.id) {
        navigate(`/canvas/vids?fileId=${uploaded.id}`);
      } else {
        navigate('/canvas/vids');
      }
    } catch {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'master-maps-flyover.webm';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Downloaded 3D Flyover .webm locally', { id: 'flyover-rec' });
    }
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-slate-950 text-slate-100">
      <MasterMapsNavbar onRecordFlyover={handleRecordFlyover} />
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <MasterMapsStage />
        <MasterMapsLeftDock onRecordFlyover={handleRecordFlyover} />
        <MasterMapsRightPanel />
      </div>
      <MasterMapsModals />
    </div>
  );
};

export default MasterMapsPage;
