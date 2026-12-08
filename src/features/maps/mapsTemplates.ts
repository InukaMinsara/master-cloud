import { MapsBasemapId, MapsRadarKey, MapsRouteProfile } from './types';

export interface MapsBasemapMeta {
  id: MapsBasemapId;
  name: string;
  shortName: string;
  desc: string;
  kind: 'vector' | 'raster';
  styleUrl?: string;
  rasterTiles?: string[];
  attribution: string;
  maxZoom: number;
  previewGradient: string;
}

export const MAPS_BASEMAPS: MapsBasemapMeta[] = [
  {
    id: 'liberty',
    name: 'Liberty 3D Vector',
    shortName: '3D Street',
    desc: 'Crisp OpenFreeMap vector roads + 3D extruded city buildings',
    kind: 'vector',
    styleUrl: 'https://tiles.openfreemap.org/styles/liberty',
    attribution: 'OpenFreeMap · OpenStreetMap',
    maxZoom: 19,
    previewGradient: 'from-sky-100 via-emerald-100 to-amber-100',
  },
  {
    id: 'dark',
    name: 'Cockpit Dark',
    shortName: 'Night HUD',
    desc: 'Ultra-dark OLED navigation & telemetry contrast mode',
    kind: 'vector',
    styleUrl: 'https://tiles.openfreemap.org/styles/dark',
    attribution: 'OpenFreeMap · OpenStreetMap',
    maxZoom: 19,
    previewGradient: 'from-slate-900 via-indigo-950 to-slate-800',
  },
  {
    id: 'bright',
    name: 'Bright Day',
    shortName: 'Daylight',
    desc: 'High-clarity daytime road network for fast driving readability',
    kind: 'vector',
    styleUrl: 'https://tiles.openfreemap.org/styles/bright',
    attribution: 'OpenFreeMap · OpenStreetMap',
    maxZoom: 19,
    previewGradient: 'from-blue-50 via-teal-50 to-amber-50',
  },
  {
    id: 'positron',
    name: 'Minimal Grey',
    shortName: 'Data Minimal',
    desc: 'Clean muted basemap built for heatmaps, cables & GIS layers',
    kind: 'vector',
    styleUrl: 'https://tiles.openfreemap.org/styles/positron',
    attribution: 'OpenFreeMap · OpenStreetMap',
    maxZoom: 19,
    previewGradient: 'from-zinc-200 via-slate-200 to-stone-300',
  },
  {
    id: 'esri-sat',
    name: 'HD Aerial / Satellite (30cm)',
    shortName: 'HD Sat',
    desc: 'Sub-meter house/roof aerial imagery up to Zoom 19',
    kind: 'raster',
    rasterTiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    attribution: 'Esri World Imagery · Maxar',
    maxZoom: 19,
    previewGradient: 'from-emerald-900 via-teal-800 to-cyan-950',
  },
  {
    id: 'esri-clarity',
    name: 'Esri Clarity Cloudless',
    shortName: 'Clarity',
    desc: 'Sharpest low-cloud aerial imagery archive for inspecting structures',
    kind: 'raster',
    rasterTiles: ['https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    attribution: 'Esri World Imagery (Clarity)',
    maxZoom: 19,
    previewGradient: 'from-lime-900 via-emerald-950 to-sky-900',
  },
  {
    id: 'eox-sentinel',
    name: 'Sentinel-2 Cloudless 2025',
    shortName: 'Space 2025',
    desc: 'Global 2025 cloudless Earth observation satellite mosaic',
    kind: 'raster',
    rasterTiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'],
    attribution: 'EOX IT Services · Copernicus Sentinel-2',
    maxZoom: 14,
    previewGradient: 'from-blue-950 via-cyan-900 to-emerald-800',
  },
  {
    id: 'topo',
    name: 'Topographic Relief',
    shortName: 'Topo & Peaks',
    desc: 'Contour elevation lines, hiking trails & mountain passes',
    kind: 'raster',
    rasterTiles: ['https://a.tile.opentopomap.org/{z}/{x}/{y}.png'],
    attribution: 'OpenTopoMap · SRTM',
    maxZoom: 17,
    previewGradient: 'from-amber-200 via-lime-200 to-stone-300',
  },
];

export const MAPS_NEARBY_CATEGORIES = [
  { id: 'hospital', label: 'Hospitals', query: 'hospital' },
  { id: 'fuel', label: 'Fuel / Petrol', query: 'fuel' },
  { id: 'restaurant', label: 'Dining', query: 'restaurant' },
  { id: 'cafe', label: 'Cafes', query: 'cafe' },
  { id: 'atm', label: 'Banks & ATM', query: 'bank atm' },
  { id: 'hotel', label: 'Hotels', query: 'hotel' },
  { id: 'train', label: 'Train Stations', query: 'railway station' },
  { id: 'supermarket', label: 'Supermarkets', query: 'supermarket' },
  { id: 'waterfall', label: 'Waterfalls', query: 'waterfall' },
  { id: 'temple', label: 'Temples', query: 'temple' },
];

export const MAPS_RADAR_CATALOG: { key: MapsRadarKey; label: string; badge: string; desc: string }[] = [
  { key: 'streetview', label: 'Panoramax Street View', badge: 'OPEN', desc: 'Ground street-level photos & 360 coverage' },
  { key: 'drones', label: 'OpenAerialMap Drones', badge: '4cm', desc: 'Ultra-sharp UAV drone orthophotos' },
  { key: 'rain', label: 'RainViewer Storm Radar', badge: 'LIVE', desc: 'Animated real-time precipitation sweeps' },
  { key: 'wind', label: 'Wind Particles (Windy)', badge: 'FLOW', desc: 'GPU particle streamlines from Open-Meteo' },
  { key: 'flights', label: 'ADS-B Live Flights', badge: 'AIR', desc: 'Real aircraft callsigns, types & altitude' },
  { key: 'satellites', label: 'ISS & Orbital Satellites', badge: 'SPACE', desc: 'Live NORAD CelesTrak SGP4 orbital pass' },
  { key: 'quakes', label: 'USGS Earthquakes', badge: '24H', desc: 'Live global M2.5+ seismic activity' },
  { key: 'fires', label: 'NASA FIRMS Fires', badge: 'VIIRS', desc: 'Satellite active thermal fire hotspots' },
  { key: 'disasters', label: 'GDACS Disaster Alerts', badge: 'UN', desc: 'Cyclones, floods, volcanoes & storms' },
  { key: 'aurora', label: 'NOAA Space Weather', badge: 'OVAL', desc: 'Live planetary geomagnetic aurora grid' },
  { key: 'cables', label: 'Subsea Fiber Cables', badge: 'NET', desc: 'Undersea internet cables & landing hubs' },
  { key: 'railways', label: 'OpenRailway Tracks', badge: 'RAIL', desc: 'Railway lines, speeds & signals' },
  { key: 'seamarks', label: 'OpenSeaMap Marine', badge: 'SEA', desc: 'Nautical buoys, ports & lights' },
  { key: 'alerts', label: 'Waze Community Alerts', badge: 'USER', desc: 'Speed traps, traffic, flood & hazards' },
];

export const MAPS_ROUTE_PROFILES: { id: MapsRouteProfile; label: string }[] = [
  { id: 'auto', label: 'Car' },
  { id: 'motor_scooter', label: 'Scooter / Bike' },
  { id: 'bicycle', label: 'Cycling' },
  { id: 'pedestrian', label: 'Walking' },
  { id: 'truck', label: 'Truck' },
];

export interface MapsQuickPreset {
  id: string;
  title: string;
  subtitle: string;
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  basemap: MapsBasemapId;
  waypoints?: { name: string; lat: number; lng: number }[];
}

export const MAPS_QUICK_PRESETS: MapsQuickPreset[] = [
  {
    id: 'colombo-3d',
    title: 'Colombo Port City 3D',
    subtitle: 'Lotus Tower · Coastal Skyscrapers · Panoramax Street View',
    center: [79.848, 6.928],
    zoom: 15.2,
    pitch: 62,
    bearing: -25,
    basemap: 'liberty',
  },
  {
    id: 'ella-highlands',
    title: 'Ella & Nine Arches 3D',
    subtitle: 'AWS 3D Mountain Terrain · Viewshed & Skyline PeakFinder',
    center: [81.057, 6.8768],
    zoom: 14.5,
    pitch: 65,
    bearing: 35,
    basemap: 'esri-sat',
  },
  {
    id: 'colombo-ella-trip',
    title: 'Colombo → Kandy → Ella Scenic',
    subtitle: 'Cross-island highway, hill climb elevation & EV/Fuel estimator',
    center: [80.4, 7.05],
    zoom: 9.2,
    pitch: 35,
    bearing: 0,
    basemap: 'liberty',
    waypoints: [
      { name: 'Colombo Fort', lat: 6.9344, lng: 79.8428 },
      { name: 'Kandy City', lat: 7.2906, lng: 80.6337 },
      { name: 'Ella Town', lat: 6.8667, lng: 81.0466 },
    ],
  },
  {
    id: 'sigiriya-fortress',
    title: 'Sigiriya Lion Rock',
    subtitle: 'Satellite Time Machine · 360° Horizon & Solar Shadow Check',
    center: [80.7603, 7.957],
    zoom: 16.5,
    pitch: 58,
    bearing: 15,
    basemap: 'esri-sat',
  },
  {
    id: 'global-command',
    title: 'Planet Earth 3D Globe',
    subtitle: 'Space View · Live ISS Orbit · Subsea Fiber · Global Telemetry',
    center: [80.0, 7.5],
    zoom: 2.3,
    pitch: 15,
    bearing: 0,
    basemap: 'dark',
  },
];
