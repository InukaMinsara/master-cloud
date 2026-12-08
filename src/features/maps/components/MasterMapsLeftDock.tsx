import React, { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Navigation,
  Ruler,
  Sparkles,
  Sun,
  Mountain,
  Droplets,
  Wind,
  Camera,
  Plus,
  Trash2,
  Play,
  Square,
  Shuffle,
  Volume2,
  AlertTriangle,
  Globe,
  Compass,
  Video,
  Wand2,
  X,
  Users,
  Eye,
  ShieldAlert,
  ArrowUpDown,
  LocateFixed,
  ChevronDown,
  ChevronUp,
  Home,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  computeAntipode,
  computeMagneticDeclination,
  computeSunAnalysis,
  computeSurveyMetrics,
  encodeGeohash,
  encodePlusCode,
  estimateTimeFromShadowAzimuth,
} from '../mapsEngine';
import { MAPS_NEARBY_CATEGORIES, MAPS_ROUTE_PROFILES } from '../mapsTemplates';
import { MapsLeftTab, useMasterMapsStore } from '../stores/useMasterMapsStore';
import { MapsSearchResult } from '../types';
import { mapsApiService, speakGeoPrompt } from '../services/mapsApiService';
import { masterMapsRuntime } from './MasterMapsStage';
import { toast } from 'sonner';

interface Props {
  onRecordFlyover: () => void;
}

