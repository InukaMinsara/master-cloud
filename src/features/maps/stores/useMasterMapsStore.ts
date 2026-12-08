import { create } from 'zustand';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useFileStore } from '@/stores/fileStore';
import {
  computeDistanceMeters,
  computeLineOfSightProfile,
  computeMeetInMiddleOverlap,
  computeSurveyMetrics,
  parseCoordinateOrCodeInput,
  propagateOrbitalSatellites,
  serializeMmapProjectJson,
} from '../mapsEngine';
import {
  buildFloodSurgeOverlay,
  buildSlopeHeatmapOverlay,
  computeHorizonSkyline,
  computeViewshedPolygonGeoJson,
  fetchTerrariumDemTile,
} from '../services/mapsDemPhysics';
import {
  mapsApiService,
  saveOfflineRegionSnapshot,
  listOfflineRegionSnapshots,
  speakGeoPrompt,
} from '../services/mapsApiService';
import {
  MapsBasemapId,
  MapsBulkDatasetPoint,
  MapsCameraMode,
  MapsCommunityAlert,
  MapsCustomDroneOverlay,
  MapsExifPhotoPin,
  MapsPhysicsMode,
  MapsPlaceIntel,
  MapsPinFeature,
  MapsPolygonFeature,
  MapsRadarKey,
  MapsRadioStation,
  MapsRouteData,
  MapsRouteProfile,
  MapsSearchResult,
  MapsStreetPhoto,
  MapsToolMode,
  MapsWaybackRelease,
  MapsWaypoint,
  MasterMapsProject,
} from '../types';

export type MapsLeftTab = 'explore' | 'route' | 'survey' | 'physics' | 'ai';

export interface CameraTargetCommand {
  center: [number, number];
  zoom?: number;
  pitch?: number;
  bearing?: number;
  ts: number;
}

const DEFAULT_PROJECT: MasterMapsProject = {
  version: 1,
  title: 'Colombo Smart City & Exploration',
  fileId: null,
  center: [79.8528, 6.9271],
  zoom: 14.2,
  pitch: 55,
  bearing: -15,
  basemap: 'liberty',
  cameraMode: '3d-terrain',
  pins: [],
  polygons: [],
  alerts: [
    {
      id: 'alert-demo-1',
      type: 'traffic',
      lat: 6.9319,
      lng: 79.8478,
      note: 'Fort Station evening rush traffic',
      upvotes: 12,
      createdAt: new Date().toISOString(),
    },
  ],
  waypoints: [],
  homeTwinCoords: null,
  updatedAt: new Date().toISOString(),
};

interface MasterMapsState {
  project: MasterMapsProject;
  isDirty: boolean;
  isSaving: boolean;

  // Navigation & UI
  uiTheme: 'glass-light' | 'dark-cockpit';
  leftTab: MapsLeftTab;
  isLeftDrawerOpen: boolean;
  isLayersDrawerOpen: boolean;
  isExportModalOpen: boolean;
  isBulkDataModalOpen: boolean;
  isOfflineModalOpen: boolean;
  isRadioOpen: boolean;
  toolMode: MapsToolMode;

  setUiTheme: (theme: 'glass-light' | 'dark-cockpit') => void;

  // Viewport & Camera
  cameraCommand: CameraTargetCommand | null;
  terrainExaggeration: number;
  houseSharpenEnabled: boolean;
  houseAiEnhancedUrl: string | null;

  // Time Machine (Esri Wayback)
  timeMachineOpen: boolean;
  waybackReleases: MapsWaybackRelease[];
  waybackLeftIdx: number;
  waybackSplitPct: number;

  // Search & Selected Spot
  searchQuery: string;
  searchResults: MapsSearchResult[];
  isSearching: boolean;
  nearbyResults: MapsSearchResult[];
  corridorPois: MapsSearchResult[];
  selectedSpot: { lat: number; lng: number; name: string; displayName?: string; category?: string } | null;
  placeIntel: MapsPlaceIntel | null;
  isLoadingIntel: boolean;

  // Drawing / Survey temp vertices
  tempVertices: [number, number][];
  tempDistanceStats: { totalKm: number; totalM: number; totalMiles: number };

  // Routing & Navigation Co-Pilot
  routeProfile: MapsRouteProfile;
  avoidHighways: boolean;
  avoidTolls: boolean;
  avoidFerries: boolean;
  avoidUnpaved: boolean;
  activeRoute: MapsRouteData | null;
  isRouting: boolean;
  navSimActive: boolean;
  navSimProgress: number; // 0..1
  voiceMuted: boolean;
  isochroneGeoJson: any | null;
  meetInMiddlePointA: { lat: number; lng: number; name: string } | null;
  meetInMiddlePointB: { lat: number; lng: number; name: string } | null;
  meetInMiddleResult: any | null;

  // Live Telemetry & Radars
  activeRadars: MapsRadarKey[];
  rainFrames: { time: number; path: string }[];
  rainFrameIdx: number;
  rainPlaying: boolean;
  rainHost: string;
  windPoints: { lat: number; lng: number; speed: number; direction: number }[];
  flights: any[];
  satellitesRaw: any[];
  satellitesLive: { name: string; noradId: number; lat: number; lng: number; altKm: number }[];
  quakesGeoJson: any | null;
  firesGeoJson: any | null;
  disastersGeoJson: any | null;
  auroraGeoJson: any | null;
  cablesData: { cables: any; landings: any } | null;
  dronesList: any[];
  customDroneOverlay: MapsCustomDroneOverlay | null;
  streetPhotos: MapsStreetPhoto[];
  activeStreetPhoto: MapsStreetPhoto | null;

