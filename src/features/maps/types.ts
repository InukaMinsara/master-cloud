export type MapsBasemapId =
  | 'liberty'
  | 'bright'
  | 'dark'
  | 'positron'
  | 'esri-sat'
  | 'esri-clarity'
  | 'eox-sentinel'
  | 'topo';

export type MapsCameraMode = 'flat' | '3d-terrain' | 'globe';

export type MapsRouteProfile = 'auto' | 'motor_scooter' | 'bicycle' | 'pedestrian' | 'truck';

export type MapsRadarKey =
  | 'rain'
  | 'wind'
  | 'flights'
  | 'satellites'
  | 'quakes'
  | 'fires'
  | 'disasters'
  | 'aurora'
  | 'cables'
  | 'railways'
  | 'seamarks'
  | 'drones'
  | 'streetview'
  | 'alerts';

export type MapsPhysicsMode =
  | 'none'
  | 'viewshed'
  | 'slope'
  | 'flood-surge'
  | 'solar-shadow'
  | 'skyline'
  | 'home-twin';

export type MapsToolMode =
  | 'browse'
  | 'add-pin'
  | 'measure-distance'
  | 'survey-area'
  | 'route'
  | 'line-of-sight'
  | 'drop-alert'
  | 'isochrone';

export interface MapsSearchResult {
  id: string;
  name: string;
  displayName: string;
  category: string;
  lat: number;
  lng: number;
  country?: string;
  city?: string;
  source?: string;
  distanceKm?: number;
}

export interface MapsWaypoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  note?: string;
  category?: string;
}

export interface MapsRouteManeuver {
  instruction: string;
  verbalInstruction: string;
  lengthKm: number;
  timeSec: number;
  streetNames: string[];
  coord: [number, number];
}

export interface MapsElevationPoint {
  distanceKm: number;
  elevationM: number;
  lng: number;
  lat: number;
}

export interface MapsEnergyEstimate {
  fuelLiters: number;
  fuelCostUsd: number;
  evKwh: number;
  evCostUsd: number;
  climbPenaltyPct: number;
}

export interface MapsSharpCorner {
  coord: [number, number];
  angleDeg: number;
  distanceFromStartKm: number;
  severity: 'sharp' | 'hairpin';
}

export interface MapsRouteData {
  engine: string;
  profile: MapsRouteProfile;
  distanceKm: number;
  durationSec: number;
  coordinates: [number, number][];
  maneuvers: MapsRouteManeuver[];
  elevationProfile: MapsElevationPoint[];
  elevationGainM: number;
  elevationLossM: number;
  energyEstimate?: MapsEnergyEstimate;
  sharpCorners?: MapsSharpCorner[];
  alternatives?: {
    distanceKm: number;
    durationSec: number;
    coordinates: [number, number][];
  }[];
}

export interface MapsPlaceIntel {
  lat: number;
  lng: number;
  elevationM: number | null;
  weather: any;
  aqi: {
    pm10?: number;
    pm2_5?: number;
    nitrogen_dioxide?: number;
    ozone?: number;
    us_aqi?: number;
  } | null;
  flood: {
    time?: string[];
    river_discharge?: number[];
    river_discharge_mean?: number[];
    river_discharge_max?: number[];
  } | null;
  marine: {
    wave_height?: number;
    wave_direction?: number;
    wave_period?: number;
    swell_wave_height?: number;
  } | null;
  wikipedia: {
    pageId: number;
    title: string;
    distM: number;
    lat: number;
    lng: number;
    url: string;
  }[];
  photos: {
    title: string;
    thumbUrl: string;
    fullUrl: string;
  }[];
}

export interface MapsPinFeature {
  id: string;
  name: string;
  lat: number;
  lng: number;
  color: string;
  icon: string;
  note?: string;
  category?: string;
  createdAt: string;
  photoDataUrl?: string;
  fileId?: string;
}

export interface MapsPolygonFeature {
  id: string;
  name: string;
  coordinates: [number, number][]; // [lng, lat][]
  color: string;
  fillOpacity: number;
  metrics: MapsSurveyMetrics;
}

export interface MapsSurveySegment {
  index: number;
  lengthM: number;
  lengthFt: number;
  bearingDeg: number;
  quadrantBearing: string;
}

export interface MapsSurveyMetrics {
  areaM2: number;
  areaFt2: number;
  hectares: number;
  areaKm2: number;
  perches: number;
  acres: number;
  arpFormatted: string; // Acres - Roods - Perches
  perimeterM: number;
  perimeterKm: number;
  segments: MapsSurveySegment[];
}

export interface MapsCommunityAlert {
  id: string;
  type: 'traffic' | 'police' | 'speed_camera' | 'hazard' | 'flood' | 'roadwork';
  lat: number;
  lng: number;
  note: string;
  upvotes: number;
  createdAt: string;
}

export interface MapsWaybackRelease {
  releaseNum: number;
  date: string;
  title: string;
  tileUrl: string;
}

export interface MapsStreetPhoto {
  id: string;
  lat: number;
  lng: number;
  heading: number;
  is360: boolean;
  capturedAt?: string;
  thumbUrl?: string;
  sdUrl?: string;
  hdUrl?: string;
}

export interface MapsRadioStation {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  state?: string;
  tags?: string;
  streamUrl: string;
  favicon?: string;
  bitrate?: number;
  lat: number | null;
  lng: number | null;
}

export interface MapsCustomDroneOverlay {
  id: string;
  title: string;
  url: string;
  bounds: [number, number, number, number]; // [west, south, east, north]
  gsdCm?: number;
}

export interface MapsExifPhotoPin {
  id: string;
  fileName: string;
  lat: number;
  lng: number;
  dataUrl: string;
  takenAt?: string;
  cameraModel?: string;
  fileId?: string;
}

export interface MapsBulkDatasetPoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
  value: number;
  extra?: Record<string, any>;
}

export interface MasterMapsProject {
  version: number;
  title: string;
  fileId: string | null;
  center: [number, number]; // [lng, lat]
  zoom: number;
  pitch: number;
  bearing: number;
  basemap: MapsBasemapId;
  cameraMode: MapsCameraMode;
  pins: MapsPinFeature[];
  polygons: MapsPolygonFeature[];
  alerts: MapsCommunityAlert[];
  waypoints: MapsWaypoint[];
  homeTwinCoords?: [number, number] | null;
  updatedAt: string;
}