export const MasterMapsLeftDock: React.FC<Props> = ({ onRecordFlyover }) => {
  const {
    uiTheme,
    leftTab,
    setLeftTab,
    isLeftDrawerOpen,
    setLeftDrawerOpen,
    searchQuery,
    searchResults,
    isSearching,
    runOmniSearch,
    selectSearchResult,
    searchNearbyCategory,
    selectedSpot,
    placeIntel,
    isLoadingIntel,
    nearbyResults,
    corridorPois,
    streetPhotos,
    setActiveStreetPhoto,
    project,
    toolMode,
    setToolMode,
    addPin,
    deletePin,
    deletePolygon,
    tempVertices,
    tempDistanceStats,
    popTempVertex,
    clearTempVertices,
    commitSurveyPolygon,
    upvoteAlert,
    routeProfile,
    setRouteProfile,
    avoidHighways,
    avoidTolls,
    avoidFerries,
    avoidUnpaved,
    setAvoidFlag,
    addWaypoint,
    setWaypointAt,
    swapOriginDestination,
    removeWaypoint,
    clearRoute,
    calculateRoute,
    optimizeStopsTsp,
    scanCorridorAlongRoute,
    activeRoute,
    isRouting,
    navSimActive,
    setNavSimActive,
    computeSingleIsochrone,
    solveMeetInMiddle,
    meetInMiddleResult,
    physicsMode,
    setPhysicsMode,
    floodSurgeM,
    setFloodSurgeM,
    solarHour,
    setSolarHour,
    skylineProfile,
    losResult,
    houseSharpenEnabled,
    setHouseSharpenEnabled,
    houseAiEnhancedUrl,
    setHouseAiEnhancedUrl,
    zoomMaxHouseView,
    flyTo,
    aiHistory,
    isAiPlanning,
    runAiGeoPlan,
    voiceMuted,
  } = useMasterMapsStore();

  const isLight = uiTheme === 'glass-light';
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [showRouteOptions, setShowRouteOptions] = useState(false);

  // Dual Directions search inputs
  const [originQuery, setOriginQuery] = useState('');
  const [destQuery, setDestQuery] = useState('');
  const [originSuggestions, setOriginSuggestions] = useState<MapsSearchResult[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<MapsSearchResult[]>([]);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiEnhancingHouse, setAiEnhancingHouse] = useState(false);
  const [meetAQuery, setMeetAQuery] = useState('Colombo Fort');
  const [meetBQuery, setMeetBQuery] = useState('Negombo');
  const [shadowInputDeg, setShadowInputDeg] = useState(110);
  const [shadowDateStr, setShadowDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [shadowSolveOut, setShadowSolveOut] = useState<{ estimatedUtcIso: string; sunAltitudeDeg: number; errorDeg: number } | null>(null);

  const draftSurveyMetrics = useMemo(() => computeSurveyMetrics(tempVertices), [tempVertices]);

  const spotInfo = useMemo(() => {
    if (!selectedSpot) return null;
    const plusCode = encodePlusCode(selectedSpot.lat, selectedSpot.lng);
    const geohash = encodeGeohash(selectedSpot.lat, selectedSpot.lng);
    const mag = computeMagneticDeclination(selectedSpot.lat, selectedSpot.lng);
    const antipode = computeAntipode(selectedSpot.lat, selectedSpot.lng);
    const simDate = new Date();
    simDate.setHours(Math.floor(solarHour), Math.round((solarHour % 1) * 60), 0, 0);
    const sun = computeSunAnalysis(simDate, selectedSpot.lat, selectedSpot.lng);
    return { plusCode, geohash, mag, antipode, sun };
  }, [selectedSpot, solarHour]);

  const handleRouteFieldSearch = async (val: string, field: 'origin' | 'dest') => {
    if (field === 'origin') setOriginQuery(val);
    else setDestQuery(val);
    if (val.trim().length < 2) {
      if (field === 'origin') setOriginSuggestions([]);
      else setDestSuggestions([]);
      return;
    }
    try {
      const [lng, lat] = project.center;
      const res = await mapsApiService.search(val, lat, lng, 5);
      if (field === 'origin') setOriginSuggestions(res);
      else setDestSuggestions(res);
    } catch {}
  };

  const handleUseMyLocationOrigin = () => {
    if (!navigator.geolocation) {
      toast.error('GPS unavailable');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOriginQuery('My Location (GPS)');
        setOriginSuggestions([]);
        setWaypointAt(0, { name: 'My Location', lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => toast.error('Allow location permission first')
    );
  };

  const handleEnhanceHouseCrop = async () => {
    const snap = masterMapsRuntime.capturePngDataUrl();
    if (!snap) {
      toast.error('Snapshot unavailable');
      return;
    }
    setAiEnhancingHouse(true);
    toast.loading('Enhancing roof/house detail with AI...', { id: 'house-ai' });
    try {
      const enhanced = await mapsApiService.aiEnhanceHouseCrop(snap);
      if (enhanced) {
        setHouseAiEnhancedUrl(enhanced);
        toast.success('AI Enhanced aerial preview ready!', { id: 'house-ai' });
      } else {
        toast.error('AI Super-Res service unavailable right now', { id: 'house-ai' });
      }
    } finally {
      setAiEnhancingHouse(false);
    }
  };

  const handleMeetInMiddle = async () => {
    try {
      const [resA, resB] = await Promise.all([
        mapsApiService.search(meetAQuery, project.center[1], project.center[0], 1),
        mapsApiService.search(meetBQuery, project.center[1], project.center[0], 1),
      ]);
      if (!resA[0] || !resB[0]) {
        toast.error('Could not find one or both places');
        return;
      }
      await solveMeetInMiddle(
        { lat: resA[0].lat, lng: resA[0].lng, name: resA[0].name },
        { lat: resB[0].lat, lng: resB[0].lng, name: resB[0].name },
        35
      );
    } catch {
      toast.error('Meet-in-middle lookup failed');
    }
  };

  const surfaceCls = isLight
    ? 'bg-white/95 border-slate-200/90 text-slate-800 shadow-xl'
    : 'bg-slate-950/94 border-slate-700/80 text-slate-100 shadow-2xl';
  const cardCls = isLight
    ? 'bg-slate-50/90 border-slate-200 text-slate-800'
    : 'bg-slate-900/80 border-slate-800 text-slate-200';
  const inputCls = isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder-slate-400'
    : 'bg-slate-950 border-slate-700 text-white placeholder-slate-400';

  const TABS: { id: MapsLeftTab; label: string; icon: any }[] = [
    { id: 'explore', label: 'Place', icon: MapPin },
    { id: 'route', label: 'Directions', icon: Navigation },
    { id: 'survey', label: 'Survey', icon: Ruler },
    { id: 'physics', label: 'Terrain', icon: Mountain },
    { id: 'ai', label: 'AI Plan', icon: Sparkles },
  ];

  const heroPhoto = streetPhotos[0]?.thumbUrl || streetPhotos[0]?.sdUrl || placeIntel?.photos?.[0]?.thumbUrl;

  return (
    <div className="absolute top-3 left-3 z-20 flex flex-col gap-2 pointer-events-none max-h-[calc(100%-6rem)] w-[330px] sm:w-[375px] max-w-[calc(100vw-1.5rem)]">
      {/* ─── Clean Google Maps Style Floating Search Bar ─── */}
      <div className={`pointer-events-auto rounded-2xl border backdrop-blur-xl p-2 transition-colors ${surfaceCls}`}>
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-blue-500 ml-1.5 shrink-0" />
          <input
            value={searchQuery}
            onChange={(e) => runOmniSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchResults[0]) selectSearchResult(searchResults[0]);
            }}
            placeholder="Search any city, address, or place..."
            className="flex-1 bg-transparent text-xs sm:text-sm outline-none py-1 placeholder:opacity-60"
          />
          {searchQuery && (
            <button onClick={() => runOmniSearch('')} className="opacity-50 hover:opacity-100 px-1 text-xs">
              ✕
            </button>
          )}
          <button
            onClick={() => setLeftTab('route')}
            className="h-7 w-7 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-sm"
            title="Get Directions"
          >
            <Navigation className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Friendly Quick Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 pb-0.5 no-scrollbar">
          {MAPS_NEARBY_CATEGORIES.slice(0, 5).map((cat) => (
            <button
              key={cat.id}
              onClick={() => searchNearbyCategory(cat.query)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap transition ${
                isLight
                  ? 'bg-slate-100/90 hover:bg-blue-50 border-slate-200 text-slate-700 hover:text-blue-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Live Search Dropdown */}
        {(searchResults.length > 0 || isSearching) && (
          <div className={`mt-2 max-h-60 overflow-y-auto divide-y border-t ${isLight ? 'divide-slate-100 border-slate-200' : 'divide-slate-800 border-slate-800'}`}>
            {isSearching && <div className="p-2 text-xs opacity-60">Searching...</div>}
            {searchResults.map((res) => (
              <button
                key={res.id}
                onClick={() => selectSearchResult(res)}
                className={`w-full text-left px-2 py-2 flex items-start gap-2 transition ${
                  isLight ? 'hover:bg-blue-50/70' : 'hover:bg-slate-900'
                }`}
              >
                <MapPin className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{res.name}</div>
                  <div className="text-[11px] opacity-65 truncate">{res.displayName}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ─── Contextual Slide-Out Card (Hidden Until User Interacts!) ─── */}
      {isLeftDrawerOpen && (
        <div className={`pointer-events-auto flex-1 min-h-0 flex flex-col rounded-2xl border backdrop-blur-xl overflow-hidden ${surfaceCls}`}>
          {/* Top Tabs + Close Button */}
          <div className={`flex items-center justify-between px-1.5 py-1 border-b ${isLight ? 'bg-slate-100/70 border-slate-200' : 'bg-slate-900/70 border-slate-800'}`}>
            <div className="grid grid-cols-5 flex-1 gap-1">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = leftTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setLeftTab(t.id)}
                    className={`flex flex-col items-center py-1 rounded-xl text-[10px] font-semibold transition ${
                      active
                        ? isLight
                          ? 'bg-white text-blue-600 shadow-sm'
                          : 'bg-blue-600/25 text-blue-300'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 mb-0.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setLeftDrawerOpen(false)}
              className="p-1.5 ml-1 rounded-xl opacity-60 hover:opacity-100"
              title="Close drawer to see full map"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {/* ── TAB 1: CLEAN PLACE CARD ── */}
            {leftTab === 'explore' && selectedSpot && (
              <>
                {heroPhoto && (
                  <div className="relative h-32 rounded-2xl overflow-hidden border border-slate-200/30">
                    <img src={heroPhoto} alt={selectedSpot.name} className="w-full h-full object-cover" />
                    {streetPhotos[0] && (
                      <button
                        onClick={() => setActiveStreetPhoto(streetPhotos[0])}
                        className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-semibold flex items-center gap-1 hover:bg-black"
                      >
                        <Camera className="h-3 w-3" /> Open Street View
                      </button>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="text-base font-bold leading-snug">{selectedSpot.name}</h3>
                  <p className="text-[11px] opacity-65 mt-0.5">
                    {selectedSpot.displayName || `${selectedSpot.lat.toFixed(5)}, ${selectedSpot.lng.toFixed(5)}`}
                  </p>
                </div>

                {/* Big Friendly Action Buttons */}
                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    size="sm"
                    onClick={() => {
                      setDestQuery(selectedSpot.name);
                      setWaypointAt(1, { name: selectedSpot.name, lat: selectedSpot.lat, lng: selectedSpot.lng });
                      setLeftTab('route');
                    }}
                    className="h-8 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-xl gap-1"
                  >
                    <Navigation className="h-3.5 w-3.5" /> Directions
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => zoomMaxHouseView(selectedSpot.lat, selectedSpot.lng, selectedSpot.name)}
                    className={`h-8 text-[11px] rounded-xl gap-1 ${isLight ? 'border-slate-300' : 'border-slate-700'}`}
                    title="Max z19 Satellite + HD Sharpen"
                  >
                    <Home className="h-3.5 w-3.5 text-emerald-500" /> House HD
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      addPin(selectedSpot.lat, selectedSpot.lng, selectedSpot.name, selectedSpot.displayName);
                      toast.success('Saved location pin!');
                    }}
                    className={`h-8 text-[11px] rounded-xl gap-1 ${isLight ? 'border-slate-300' : 'border-slate-700'}`}
                  >
                    <Plus className="h-3.5 w-3.5 text-rose-500" /> Save Pin
                  </Button>
                </div>

                {/* Live Weather + Elevation + AQI Strip */}
                {isLoadingIntel ? (
                  <div className="text-[11px] opacity-60 py-2">Loading live local conditions...</div>
                ) : (
                  placeIntel && (
                    <div className={`grid grid-cols-3 gap-1.5 p-2 rounded-2xl border ${cardCls}`}>
                      <div className="text-center">
                        <span className="text-[10px] opacity-60 block">Weather</span>
                        <span className="font-bold text-xs">
                          {placeIntel.weather?.current?.temperature_2m ?? '--'}°C
                        </span>
                      </div>
                      <div className="text-center border-x border-slate-500/20">
                        <span className="text-[10px] opacity-60 block">Air Quality</span>
                        <span className="font-bold text-xs text-emerald-600 dark:text-emerald-300">
                          {placeIntel.aqi?.us_aqi ?? '--'} AQI
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="text-[10px] opacity-60 block">Elevation</span>
                        <span className="font-bold text-xs">
                          {placeIntel.elevationM ?? '--'} m
                        </span>
                      </div>
                    </div>
                  )
                )}

                {/* House / Rooftop AI Enhance Strip */}
                <div className={`rounded-2xl border p-2.5 space-y-2 ${cardCls}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold flex items-center gap-1.5">
                      <Wand2 className="h-3.5 w-3.5 text-indigo-500" />
                      House Aerial Inspector
                    </span>
                    <button
                      onClick={() => setHouseSharpenEnabled(!houseSharpenEnabled)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
                        houseSharpenEnabled ? 'bg-amber-500 text-white border-amber-500' : 'opacity-75 border-slate-400/40'
                      }`}
                    >
                      {houseSharpenEnabled ? 'Crisp Sharpen ON' : 'Sharpen View'}
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      onClick={handleEnhanceHouseCrop}
                      disabled={aiEnhancingHouse}
                      className="h-7 text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white flex-1 rounded-xl gap-1"
                    >
                      <Sparkles className="h-3 w-3" />
                      {aiEnhancingHouse ? 'Upscaling...' : 'AI Enhance View'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => computeSingleIsochrone(selectedSpot.lat, selectedSpot.lng, [10, 20, 30])}
                      className="h-7 text-[11px] rounded-xl"
                    >
                      30m Travel Zone
                    </Button>
                  </div>
                  {houseAiEnhancedUrl && (
                    <div className="rounded-xl overflow-hidden border border-indigo-400/40">
                      <div className="px-2 py-1 bg-indigo-950 text-[9px] text-indigo-200 flex justify-between">
                        <span>AI Enhanced Preview (Non-Live)</span>
                        <button onClick={() => setHouseAiEnhancedUrl(null)}>✕</button>
                      </div>
                      <img src={houseAiEnhancedUrl} alt="AI enhanced crop" className="w-full h-36 object-cover" />
                    </div>
                  )}
                </div>

                {/* Street Photos Gallery */}
                {streetPhotos.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold opacity-75 flex items-center gap-1">
                      <Camera className="h-3.5 w-3.5 text-blue-500" /> Street Photos Nearby ({streetPhotos.length})
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {streetPhotos.slice(0, 6).map((sp) => (
                        <button
                          key={sp.id}
                          onClick={() => setActiveStreetPhoto(sp)}
                          className="shrink-0 w-24 h-16 rounded-xl overflow-hidden border border-slate-300/40 hover:ring-2 hover:ring-blue-500"
                        >
                          <img src={sp.thumbUrl || sp.sdUrl} alt="Street frame" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Wikimedia & Wikipedia Guides */}
                {placeIntel?.wikipedia && placeIntel.wikipedia.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold opacity-75">Nearby Places &amp; History</span>
                      <button
                        onClick={() =>
                          speakGeoPrompt(
                            `Nearby landmarks around ${selectedSpot.name}: ${placeIntel.wikipedia.map((w) => w.title).join(', ')}`,
                            voiceMuted
                          )
                        }
                        className="text-[10px] text-blue-500 flex items-center gap-1 hover:underline font-semibold"
                      >
                        <Volume2 className="h-3 w-3" /> Listen
                      </button>
                    </div>
                    <div className="space-y-1">
                      {placeIntel.wikipedia.map((w) => (
                        <a
                          key={w.pageId}
                          href={w.url}
                          target="_blank"
                          rel="noreferrer"
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[11px] ${cardCls}`}
                        >
                          <span className="truncate font-medium">{w.title}</span>
                          <span className="text-[10px] opacity-60 shrink-0 ml-2">{w.distM}m</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Nearby Category Search Results */}
                {nearbyResults.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      Nearby Matches ({nearbyResults.length})
                    </div>
                    {nearbyResults.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => selectSearchResult(n)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-xl border flex justify-between items-center ${cardCls}`}
                      >
                        <span className="truncate text-[11px] font-medium">{n.name}</span>
                        <span className="text-[10px] text-emerald-500 shrink-0 ml-2">{n.category}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Collapsible Advanced Technical Specs */}
                {spotInfo && (
                  <div className={`rounded-2xl border p-2.5 ${cardCls}`}>
                    <button
                      onClick={() => setShowTechDetails(!showTechDetails)}
                      className="w-full flex items-center justify-between text-[11px] font-bold opacity-80"
                    >
                      <span>Advanced Coordinates, Flood &amp; Earth Specs</span>
                      {showTechDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    {showTechDetails && (
                      <div className="mt-2 pt-2 border-t border-slate-500/20 space-y-1.5 text-[10px]">
                        <div className="flex justify-between">
                          <span className="opacity-65">Plus Code (Offline Address):</span>
                          <span className="font-mono font-bold text-blue-500">{spotInfo.plusCode}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="opacity-65">Geohash · Compass Offset:</span>
                          <span className="font-mono">{spotInfo.geohash} · {spotInfo.mag.declinationDeg}°</span>
                        </div>
                        {placeIntel?.flood?.river_discharge?.[0] !== undefined && (
                          <div className="flex justify-between">
                            <span className="opacity-65">River Flood Flow (GloFAS):</span>
                            <span className="font-semibold text-cyan-500">{Number(placeIntel.flood.river_discharge[0]).toFixed(1)} m³/s</span>
                          </div>
                        )}
                        {placeIntel?.marine?.wave_height !== undefined && placeIntel?.marine?.wave_height !== null && (
                          <div className="flex justify-between">
                            <span className="opacity-65">Coastal Wave Height:</span>
                            <span className="font-semibold text-sky-500">{placeIntel.marine.wave_height} m</span>
                          </div>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => flyTo([spotInfo.antipode.lng, spotInfo.antipode.lat], 5, 10)}
                          className="w-full h-7 text-[10px] rounded-xl mt-1 gap-1"
                        >
                          <Globe className="h-3 w-3 text-indigo-500" /> Fly to Exact Opposite Side of Earth
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* ── TAB 2: GOOGLE MAPS STYLE DUAL-INPUT DIRECTIONS ── */}
            {leftTab === 'route' && (
              <div className="space-y-3">
                {/* Travel Modes */}
                <div className="grid grid-cols-5 gap-1">
                  {MAPS_ROUTE_PROFILES.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setRouteProfile(p.id)}
                      className={`py-1.5 rounded-xl text-[10px] font-semibold border transition ${
                        routeProfile === p.id
                          ? 'bg-blue-600 text-white border-blue-500'
                          : `${cardCls} opacity-80 hover:opacity-100`
                      }`}
                    >
                      {p.label.split(' ')[0]}
                    </button>
                  ))}
                </div>

                {/* Friendly Origin & Destination Search Inputs */}
                <div className={`rounded-2xl border p-2.5 space-y-2 ${cardCls}`}>
                  {/* Origin Box */}
                  <div className="relative">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
                      <input
                        value={originQuery || project.waypoints[0]?.name || ''}
                        onChange={(e) => handleRouteFieldSearch(e.target.value, 'origin')}
                        placeholder="Choose starting point..."
                        className={`flex-1 rounded-xl border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                      />
                      <button
                        onClick={handleUseMyLocationOrigin}
                        className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25"
                        title="Use My Current GPS Location"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {originSuggestions.length > 0 && (
                      <div className={`mt-1 rounded-xl border max-h-36 overflow-y-auto divide-y ${surfaceCls}`}>
                        {originSuggestions.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => {
                              setOriginQuery(s.name);
                              setOriginSuggestions([]);
                              setWaypointAt(0, { name: s.name, lat: s.lat, lng: s.lng });
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-[11px] hover:bg-blue-500/10"
                          >
                            {s.name} — <span className="opacity-60">{s.city || s.country}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Destination Box + Swap */}
                  <div className="relative">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0" />
                      <input
                        value={destQuery || (project.waypoints.length >= 2 ? project.waypoints[project.waypoints.length - 1]?.name : '') || ''}
                        onChange={(e) => handleRouteFieldSearch(e.target.value, 'dest')}
                        placeholder="Choose destination..."
                        className={`flex-1 rounded-xl border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                      />
                      <button
                        onClick={swapOriginDestination}
                        className="p-1.5 rounded-lg bg-blue-500/15 text-blue-500 hover:bg-blue-500/25"
                        title="Swap Start & Destination"
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {destSuggestions.length > 0 && (
                      <div className={`mt-1 rounded-xl border max-h-36 overflow-y-auto divide-y ${surfaceCls}`}>
                        {destSuggestions.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => {
                              setDestQuery(s.name);
                              setDestSuggestions([]);
                              const destIdx = Math.max(1, project.waypoints.length - 1);
                              setWaypointAt(destIdx, { name: s.name, lat: s.lat, lng: s.lng });
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-[11px] hover:bg-blue-500/10"
                          >
                            {s.name} — <span className="opacity-60">{s.city || s.country}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Route Controls Row */}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      onClick={() => setToolMode(toolMode === 'route' ? 'browse' : 'route')}
                      className={`text-[11px] font-semibold ${toolMode === 'route' ? 'text-amber-500' : 'text-blue-500 hover:underline'}`}
                    >
                      {toolMode === 'route' ? 'Click map to add stop...' : '+ Pick Stop on Map'}
                    </button>
                    <button onClick={() => setShowRouteOptions(!showRouteOptions)} className="text-[11px] opacity-70 hover:opacity-100">
                      Route Options ▾
                    </button>
                  </div>

                  {showRouteOptions && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                      {[
                        { k: 'avoidHighways' as const, label: 'Avoid Highways', val: avoidHighways },
                        { k: 'avoidTolls' as const, label: 'Avoid Tolls', val: avoidTolls },
                        { k: 'avoidFerries' as const, label: 'Avoid Ferries', val: avoidFerries },
                        { k: 'avoidUnpaved' as const, label: 'Avoid Dirt Roads', val: avoidUnpaved },
                      ].map((item) => (
                        <label key={item.k} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.val}
                            onChange={(e) => setAvoidFlag(item.k, e.target.checked)}
                            className="accent-blue-500"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Multi-Stop List & Optimize */}
                {project.waypoints.length > 0 && (
                  <div className="space-y-1">
                    {project.waypoints.map((wp, idx) => (
                      <div key={wp.id} className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border ${cardCls}`}>
                        <span className="truncate text-[11px]">
                          <strong className="text-blue-500 mr-1.5">{idx + 1}.</strong>
                          {wp.name}
                        </span>
                        <button onClick={() => removeWaypoint(wp.id)} className="opacity-50 hover:text-rose-500 ml-1">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-1.5 pt-1">
                      <Button
                        size="sm"
                        onClick={calculateRoute}
                        disabled={isRouting || project.waypoints.length < 2}
                        className="flex-1 h-8 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-xl"
                      >
                        {isRouting ? 'Finding Route...' : 'Get Route'}
                      </Button>
                      {project.waypoints.length >= 3 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={optimizeStopsTsp}
                          className="h-8 text-[11px] rounded-xl gap-1"
                          title="Auto-sort multi-stop delivery order"
                        >
                          <Shuffle className="h-3 w-3" /> Optimize
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={clearRoute} className="h-8 text-[11px] text-rose-500">
                        Clear
                      </Button>
                    </div>
                  </div>
                )}

                {/* Active Route Result Card */}
                {activeRoute && (
                  <div className={`rounded-2xl border p-3 space-y-2.5 ${isLight ? 'bg-blue-50/70 border-blue-200' : 'bg-slate-900 border-cyan-500/40'}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-base font-extrabold text-blue-600 dark:text-cyan-300">
                          {Math.round(activeRoute.durationSec / 60)} min · {activeRoute.distanceKm} km
                        </div>
                        <div className="text-[10px] opacity-75">
                          Climb +{activeRoute.elevationGainM}m · Descent -{activeRoute.elevationLossM}m
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          onClick={() => setNavSimActive(!navSimActive)}
                          className="h-7 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl gap-1"
                        >
                          {navSimActive ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                          {navSimActive ? 'Stop' : 'Preview Drive'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={onRecordFlyover}
                          className="h-7 px-2 text-[11px] rounded-xl"
                          title="Record 3D Flyover Video → Master Vids"
                        >
                          <Video className="h-3.5 w-3.5 text-cyan-500" />
                        </Button>
                      </div>
                    </div>

                    {/* Elevation Chart */}
                    {activeRoute.elevationProfile.length > 2 && (
                      <svg viewBox="0 0 280 48" className="w-full h-12 rounded-xl bg-slate-950/90 p-1">
                        {(() => {
                          const pts = activeRoute.elevationProfile;
                          const minE = Math.min(...pts.map((p) => p.elevationM));
                          const maxE = Math.max(minE + 10, ...pts.map((p) => p.elevationM));
                          const dStr = pts
                            .map((p, idx) => {
                              const x = (idx / (pts.length - 1)) * 280;
                              const y = 44 - ((p.elevationM - minE) / (maxE - minE)) * 38;
                              return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ');
                          return (
                            <>
                              <path d={`${dStr} L280,48 L0,48 Z`} fill="rgba(56,189,248,0.28)" />
                              <path d={dStr} fill="none" stroke="#38bdf8" strokeWidth="2" />
                            </>
                          );
                        })()}
                      </svg>
                    )}

                    {/* Fuel & EV Estimator */}
                    {activeRoute.energyEstimate && (
                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <div className={`rounded-xl border p-2 ${cardCls}`}>
                          <span className="opacity-65 block">Est. Petrol/Diesel</span>
                          <span className="font-bold text-amber-600 dark:text-amber-300">
                            {activeRoute.energyEstimate.fuelLiters} L (${activeRoute.energyEstimate.fuelCostUsd})
                          </span>
                        </div>
                        <div className={`rounded-xl border p-2 ${cardCls}`}>
                          <span className="opacity-65 block">Est. EV Battery</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-300">
                            {activeRoute.energyEstimate.evKwh} kWh (${activeRoute.energyEstimate.evCostUsd})
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Find Stops Along Route */}
                    <div className="flex flex-wrap gap-1 items-center">
                      <span className="text-[10px] opacity-70 mr-1">Find on way:</span>
                      {['fuel', 'restaurant', 'hospital', 'waterfall'].map((cat) => (
                        <button
                          key={cat}
                          onClick={() => scanCorridorAlongRoute(cat)}
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${cardCls}`}
                        >
                          + {cat}
                        </button>
                      ))}
                    </div>

                    {corridorPois.length > 0 && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-300 font-medium">
                        Shown on route: {corridorPois.map((c) => c.name).slice(0, 3).join(', ')}
                      </div>
                    )}

                    {activeRoute.sharpCorners && activeRoute.sharpCorners.length > 0 && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-300 flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{activeRoute.sharpCorners.length} sharp turns ahead on route</span>
                      </div>
                    )}

                    <div className="max-h-36 overflow-y-auto space-y-1 border-t border-slate-500/20 pt-1.5">
                      {activeRoute.maneuvers.slice(0, 15).map((m, idx) => (
                        <button
                          key={idx}
                          onClick={() => m.coord && flyTo(m.coord, 16, 45)}
                          className="w-full text-left text-[11px] px-1.5 py-1 rounded-lg hover:bg-blue-500/10 flex justify-between gap-2"
                        >
                          <span>{m.instruction}</span>
                          <span className="text-blue-500 font-semibold shrink-0">{m.lengthKm}km</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Meet-in-the-Middle Helper */}
                <div className={`rounded-2xl border p-2.5 space-y-2 ${cardCls}`}>
                  <div className="text-[11px] font-bold flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-amber-500" /> Meet in the Middle Finder
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={meetAQuery}
                      onChange={(e) => setMeetAQuery(e.target.value)}
                      className={`border rounded-xl px-2 py-1 text-[11px] outline-none ${inputCls}`}
                      placeholder="Person 1"
                    />
                    <input
                      value={meetBQuery}
                      onChange={(e) => setMeetBQuery(e.target.value)}
                      className={`border rounded-xl px-2 py-1 text-[11px] outline-none ${inputCls}`}
                      placeholder="Person 2"
                    />
                  </div>
                  <Button size="sm" onClick={handleMeetInMiddle} className="w-full h-7 text-[11px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl">
                    Find Fair Midpoint Spots
                  </Button>
                  {meetInMiddleResult?.center && (
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-300 font-medium">
                      Midpoint highlighted on map!
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── TAB 3: LAND SURVEYOR & PINS ── */}
            {leftTab === 'survey' && (
              <div className="space-y-3">
                <p className="text-[11px] opacity-70">
                  Pick a tool below, then click points directly on the map. Results calculate live in{' '}
                  <strong>Perches / Acres-Roods-Perches</strong> &amp; Meters.
                </p>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'survey-area' as const, label: 'Measure Land (Perches)', icon: Ruler },
                    { id: 'measure-distance' as const, label: 'Measure Distance', icon: Compass },
                    { id: 'add-pin' as const, label: 'Drop Custom Pin', icon: MapPin },
                    { id: 'drop-alert' as const, label: 'Report Road Alert', icon: ShieldAlert },
                  ].map((tool) => {
                    const Icon = tool.icon;
                    const active = toolMode === tool.id;
                    return (
                      <button
                        key={tool.id}
                        onClick={() => setToolMode(active ? 'browse' : tool.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-[11px] font-semibold transition text-left ${
                          active ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm' : cardCls
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{tool.label}</span>
                      </button>
                    );
                  })}
                </div>

                {tempVertices.length > 0 && (
                  <div className={`rounded-2xl border p-3 space-y-2 ${isLight ? 'bg-emerald-50 border-emerald-300' : 'bg-emerald-950/40 border-emerald-500/40'}`}>
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-emerald-700 dark:text-emerald-300 text-xs">
                        Points Marked: {tempVertices.length}
                      </span>
                      <div className="flex gap-2">
                        <button onClick={popTempVertex} className="text-[11px] font-semibold text-amber-600 hover:underline">
                          Undo Point
                        </button>
                        <button onClick={clearTempVertices} className="text-[11px] font-semibold text-rose-500 hover:underline">
                          Reset
                        </button>
                      </div>
                    </div>
                    <div className="text-xs font-mono font-bold">
                      Perimeter / Line: {tempDistanceStats.totalM} m ({tempDistanceStats.totalKm} km)
                    </div>
                    {tempVertices.length >= 3 && (
                      <>
                        <div className={`rounded-xl p-2.5 border space-y-1 ${surfaceCls}`}>
                          <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300">
                            {draftSurveyMetrics.arpFormatted}
                          </div>
                          <div className="text-[11px] opacity-80">
                            {draftSurveyMetrics.perches} Perches · {draftSurveyMetrics.areaM2} m² · {draftSurveyMetrics.hectares} Hectares
                          </div>
                        </div>
                        <div className="max-h-24 overflow-y-auto space-y-0.5 text-[10px] font-mono opacity-80">
                          {draftSurveyMetrics.segments.map((seg) => (
                            <div key={seg.index} className="flex justify-between">
                              <span>Side {seg.index}: {seg.quadrantBearing}</span>
                              <span>{seg.lengthM}m ({seg.lengthFt}ft)</span>
                            </div>
                          ))}
                        </div>
                        <Button
                          size="sm"
                          onClick={() => commitSurveyPolygon()}
                          className="w-full h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl"
                        >
                          Finish &amp; Save Survey Lot
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {project.polygons.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold opacity-75">Saved Land Surveys ({project.polygons.length})</div>
                    {project.polygons.map((poly) => (
                      <div key={poly.id} className={`rounded-xl border p-2 flex justify-between items-center ${cardCls}`}>
                        <div>
                          <div className="text-xs font-semibold">{poly.name}</div>
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-300 font-mono">
                            {poly.metrics.arpFormatted} ({poly.metrics.perches} P)
                          </div>
                        </div>
                        <button onClick={() => deletePolygon(poly.id)} className="opacity-50 hover:text-rose-500">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {project.pins.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold opacity-75">Saved Pins ({project.pins.length})</div>
                    {project.pins.map((p) => (
                      <div key={p.id} className={`rounded-xl border px-2.5 py-1.5 flex justify-between items-center ${cardCls}`}>
                        <button onClick={() => flyTo([p.lng, p.lat], 16, 45)} className="text-left min-w-0">
                          <div className="text-xs font-semibold truncate">{p.name}</div>
                          <div className="text-[10px] opacity-60">{p.lat.toFixed(4)}, {p.lng.toFixed(4)}</div>
                        </button>
                        <button onClick={() => deletePin(p.id)} className="opacity-50 hover:text-rose-500 ml-2">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-rose-500">Road &amp; Traffic Reports</div>
                  {project.alerts.map((a) => (
                    <div key={a.id} className={`rounded-xl border px-2.5 py-1.5 flex justify-between items-center ${cardCls}`}>
                      <button onClick={() => flyTo([a.lng, a.lat], 15.5)} className="text-left">
                        <div className="text-[11px] font-bold text-rose-500">{a.type.toUpperCase()}</div>
                        <div className="text-[10px] opacity-70">{a.note}</div>
                      </button>
                      <button onClick={() => upvoteAlert(a.id)} className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-[10px] font-bold text-amber-600">
                        ▲ {a.upvotes}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── TAB 4: TERRAIN PHYSICS & SUN ── */}
            {leftTab === 'physics' && (
              <div className="space-y-3">
                <p className="text-[11px] opacity-70">
                  Simulate landslides, rising flood waters, 360° mountain visibility &amp; sunlight direction live on real elevation.
                </p>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'none' as const, label: 'Normal Map', icon: Compass },
                    { id: 'slope' as const, label: 'Landslide Steepness', icon: AlertTriangle },
                    { id: 'flood-surge' as const, label: 'Flood Water Rise', icon: Droplets },
                    { id: 'viewshed' as const, label: '360° View Range', icon: Eye },
                    { id: 'skyline' as const, label: 'Mountain Horizon', icon: Mountain },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => setPhysicsMode(mode.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-semibold transition ${
                          physicsMode === mode.id ? 'bg-blue-600 text-white border-blue-500' : cardCls
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>

                {physicsMode === 'flood-surge' && (
                  <div className={`rounded-2xl border p-3 space-y-1.5 ${cardCls}`}>
                    <div className="flex justify-between text-xs font-bold">
                      <span>Simulate Water Rise Level</span>
                      <span className="font-mono text-cyan-500">+{floodSurgeM} m</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      step={1}
                      value={floodSurgeM}
                      onChange={(e) => setFloodSurgeM(Number(e.target.value))}
                      className="w-full accent-cyan-500"
                    />
                  </div>
                )}

                <div className={`rounded-2xl border p-2.5 space-y-2 ${cardCls}`}>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold">Signal / Tower Sightline Check</span>
                    <Button
                      size="sm"
                      onClick={() => {
                        useMasterMapsStore.setState({ losStart: null, losEnd: null });
                        setToolMode('line-of-sight');
                      }}
                      className="h-6 px-2.5 text-[10px] bg-pink-600 text-white rounded-lg"
                    >
                      Pick 2 Points
                    </Button>
                  </div>
                  {losResult && (
                    <div className={losResult.clear ? 'text-emerald-600 font-bold' : 'text-rose-500 font-bold'}>
                      {losResult.clear ? '✅ Sightline Clear!' : `❌ Hill blocks path at ${losResult.blockedAtKm}km`}
                    </div>
                  )}
                </div>

                {skylineProfile.length > 0 && (
                  <div className={`rounded-2xl border p-2.5 space-y-1 ${cardCls}`}>
                    <div className="text-[11px] font-bold text-emerald-500">360° Horizon Mountain Skyline</div>
                    <svg viewBox="0 0 320 65" className="w-full h-16 bg-slate-950 rounded-xl">
                      <path
                        d={`${skylineProfile
                          .map((pt, i) => {
                            const x = (i / (skylineProfile.length - 1)) * 320;
                            const y = 58 - Math.max(0, Math.min(48, pt.maxElevationAngleDeg * 2.2));
                            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                          })
                          .join(' ')} L320,65 L0,65 Z`}
                        fill="rgba(16,185,129,0.35)"
                        stroke="#10b981"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </div>
                )}

                {spotInfo && (
                  <div className={`rounded-2xl border p-2.5 space-y-2 ${cardCls}`}>
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-bold flex items-center gap-1">
                        <Sun className="h-3.5 w-3.5 text-amber-500" /> Sunlight &amp; Shadows
                      </span>
                      <span className="font-mono text-xs font-bold">
                        {Math.floor(solarHour)}:{String(Math.round((solarHour % 1) * 60)).padStart(2, '0')}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={20}
                      step={0.25}
                      value={solarHour}
                      onChange={(e) => setSolarHour(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                    <div className="text-[10px] flex justify-between opacity-80">
                      <span>Sun Angle: {spotInfo.sun.azimuthDeg}°</span>
                      <span>Shadow Length: {spotInfo.sun.shadowLengthFactor}x height</span>
                    </div>

                    <div className="border-t border-slate-500/20 pt-2 space-y-1.5">
                      <div className="text-[10px] font-semibold">Estimate Photo Time from Shadow Angle</div>
                      <div className="flex gap-1">
                        <input
                          type="date"
                          value={shadowDateStr}
                          onChange={(e) => setShadowDateStr(e.target.value)}
                          className={`border rounded-lg px-1.5 py-1 text-[10px] ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={shadowInputDeg}
                          onChange={(e) => setShadowInputDeg(Number(e.target.value))}
                          className={`w-14 border rounded-lg px-1.5 py-1 text-[10px] ${inputCls}`}
                        />
                        <Button
                          size="sm"
                          onClick={() => {
                            if (!selectedSpot) return;
                            setShadowSolveOut(
                              estimateTimeFromShadowAzimuth(shadowDateStr, selectedSpot.lat, selectedSpot.lng, shadowInputDeg)
                            );
                          }}
                          className="h-7 px-2.5 text-[10px] bg-amber-600 text-white rounded-lg"
                        >
                          Find Time
                        </Button>
                      </div>
                      {shadowSolveOut && (
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-300 font-bold">
                          Estimated Time: {new Date(shadowSolveOut.estimatedUtcIso).toLocaleTimeString()}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB 5: FRIENDLY AI TRIP PLANNER ── */}
            {leftTab === 'ai' && (
              <div className="space-y-3">
                <div className={`rounded-2xl border p-3 space-y-2 ${cardCls}`}>
                  <div className="text-xs font-bold flex items-center gap-1.5 text-blue-600 dark:text-cyan-300">
                    <Sparkles className="h-4 w-4" /> AI Trip &amp; Place Assistant
                  </div>
                  <p className="text-[11px] opacity-70">
                    Describe any trip or places you want to visit — AI plots the route automatically on the map.
                  </p>
                  <textarea
                    rows={3}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Example: Plan a 2-day trip from Colombo to Ella stopping at waterfalls and tea viewpoints..."
                    className={`w-full rounded-xl border p-2 text-xs outline-none focus:border-blue-500 ${inputCls}`}
                  />
                  <Button
                    onClick={() => aiPrompt.trim() && runAiGeoPlan(aiPrompt)}
                    disabled={isAiPlanning}
                    className="w-full h-8 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold"
                  >
                    {isAiPlanning ? 'Building Trip on Map...' : 'Plan My Trip'}
                  </Button>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {[
                      'Colombo to Ella scenic waterfalls trip',
                      'Best cafes & views in Kandy',
                      'Galle Fort sunset walking stops',
                    ].map((sample) => (
                      <button
                        key={sample}
                        onClick={() => setAiPrompt(sample)}
                        className={`px-2 py-1 rounded-lg border text-[10px] text-left ${surfaceCls}`}
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                {aiHistory.map((item, idx) => (
                  <div key={idx} className={`rounded-2xl border p-2.5 space-y-1.5 ${cardCls}`}>
                    <div className="text-xs font-bold">{item.plan?.title}</div>
                    <p className="text-[11px] opacity-80">{item.plan?.summary}</p>
                    <div className="space-y-1 pt-1">
                      {(item.plan?.waypoints || []).map((w: any, i: number) => (
                        <button
                          key={i}
                          onClick={() => flyTo([Number(w.lng), Number(w.lat)], 14.5, 45)}
                          className={`w-full text-left px-2 py-1 rounded-lg text-[10px] flex justify-between border ${surfaceCls}`}
                        >
                          <span className="text-blue-600 dark:text-cyan-300 font-semibold">{i + 1}. {w.name}</span>
                          <span className="opacity-60 truncate max-w-[130px]">{w.note}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