  // World Radio
  radioStations: MapsRadioStation[];
  playingStation: MapsRadioStation | null;

  // DEM Physics & Sun
  physicsMode: MapsPhysicsMode;
  floodSurgeM: number;
  solarHour: number; // 0..24 local approx
  demOverlay: { dataUrl: string; bounds: [number, number, number, number]; submergedPct?: number } | null;
  viewshedGeoJson: any | null;
  skylineProfile: { azimuthDeg: number; maxElevationAngleDeg: number; peakElevM: number; distanceKm: number }[];
  losStart: [number, number] | null;
  losEnd: [number, number] | null;
  losResult: any | null;

  // Suite Fusion (EXIF Photos, Bulk Data, Flyover)
  exifPhotoPins: MapsExifPhotoPin[];
  bulkPoints: MapsBulkDatasetPoint[];
  bulkDisplayMode: 'heatmap' | 'clusters';
  offlineSnapshots: any[];
  aiHistory: { prompt: string; plan: any; ts: string }[];
  isAiPlanning: boolean;
  isRecordingFlyover: boolean;

  // Actions
  setLeftTab: (tab: MapsLeftTab) => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setLayersDrawerOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setBulkDataModalOpen: (open: boolean) => void;
  setOfflineModalOpen: (open: boolean) => void;
  setRadioOpen: (open: boolean) => void;
  setToolMode: (mode: MapsToolMode) => void;
  setBasemap: (basemap: MapsBasemapId) => void;
  setCameraMode: (mode: MapsCameraMode) => void;
  setTerrainExaggeration: (val: number) => void;
  setHouseSharpenEnabled: (v: boolean) => void;
  setHouseAiEnhancedUrl: (url: string | null) => void;
  setTitle: (title: string) => void;
  flyTo: (center: [number, number], zoom?: number, pitch?: number, bearing?: number) => void;
  updateViewportState: (center: [number, number], zoom: number, pitch: number, bearing: number) => void;
  applyQuickPreset: (preset: { title: string; center: [number, number]; zoom: number; pitch: number; bearing: number; basemap: MapsBasemapId; waypoints?: any[] }) => void;

  // Search & Inspect
  runOmniSearch: (query: string) => Promise<void>;
  selectSearchResult: (item: MapsSearchResult) => Promise<void>;
  inspectCoordinates: (lat: number, lng: number, nameHint?: string) => Promise<void>;
  searchNearbyCategory: (category: string) => Promise<void>;

  // Drawing / Surveying
  pushTempVertex: (coord: [number, number]) => void;
  popTempVertex: () => void;
  clearTempVertices: () => void;
  commitSurveyPolygon: (name?: string) => void;
  zoomMaxHouseView: (lat: number, lng: number, nameHint?: string) => Promise<void>;
  addPin: (lat: number, lng: number, name: string, note?: string, color?: string) => void;
  deletePin: (id: string) => void;
  deletePolygon: (id: string) => void;
  addCommunityAlert: (type: MapsCommunityAlert['type'], lat: number, lng: number, note: string) => void;
  upvoteAlert: (id: string) => void;

  // Routing & Navigation
  setRouteProfile: (profile: MapsRouteProfile) => void;
  setAvoidFlag: (key: 'avoidHighways' | 'avoidTolls' | 'avoidFerries' | 'avoidUnpaved', val: boolean) => void;
  addWaypoint: (wp: Omit<MapsWaypoint, 'id'>) => void;
  setWaypointAt: (idx: number, wp: Omit<MapsWaypoint, 'id'>) => void;
  swapOriginDestination: () => void;
  removeWaypoint: (id: string) => void;
  clearRoute: () => void;
  calculateRoute: () => Promise<void>;
  optimizeStopsTsp: () => Promise<void>;
  scanCorridorAlongRoute: (category: string) => Promise<void>;
  computeSingleIsochrone: (lat: number, lng: number, minutes?: number[]) => Promise<void>;
  solveMeetInMiddle: (a: { lat: number; lng: number; name: string }, b: { lat: number; lng: number; name: string }, mins?: number) => Promise<void>;
  setNavSimActive: (active: boolean) => void;
  setNavSimProgress: (p: number) => void;
  setVoiceMuted: (muted: boolean) => void;

  // Radars & Telemetry
  toggleRadar: (key: MapsRadarKey) => Promise<void>;
  refreshRadarLayer: (key: MapsRadarKey) => Promise<void>;
  stepRainFrame: () => void;
  setRainFrameIdx: (idx: number) => void;
  setRainPlaying: (p: boolean) => void;
  tickOrbitalSatellites: () => void;
  setActiveStreetPhoto: (photo: MapsStreetPhoto | null) => void;
  setCustomDroneOverlay: (overlay: MapsCustomDroneOverlay | null) => void;

  // Wayback & Radio
  toggleTimeMachine: () => Promise<void>;
  setWaybackLeftIdx: (idx: number) => void;
  setWaybackSplitPct: (pct: number) => void;
  loadRadioByCountry: (countryCode: string) => Promise<void>;
  setPlayingStation: (station: MapsRadioStation | null) => void;

  // Physics Lab
  setPhysicsMode: (mode: MapsPhysicsMode) => Promise<void>;
  setFloodSurgeM: (meters: number) => Promise<void>;
  setSolarHour: (hr: number) => void;
  computeLosBetween: (a: [number, number], b: [number, number]) => Promise<void>;

