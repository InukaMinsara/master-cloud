import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { toast } from 'sonner';
import {
  Plus,
  Minus,
  LocateFixed,
  Compass,
  Box,
  Globe2,
  Camera,
  X,
  ChevronRight,
  ChevronLeft,
  Navigation,
  Sparkles,
  MapPin,
  Ruler,
  Home,
  ShieldAlert,
  Undo2,
  Check,
} from 'lucide-react';
import { MAPS_BASEMAPS } from '../mapsTemplates';
import { useMasterMapsStore } from '../stores/useMasterMapsStore';
import { computeSurveyMetrics, parseBulkGeoCsv, parseMmapProjectJson } from '../mapsEngine';
import { speakGeoPrompt } from '../services/mapsApiService';

// Shared imperative bridge for Snapshot -> Master Pics & 3D Flyover -> Master Vids
export const masterMapsRuntime: {
  getMap: () => maplibregl.Map | null;
  capturePngDataUrl: () => string | null;
  startFlyoverVideo: () => Promise<Blob | null>;
} = {
  getMap: () => null,
  capturePngDataUrl: () => null,
  startFlyoverVideo: async () => null,
};

function buildMapStyle(basemapId: string): any {
  const meta = MAPS_BASEMAPS.find((b) => b.id === basemapId) || MAPS_BASEMAPS[0];
  if (meta.kind === 'vector' && meta.styleUrl) {
    return meta.styleUrl;
  }
  return {
    version: 8,
    sources: {
      'raster-base': {
        type: 'raster',
        tiles: meta.rasterTiles || [],
        tileSize: 256,
        maxzoom: meta.maxZoom || 19,
        attribution: meta.attribution,
      },
    },
    layers: [
      {
        id: 'raster-base-layer',
        type: 'raster',
        source: 'raster-base',
        paint: { 'raster-fade-duration': 150 },
      },
    ],
  };
}

function emptyFc() {
  return { type: 'FeatureCollection', features: [] };
}

