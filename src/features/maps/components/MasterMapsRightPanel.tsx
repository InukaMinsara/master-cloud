import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Radio, X, Layers, RefreshCw, Globe2, ChevronUp } from 'lucide-react';
import { MAPS_BASEMAPS, MAPS_RADAR_CATALOG } from '../mapsTemplates';
import { useMasterMapsStore } from '../stores/useMasterMapsStore';

export const MasterMapsRightPanel: React.FC = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const {
    uiTheme,
    project,
    setBasemap,
    setCameraMode,
    terrainExaggeration,
    setTerrainExaggeration,
    isLayersDrawerOpen,
    setLayersDrawerOpen,
    activeRadars,
    toggleRadar,
    refreshRadarLayer,
    rainFrames,
    rainFrameIdx,
    setRainFrameIdx,
    rainPlaying,
    setRainPlaying,
    dronesList,
    setCustomDroneOverlay,
    isRadioOpen,
    setRadioOpen,
    radioStations,
    playingStation,
    setPlayingStation,
    loadRadioByCountry,
  } = useMasterMapsStore();

  const [showAllRadars, setShowAllRadars] = useState(false);
  const isLight = uiTheme === 'glass-light';

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingStation?.streamUrl) {
      audio.src = playingStation.streamUrl;
      audio.play().catch(() => {});
    } else {
      audio.pause();
      audio.src = '';
    }
  }, [playingStation]);

  const currentBasemapMeta = MAPS_BASEMAPS.find((b) => b.id === project.basemap) || MAPS_BASEMAPS[0];
  const visibleRadars = showAllRadars ? MAPS_RADAR_CATALOG : MAPS_RADAR_CATALOG.slice(0, 6);

  return (
    <>
      <audio ref={audioRef} className="hidden" />

      {/* Google Maps-Style Bottom-Left Visual Layers Card Button */}
      <div className="absolute bottom-4 left-3 z-20 flex items-end gap-2">
        <button
          onClick={() => setLayersDrawerOpen(!isLayersDrawerOpen)}
          className={`group relative h-16 w-16 rounded-2xl border-2 overflow-hidden shadow-xl transition-all hover:scale-105 ${
            isLight ? 'border-white bg-white' : 'border-slate-700 bg-slate-900'
          }`}
          title="Switch Map Style, Satellite HD, 3D Globe & Live Radars"
        >
          <div className={`absolute inset-0 bg-gradient-to-br ${currentBasemapMeta.previewGradient}`} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-end p-1.5 text-left">
            <div className="flex items-center gap-1 text-white text-[10px] font-bold">
              <Layers className="h-3 w-3" />
              <span>Layers</span>
            </div>
            <span className="text-[8px] text-white/80 truncate">{currentBasemapMeta.shortName}</span>
          </div>
        </button>

        {/* 1-Tap Satellite Toggle Shortcut right next to Layers card */}
        <button
          onClick={() => setBasemap(project.basemap === 'esri-sat' ? 'liberty' : 'esri-sat')}
          className={`px-3 py-1.5 rounded-xl border shadow-lg text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md transition ${
            project.basemap === 'esri-sat' || project.basemap === 'esri-clarity'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : isLight
              ? 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
              : 'bg-slate-950/90 hover:bg-slate-900 text-slate-100 border-slate-700'
          }`}
        >
          <Globe2 className="h-3.5 w-3.5" />
          <span>{project.basemap === 'esri-sat' ? 'Street Map' : 'Satellite HD'}</span>
        </button>
      </div>

      {/* Expandable Bottom-Left Visual Layers & Live Radars Card */}
      {isLayersDrawerOpen && (
        <aside
          className={`absolute bottom-24 left-3 z-30 w-80 sm:w-96 max-h-[calc(100%-8rem)] flex flex-col rounded-2xl border shadow-2xl backdrop-blur-xl overflow-hidden text-xs ${
            isLight ? 'bg-white/96 border-slate-200 text-slate-800' : 'bg-slate-950/96 border-slate-700 text-slate-100'
          }`}
        >
          <div className={`flex items-center justify-between px-3.5 py-2.5 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <div className="flex items-center gap-1.5 font-bold">
              <Layers className="h-4 w-4 text-emerald-500" />
              <span>Map Type &amp; Live Overlays</span>
            </div>
            <button onClick={() => setLayersDrawerOpen(false)} className="opacity-60 hover:opacity-100 p-1">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* Map Type Grid */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold opacity-60 uppercase tracking-wider">Map Style</div>
              <div className="grid grid-cols-4 gap-1.5">
                {MAPS_BASEMAPS.map((b) => {
                  const active = project.basemap === b.id;
                  return (
                    <button
                      key={b.id}
                      onClick={() => setBasemap(b.id)}
                      className={`p-1.5 rounded-xl border text-center transition ${
                        active
                          ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/10'
                          : isLight
                          ? 'border-slate-200 hover:border-slate-300 bg-slate-50'
                          : 'border-slate-800 hover:border-slate-700 bg-slate-900'
                      }`}
                    >
                      <div className={`h-7 w-full rounded-lg bg-gradient-to-br ${b.previewGradient} mb-1`} />
                      <div className="text-[10px] font-semibold truncate">{b.shortName}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D Perspective */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold opacity-60 uppercase tracking-wider">3D Perspective</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'flat' as const, label: '2D Top-Down' },
                  { id: '3d-terrain' as const, label: '3D Terrain' },
                  { id: 'globe' as const, label: '3D Globe' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setCameraMode(m.id)}
                    className={`py-1.5 rounded-xl border text-[11px] font-semibold ${
                      project.cameraMode === m.id
                        ? 'bg-blue-600 text-white border-blue-500'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 text-[10px] opacity-75">
                <span>Mountain 3D Depth</span>
                <span className="font-mono font-bold">{terrainExaggeration.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={2.8}
                step={0.1}
                value={terrainExaggeration}
                onChange={(e) => setTerrainExaggeration(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            {/* Live Layers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold opacity-60 uppercase tracking-wider">Live Radars &amp; Detail</span>
                <button
                  onClick={() => setShowAllRadars(!showAllRadars)}
                  className="text-[10px] text-blue-500 hover:underline font-semibold flex items-center gap-0.5"
                >
                  {showAllRadars ? 'Show Fewer' : 'All 14 Extreme Radars'}
                  {showAllRadars && <ChevronUp className="h-3 w-3" />}
                </button>
              </div>
              <div className="space-y-1">
                {visibleRadars.map((r) => {
                  const enabled = activeRadars.includes(r.key);
                  return (
                    <div
                      key={r.key}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-xl border transition ${
                        enabled
                          ? 'bg-emerald-500/10 border-emerald-500/50'
                          : isLight
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-slate-900/80 border-slate-800'
                      }`}
                    >
                      <button onClick={() => toggleRadar(r.key)} className="flex-1 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold">{r.label}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-blue-500/15 text-blue-500 font-semibold">
                            {r.badge}
                          </span>
                        </div>
                        <div className="text-[10px] opacity-65">{r.desc}</div>
                      </button>
                      <div className="flex items-center gap-1.5">
                        {enabled && (
                          <button onClick={() => refreshRadarLayer(r.key)} className="p-1 opacity-70 hover:opacity-100" title="Refresh">
                            <RefreshCw className="h-3 w-3" />
                          </button>
                        )}
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => toggleRadar(r.key)}
                          className="accent-emerald-500 h-4 w-4 cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeRadars.includes('rain') && rainFrames.length > 0 && (
              <div className={`rounded-xl border p-2.5 space-y-1.5 ${isLight ? 'bg-blue-50 border-blue-200' : 'bg-slate-900 border-cyan-500/40'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold">Storm Radar Timeline</span>
                  <button onClick={() => setRainPlaying(!rainPlaying)} className="p-1 rounded bg-blue-600 text-white">
                    {rainPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={rainFrames.length - 1}
                  value={rainFrameIdx}
                  onChange={(e) => setRainFrameIdx(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
                <div className="text-[10px] opacity-70">
                  {new Date((rainFrames[rainFrameIdx]?.time || 0) * 1000).toLocaleTimeString()}
                </div>
              </div>
            )}

            {activeRadars.includes('drones') && dronesList.length > 0 && (
              <div className={`rounded-xl border p-2.5 space-y-1.5 ${isLight ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-900 border-emerald-500/40'}`}>
                <div className="text-[11px] font-bold">4cm–5cm Drone Surveys ({dronesList.length})</div>
                {dronesList.slice(0, 6).map((d: any) => (
                  <button
                    key={d.id}
                    onClick={() => {
                      if (d.tmsUrl && d.bbox) {
                        setCustomDroneOverlay({ id: d.id, title: d.title, url: d.tmsUrl, bounds: d.bbox });
                      }
                    }}
                    className={`w-full text-left px-2 py-1 rounded text-[10px] ${
                      isLight ? 'bg-white hover:bg-emerald-100' : 'bg-slate-950 hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-semibold truncate">{d.title}</div>
                    <div className="text-emerald-500">{d.gsdM ? `${(d.gsdM * 100).toFixed(1)} cm/px` : 'UAV Survey'}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* World FM Radio Floating Drawer */}
      {isRadioOpen && (
        <aside
          className={`absolute top-3 right-3 z-40 w-76 max-h-96 flex flex-col rounded-2xl border shadow-2xl backdrop-blur-xl overflow-hidden text-xs ${
            isLight ? 'bg-white/95 border-slate-200 text-slate-800' : 'bg-slate-950/95 border-emerald-500/40 text-slate-100'
          }`}
        >
          <div className={`flex items-center justify-between px-3 py-2 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-300">
              <Radio className="h-4 w-4" /> World Live FM Radio
            </div>
            <button onClick={() => setRadioOpen(false)} className="opacity-60 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className={`flex gap-1 p-2 border-b overflow-x-auto ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            {[
              { code: 'LK', label: '🇱🇰 Sri Lanka' },
              { code: 'JP', label: '🇯🇵 Tokyo' },
              { code: 'GB', label: '🇬🇧 UK' },
              { code: 'US', label: '🇺🇸 USA' },
              { code: 'FR', label: '🇫🇷 France' },
            ].map((c) => (
              <button
                key={c.code}
                onClick={() => loadRadioByCountry(c.code)}
                className={`px-2 py-1 rounded-lg border text-[10px] whitespace-nowrap ${
                  isLight ? 'bg-slate-100 hover:bg-emerald-50 border-slate-200' : 'bg-slate-900 hover:bg-emerald-500/20 border-slate-800'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {radioStations.map((st) => {
              const isPlaying = playingStation?.id === st.id;
              return (
                <button
                  key={st.id}
                  onClick={() => setPlayingStation(isPlaying ? null : st)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl border flex items-center justify-between ${
                    isPlaying
                      ? 'bg-emerald-500/15 border-emerald-500 font-semibold'
                      : isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] truncate">{st.name}</div>
                    <div className="text-[10px] opacity-60 truncate">{st.tags || st.country}</div>
                  </div>
                  <span className="ml-2 text-emerald-500 shrink-0">{isPlaying ? '⏸' : '▶'}</span>
                </button>
              );
            })}
          </div>
        </aside>
      )}
    </>
  );
};