  // Suite Fusion, AI & Cloud Save
  addExifPhotos: (files: File[]) => Promise<number>;
  setBulkDataset: (points: MapsBulkDatasetPoint[], mode?: 'heatmap' | 'clusters') => void;
  setBulkDisplayMode: (mode: 'heatmap' | 'clusters') => void;
  runAiGeoPlan: (prompt: string) => Promise<void>;
  saveToCloudDrive: () => Promise<void>;
  loadMmapProject: (project: MasterMapsProject, fileId?: string | null) => void;
  saveCurrentRegionOffline: (name: string) => Promise<void>;
  refreshOfflineSnapshots: () => Promise<void>;
  setIsRecordingFlyover: (v: boolean) => void;
}

export const useMasterMapsStore = create<MasterMapsState>((set, get) => ({
  project: DEFAULT_PROJECT,
  isDirty: false,
  isSaving: false,

  uiTheme: 'glass-light',
  leftTab: 'explore',
  isLeftDrawerOpen: false,
  isLayersDrawerOpen: false,
  isExportModalOpen: false,
  isBulkDataModalOpen: false,
  isOfflineModalOpen: false,
  isRadioOpen: false,
  toolMode: 'browse',

  cameraCommand: null,
  terrainExaggeration: 1.35,
  houseSharpenEnabled: false,
  houseAiEnhancedUrl: null,

  timeMachineOpen: false,
  waybackReleases: [],
  waybackLeftIdx: 0,
  waybackSplitPct: 50,

  searchQuery: '',
  searchResults: [],
  isSearching: false,
  nearbyResults: [],
  corridorPois: [],
  selectedSpot: {
    lat: 6.9271,
    lng: 79.8528,
    name: 'Colombo Lotus & Port City',
    displayName: 'Colombo 01, Western Province, Sri Lanka',
    category: 'city',
  },
  placeIntel: null,
  isLoadingIntel: false,

  tempVertices: [],
  tempDistanceStats: { totalKm: 0, totalM: 0, totalMiles: 0 },

  routeProfile: 'auto',
  avoidHighways: false,
  avoidTolls: false,
  avoidFerries: false,
  avoidUnpaved: false,
  activeRoute: null,
  isRouting: false,
  navSimActive: false,
  navSimProgress: 0,
  voiceMuted: false,
  isochroneGeoJson: null,
  meetInMiddlePointA: null,
  meetInMiddlePointB: null,
  meetInMiddleResult: null,

  activeRadars: ['alerts'],
  rainFrames: [],
  rainFrameIdx: 0,
  rainPlaying: false,
  rainHost: 'https://tilecache.rainviewer.com',
  windPoints: [],
  flights: [],
  satellitesRaw: [],
  satellitesLive: [],
  quakesGeoJson: null,
  firesGeoJson: null,
  disastersGeoJson: null,
  auroraGeoJson: null,
  cablesData: null,
  dronesList: [],
  customDroneOverlay: null,
  streetPhotos: [],
  activeStreetPhoto: null,

  radioStations: [],
  playingStation: null,

  physicsMode: 'none',
  floodSurgeM: 5,
  solarHour: 15.5,
  demOverlay: null,
  viewshedGeoJson: null,
  skylineProfile: [],
  losStart: null,
  losEnd: null,
  losResult: null,

  exifPhotoPins: [],
  bulkPoints: [],
  bulkDisplayMode: 'heatmap',
  offlineSnapshots: [],
  aiHistory: [],
  isAiPlanning: false,
  isRecordingFlyover: false,

  setUiTheme: (uiTheme) => set({ uiTheme }),
  setLeftTab: (tab) => set({ leftTab: tab, isLeftDrawerOpen: true }),
  setLeftDrawerOpen: (open) => set({ isLeftDrawerOpen: open }),
  setLayersDrawerOpen: (open) => set({ isLayersDrawerOpen: open }),
  setExportModalOpen: (open) => set({ isExportModalOpen: open }),
  setBulkDataModalOpen: (open) => set({ isBulkDataModalOpen: open }),
  setOfflineModalOpen: (open) => set({ isOfflineModalOpen: open }),
  setRadioOpen: (open) => set({ isRadioOpen: open }),
  setToolMode: (mode) => set({ toolMode: mode }),

  setBasemap: (basemap) =>
    set((s) => ({
      project: { ...s.project, basemap, updatedAt: new Date().toISOString() },
      isDirty: true,
    })),

  setCameraMode: (cameraMode) =>
    set((s) => {
      const targetPitch = cameraMode === 'flat' ? 0 : cameraMode === '3d-terrain' ? 58 : 18;
      return {
        project: { ...s.project, cameraMode, pitch: targetPitch, updatedAt: new Date().toISOString() },
        cameraCommand: {
          center: s.project.center,
          zoom: cameraMode === 'globe' ? Math.min(s.project.zoom, 3.2) : Math.max(s.project.zoom, 11),
          pitch: targetPitch,
          bearing: s.project.bearing,
          ts: Date.now(),
        },
        isDirty: true,
      };
    }),

  setTerrainExaggeration: (terrainExaggeration) => set({ terrainExaggeration }),
  setHouseSharpenEnabled: (houseSharpenEnabled) => set({ houseSharpenEnabled }),
  setHouseAiEnhancedUrl: (houseAiEnhancedUrl) => set({ houseAiEnhancedUrl }),

  setTitle: (title) =>
    set((s) => ({ project: { ...s.project, title, updatedAt: new Date().toISOString() }, isDirty: true })),

  flyTo: (center, zoom, pitch, bearing) =>
    set((s) => ({
      project: {
        ...s.project,
        center,
        zoom: zoom ?? s.project.zoom,
        pitch: pitch ?? s.project.pitch,
        bearing: bearing ?? s.project.bearing,
      },
      cameraCommand: { center, zoom, pitch, bearing, ts: Date.now() },
    })),

  updateViewportState: (center, zoom, pitch, bearing) =>
    set((s) => ({
      project: { ...s.project, center, zoom, pitch, bearing },
    })),

  applyQuickPreset: (preset) => {
    set((s) => ({
      project: {
        ...s.project,
        title: preset.title,
        center: preset.center,
        zoom: preset.zoom,
        pitch: preset.pitch,
        bearing: preset.bearing,
        basemap: preset.basemap,
      },
      cameraCommand: {
        center: preset.center,
        zoom: preset.zoom,
        pitch: preset.pitch,
        bearing: preset.bearing,
        ts: Date.now(),
      },
    }));
    if (preset.waypoints && preset.waypoints.length >= 2) {
      set((s) => ({
        leftTab: 'route',
        isLeftDrawerOpen: true,
        project: {
          ...s.project,
          waypoints: preset.waypoints!.map((w: any, i: number) => ({
            id: `preset-wp-${i}-${Date.now()}`,
            name: w.name,
            lat: w.lat,
            lng: w.lng,
          })),
        },
      }));
      get().calculateRoute();
    } else {
      get().inspectCoordinates(preset.center[1], preset.center[0], preset.title);
    }
  },

  runOmniSearch: async (query) => {
    const trimmed = query.trim();
    set({ searchQuery: query });
    if (!trimmed) {
      set({ searchResults: [] });
      return;
    }

    // Instant client-side parse for coordinates, Plus Codes, or Geohash!
    const parsedCode = parseCoordinateOrCodeInput(trimmed);
    if (parsedCode) {
      const label = `${parsedCode.kind.toUpperCase()} (${parsedCode.lat.toFixed(5)}, ${parsedCode.lng.toFixed(5)})`;
      set({
        searchResults: [
          {
            id: 'direct-coord',
            name: label,
            displayName: `${trimmed} → ${parsedCode.lat.toFixed(5)}, ${parsedCode.lng.toFixed(5)}`,
            category: parsedCode.kind,
            lat: parsedCode.lat,
            lng: parsedCode.lng,
            source: 'local-decoder',
          },
        ],
      });
      return;
    }

    set({ isSearching: true });
    try {
      const [lng, lat] = get().project.center;
      const results = await mapsApiService.search(trimmed, lat, lng, 10);
      set({ searchResults: results });
    } catch {
      toast.error('Search request failed');
    } finally {
      set({ isSearching: false });
    }
  },

  selectSearchResult: async (item) => {
    set({
      searchResults: [],
      searchQuery: item.name,
      leftTab: 'explore',
      isLeftDrawerOpen: true,
    });
    get().flyTo([item.lng, item.lat], 15.8, 52);
    await get().inspectCoordinates(item.lat, item.lng, item.name);
  },

  inspectCoordinates: async (lat, lng, nameHint) => {
    set({
      selectedSpot: { lat, lng, name: nameHint || `${lat.toFixed(5)}, ${lng.toFixed(5)}` },
      isLoadingIntel: true,
      houseAiEnhancedUrl: null,
      leftTab: 'explore',
      isLeftDrawerOpen: true,
    });
    try {
      const [rev, intel, street] = await Promise.all([
        nameHint ? Promise.resolve(null) : mapsApiService.reverse(lat, lng).catch(() => null),
        mapsApiService.fetchPlaceIntel(lat, lng).catch(() => null),
        mapsApiService.fetchStreetView(lat, lng, 0.05).catch(() => []),
      ]);
      set((s) => ({
        selectedSpot: {
          lat,
          lng,
          name: nameHint || rev?.name || s.selectedSpot?.name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          displayName: rev?.displayName || s.selectedSpot?.displayName,
          category: rev?.category || s.selectedSpot?.category,
        },
        placeIntel: intel,
        streetPhotos: street,
      }));
    } finally {
      set({ isLoadingIntel: false });
    }
  },

  zoomMaxHouseView: async (lat, lng, nameHint) => {
    set((s) => ({
      project: { ...s.project, basemap: 'esri-sat', cameraMode: '3d-terrain' },
      houseSharpenEnabled: true,
    }));
    get().flyTo([lng, lat], 19, 32, 0);
    await get().inspectCoordinates(lat, lng, nameHint || 'House / Rooftop Inspection');
  },

  searchNearbyCategory: async (category) => {
    const [lng, lat] = get().project.center;
    toast.loading(`Scanning nearby ${category}...`, { id: 'nearby-scan' });
    try {
      const items = await mapsApiService.nearby(lat, lng, category, 14);
      set({ nearbyResults: items, leftTab: 'explore', isLeftDrawerOpen: true });
      toast.success(`Found ${items.length} places for "${category}"`, { id: 'nearby-scan' });
    } catch {
      toast.error('Nearby lookup failed', { id: 'nearby-scan' });
    }
  },

  pushTempVertex: (coord) =>
    set((s) => {
      const next = [...s.tempVertices, coord];
      return {
        tempVertices: next,
        tempDistanceStats: computeDistanceMeters(next),
      };
    }),

  popTempVertex: () =>
    set((s) => {
      const next = s.tempVertices.slice(0, -1);
      return {
        tempVertices: next,
        tempDistanceStats: computeDistanceMeters(next),
      };
    }),

  clearTempVertices: () => set({ tempVertices: [], tempDistanceStats: { totalKm: 0, totalM: 0, totalMiles: 0 } }),

  commitSurveyPolygon: (name) => {
    const verts = get().tempVertices;
    if (verts.length < 3) {
      toast.error('Click at least 3 corners on the map first');
      return;
    }
    const metrics = computeSurveyMetrics(verts);
    const poly: MapsPolygonFeature = {
      id: `poly-${Date.now()}`,
      name: name || `Survey Lot #${get().project.polygons.length + 1}`,
      coordinates: verts,
      color: '#10b981',
      fillOpacity: 0.28,
      metrics,
    };
    set((s) => ({
      project: { ...s.project, polygons: [poly, ...s.project.polygons], updatedAt: new Date().toISOString() },
      tempVertices: [],
      tempDistanceStats: { totalKm: 0, totalM: 0, totalMiles: 0 },
      isDirty: true,
    }));
    toast.success(`Saved survey (${metrics.arpFormatted} · ${metrics.perches} Perches)`);
  },

  addPin: (lat, lng, name, note, color = '#6366f1') => {
    const pin: MapsPinFeature = {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      lat,
      lng,
      color,
      icon: 'pin',
      note,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      project: { ...s.project, pins: [pin, ...s.project.pins], updatedAt: new Date().toISOString() },
      isDirty: true,
    }));
  },

  deletePin: (id) =>
    set((s) => ({
      project: { ...s.project, pins: s.project.pins.filter((p) => p.id !== id) },
      isDirty: true,
    })),

  deletePolygon: (id) =>
    set((s) => ({
      project: { ...s.project, polygons: s.project.polygons.filter((p) => p.id !== id) },
      isDirty: true,
    })),

  addCommunityAlert: (type, lat, lng, note) => {
    const alert: MapsCommunityAlert = {
      id: `alert-${Date.now()}`,
      type,
      lat,
      lng,
      note: note || type.replace('_', ' ').toUpperCase(),
      upvotes: 1,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      project: { ...s.project, alerts: [alert, ...s.project.alerts] },
      activeRadars: s.activeRadars.includes('alerts') ? s.activeRadars : [...s.activeRadars, 'alerts'],
      isDirty: true,
    }));
    toast.success(`Reported ${type.replace('_', ' ')} alert on map`);
  },

  upvoteAlert: (id) =>
    set((s) => ({
      project: {
        ...s.project,
        alerts: s.project.alerts.map((a) => (a.id === id ? { ...a, upvotes: a.upvotes + 1 } : a)),
      },
    })),

  setRouteProfile: (routeProfile) => {
    set({ routeProfile });
    if (get().project.waypoints.length >= 2) get().calculateRoute();
  },

  setAvoidFlag: (key, val) => {
    set({ [key]: val } as any);
    if (get().project.waypoints.length >= 2) get().calculateRoute();
  },

  addWaypoint: (wp) =>
    set((s) => ({
      leftTab: 'route',
      isLeftDrawerOpen: true,
      project: {
        ...s.project,
        waypoints: [...s.project.waypoints, { ...wp, id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` }],
      },
      isDirty: true,
    })),

  setWaypointAt: (idx, wp) => {
    set((s) => {
      const list = [...s.project.waypoints];
      const item = { ...wp, id: list[idx]?.id || `wp-${Date.now()}-${idx}` };
      if (idx >= 0 && idx < list.length) {
        list[idx] = item;
      } else if (idx === 0) {
        list.unshift(item);
      } else {
        while (list.length < idx) {
          list.push({ id: `wp-empty-${list.length}`, name: 'Start Location', lat: s.project.center[1], lng: s.project.center[0] });
        }
        list[idx] = item;
      }
      return { project: { ...s.project, waypoints: list }, isDirty: true };
    });
    if (get().project.waypoints.length >= 2) get().calculateRoute();
  },

  swapOriginDestination: () => {
    const wps = [...get().project.waypoints];
    if (wps.length < 2) return;
    const first = wps[0];
    wps[0] = wps[wps.length - 1];
    wps[wps.length - 1] = first;
    set((s) => ({ project: { ...s.project, waypoints: wps } }));
    get().calculateRoute();
  },

  removeWaypoint: (id) => {
    set((s) => ({
      project: { ...s.project, waypoints: s.project.waypoints.filter((w) => w.id !== id) },
    }));
    if (get().project.waypoints.length >= 2) {
      get().calculateRoute();
    } else {
      set({ activeRoute: null, corridorPois: [] });
    }
  },

  clearRoute: () =>
    set((s) => ({
      activeRoute: null,
      corridorPois: [],
      navSimActive: false,
      navSimProgress: 0,
      project: { ...s.project, waypoints: [] },
    })),

  calculateRoute: async () => {
    const wps = get().project.waypoints;
    if (wps.length < 2) {
      toast.error('Add at least Origin and Destination stops');
      return;
    }
    set({ isRouting: true, navSimActive: false, navSimProgress: 0 });
    try {
      const route = await mapsApiService.computeRoute({
        waypoints: wps,
        profile: get().routeProfile,
        avoidHighways: get().avoidHighways,
        avoidTolls: get().avoidTolls,
        avoidFerries: get().avoidFerries,
        avoidUnpaved: get().avoidUnpaved,
      });
      set({ activeRoute: route, corridorPois: [] });
      if (route.coordinates.length >= 2) {
        const mid = route.coordinates[Math.floor(route.coordinates.length / 2)];
        get().flyTo(mid, route.distanceKm > 80 ? 8.8 : route.distanceKm > 20 ? 11.2 : 13.5, 38);
      }
      toast.success(`${route.distanceKm} km · ${Math.round(route.durationSec / 60)} min (${route.engine})`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not calculate route');
    } finally {
      set({ isRouting: false });
    }
  },

  optimizeStopsTsp: async () => {
    const wps = get().project.waypoints;
    if (wps.length < 3) {
      toast.error('Add at least 3 stops to optimize order');
      return;
    }
    set({ isRouting: true });
    try {
      const opt = await mapsApiService.optimizeMultiStopTrip(wps, false);
      const reordered: MapsWaypoint[] = (opt.orderedStops || []).map((s: any, idx: number) => ({
        id: `tsp-${idx}-${Date.now()}`,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
      }));
      set((st) => ({
        project: { ...st.project, waypoints: reordered },
      }));
      await get().calculateRoute();
      toast.success(`Optimized ${reordered.length} stops (${opt.distanceKm} km)`);
    } catch (err: any) {
      toast.error(err?.message || 'TSP Optimization failed');
      set({ isRouting: false });
    }
  },

  scanCorridorAlongRoute: async (category) => {
    const coords = get().activeRoute?.coordinates;
    if (!coords || coords.length < 2) {
      toast.error('Compute a route first');
      return;
    }
    const mid = coords[Math.floor(coords.length * 0.5)];
    const q1 = coords[Math.floor(coords.length * 0.25)];
    const q3 = coords[Math.floor(coords.length * 0.75)];
    try {
      const batches = await Promise.all([
        mapsApiService.nearby(q1[1], q1[0], category, 5),
        mapsApiService.nearby(mid[1], mid[0], category, 5),
        mapsApiService.nearby(q3[1], q3[0], category, 5),
      ]);
      const seen = new Set<string>();
      const merged = batches.flat().filter((item) => {
        const k = `${item.name}-${item.lat.toFixed(3)}-${item.lng.toFixed(3)}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      set({ corridorPois: merged.slice(0, 15) });
      toast.success(`Found ${merged.slice(0, 15).length} ${category} stops along corridor`);
    } catch {
      toast.error('Corridor scan failed');
    }
  },

  computeSingleIsochrone: async (lat, lng, minutes = [10, 20, 30]) => {
    try {
      const iso = await mapsApiService.fetchIsochrone(lat, lng, get().routeProfile, minutes);
      set({ isochroneGeoJson: iso });
      get().flyTo([lng, lat], 11.5, 25);
      toast.success(`Generated ${minutes.join('/')} min reachability zones`);
    } catch {
      toast.error('Isochrone calculation failed');
    }
  },

  solveMeetInMiddle: async (a, b, mins = 30) => {
    try {
      const [isoA, isoB] = await Promise.all([
        mapsApiService.fetchIsochrone(a.lat, a.lng, get().routeProfile, [mins]),
        mapsApiService.fetchIsochrone(b.lat, b.lng, get().routeProfile, [mins]),
      ]);
      const overlap = computeMeetInMiddleOverlap(isoA, isoB);
      set({
        meetInMiddlePointA: a,
        meetInMiddlePointB: b,
        isochroneGeoJson: {
          type: 'FeatureCollection',
          features: [...(isoA?.features || []), ...(isoB?.features || [])],
        },
        meetInMiddleResult: overlap,
      });
      if (overlap?.center) {
        get().flyTo([overlap.center.lng, overlap.center.lat], 11, 20);
        const places = await mapsApiService.nearby(overlap.center.lat, overlap.center.lng, 'cafe', 8);
        set({ nearbyResults: places });
        toast.success(`Found midpoint zone + ${places.length} fair meeting places!`);
      } else {
        toast.info('Locations do not overlap within selected time — try increasing minutes.');
      }
    } catch {
      toast.error('Meet-in-the-middle solver failed');
    }
  },

  setNavSimActive: (navSimActive) => {
    set({ navSimActive });
    if (navSimActive) {
      const first = get().activeRoute?.maneuvers?.[0]?.verbalInstruction;
      if (first) speakGeoPrompt(`Starting navigation. ${first}`, get().voiceMuted);
    }
  },
  setNavSimProgress: (navSimProgress) => set({ navSimProgress }),
  setVoiceMuted: (voiceMuted) => set({ voiceMuted }),

  toggleRadar: async (key) => {
    const active = get().activeRadars;
    if (active.includes(key)) {
      set({ activeRadars: active.filter((k) => k !== key) });
      return;
    }
    set({ activeRadars: [...active, key] });
    await get().refreshRadarLayer(key);
  },

  refreshRadarLayer: async (key) => {
    const [lng, lat] = get().project.center;
    try {
      if (key === 'rain') {
        const d = await mapsApiService.fetchRadar('rainviewer', lat, lng);
        const frames = [...(d.past || []), ...(d.nowcast || [])];
        set({ rainFrames: frames, rainHost: d.host || 'https://tilecache.rainviewer.com', rainFrameIdx: Math.max(0, (d.past?.length || 1) - 1) });
      } else if (key === 'wind') {
        const d = await mapsApiService.fetchRadar('wind-grid', lat, lng);
        set({ windPoints: d.points || [] });
      } else if (key === 'flights') {
        const d = await mapsApiService.fetchRadar('flights', lat, lng);
        set({ flights: d.aircraft || [] });
      } else if (key === 'satellites') {
        const d = await mapsApiService.fetchRadar('satellites', lat, lng);
        const raw = d.satellites || [];
        set({ satellitesRaw: raw, satellitesLive: propagateOrbitalSatellites(raw, new Date()) });
      } else if (key === 'quakes') {
        const d = await mapsApiService.fetchRadar('quakes', lat, lng);
        set({ quakesGeoJson: d });
      } else if (key === 'fires') {
        const d = await mapsApiService.fetchRadar('fires', lat, lng);
        set({ firesGeoJson: d });
      } else if (key === 'disasters') {
        const d = await mapsApiService.fetchRadar('disasters', lat, lng);
        set({ disastersGeoJson: d });
      } else if (key === 'aurora') {
        const d = await mapsApiService.fetchRadar('aurora', lat, lng);
        set({ auroraGeoJson: d });
      } else if (key === 'cables') {
        if (!get().cablesData) {
          const d = await mapsApiService.fetchRadar('cables', lat, lng);
          set({ cablesData: d });
        }
      } else if (key === 'drones') {
        const d = await mapsApiService.fetchRadar('drones', lat, lng);
        set({ dronesList: d.results || [] });
      } else if (key === 'streetview') {
        const photos = await mapsApiService.fetchStreetView(lat, lng, 0.03);
        set({ streetPhotos: photos });
      }
    } catch {
      toast.error(`Failed loading ${key} feed`);
    }
  },

  stepRainFrame: () =>
    set((s) => ({
      rainFrameIdx: s.rainFrames.length ? (s.rainFrameIdx + 1) % s.rainFrames.length : 0,
    })),
  setRainFrameIdx: (rainFrameIdx) => set({ rainFrameIdx }),
  setRainPlaying: (rainPlaying) => set({ rainPlaying }),
  tickOrbitalSatellites: () => {
    const raw = get().satellitesRaw;
    if (!raw.length) return;
    set({ satellitesLive: propagateOrbitalSatellites(raw, new Date()) });
  },
  setActiveStreetPhoto: (activeStreetPhoto) => set({ activeStreetPhoto }),
  setCustomDroneOverlay: (customDroneOverlay) => set({ customDroneOverlay }),

  toggleTimeMachine: async () => {
    const next = !get().timeMachineOpen;
    set({ timeMachineOpen: next });
    if (next && get().waybackReleases.length === 0) {
      toast.loading('Loading 2014–2026 Esri Wayback catalog...', { id: 'wayback-load' });
      try {
        const rel = await mapsApiService.fetchWaybackReleases();
        set({ waybackReleases: rel, waybackLeftIdx: Math.min(10, Math.max(0, rel.length - 1)) });
        toast.success(`Loaded ${rel.length} historical satellite dates`, { id: 'wayback-load' });
      } catch {
        toast.error('Could not load Wayback archive', { id: 'wayback-load' });
      }
    }
  },

  setWaybackLeftIdx: (waybackLeftIdx) => set({ waybackLeftIdx }),
  setWaybackSplitPct: (waybackSplitPct) => set({ waybackSplitPct: Math.max(5, Math.min(95, waybackSplitPct)) }),

  loadRadioByCountry: async (countryCode) => {
    const stations = await mapsApiService.fetchRadioStations(countryCode);
    set({ radioStations: stations });
  },
  setPlayingStation: (playingStation) => set({ playingStation }),

  setPhysicsMode: async (physicsMode) => {
    set({ physicsMode });
    if (physicsMode === 'none' || physicsMode === 'solar-shadow' || physicsMode === 'home-twin') {
      if (physicsMode === 'none') set({ demOverlay: null, viewshedGeoJson: null });
      return;
    }

    const [lng, lat] = get().project.center;
    toast.loading('Decoding AWS Terrarium DEM terrain...', { id: 'dem-physics' });
    try {
      const patch = await fetchTerrariumDemTile(lng, lat, Math.min(13, Math.max(11, Math.round(get().project.zoom))));
      if (physicsMode === 'slope') {
        const overlay = buildSlopeHeatmapOverlay(patch);
        set({ demOverlay: overlay, viewshedGeoJson: null });
        toast.success('Slope % & Landslide risk overlay computed', { id: 'dem-physics' });
      } else if (physicsMode === 'flood-surge') {
        const overlay = buildFloodSurgeOverlay(patch, get().floodSurgeM);
        set({ demOverlay: overlay, viewshedGeoJson: null });
        toast.success(`Flood surge +${get().floodSurgeM}m (${overlay.submergedPct}% submerged)`, { id: 'dem-physics' });
      } else if (physicsMode === 'viewshed') {
        const spot = get().selectedSpot;
        const viewPoly = computeViewshedPolygonGeoJson(patch, spot?.lng ?? lng, spot?.lat ?? lat, 18, 4.2);
        set({ viewshedGeoJson: viewPoly, demOverlay: null });
        toast.success('360° Line-of-Sight Viewshed calculated', { id: 'dem-physics' });
      } else if (physicsMode === 'skyline') {
        const spot = get().selectedSpot;
        const skyline = computeHorizonSkyline(patch, spot?.lng ?? lng, spot?.lat ?? lat, 2);
        set({ skylineProfile: skyline, leftTab: 'physics', isLeftDrawerOpen: true });
        toast.success('360° Horizon Skyline PeakFinder generated', { id: 'dem-physics' });
      }
    } catch (err: any) {
      toast.error(err?.message || 'DEM Physics computation failed', { id: 'dem-physics' });
    }
  },

  setFloodSurgeM: async (meters) => {
    set({ floodSurgeM: meters });
    if (get().physicsMode === 'flood-surge') {
      const [lng, lat] = get().project.center;
      try {
        const patch = await fetchTerrariumDemTile(lng, lat, Math.min(13, Math.max(11, Math.round(get().project.zoom))));
        const overlay = buildFloodSurgeOverlay(patch, meters);
        set({ demOverlay: overlay });
      } catch {}
    }
  },

  setSolarHour: (solarHour) => set({ solarHour }),

  computeLosBetween: async (a, b) => {
    set({ losStart: a, losEnd: b });
    try {
      const routeSamples = Array.from({ length: 24 }, (_, idx) => {
        const t = idx / 23;
        return {
          lng: a[0] + t * (b[0] - a[0]),
          lat: a[1] + t * (b[1] - a[1]),
        };
      });
      const res = await fetch(
        `https://api.open-meteo.com/v1/elevation?latitude=${routeSamples.map((p) => p.lat.toFixed(5)).join(',')}&longitude=${routeSamples.map((p) => p.lng.toFixed(5)).join(',')}`
      );
      const data = await res.json();
      const elevs: number[] = Array.isArray(data?.elevation) ? data.elevation : [];
      const totalKm = computeDistanceMeters([a, b]).totalKm;
      const samples = elevs.map((e, i) => ({
        distanceKm: Number(((i / Math.max(1, elevs.length - 1)) * totalKm).toFixed(2)),
        elevationM: Math.round(e),
      }));
      const result = computeLineOfSightProfile(samples, 12, 8);
      set({ losResult: result, leftTab: 'physics', isLeftDrawerOpen: true });
      toast.success(result.clear ? 'Line-of-Sight 100% CLEAR!' : `Blocked at ${result.blockedAtKm}km (+${result.maxObstructionM}m terrain peak)`);
    } catch {
      toast.error('Line-of-Sight check failed');
    }
  },

  addExifPhotos: async (files) => {
    const pins = await mapsApiService.extractExifPhotos(files);
    if (pins.length === 0) {
      toast.info('No GPS EXIF coordinates found inside selected images');
      return 0;
    }
    set((s) => ({ exifPhotoPins: [...pins, ...s.exifPhotoPins] }));
    get().flyTo([pins[0].lng, pins[0].lat], 14, 45);
    toast.success(`Plotted ${pins.length} geo-tagged photos on the map!`);
    return pins.length;
  },

  setBulkDataset: (bulkPoints, mode) =>
    set((s) => ({
      bulkPoints,
      bulkDisplayMode: mode || s.bulkDisplayMode,
    })),

  setBulkDisplayMode: (bulkDisplayMode) => set({ bulkDisplayMode }),

  runAiGeoPlan: async (prompt) => {
    set({ isAiPlanning: true });
    try {
      const [lng, lat] = get().project.center;
      const data = await mapsApiService.runAiPlan(prompt, lat, lng);
      if (data?.plan) {
        const plan = data.plan;
        set((s) => ({
          aiHistory: [{ prompt, plan, ts: new Date().toISOString() }, ...s.aiHistory].slice(0, 20),
          avoidHighways: Boolean(plan.avoidHighways),
          avoidTolls: Boolean(plan.avoidTolls),
          routeProfile: plan.profile || 'auto',
        }));

        const wps: MapsWaypoint[] = (plan.waypoints || []).map((w: any, i: number) => ({
          id: `ai-wp-${i}-${Date.now()}`,
          name: w.name,
          lat: Number(w.lat),
          lng: Number(w.lng),
          note: w.note,
          category: w.category,
        }));

        if (wps.length >= 2) {
          set((s) => ({ project: { ...s.project, waypoints: wps } }));
          await get().calculateRoute();
        } else if (wps.length === 1) {
          get().flyTo([wps[0].lng, wps[0].lat], 14.5, 50);
          await get().inspectCoordinates(wps[0].lat, wps[0].lng, wps[0].name);
        }
        toast.success(`AI Copilot plotted: ${plan.title}`);
      }
    } catch {
      toast.error('AI Geo-Copilot failed');
    } finally {
      set({ isAiPlanning: false });
    }
  },

  saveToCloudDrive: async () => {
    const proj = get().project;
    set({ isSaving: true });
    try {
      const cleanName = proj.title.replace(/\.[^/.]+$/, '').trim() || 'Master Map Project';
      const json = serializeMmapProjectJson({ ...proj, title: cleanName, updatedAt: new Date().toISOString() });
      const blob = new Blob([json], { type: 'application/x-master-map' });
      const file = new File([blob], `${cleanName}.mmap`, { type: 'application/x-master-map' });
      const uploaded = await api.uploadFile(file, null);
      set((s) => ({
        project: { ...s.project, fileId: uploaded?.id || s.project.fileId },
        isDirty: false,
      }));
      await useFileStore.getState().fetchItems();
      toast.success(`Saved "${cleanName}.mmap" to Master Cloud Drive`);
    } catch (err: any) {
      toast.error(err?.message || 'Cloud Drive save failed');
    } finally {
      set({ isSaving: false });
    }
  },

  loadMmapProject: (project, fileId = null) => {
    set({
      project: { ...project, fileId: fileId ?? project.fileId },
      cameraCommand: {
        center: project.center,
        zoom: project.zoom,
        pitch: project.pitch,
        bearing: project.bearing,
        ts: Date.now(),
      },
      isDirty: false,
    });
  },

  saveCurrentRegionOffline: async (name) => {
    const proj = get().project;
    const id = `offline-${Date.now()}`;
    await saveOfflineRegionSnapshot({
      id,
      name: name || proj.title,
      center: proj.center,
      zoom: proj.zoom,
      projectJson: serializeMmapProjectJson(proj),
      tileCount: 24,
      savedAt: new Date().toISOString(),
    });
    await get().refreshOfflineSnapshots();
    toast.success(`Saved "${name || proj.title}" to Offline Map Vault`);
  },

  refreshOfflineSnapshots: async () => {
    const list = await listOfflineRegionSnapshots();
    set({ offlineSnapshots: list });
  },

  setIsRecordingFlyover: (isRecordingFlyover) => set({ isRecordingFlyover }),
}));