export const MasterMapsStage: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const waybackContainerRef = useRef<HTMLDivElement>(null);
  const windCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const waybackMapRef = useRef<maplibregl.Map | null>(null);
  const styleLoadedRef = useRef(false);
  const loadedBasemapRef = useRef<string>('');
  const navTimerRef = useRef<number | null>(null);

  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number }>({ lat: 6.9271, lng: 79.8528 });
  const [liveGpsSpeedKmh, setLiveGpsSpeedKmh] = useState<number | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; lat: number; lng: number } | null>(null);

  const store = useMasterMapsStore();
  const {
    uiTheme,
    project,
    toolMode,
    cameraCommand,
    terrainExaggeration,
    houseSharpenEnabled,
    activeRoute,
    tempVertices,
    tempDistanceStats,
    nearbyResults,
    corridorPois,
    selectedSpot,
    activeRadars,
    rainFrames,
    rainFrameIdx,
    rainPlaying,
    rainHost,
    windPoints,
    flights,
    satellitesLive,
    quakesGeoJson,
    firesGeoJson,
    disastersGeoJson,
    auroraGeoJson,
    cablesData,
    dronesList,
    customDroneOverlay,
    streetPhotos,
    activeStreetPhoto,
    setActiveStreetPhoto,
    demOverlay,
    viewshedGeoJson,
    isochroneGeoJson,
    meetInMiddleResult,
    exifPhotoPins,
    bulkPoints,
    bulkDisplayMode,
    losStart,
    losEnd,
    navSimActive,
    navSimProgress,
    setNavSimProgress,
    setNavSimActive,
    voiceMuted,
    timeMachineOpen,
    waybackReleases,
    waybackLeftIdx,
    waybackSplitPct,
    setWaybackSplitPct,
    setWaybackLeftIdx,
    updateViewportState,
    inspectCoordinates,
    pushTempVertex,
    popTempVertex,
    clearTempVertices,
    commitSurveyPolygon,
    addPin,
    addWaypoint,
    setWaypointAt,
    setLeftTab,
    zoomMaxHouseView,
    addCommunityAlert,
    computeSingleIsochrone,
    computeLosBetween,
    setToolMode,
    setCameraMode,
    flyTo,
    addExifPhotos,
    setBulkDataset,
    loadMmapProject,
    stepRainFrame,
    tickOrbitalSatellites,
    setIsRecordingFlyover,
  } = store;

  // Helper to attach DEM terrain, globe projection, and all dynamic GeoJSON/raster overlay layers cleanly
  const syncAllSourcesAndLayers = (map: maplibregl.Map) => {
    if (!map || !map.isStyleLoaded()) return;
    const state = useMasterMapsStore.getState();

    // 1. Projection (Globe vs Mercator)
    try {
      map.setProjection({ type: state.project.cameraMode === 'globe' ? 'globe' : 'mercator' });
    } catch {}

    // 2. AWS Terrarium 3D DEM Terrain
    if (!map.getSource('aws-terrarium-dem')) {
      try {
        map.addSource('aws-terrarium-dem', {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          tileSize: 256,
          encoding: 'terrarium',
          maxzoom: 14,
        });
      } catch {}
    }
    try {
      if (state.project.cameraMode !== 'flat' && map.getSource('aws-terrarium-dem')) {
        map.setTerrain({ source: 'aws-terrarium-dem', exaggeration: state.terrainExaggeration });
      } else {
        map.setTerrain(null);
      }
      map.setSky({
        'sky-color': state.project.basemap === 'dark' ? '#020617' : '#0f172a',
        'horizon-color': 'rgba(186, 230, 253, 0.7)',
        'fog-color': 'rgba(56, 189, 248, 0.45)',
        'atmosphere-blend': 0.85,
      });
    } catch {}

    // Helper for GeoJSON upserts
    const upsertGeoJson = (id: string, data: any) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData(data);
      } else {
        map.addSource(id, { type: 'geojson', data });
      }
    };

    // A. Optional OpenRailwayMap & OpenSeaMap overlays
    const toggleTileOverlay = (id: string, tileUrl: string, enabled: boolean, opacity = 0.85) => {
      if (enabled) {
        if (!map.getSource(id)) {
          map.addSource(id, { type: 'raster', tiles: [tileUrl], tileSize: 256, maxzoom: 18 });
        }
        if (!map.getLayer(id)) {
          map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': opacity } });
        }
      } else if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    };

    toggleTileOverlay('overlay-railways', 'https://a.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', state.activeRadars.includes('railways'), 0.85);
    toggleTileOverlay('overlay-seamarks', 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', state.activeRadars.includes('seamarks'), 0.9);

    // RainViewer animated raster
    const activeRainFrame = state.rainFrames[state.rainFrameIdx];
    const rainTile = activeRainFrame ? `${state.rainHost}${activeRainFrame.path}/256/{z}/{x}/{y}/2/1_1.png` : '';
    if (state.activeRadars.includes('rain') && rainTile) {
      if (map.getLayer('overlay-rain')) map.removeLayer('overlay-rain');
      if (map.getSource('overlay-rain')) map.removeSource('overlay-rain');
      map.addSource('overlay-rain', { type: 'raster', tiles: [rainTile], tileSize: 256, maxzoom: 10 });
      map.addLayer({ id: 'overlay-rain', type: 'raster', source: 'overlay-rain', paint: { 'raster-opacity': 0.65, 'raster-fade-duration': 0 } });
    } else if (map.getLayer('overlay-rain')) {
      map.removeLayer('overlay-rain');
    }

    // Active Custom or OpenAerialMap Drone Raster
    if (state.customDroneOverlay && state.activeRadars.includes('drones')) {
      const [w, s, e, n] = state.customDroneOverlay.bounds;
      if (map.getLayer('overlay-custom-drone')) map.removeLayer('overlay-custom-drone');
      if (map.getSource('overlay-custom-drone')) map.removeSource('overlay-custom-drone');
      if (state.customDroneOverlay.url.includes('{z}')) {
        map.addSource('overlay-custom-drone', { type: 'raster', tiles: [state.customDroneOverlay.url], tileSize: 256, maxzoom: 21 });
      } else {
        map.addSource('overlay-custom-drone', {
          type: 'image',
          url: state.customDroneOverlay.url,
          coordinates: [
            [w, n],
            [e, n],
            [e, s],
            [w, s],
          ],
        });
      }
      map.addLayer({ id: 'overlay-custom-drone', type: 'raster', source: 'overlay-custom-drone', paint: { 'raster-opacity': 0.92 } });
    } else if (map.getLayer('overlay-custom-drone')) {
      map.removeLayer('overlay-custom-drone');
    }

    // DEM Slope / Flood-Surge Raster Canvas Overlay
    if (state.demOverlay) {
      const [w, s, e, n] = state.demOverlay.bounds;
      if (map.getLayer('overlay-dem-physics')) map.removeLayer('overlay-dem-physics');
      if (map.getSource('overlay-dem-physics')) map.removeSource('overlay-dem-physics');
      map.addSource('overlay-dem-physics', {
        type: 'image',
        url: state.demOverlay.dataUrl,
        coordinates: [
          [w, n],
          [e, n],
          [e, s],
          [w, s],
        ],
      });
      map.addLayer({ id: 'overlay-dem-physics', type: 'raster', source: 'overlay-dem-physics', paint: { 'raster-opacity': 0.68 } });
    } else if (map.getLayer('overlay-dem-physics')) {
      map.removeLayer('overlay-dem-physics');
    }

    // B. Isochrones & Viewshed & Survey Polygons
    const isoFc = state.isochroneGeoJson?.features ? state.isochroneGeoJson : emptyFc();
    upsertGeoJson('src-isochrone', isoFc);
    if (!map.getLayer('lyr-isochrone-fill')) {
      map.addLayer({
        id: 'lyr-isochrone-fill',
        type: 'fill',
        source: 'src-isochrone',
        paint: { 'fill-color': ['coalesce', ['get', 'fillColor'], '#06b6d4'], 'fill-opacity': 0.22 },
      });
      map.addLayer({
        id: 'lyr-isochrone-line',
        type: 'line',
        source: 'src-isochrone',
        paint: { 'line-color': '#22d3ee', 'line-width': 2 },
      });
    }

    const viewFc = state.viewshedGeoJson?.features ? state.viewshedGeoJson : emptyFc();
    upsertGeoJson('src-viewshed', viewFc);
    if (!map.getLayer('lyr-viewshed-fill')) {
      map.addLayer({
        id: 'lyr-viewshed-fill',
        type: 'fill',
        source: 'src-viewshed',
        paint: { 'fill-color': '#10b981', 'fill-opacity': 0.34 },
      });
      map.addLayer({
        id: 'lyr-viewshed-line',
        type: 'line',
        source: 'src-viewshed',
        paint: { 'line-color': '#34d399', 'line-width': 2 },
      });
    }

    // Meet-in-the-middle intersection
    const meetFc = state.meetInMiddleResult?.polygon
      ? { type: 'FeatureCollection', features: [state.meetInMiddleResult.polygon] }
      : emptyFc();
    upsertGeoJson('src-meet-mid', meetFc);
    if (!map.getLayer('lyr-meet-mid')) {
      map.addLayer({
        id: 'lyr-meet-mid',
        type: 'fill',
        source: 'src-meet-mid',
        paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.38 },
      });
    }

    // Survey Polygons & Temp vertices
    const surveyFeatures = state.project.polygons.map((p) => {
      const ring = [...p.coordinates];
      if (ring.length >= 3) ring.push(ring[0]);
      return {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: { name: p.name, label: `${p.name}\n${p.metrics.arpFormatted}` },
      };
    });
    upsertGeoJson('src-surveys', { type: 'FeatureCollection', features: surveyFeatures });
    if (!map.getLayer('lyr-surveys-fill')) {
      map.addLayer({
        id: 'lyr-surveys-fill',
        type: 'fill',
        source: 'src-surveys',
        paint: { 'fill-color': '#10b981', 'fill-opacity': 0.32 },
      });
      map.addLayer({
        id: 'lyr-surveys-line',
        type: 'line',
        source: 'src-surveys',
        paint: { 'line-color': '#34d399', 'line-width': 2.5 },
      });
    }

    // Temp measure / polygon draft
    const tempFeatures: any[] = [];
    if (state.tempVertices.length >= 2) {
      tempFeatures.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: state.tempVertices },
        properties: {},
      });
    }
    state.tempVertices.forEach((v, idx) => {
      tempFeatures.push({ type: 'Feature', geometry: { type: 'Point', coordinates: v }, properties: { idx: idx + 1 } });
    });
    upsertGeoJson('src-temp-draw', { type: 'FeatureCollection', features: tempFeatures });
    if (!map.getLayer('lyr-temp-line')) {
      map.addLayer({
        id: 'lyr-temp-line',
        type: 'line',
        source: 'src-temp-draw',
        paint: { 'line-color': '#f59e0b', 'line-width': 3, 'line-dasharray': [2, 1.5] },
      });
      map.addLayer({
        id: 'lyr-temp-pts',
        type: 'circle',
        source: 'src-temp-draw',
        filter: ['==', '$type', 'Point'],
        paint: { 'circle-radius': 6, 'circle-color': '#fbbf24', 'circle-stroke-width': 2, 'circle-stroke-color': '#0f172a' },
      });
    }

    // Line-of-Sight ray
    const losFc =
      state.losStart && state.losEnd
        ? {
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [state.losStart, state.losEnd] }, properties: {} }],
          }
        : emptyFc();
    upsertGeoJson('src-los', losFc);
    if (!map.getLayer('lyr-los')) {
      map.addLayer({ id: 'lyr-los', type: 'line', source: 'src-los', paint: { 'line-color': '#ec4899', 'line-width': 3, 'line-dasharray': [3, 2] } });
    }

    // C. Submarine Cables (TeleGeography)
    const cableFc = state.activeRadars.includes('cables') && state.cablesData?.cables ? state.cablesData.cables : emptyFc();
    upsertGeoJson('src-cables', cableFc);
    if (!map.getLayer('lyr-cables')) {
      map.addLayer({
        id: 'lyr-cables',
        type: 'line',
        source: 'src-cables',
        paint: { 'line-color': '#38bdf8', 'line-width': 1.8, 'line-opacity': 0.8 },
      });
    }

    // D. Active Route & Alternatives & Nav Simulator Vehicle
    const routeFeatures: any[] = [];
    if (state.activeRoute?.alternatives?.[0]?.coordinates?.length) {
      routeFeatures.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: state.activeRoute.alternatives[0].coordinates },
        properties: { role: 'alt' },
      });
    }
    if (state.activeRoute?.coordinates?.length) {
      routeFeatures.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: state.activeRoute.coordinates },
        properties: { role: 'primary' },
      });
    }
    upsertGeoJson('src-route', { type: 'FeatureCollection', features: routeFeatures });
    if (!map.getLayer('lyr-route-alt')) {
      map.addLayer({
        id: 'lyr-route-alt',
        type: 'line',
        source: 'src-route',
        filter: ['==', ['get', 'role'], 'alt'],
        paint: { 'line-color': '#94a3b8', 'line-width': 4, 'line-opacity': 0.65 },
      });
      map.addLayer({
        id: 'lyr-route-glow',
        type: 'line',
        source: 'src-route',
        filter: ['==', ['get', 'role'], 'primary'],
        paint: { 'line-color': '#0ea5e9', 'line-width': 9, 'line-opacity': 0.32 },
      });
      map.addLayer({
        id: 'lyr-route-main',
        type: 'line',
        source: 'src-route',
        filter: ['==', ['get', 'role'], 'primary'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#38bdf8', 'line-width': 4.5 },
      });
    }

    // Nav vehicle marker along active route
    const simFeatures: any[] = [];
    if (state.activeRoute?.coordinates?.length && (state.navSimActive || state.navSimProgress > 0)) {
      const coords = state.activeRoute.coordinates;
      const idx = Math.min(coords.length - 1, Math.floor(state.navSimProgress * (coords.length - 1)));
      simFeatures.push({ type: 'Feature', geometry: { type: 'Point', coordinates: coords[idx] }, properties: {} });
    }
    upsertGeoJson('src-nav-sim', { type: 'FeatureCollection', features: simFeatures });
    if (!map.getLayer('lyr-nav-sim')) {
      map.addLayer({
        id: 'lyr-nav-sim',
        type: 'circle',
        source: 'src-nav-sim',
        paint: { 'circle-radius': 9, 'circle-color': '#22d3ee', 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' },
      });
    }

    // E. Bulk CSV Heatmap / Clusters
    const bulkFc = {
      type: 'FeatureCollection',
      features: state.bulkPoints.map((b) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [b.lng, b.lat] },
        properties: { label: b.label, value: b.value },
      })),
    };
    upsertGeoJson('src-bulk', bulkFc);
    if (!map.getLayer('lyr-bulk-heat')) {
      map.addLayer({
        id: 'lyr-bulk-heat',
        type: 'heatmap',
        source: 'src-bulk',
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'value'], 0, 0.3, 100, 1],
          'heatmap-radius': 24,
          'heatmap-opacity': 0.82,
        },
      });
      map.addLayer({
        id: 'lyr-bulk-pts',
        type: 'circle',
        source: 'src-bulk',
        paint: { 'circle-radius': 5, 'circle-color': '#a855f7', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#fff' },
      });
    }
    map.setLayoutProperty('lyr-bulk-heat', 'visibility', state.bulkPoints.length && state.bulkDisplayMode === 'heatmap' ? 'visible' : 'none');
    map.setLayoutProperty('lyr-bulk-pts', 'visibility', state.bulkPoints.length && state.bulkDisplayMode === 'clusters' ? 'visible' : 'none');

    // F. Unified Point Markers Layer (Pins, Waypoints, Nearby, Corridor, EXIF Photos, Community Alerts, Selected Spot)
    const ptFeatures: any[] = [];
    if (state.selectedSpot) {
      ptFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [state.selectedSpot.lng, state.selectedSpot.lat] },
        properties: { kind: 'selected', label: state.selectedSpot.name, color: '#f43f5e' },
      });
    }
    state.project.pins.forEach((p) => {
      ptFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: { kind: 'pin', label: p.name, color: p.color || '#6366f1' },
      });
    });
    state.project.waypoints.forEach((w, i) => {
      ptFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [w.lng, w.lat] },
        properties: { kind: 'waypoint', label: `${i + 1}. ${w.name}`, color: '#0ea5e9' },
      });
    });
    state.nearbyResults.forEach((n) => {
      ptFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [n.lng, n.lat] },
        properties: { kind: 'nearby', label: n.name, color: '#10b981' },
      });
    });
    state.corridorPois.forEach((c) => {
      ptFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
        properties: { kind: 'corridor', label: c.name, color: '#f59e0b' },
      });
    });
    state.exifPhotoPins.forEach((ep) => {
      ptFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [ep.lng, ep.lat] },
        properties: { kind: 'exif', label: `📷 ${ep.fileName}`, color: '#ec4899' },
      });
    });
    if (state.activeRadars.includes('alerts')) {
      state.project.alerts.forEach((a) => {
        ptFeatures.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [a.lng, a.lat] },
          properties: { kind: 'alert', label: `⚠ ${a.type.toUpperCase()}`, color: '#ef4444' },
        });
      });
    }
    upsertGeoJson('src-pins', { type: 'FeatureCollection', features: ptFeatures });
    if (!map.getLayer('lyr-pins-circle')) {
      map.addLayer({
        id: 'lyr-pins-circle',
        type: 'circle',
        source: 'src-pins',
        paint: {
          'circle-radius': ['match', ['get', 'kind'], 'selected', 9, 'waypoint', 8, 6.5],
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
      map.addLayer({
        id: 'lyr-pins-label',
        type: 'symbol',
        source: 'src-pins',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 11,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#020617',
          'text-halo-width': 1.5,
        },
      });
    }

    // G. Live Planetary Telemetry Point Layers
    const streetFc =
      state.activeRadars.includes('streetview') && state.streetPhotos.length
        ? {
            type: 'FeatureCollection',
            features: state.streetPhotos.map((sp) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [sp.lng, sp.lat] },
              properties: { id: sp.id },
            })),
          }
        : emptyFc();
    upsertGeoJson('src-streetview', streetFc);
    if (!map.getLayer('lyr-streetview')) {
      map.addLayer({
        id: 'lyr-streetview',
        type: 'circle',
        source: 'src-streetview',
        paint: { 'circle-radius': 5, 'circle-color': '#3b82f6', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#fff' },
      });
    }

    // Flights (adsb.lol)
    const flightsFc =
      state.activeRadars.includes('flights') && state.flights.length
        ? {
            type: 'FeatureCollection',
            features: state.flights.map((f) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [f.lng, f.lat] },
              properties: { label: `✈ ${f.callsign} ${f.aircraftType || ''} · ${Math.round((f.altFt || 0) / 100)}FL` },
            })),
          }
        : emptyFc();
    upsertGeoJson('src-flights', flightsFc);
    if (!map.getLayer('lyr-flights')) {
      map.addLayer({
        id: 'lyr-flights',
        type: 'circle',
        source: 'src-flights',
        paint: { 'circle-radius': 6, 'circle-color': '#facc15', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#0f172a' },
      });
      map.addLayer({
        id: 'lyr-flights-lbl',
        type: 'symbol',
        source: 'src-flights',
        layout: { 'text-field': ['get', 'label'], 'text-size': 10, 'text-offset': [0, 1.1], 'text-anchor': 'top' },
        paint: { 'text-color': '#fef08a', 'text-halo-color': '#020617', 'text-halo-width': 1.2 },
      });
    }

    // Orbital Satellites (CelesTrak + satellite.js)
    const satsFc =
      state.activeRadars.includes('satellites') && state.satellitesLive.length
        ? {
            type: 'FeatureCollection',
            features: state.satellitesLive.map((sat) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [sat.lng, sat.lat] },
              properties: { label: `🛰 ${sat.name} (${sat.altKm}km)` },
            })),
          }
        : emptyFc();
    upsertGeoJson('src-sats', satsFc);
    if (!map.getLayer('lyr-sats')) {
      map.addLayer({
        id: 'lyr-sats',
        type: 'circle',
        source: 'src-sats',
        paint: { 'circle-radius': 7, 'circle-color': '#a855f7', 'circle-stroke-width': 2, 'circle-stroke-color': '#f3e8ff' },
      });
      map.addLayer({
        id: 'lyr-sats-lbl',
        type: 'symbol',
        source: 'src-sats',
        layout: { 'text-field': ['get', 'label'], 'text-size': 10, 'text-offset': [0, 1.2], 'text-anchor': 'top' },
        paint: { 'text-color': '#e9d5ff', 'text-halo-color': '#020617', 'text-halo-width': 1.2 },
      });
    }

    // Quakes, Fires, Disasters, Aurora
    upsertGeoJson('src-quakes', state.activeRadars.includes('quakes') && state.quakesGeoJson ? state.quakesGeoJson : emptyFc());
    if (!map.getLayer('lyr-quakes')) {
      map.addLayer({
        id: 'lyr-quakes',
        type: 'circle',
        source: 'src-quakes',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'mag'], 3], 2, 5, 7, 20],
          'circle-color': '#f97316',
          'circle-opacity': 0.72,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#fff7ed',
        },
      });
    }

    upsertGeoJson('src-fires', state.activeRadars.includes('fires') && state.firesGeoJson ? state.firesGeoJson : emptyFc());
    if (!map.getLayer('lyr-fires')) {
      map.addLayer({
        id: 'lyr-fires',
        type: 'circle',
        source: 'src-fires',
        paint: { 'circle-radius': 4.5, 'circle-color': '#ef4444', 'circle-opacity': 0.85 },
      });
    }

    upsertGeoJson('src-disasters', state.activeRadars.includes('disasters') && state.disastersGeoJson ? state.disastersGeoJson : emptyFc());
    if (!map.getLayer('lyr-disasters')) {
      map.addLayer({
        id: 'lyr-disasters',
        type: 'circle',
        source: 'src-disasters',
        paint: { 'circle-radius': 9, 'circle-color': '#e11d48', 'circle-stroke-width': 2, 'circle-stroke-color': '#ffe4e6' },
      });
    }

    upsertGeoJson('src-aurora', state.activeRadars.includes('aurora') && state.auroraGeoJson ? state.auroraGeoJson : emptyFc());
    if (!map.getLayer('lyr-aurora')) {
      map.addLayer({
        id: 'lyr-aurora',
        type: 'heatmap',
        source: 'src-aurora',
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['coalesce', ['get', 'probability'], 10], 10, 0.2, 100, 1],
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.3,
            'rgba(34,197,94,0.45)',
            0.7,
            'rgba(52,211,153,0.75)',
            1,
            'rgba(192,132,252,0.9)',
          ],
          'heatmap-radius': 28,
        },
      });
    }

    // OpenAerialMap UAV footprints
    const oamFc =
      state.activeRadars.includes('drones') && state.dronesList.length
        ? {
            type: 'FeatureCollection',
            features: state.dronesList
              .filter((d) => d.geometry)
              .map((d) => ({
                type: 'Feature',
                geometry: d.geometry,
                properties: { title: d.title },
              })),
          }
        : emptyFc();
    upsertGeoJson('src-drones-fp', oamFc);
    if (!map.getLayer('lyr-drones-fp')) {
      map.addLayer({
        id: 'lyr-drones-fp',
        type: 'line',
        source: 'src-drones-fp',
        paint: { 'line-color': '#06b6d4', 'line-width': 2 },
      });
    }
  };

  // Initialize MapLibre Instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    loadedBasemapRef.current = project.basemap;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(project.basemap),
      center: project.center,
      zoom: project.zoom,
      pitch: project.pitch,
      bearing: project.bearing,
      maxZoom: 21,
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
    });

    mapRef.current = map;
    masterMapsRuntime.getMap = () => mapRef.current;

    masterMapsRuntime.capturePngDataUrl = () => {
      if (!mapRef.current) return null;
      try {
        return mapRef.current.getCanvas().toDataURL('image/png');
      } catch {
        return null;
      }
    };

    masterMapsRuntime.startFlyoverVideo = async () => {
      const m = mapRef.current;
      if (!m) return null;
      const canvas = m.getCanvas() as any;
      if (!canvas?.captureStream) return null;

      setIsRecordingFlyover(true);
      const stream = canvas.captureStream(30);
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const st = useMasterMapsStore.getState();
      const routePts = st.activeRoute?.coordinates || [];

      recorder.start();
      const totalSteps = 18;
      for (let i = 0; i <= totalSteps; i++) {
        const t = i / totalSteps;
        if (routePts.length >= 2) {
          const idx = Math.min(routePts.length - 1, Math.floor(t * (routePts.length - 1)));
          m.easeTo({ center: routePts[idx], zoom: 13.8, pitch: 62, bearing: (t * 120) % 360, duration: 240 });
        } else {
          m.easeTo({ bearing: (m.getBearing() + 20) % 360, pitch: 62, duration: 240 });
        }
        await new Promise((r) => setTimeout(r, 250));
      }

      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
        recorder.stop();
      });
      setIsRecordingFlyover(false);
      return blob;
    };

    map.on('style.load', () => {
      styleLoadedRef.current = true;
      syncAllSourcesAndLayers(map);
    });

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      setCursorCoords({ lat: Number(e.lngLat.lat.toFixed(5)), lng: Number(e.lngLat.lng.toFixed(5)) });
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      updateViewportState([c.lng, c.lat], map.getZoom(), map.getPitch(), map.getBearing());
      if (waybackMapRef.current) {
        waybackMapRef.current.jumpTo({ center: c, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
      }
    });

    map.on('contextmenu', (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      setCtxMenu({ x: e.point.x, y: e.point.y, lat: e.lngLat.lat, lng: e.lngLat.lng });
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      setCtxMenu(null);
      const { lng, lat } = e.lngLat;
      const s = useMasterMapsStore.getState();

      // Check streetview dot click first
      if (s.activeRadars.includes('streetview') && map.getLayer('lyr-streetview')) {
        const hits = map.queryRenderedFeatures(e.point, { layers: ['lyr-streetview'] });
        if (hits.length > 0) {
          const hitId = hits[0].properties?.id;
          const found = s.streetPhotos.find((p) => p.id === hitId);
          if (found) {
            setActiveStreetPhoto(found);
            return;
          }
        }
      }

      if (s.toolMode === 'add-pin') {
        addPin(lat, lng, `Pin ${s.project.pins.length + 1}`, `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        setToolMode('browse');
        toast.success('Dropped custom pin');
        return;
      }

      if (s.toolMode === 'measure-distance' || s.toolMode === 'survey-area') {
        pushTempVertex([lng, lat]);
        return;
      }

      if (s.toolMode === 'route') {
        addWaypoint({ name: `Stop ${s.project.waypoints.length + 1} (${lat.toFixed(3)},${lng.toFixed(3)})`, lat, lng });
        return;
      }

      if (s.toolMode === 'line-of-sight') {
        if (!s.losStart) {
          useMasterMapsStore.setState({ losStart: [lng, lat] });
          toast.info('Origin tower set — click target coordinate on map');
        } else {
          computeLosBetween(s.losStart, [lng, lat]);
          setToolMode('browse');
        }
        return;
      }

      if (s.toolMode === 'drop-alert') {
        addCommunityAlert('hazard', lat, lng, 'User-reported road hazard');
        setToolMode('browse');
        return;
      }

      if (s.toolMode === 'isochrone') {
        computeSingleIsochrone(lat, lng, [10, 20, 30]);
        setToolMode('browse');
        return;
      }

      inspectCoordinates(lat, lng);
    });

    return () => {
      masterMapsRuntime.getMap = () => null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch basemap dynamically cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || loadedBasemapRef.current === project.basemap) return;
    loadedBasemapRef.current = project.basemap;
    styleLoadedRef.current = false;
    map.setStyle(buildMapStyle(project.basemap));
  }, [project.basemap]);

  // Execute FlyTo camera commands
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraCommand) return;
    map.flyTo({
      center: cameraCommand.center,
      zoom: cameraCommand.zoom ?? map.getZoom(),
      pitch: cameraCommand.pitch ?? map.getPitch(),
      bearing: cameraCommand.bearing ?? map.getBearing(),
      duration: 1300,
    });
  }, [cameraCommand]);

  // Sync dynamic sources & layers on state updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    syncAllSourcesAndLayers(map);
  }, [
    project.cameraMode,
    project.pins,
    project.polygons,
    project.waypoints,
    project.alerts,
    terrainExaggeration,
    activeRoute,
    tempVertices,
    nearbyResults,
    corridorPois,
    selectedSpot,
    activeRadars,
    rainFrameIdx,
    rainFrames,
    flights,
    satellitesLive,
    quakesGeoJson,
    firesGeoJson,
    disastersGeoJson,
    auroraGeoJson,
    cablesData,
    dronesList,
    customDroneOverlay,
    streetPhotos,
    demOverlay,
    viewshedGeoJson,
    isochroneGeoJson,
    meetInMiddleResult,
    exifPhotoPins,
    bulkPoints,
    bulkDisplayMode,
    losStart,
    losEnd,
    navSimActive,
    navSimProgress,
  ]);

  // Animated Rain & Live Satellite ticker intervals
  useEffect(() => {
    if (!rainPlaying || !activeRadars.includes('rain')) return;
    const t = window.setInterval(() => stepRainFrame(), 700);
    return () => window.clearInterval(t);
  }, [rainPlaying, activeRadars, stepRainFrame]);

  useEffect(() => {
    if (!activeRadars.includes('satellites')) return;
    const t = window.setInterval(() => tickOrbitalSatellites(), 2000);
    return () => window.clearInterval(t);
  }, [activeRadars, tickOrbitalSatellites]);

  // Navigation Route Playback Simulator + Voice Guidance
  useEffect(() => {
    if (!navSimActive || !activeRoute?.coordinates?.length) {
      if (navTimerRef.current) window.clearInterval(navTimerRef.current);
      return;
    }
    let lastSpokenIdx = -1;
    navTimerRef.current = window.setInterval(() => {
      const curr = useMasterMapsStore.getState().navSimProgress;
      const next = curr + 0.015;
      if (next >= 1) {
        setNavSimProgress(1);
        setNavSimActive(false);
        speakGeoPrompt('You have arrived at your destination.', voiceMuted);
        return;
      }
      setNavSimProgress(next);
      const mList = activeRoute.maneuvers || [];
      if (mList.length > 0) {
        const mIdx = Math.min(mList.length - 1, Math.floor(next * mList.length));
        if (mIdx !== lastSpokenIdx) {
          lastSpokenIdx = mIdx;
          speakGeoPrompt(mList[mIdx].verbalInstruction, voiceMuted);
        }
      }
      const ptIdx = Math.min(activeRoute.coordinates.length - 1, Math.floor(next * (activeRoute.coordinates.length - 1)));
      mapRef.current?.easeTo({ center: activeRoute.coordinates[ptIdx], duration: 150 });
    }, 180);
    return () => {
      if (navTimerRef.current) window.clearInterval(navTimerRef.current);
    };
  }, [navSimActive, activeRoute, voiceMuted]);

  // Wind Particle Streamlines Overlay (Windy-style HTML5 Canvas)
  useEffect(() => {
    const canvas = windCanvasRef.current;
    const map = mapRef.current;
    if (!canvas || !map || !activeRadars.includes('wind') || windPoints.length === 0) return;

    let animId = 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      if (!containerRef.current) return;
      canvas.width = containerRef.current.clientWidth;
      canvas.height = containerRef.current.clientHeight;
    };
    resize();

    const avgDirDeg = windPoints.reduce((acc, p) => acc + p.direction, 0) / windPoints.length;
    const avgSpd = windPoints.reduce((acc, p) => acc + p.speed, 0) / windPoints.length;
    const rad = (((avgDirDeg + 180) % 360) * Math.PI) / 180;
    const vx = Math.sin(rad) * Math.max(0.8, avgSpd * 0.14);
    const vy = -Math.cos(rad) * Math.max(0.8, avgSpd * 0.14);

    const particles = Array.from({ length: 160 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      life: Math.random() * 70,
    }));

    const frame = () => {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.08)';
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.6;

      for (const p of particles) {
        const nx = p.x + vx;
        const ny = p.y + vy;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        p.x = nx;
        p.y = ny;
        p.life--;
        if (p.life <= 0 || p.x < 0 || p.x > canvas.width || p.y < 0 || p.y > canvas.height) {
          p.x = Math.random() * canvas.width;
          p.y = Math.random() * canvas.height;
          p.life = 40 + Math.random() * 50;
        }
      }
      animId = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(animId);
  }, [activeRadars, windPoints]);

  // Dual Map Sync for Esri Wayback 2014–2026 Historical Split Curtain
  useEffect(() => {
    if (!timeMachineOpen || !waybackContainerRef.current || waybackReleases.length === 0) {
      if (waybackMapRef.current) {
        waybackMapRef.current.remove();
        waybackMapRef.current = null;
      }
      return;
    }

    const rel = waybackReleases[waybackLeftIdx] || waybackReleases[0];
    const m = mapRef.current;
    const wbStyle: any = {
      version: 8,
      sources: {
        'wayback-sat': {
          type: 'raster',
          tiles: [rel.tileUrl],
          tileSize: 256,
          maxzoom: 19,
        },
      },
      layers: [{ id: 'wb-layer', type: 'raster', source: 'wayback-sat' }],
    };

    if (!waybackMapRef.current) {
      const wb = new maplibregl.Map({
        container: waybackContainerRef.current,
        style: wbStyle,
        center: m?.getCenter() || project.center,
        zoom: m?.getZoom() || project.zoom,
        pitch: m?.getPitch() || 0,
        bearing: m?.getBearing() || 0,
        interactive: false,
      });
      waybackMapRef.current = wb;
    } else {
      waybackMapRef.current.setStyle(wbStyle);
    }
  }, [timeMachineOpen, waybackReleases, waybackLeftIdx]);

  // Drag & Drop .mmap / .csv / .geojson / Photos directly onto map
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    if (!files.length) return;

    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      await addExifPhotos(imageFiles);
    }

    for (const f of files) {
      const ext = f.name.split('.').pop()?.toLowerCase();
      if (ext === 'mmap') {
        const parsed = parseMmapProjectJson(await f.text());
        if (parsed) {
          loadMmapProject(parsed);
          toast.success(`Loaded "${parsed.title}"`);
        }
      } else if (ext === 'csv') {
        const pts = parseBulkGeoCsv(await f.text());
        if (pts.length) {
          setBulkDataset(pts, 'heatmap');
          flyTo([pts[0].lng, pts[0].lat], 11);
          toast.success(`Plotted ${pts.length} CSV rows as Heatmap`);
        }
      } else if (ext === 'geojson' || ext === 'json') {
        try {
          const fc = JSON.parse(await f.text());
          const pts: any[] = [];
          (fc.features || []).forEach((feat: any, i: number) => {
            if (feat.geometry?.type === 'Point') {
              pts.push({
                id: `gj-${i}`,
                label: feat.properties?.name || `Feature ${i + 1}`,
                lat: feat.geometry.coordinates[1],
                lng: feat.geometry.coordinates[0],
                value: 10,
              });
            }
          });
          if (pts.length) {
            setBulkDataset(pts, 'clusters');
            flyTo([pts[0].lng, pts[0].lat], 12);
            toast.success(`Imported ${pts.length} GeoJSON points`);
          }
        } catch {}
      }
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation unavailable on this device');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, speed } = pos.coords;
        if (typeof speed === 'number' && !Number.isNaN(speed)) {
          setLiveGpsSpeedKmh(Math.round(speed * 3.6));
        }
        flyTo([longitude, latitude], 16.5, 55);
        inspectCoordinates(latitude, longitude, 'My Live Location');
      },
      () => toast.error('Location permission denied'),
      { enableHighAccuracy: true }
    );
  };

  const selectedWayback = waybackReleases[waybackLeftIdx];

  return (
    <div
      className="relative flex-1 w-full h-full overflow-hidden bg-slate-950 select-none"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Primary MapLibre WebGL Stage */}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full"
        style={houseSharpenEnabled ? { filter: 'contrast(1.18) saturate(1.12) brightness(1.03)' } : undefined}
      />

      {/* Wind Streamline Overlay */}
      {activeRadars.includes('wind') && (
        <canvas ref={windCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-10" />
      )}

      {/* Historical Satellite Split-Curtain Overlay (Left = Historical Wayback, Right = Live) */}
      {timeMachineOpen && (
        <>
          <div
            ref={waybackContainerRef}
            className="absolute inset-0 pointer-events-none z-10"
            style={{ clipPath: `inset(0 ${100 - waybackSplitPct}% 0 0)` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)] z-20 cursor-ew-resize"
            style={{ left: `${waybackSplitPct}%` }}
            onMouseDown={(e) => {
              const parent = e.currentTarget.parentElement;
              if (!parent) return;
              const onMove = (ev: MouseEvent) => {
                const rect = parent.getBoundingClientRect();
                setWaybackSplitPct(((ev.clientX - rect.left) / rect.width) * 100);
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
          >
            <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg font-bold text-xs">
              ⇄
            </div>
          </div>

          {/* Wayback Date Scrubber Pill */}
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-950/90 border border-amber-500/40 backdrop-blur-md text-xs text-slate-100 shadow-2xl">
            <span className="font-bold text-amber-300 whitespace-nowrap">🕰️ {selectedWayback?.date || 'Historical'}</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, waybackReleases.length - 1)}
              value={waybackLeftIdx}
              onChange={(e) => setWaybackLeftIdx(Number(e.target.value))}
              className="w-44 accent-amber-400"
            />
            <span className="text-[11px] text-slate-400 whitespace-nowrap">vs Live Now ({waybackReleases.length} dates)</span>
          </div>
        </>
      )}

      {/* Open Street View Split Photo Card */}
      {activeStreetPhoto && (
        <div className="absolute bottom-14 right-14 z-30 w-80 sm:w-96 rounded-2xl bg-slate-950/95 border border-slate-700/80 shadow-2xl overflow-hidden backdrop-blur-md">
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 text-xs">
            <div className="flex items-center gap-1.5 text-cyan-300 font-semibold">
              <Camera className="h-3.5 w-3.5" />
              <span>Panoramax Street View ({Math.round(activeStreetPhoto.heading)}°)</span>
            </div>
            <button onClick={() => setActiveStreetPhoto(null)} className="text-slate-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="relative aspect-video bg-black">
            <img
              src={activeStreetPhoto.sdUrl || activeStreetPhoto.thumbUrl}
              alt="Street imagery"
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-2 right-2 flex gap-1">
              <button
                onClick={() => {
                  const idx = streetPhotos.findIndex((p) => p.id === activeStreetPhoto.id);
                  const next = streetPhotos[(idx - 1 + streetPhotos.length) % streetPhotos.length];
                  if (next) setActiveStreetPhoto(next);
                }}
                className="p-1.5 rounded-lg bg-slate-950/80 text-white hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => {
                  const idx = streetPhotos.findIndex((p) => p.id === activeStreetPhoto.id);
                  const next = streetPhotos[(idx + 1) % streetPhotos.length];
                  if (next) setActiveStreetPhoto(next);
                }}
                className="p-1.5 rounded-lg bg-slate-950/80 text-white hover:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="px-3 py-1.5 text-[10px] text-slate-400 flex justify-between">
            <span>{activeStreetPhoto.capturedAt ? new Date(activeStreetPhoto.capturedAt).toLocaleDateString() : 'Open STAC'}</span>
            <span>{activeStreetPhoto.is360 ? '360° Panorama' : 'Street Frame'}</span>
          </div>
        </div>
      )}

      {/* Active Navigation Co-Pilot Cockpit Banner */}
      {navSimActive && activeRoute && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-950/92 border border-cyan-500/50 shadow-2xl backdrop-blur-md text-slate-100">
          <Navigation className="h-5 w-5 text-cyan-400 animate-pulse" />
          <div>
            <div className="text-xs font-bold text-white">
              {activeRoute.maneuvers[
                Math.min(activeRoute.maneuvers.length - 1, Math.floor(navSimProgress * activeRoute.maneuvers.length))
              ]?.instruction || 'Follow route'}
            </div>
            <div className="text-[10px] text-cyan-300">
              {Math.round((1 - navSimProgress) * activeRoute.distanceKm)} km left ·{' '}
              {Math.round(((1 - navSimProgress) * activeRoute.durationSec) / 60)} min ETA
            </div>
          </div>
          <button
            onClick={() => setNavSimActive(false)}
            className="ml-2 px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold"
          >
            Stop
          </button>
        </div>
      )}

      {/* Active Tool Interactive Wizard Banner (Survey / Measure / Route Pick / LOS) */}
      {toolMode !== 'browse' && (
        <div
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-4 py-2 rounded-2xl border shadow-2xl backdrop-blur-xl text-xs ${
            uiTheme === 'glass-light'
              ? 'bg-white/95 border-emerald-300 text-slate-800'
              : 'bg-slate-950/95 border-emerald-500/50 text-slate-100'
          }`}
        >
          <Ruler className="h-4 w-4 text-emerald-500 shrink-0" />
          <div className="font-medium">
            {toolMode === 'survey-area' ? (
              <span>
                Click corners on the map ({tempVertices.length} pts
                {tempVertices.length >= 3
                  ? ` · ${computeSurveyMetrics(tempVertices).perches} Perches (${computeSurveyMetrics(tempVertices).arpFormatted})`
                  : ''}
                )
              </span>
            ) : toolMode === 'measure-distance' ? (
              <span>Click points to measure distance ({tempDistanceStats.totalM} m · {tempDistanceStats.totalKm} km)</span>
            ) : toolMode === 'route' ? (
              <span>Click spots on map to add route stops ({project.waypoints.length} stops)</span>
            ) : toolMode === 'add-pin' ? (
              <span>Click anywhere on map to drop a Saved Pin</span>
            ) : toolMode === 'drop-alert' ? (
              <span>Click road spot to report a Live Hazard / Traffic alert</span>
            ) : toolMode === 'line-of-sight' ? (
              <span>{losStart ? 'Click target spot to verify terrain sightline' : 'Click Origin Tower / Roof first'}</span>
            ) : (
              <span>Click spot on map</span>
            )}
          </div>
          {(toolMode === 'survey-area' || toolMode === 'measure-distance') && tempVertices.length > 0 && (
            <>
              <button
                onClick={popTempVertex}
                className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25 font-semibold flex items-center gap-1"
              >
                <Undo2 className="h-3 w-3" /> Undo
              </button>
              {toolMode === 'survey-area' && tempVertices.length >= 3 && (
                <button
                  onClick={() => {
                    commitSurveyPolygon();
                    setToolMode('browse');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
                >
                  <Check className="h-3 w-3" /> Save Lot
                </button>
              )}
            </>
          )}
          <button
            onClick={() => {
              if (toolMode === 'measure-distance') clearTempVertices();
              setToolMode('browse');
            }}
            className="px-2 py-1 rounded-lg bg-slate-500/15 hover:bg-rose-500/20 text-rose-500 font-semibold"
          >
            Done
          </button>
        </div>
      )}

      {/* Right-Click Google-Maps Context Menu */}
      {ctxMenu && (
        <div
          className={`absolute z-40 w-56 rounded-2xl border shadow-2xl backdrop-blur-xl py-1.5 text-xs overflow-hidden ${
            uiTheme === 'glass-light'
              ? 'bg-white/98 border-slate-200 text-slate-800'
              : 'bg-slate-950/98 border-slate-700 text-slate-100'
          }`}
          style={{
            left: Math.min(ctxMenu.x, (containerRef.current?.clientWidth || 600) - 240),
            top: Math.min(ctxMenu.y, (containerRef.current?.clientHeight || 500) - 260),
          }}
        >
          <div className="px-3 py-1 text-[10px] font-mono opacity-60 border-b border-slate-500/20">
            {ctxMenu.lat.toFixed(5)}, {ctxMenu.lng.toFixed(5)}
          </div>
          <button
            onClick={() => {
              inspectCoordinates(ctxMenu.lat, ctxMenu.lng);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-blue-500/10 flex items-center gap-2 font-medium"
          >
            <MapPin className="h-3.5 w-3.5 text-blue-500" /> What's here? (Place Intel)
          </button>
          <button
            onClick={() => {
              zoomMaxHouseView(ctxMenu.lat, ctxMenu.lng);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-blue-500/10 flex items-center gap-2 font-medium"
          >
            <Home className="h-3.5 w-3.5 text-emerald-500" /> Zoom HD to House / Roof
          </button>
          <button
            onClick={() => {
              setWaypointAt(0, { name: `Start (${ctxMenu.lat.toFixed(3)},${ctxMenu.lng.toFixed(3)})`, lat: ctxMenu.lat, lng: ctxMenu.lng });
              setLeftTab('route');
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-blue-500/10 flex items-center gap-2 font-medium"
          >
            <Navigation className="h-3.5 w-3.5 text-emerald-500" /> Directions from here
          </button>
          <button
            onClick={() => {
              setWaypointAt(Math.max(1, project.waypoints.length - 1), {
                name: `Dest (${ctxMenu.lat.toFixed(3)},${ctxMenu.lng.toFixed(3)})`,
                lat: ctxMenu.lat,
                lng: ctxMenu.lng,
              });
              setLeftTab('route');
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-blue-500/10 flex items-center gap-2 font-medium"
          >
            <Navigation className="h-3.5 w-3.5 text-rose-500" /> Directions to here
          </button>
          <button
            onClick={() => {
              clearTempVertices();
              pushTempVertex([ctxMenu.lng, ctxMenu.lat]);
              setToolMode('survey-area');
              setLeftTab('survey');
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-blue-500/10 flex items-center gap-2 font-medium"
          >
            <Ruler className="h-3.5 w-3.5 text-amber-500" /> Measure Land (Perches)
          </button>
          <button
            onClick={() => {
              addPin(ctxMenu.lat, ctxMenu.lng, `Pinned ${ctxMenu.lat.toFixed(4)}, ${ctxMenu.lng.toFixed(4)}`);
              toast.success('Dropped Pin');
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-blue-500/10 flex items-center gap-2 font-medium"
          >
            <Plus className="h-3.5 w-3.5 text-indigo-500" /> Save Pin Here
          </button>
          <button
            onClick={() => {
              addCommunityAlert('hazard', ctxMenu.lat, ctxMenu.lng, 'User-reported road alert');
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-rose-500/10 text-rose-500 flex items-center gap-2 font-medium"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Report Traffic / Hazard
          </button>
        </div>
      )}

      {/* Bottom-Right Map Precision Controls */}
      <div className="absolute bottom-10 right-3 z-20 flex flex-col gap-1.5">
        <button
          onClick={() => setCameraMode(project.cameraMode === 'globe' ? '3d-terrain' : project.cameraMode === '3d-terrain' ? 'flat' : 'globe')}
          className={`h-9 w-9 rounded-xl border flex items-center justify-center shadow-lg transition ${
            uiTheme === 'glass-light'
              ? 'bg-white/95 hover:bg-white border-slate-200 text-blue-600'
              : 'bg-slate-950/90 hover:bg-slate-900 border-slate-700/80 text-cyan-300'
          }`}
          title={`Camera: ${project.cameraMode} (Click to switch 2D / 3D / Globe)`}
        >
          {project.cameraMode === 'globe' ? <Globe2 className="h-4 w-4" /> : <Box className="h-4 w-4" />}
        </button>

        <button
          onClick={() => mapRef.current?.easeTo({ bearing: 0, pitch: project.cameraMode === 'flat' ? 0 : 55 })}
          className={`h-9 w-9 rounded-xl border flex items-center justify-center shadow-lg transition ${
            uiTheme === 'glass-light'
              ? 'bg-white/95 hover:bg-white border-slate-200 text-slate-700'
              : 'bg-slate-950/90 hover:bg-slate-900 border-slate-700/80 text-slate-200'
          }`}
          title="Reset North"
        >
          <Compass className="h-4 w-4" />
        </button>

        <button
          onClick={handleLocateMe}
          className={`h-9 w-9 rounded-xl border flex items-center justify-center shadow-lg transition ${
            uiTheme === 'glass-light'
              ? 'bg-white/95 hover:bg-white border-slate-200 text-emerald-600'
              : 'bg-slate-950/90 hover:bg-slate-900 border-slate-700/80 text-emerald-400'
          }`}
          title="Find My GPS Location"
        >
          <LocateFixed className="h-4 w-4" />
        </button>

        <div
          className={`flex flex-col rounded-xl border overflow-hidden shadow-lg ${
            uiTheme === 'glass-light' ? 'bg-white/95 border-slate-200' : 'bg-slate-950/90 border-slate-700/80'
          }`}
        >
          <button
            onClick={() => mapRef.current?.zoomIn()}
            className={`h-8 w-9 flex items-center justify-center border-b ${
              uiTheme === 'glass-light' ? 'hover:bg-slate-100 text-slate-700 border-slate-200' : 'hover:bg-slate-900 text-slate-200 border-slate-800'
            }`}
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            onClick={() => mapRef.current?.zoomOut()}
            className={`h-8 w-9 flex items-center justify-center ${
              uiTheme === 'glass-light' ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-slate-900 text-slate-200'
            }`}
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Compact Coordinates & Zoom Pill */}
      <div
        className={`hidden sm:flex absolute bottom-2 left-1/2 -translate-x-1/2 z-20 items-center gap-2.5 px-3 py-1 rounded-full border backdrop-blur-md text-[11px] shadow-md ${
          uiTheme === 'glass-light'
            ? 'bg-white/90 border-slate-200 text-slate-700'
            : 'bg-slate-950/85 border-slate-800 text-slate-300'
        }`}
      >
        <span className="font-mono font-medium">
          {cursorCoords.lat.toFixed(5)}, {cursorCoords.lng.toFixed(5)}
        </span>
        <span className="opacity-30">|</span>
        <span>Zoom {project.zoom.toFixed(1)}x</span>
        {houseSharpenEnabled && (
          <span className="flex items-center gap-1 text-amber-500 font-semibold">
            <Sparkles className="h-3 w-3" /> HD Sharpen
          </span>
        )}
        {liveGpsSpeedKmh !== null && (
          <span className="text-blue-500 font-bold">{liveGpsSpeedKmh} km/h</span>
        )}
        <span className="opacity-50 hidden md:inline">· Right-click anywhere for quick actions</span>
      </div>
    </div>
  );
};
