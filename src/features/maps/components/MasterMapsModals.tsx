import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Download,
  FileCode2,
  Camera,
  FileText,
  FileSpreadsheet,
  HardDriveDownload,
  Trash2,
  Globe,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { useMasterPicsStore } from '@/features/pics/stores/useMasterPicsStore';
import {
  exportProjectToGeoJson,
  exportProjectToGpx,
  exportProjectToKml,
  parseBulkGeoCsv,
  serializeMmapProjectJson,
} from '../mapsEngine';
import { deleteOfflineRegionSnapshot } from '../services/mapsApiService';
import { useMasterMapsStore } from '../stores/useMasterMapsStore';
import { masterMapsRuntime } from './MasterMapsStage';
import { toast } from 'sonner';

function triggerDownload(filename: string, content: string | Blob, mime = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const MasterMapsModals: React.FC = () => {
  const navigate = useNavigate();
  const { openNewDocument } = useMasterDocsStore();
  const { openImageAssetAsProject } = useMasterPicsStore();

  const {
    project,
    activeRoute,
    placeIntel,
    selectedSpot,
    isExportModalOpen,
    setExportModalOpen,
    isBulkDataModalOpen,
    setBulkDataModalOpen,
    isOfflineModalOpen,
    setOfflineModalOpen,
    setBulkDataset,
    bulkDisplayMode,
    setBulkDisplayMode,
    addExifPhotos,
    flyTo,
    offlineSnapshots,
    refreshOfflineSnapshots,
    saveCurrentRegionOffline,
    loadMmapProject,
  } = useMasterMapsStore();

  const [csvInput, setCsvInput] = useState(
    'name,lat,lng,value\nColombo Fort,6.9344,79.8428,90\nKandy Lake,7.2906,80.6337,75\nGalle Fort,6.0269,80.2170,68\nElla Rock,6.8547,81.0504,82\nSigiriya,7.9570,80.7603,95'
  );
  const [regionName, setRegionName] = useState('');

  useEffect(() => {
    if (isOfflineModalOpen) refreshOfflineSnapshots();
  }, [isOfflineModalOpen, refreshOfflineSnapshots]);

  const handleSendSnapshotToPics = async () => {
    const png = masterMapsRuntime.capturePngDataUrl();
    if (!png) {
      toast.error('Snapshot failed');
      return;
    }
    openImageAssetAsProject(`${project.title} Aerial`, png, 1280, 720);
    setExportModalOpen(false);
    navigate('/canvas/pics');
  };

  const handleExportDueDiligenceToDocs = () => {
    const spotTitle = selectedSpot?.name || project.title;
    const html = `
      <h1>Site &amp; Spatial Due Diligence Report: ${spotTitle}</h1>
      <p><strong>Coordinates:</strong> ${selectedSpot?.lat.toFixed(5) || project.center[1].toFixed(5)}, ${selectedSpot?.lng.toFixed(5) || project.center[0].toFixed(5)}</p>
      <p><strong>Elevation:</strong> ${placeIntel?.elevationM ?? 'N/A'} meters ASL</p>
      <p><strong>Weather:</strong> ${placeIntel?.weather?.current?.temperature_2m ?? '--'}°C · Wind ${placeIntel?.weather?.current?.wind_speed_10m ?? '--'} km/h</p>
      <p><strong>Air Quality (US AQI):</strong> ${placeIntel?.aqi?.us_aqi ?? 'N/A'} (PM2.5: ${placeIntel?.aqi?.pm2_5 ?? '--'})</p>
      <p><strong>GloFAS River Flood Discharge:</strong> ${placeIntel?.flood?.river_discharge?.[0] ?? 'N/A'} m³/s</p>
      <h2>Survey Lots (${project.polygons.length})</h2>
      <ul>${project.polygons.map((p) => `<li><strong>${p.name}:</strong> ${p.metrics.arpFormatted} (${p.metrics.perches} Perches / ${p.metrics.areaM2} m²)</li>`).join('')}</ul>
      <h2>Custom Pins (${project.pins.length})</h2>
      <ul>${project.pins.map((p) => `<li>${p.name} (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})</li>`).join('')}</ul>
    `;
    openNewDocument(`${spotTitle} Site Brief`, html);
    setExportModalOpen(false);
    navigate('/canvas/docs');
  };

  const handleCopySiteEmbed = () => {
    const [lng, lat] = project.center;
    const html = `<iframe src="https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.02},${lat - 0.02},${lng + 0.02},${lat + 0.02}&layer=mapnik" width="100%" height="420" style="border:0;border-radius:12px"></iframe>`;
    navigator.clipboard?.writeText(html);
    toast.success('Copied responsive embed HTML for Master Sites!');
  };

  const cleanSlug = (project.title || 'master-map').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <>
      {/* 1. EXPORT & SUITE BRIDGE MODAL */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-950 border border-slate-700 p-5 text-slate-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-white">Export GIS &amp; Master Suite Bridges</h3>
              <button onClick={() => setExportModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={() => triggerDownload(`${cleanSlug}.mmap`, serializeMmapProjectJson(project), 'application/json')}
                className="justify-start gap-2 border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs"
              >
                <Download className="h-4 w-4 text-emerald-400" /> Download .mmap
              </Button>
              <Button
                variant="outline"
                onClick={() => triggerDownload(`${cleanSlug}.geojson`, exportProjectToGeoJson(project), 'application/geo+json')}
                className="justify-start gap-2 border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs"
              >
                <FileCode2 className="h-4 w-4 text-cyan-400" /> Export GeoJSON
              </Button>
              <Button
                variant="outline"
                onClick={() => triggerDownload(`${cleanSlug}.kml`, exportProjectToKml(project), 'application/vnd.google-earth.kml+xml')}
                className="justify-start gap-2 border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs"
              >
                <Globe className="h-4 w-4 text-amber-400" /> Google Earth .KML
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  triggerDownload(`${cleanSlug}.gpx`, exportProjectToGpx(project, activeRoute?.coordinates || []), 'application/gpx+xml')
                }
                className="justify-start gap-2 border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs"
              >
                <Download className="h-4 w-4 text-pink-400" /> GPS Track .GPX
              </Button>
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" /> Master Cloud Suite Bridges
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Button onClick={handleSendSnapshotToPics} className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs gap-1.5">
                  <Camera className="h-3.5 w-3.5" /> Open in Master Pics
                </Button>
                <Button onClick={handleExportDueDiligenceToDocs} className="bg-blue-600 hover:bg-blue-500 text-white text-xs gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> Site Brief → Docs
                </Button>
                <Button onClick={handleCopySiteEmbed} className="bg-cyan-700 hover:bg-cyan-600 text-white text-xs gap-1.5">
                  <FileCode2 className="h-3.5 w-3.5" /> Embed → Sites
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. BULK SHEETS / CSV PLOTTER & EXIF PHOTO MEMORY MODAL */}
      {isBulkDataModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-slate-950 border border-slate-700 p-5 text-slate-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" /> Bulk Data &amp; EXIF Photo Map
              </h3>
              <button onClick={() => setBulkDataModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-300 font-semibold">Paste CSV (name, lat, lng, value) — Master Sheets Ready:</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => setBulkDisplayMode('heatmap')}
                    className={`px-2 py-0.5 rounded text-[10px] ${
                      bulkDisplayMode === 'heatmap' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Heatmap
                  </button>
                  <button
                    onClick={() => setBulkDisplayMode('clusters')}
                    className={`px-2 py-0.5 rounded text-[10px] ${
                      bulkDisplayMode === 'clusters' ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Point Pins
                  </button>
                </div>
              </div>
              <textarea
                rows={5}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 p-2.5 text-xs font-mono text-emerald-200 outline-none"
              />
              <Button
                onClick={() => {
                  const pts = parseBulkGeoCsv(csvInput);
                  if (!pts.length) {
                    toast.error('Need valid lat & lng columns');
                    return;
                  }
                  setBulkDataset(pts, bulkDisplayMode);
                  flyTo([pts[0].lng, pts[0].lat], 7.8, 25);
                  setBulkDataModalOpen(false);
                  toast.success(`Plotted ${pts.length} rows on Map!`);
                }}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
              >
                Plot Coordinates on Map
              </Button>
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="text-xs font-semibold text-pink-300">📷 Photo Memory Globe (Client-Side GPS EXIF Scan)</div>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length) {
                    await addExifPhotos(files);
                    setBulkDataModalOpen(false);
                  }
                }}
                className="text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-pink-600 file:text-white file:text-xs cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* 3. OFFLINE REGION VAULT MODAL */}
      {isOfflineModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-950 border border-slate-700 p-5 text-slate-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <HardDriveDownload className="h-4 w-4 text-violet-400" /> Offline Map Vault (IndexedDB)
              </h3>
              <button onClick={() => setOfflineModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                placeholder="Region snapshot name (e.g. Ella Trip Offline)"
                className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white outline-none"
              />
              <Button
                onClick={async () => {
                  await saveCurrentRegionOffline(regionName || project.title);
                  setRegionName('');
                }}
                className="bg-violet-600 hover:bg-violet-500 text-white text-xs"
              >
                Cache Now
              </Button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {offlineSnapshots.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">No offline region snapshots saved yet.</div>
              ) : (
                offlineSnapshots.map((snap: any) => (
                  <div key={snap.id} className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 flex justify-between items-center">
                    <button
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(snap.projectJson);
                          loadMmapProject(parsed);
                          setOfflineModalOpen(false);
                          toast.success(`Restored offline region "${snap.name}"`);
                        } catch {}
                      }}
                      className="text-left"
                    >
                      <div className="text-xs font-semibold text-white">{snap.name}</div>
                      <div className="text-[10px] text-slate-400">{new Date(snap.savedAt).toLocaleString()}</div>
                    </button>
                    <button
                      onClick={async () => {
                        await deleteOfflineRegionSnapshot(snap.id);
                        refreshOfflineSnapshots();
                      }}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
