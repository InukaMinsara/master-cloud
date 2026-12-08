import * as turf from '@turf/turf';
import * as SunCalc from 'suncalc';
import * as olcModule from 'open-location-code';
import ngeohash from 'ngeohash';
import geomagnetism from 'geomagnetism';
import * as satellite from 'satellite.js';
import {
  MapsBulkDatasetPoint,
  MapsEnergyEstimate,
  MapsElevationPoint,
  MapsPinFeature,
  MapsPolygonFeature,
  MapsRouteProfile,
  MapsSharpCorner,
  MapsSurveyMetrics,
  MapsSurveySegment,
  MasterMapsProject,
} from './types';

const OLCClass = (olcModule as any).OpenLocationCode || (olcModule as any).default?.OpenLocationCode;
const olcInstance = new OLCClass();

export const PERCH_TO_SQM = 25.29285264;
export const SQM_TO_SQFT = 10.7639104167;

export function encodePlusCode(lat: number, lng: number): string {
  try {
    return olcInstance.encode(lat, lng, 10);
  } catch {
    return '';
  }
}

export function decodePlusCode(code: string): { lat: number; lng: number } | null {
  try {
    const clean = code.trim().toUpperCase();
    if (!olcInstance.isValid(clean)) return null;
    const dec = olcInstance.decode(clean);
    return { lat: dec.latitudeCenter, lng: dec.longitudeCenter };
  } catch {
    return null;
  }
}

export function encodeGeohash(lat: number, lng: number, precision = 8): string {
  try {
    return ngeohash.encode(lat, lng, precision);
  } catch {
    return '';
  }
}

export function decodeGeohash(hash: string): { lat: number; lng: number } | null {
  try {
    const res = ngeohash.decode(hash.trim().toLowerCase());
    if (Number.isNaN(res.latitude) || Number.isNaN(res.longitude)) return null;
    return { lat: res.latitude, lng: res.longitude };
  } catch {
    return null;
  }
}

export function parseCoordinateOrCodeInput(raw: string): { lat: number; lng: number; kind: 'coords' | 'pluscode' | 'geohash' } | null {
  const s = raw.trim();
  const coordMatch = s.match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng, kind: 'coords' };
    }
  }
  if (/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}$/i.test(s)) {
    const decoded = decodePlusCode(s);
    if (decoded) return { ...decoded, kind: 'pluscode' };
  }
  if (/^[0-9bcdefghjkmnpqrstuvwxyz]{6,10}$/.test(s)) {
    const decoded = decodeGeohash(s);
    if (decoded) return { ...decoded, kind: 'geohash' };
  }
  return null;
}

export function formatDms(deg: number, isLat: boolean): string {
  const dir = isLat ? (deg >= 0 ? 'N' : 'S') : deg >= 0 ? 'E' : 'W';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const minFloat = (abs - d) * 60;
  const m = Math.floor(minFloat);
  const s = ((minFloat - m) * 60).toFixed(1);
  return `${d}° ${m}' ${s}" ${dir}`;
}

export function computeMagneticDeclination(lat: number, lng: number, date = new Date()): { declinationDeg: number; inclinationDeg: number } {
  try {
    const model = (geomagnetism as any).model ? (geomagnetism as any).model(date) : geomagnetism.model(date);
    const info = model.point([lat, lng]);
    return {
      declinationDeg: Number((info?.decl ?? 0).toFixed(2)),
      inclinationDeg: Number((info?.incl ?? 0).toFixed(2)),
    };
  } catch {
    return { declinationDeg: 0, inclinationDeg: 0 };
  }
}

export function computeAntipode(lat: number, lng: number): { lat: number; lng: number; tunnelKm: number; surfaceKm: number } {
  const antiLat = Number((-lat).toFixed(5));
  let antiLng = lng > 0 ? lng - 180 : lng + 180;
  antiLng = Number(antiLng.toFixed(5));
  return {
    lat: antiLat,
    lng: antiLng,
    tunnelKm: 12742, // Earth mean diameter
    surfaceKm: 20015, // Half circumference
  };
}

export function formatQuadrantBearing(azimuthDeg: number): string {
  const b = ((azimuthDeg % 360) + 360) % 360;
  const toDms = (val: number) => {
    const d = Math.floor(val);
    const m = Math.floor((val - d) * 60);
    return `${d}°${String(m).padStart(2, '0')}'`;
  };
  if (b <= 90) return `N ${toDms(b)} E`;
  if (b <= 180) return `S ${toDms(180 - b)} E`;
  if (b <= 270) return `S ${toDms(b - 180)} W`;
  return `N ${toDms(360 - b)} W`;
}

export function formatAcresRoodsPerches(totalPerches: number): string {
  const rounded = Math.max(0, totalPerches);
  const wholeAcres = Math.floor(rounded / 160);
  const remAfterAcres = rounded - wholeAcres * 160;
  const wholeRoods = Math.floor(remAfterAcres / 40);
  const remPerches = remAfterAcres - wholeRoods * 40;
  return `${wholeAcres}A - ${wholeRoods}R - ${remPerches.toFixed(2)}P`;
}

/** Computes Sri Lankan A-R-P survey metrics, metric/imperial area, and side bearings for a polygon coordinate list. */
export function computeSurveyMetrics(coordinates: [number, number][]): MapsSurveyMetrics {
  if (!coordinates || coordinates.length < 3) {
    return {
      areaM2: 0,
      areaFt2: 0,
      hectares: 0,
      areaKm2: 0,
      perches: 0,
      acres: 0,
      arpFormatted: '0A - 0R - 0.00P',
      perimeterM: 0,
      perimeterKm: 0,
      segments: [],
    };
  }

  const closed = [...coordinates];
  const first = closed[0];
  const last = closed[closed.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    closed.push([...first] as [number, number]);
  }

  const poly = turf.polygon([closed]);
  const areaM2 = turf.area(poly);
  const perimeterKm = turf.length(turf.lineString(closed), { units: 'kilometers' });
  const perimeterM = perimeterKm * 1000;
  const perches = areaM2 / PERCH_TO_SQM;
  const acres = perches / 160;

  const segments: MapsSurveySegment[] = [];
  for (let i = 0; i < closed.length - 1; i++) {
    const p1 = turf.point(closed[i]);
    const p2 = turf.point(closed[i + 1]);
    const lengthM = turf.distance(p1, p2, { units: 'meters' });
    const bearingDeg = ((turf.bearing(p1, p2) % 360) + 360) % 360;
    segments.push({
      index: i + 1,
      lengthM: Number(lengthM.toFixed(2)),
      lengthFt: Number((lengthM * 3.28084).toFixed(2)),
      bearingDeg: Number(bearingDeg.toFixed(2)),
      quadrantBearing: formatQuadrantBearing(bearingDeg),
    });
  }

  return {
    areaM2: Number(areaM2.toFixed(2)),
    areaFt2: Number((areaM2 * SQM_TO_SQFT).toFixed(2)),
    hectares: Number((areaM2 / 10000).toFixed(4)),
    areaKm2: Number((areaM2 / 1_000_000).toFixed(5)),
    perches: Number(perches.toFixed(2)),
    acres: Number(acres.toFixed(4)),
    arpFormatted: formatAcresRoodsPerches(perches),
    perimeterM: Number(perimeterM.toFixed(2)),
    perimeterKm: Number(perimeterKm.toFixed(4)),
    segments,
  };
}

export function computeDistanceMeters(coords: [number, number][]): { totalKm: number; totalM: number; totalMiles: number } {
  if (!coords || coords.length < 2) return { totalKm: 0, totalM: 0, totalMiles: 0 };
  const totalKm = turf.length(turf.lineString(coords), { units: 'kilometers' });
  return {
    totalKm: Number(totalKm.toFixed(3)),
    totalM: Number((totalKm * 1000).toFixed(1)),
    totalMiles: Number((totalKm * 0.621371).toFixed(3)),
  };
}

/** SunCalc v2.1.4 computes azimuth (0=N clockwise) & altitude directly in degrees. */
export function computeSunAnalysis(date: Date, lat: number, lng: number) {
  const pos = SunCalc.getPosition(date, lat, lng);
  const times = SunCalc.getTimes(date, lat, lng);
  const moonPos = SunCalc.getMoonPosition(date, lat, lng);
  const moonIllum = SunCalc.getMoonIllumination(date);

  const altitudeDeg = Number(pos.altitude.toFixed(2));
  const azimuthDeg = Number((((pos.azimuth % 360) + 360) % 360).toFixed(2));
  const shadowAzimuthDeg = Number(((azimuthDeg + 180) % 360).toFixed(2));
  const radAlt = (Math.max(1, pos.altitude) * Math.PI) / 180;
  const shadowLengthFactor = pos.altitude > 0 ? Number((1 / Math.tan(radAlt)).toFixed(2)) : 0;

  return {
    azimuthDeg,
    altitudeDeg,
    isDaylight: pos.altitude > 0,
    shadowAzimuthDeg,
    shadowLengthFactor, // multiply by object height (m) for shadow length (m)
    sunriseIso: times.sunrise ? times.sunrise.toISOString() : null,
    sunsetIso: times.sunset ? times.sunset.toISOString() : null,
    solarNoonIso: times.solarNoon ? times.solarNoon.toISOString() : null,
    goldenHourMorningEndIso: times.goldenHourEnd ? times.goldenHourEnd.toISOString() : null,
    goldenHourEveningStartIso: times.goldenHour ? times.goldenHour.toISOString() : null,
    moonIlluminationPct: Math.round((moonIllum.fraction || 0) * 100),
    moonAltitudeDeg: Number(moonPos.altitude.toFixed(1)),
  };
}

/** Reverse OSINT tool: estimates time of day when a shadow points in `observedShadowAzimuthDeg` at given date/lat/lng. */
export function estimateTimeFromShadowAzimuth(dateStr: string, lat: number, lng: number, observedShadowAzimuthDeg: number): { estimatedUtcIso: string; sunAltitudeDeg: number; errorDeg: number } | null {
  const baseDay = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(baseDay.getTime())) return null;

  let bestDiff = 999;
  let bestTime: Date | null = null;
  let bestAlt = 0;

  for (let mins = 0; mins < 1440; mins += 5) {
    const dt = new Date(baseDay.getTime() + mins * 60_000);
    const pos = SunCalc.getPosition(dt, lat, lng);
    if (pos.altitude <= 1) continue;
    const shadowAz = (((pos.azimuth + 180) % 360) + 360) % 360;
    let diff = Math.abs(shadowAz - observedShadowAzimuthDeg);
    if (diff > 180) diff = 360 - diff;
    if (diff < bestDiff) {
      bestDiff = diff;
      bestTime = dt;
      bestAlt = pos.altitude;
    }
  }

  if (!bestTime) return null;
  return {
    estimatedUtcIso: bestTime.toISOString(),
    sunAltitudeDeg: Number(bestAlt.toFixed(1)),
    errorDeg: Number(bestDiff.toFixed(1)),
  };
}

/** AWS Terrarium RGB tile decoder: height(m) = (R * 256 + G + B / 256) - 32768 */
export function decodeTerrariumElevationM(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Computes line-of-sight clearance across elevation profile samples between observer & target. */
export function computeLineOfSightProfile(
  samples: { distanceKm: number; elevationM: number }[],
  observerHeightM = 10,
  targetHeightM = 5
): { clear: boolean; blockedAtKm: number | null; maxObstructionM: number; points: { distanceKm: number; terrainM: number; losRayM: number; blocked: boolean }[] } {
  if (!samples || samples.length < 2) {
    return { clear: true, blockedAtKm: null, maxObstructionM: 0, points: [] };
  }
  const startElev = samples[0].elevationM + observerHeightM;
  const endElev = samples[samples.length - 1].elevationM + targetHeightM;
  const totalDist = Math.max(0.001, samples[samples.length - 1].distanceKm);

  let clear = true;
  let blockedAtKm: number | null = null;
  let maxObstructionM = 0;

  const points = samples.map((s, idx) => {
    const t = s.distanceKm / totalDist;
    const losRayM = Number((startElev + t * (endElev - startElev)).toFixed(1));
    const isInternal = idx > 0 && idx < samples.length - 1;
    const diff = s.elevationM - losRayM;
    const blocked = isInternal && diff > 0;
    if (blocked) {
      clear = false;
      if (blockedAtKm === null) blockedAtKm = s.distanceKm;
      if (diff > maxObstructionM) maxObstructionM = Number(diff.toFixed(1));
    }
    return { distanceKm: s.distanceKm, terrainM: s.elevationM, losRayM, blocked };
  });

  return { clear, blockedAtKm, maxObstructionM, points };
}

/** Elevation-adjusted Fuel & EV Energy physics estimator. */
export function computeRouteEnergyPhysics(
  distanceKm: number,
  elevationGainM: number,
  elevationLossM: number,
  profile: MapsRouteProfile
): MapsEnergyEstimate {
  const baseLPer100Km = profile === 'truck' ? 22 : profile === 'motor_scooter' ? 2.6 : profile === 'bicycle' || profile === 'pedestrian' ? 0 : 7.8;
  const baseKwhPer100Km = profile === 'truck' ? 90 : profile === 'motor_scooter' ? 3.5 : profile === 'bicycle' ? 1.2 : profile === 'pedestrian' ? 0 : 16.5;

  const climbFactorPct = Math.min(45, (elevationGainM / Math.max(1, distanceKm * 1000)) * 550);
  const descentRegenPct = Math.min(18, (elevationLossM / Math.max(1, distanceKm * 1000)) * 220);

  const fuelLiters = Number((((distanceKm / 100) * baseLPer100Km) * (1 + climbFactorPct / 100)).toFixed(2));
  const evKwh = Number((((distanceKm / 100) * baseKwhPer100Km) * (1 + (climbFactorPct - descentRegenPct) / 100)).toFixed(2));

  return {
    fuelLiters,
    fuelCostUsd: Number((fuelLiters * 1.15).toFixed(2)),
    evKwh,
    evCostUsd: Number((evKwh * 0.16).toFixed(2)),
    climbPenaltyPct: Number(climbFactorPct.toFixed(1)),
  };
}

/** Rally co-pilot curvature scan across polyline coordinates. */
export function detectSharpCorners(coords: [number, number][], minAngleDeg = 55): MapsSharpCorner[] {
  if (!coords || coords.length < 4) return [];
  const corners: MapsSharpCorner[] = [];
  let accumKm = 0;

  for (let i = 1; i < coords.length - 1; i++) {
    const pPrev = turf.point(coords[i - 1]);
    const pCurr = turf.point(coords[i]);
    const pNext = turf.point(coords[i + 1]);
    const segKm = turf.distance(pPrev, pCurr, { units: 'kilometers' });
    accumKm += segKm;
    if (segKm < 0.015) continue; // skip micro-jitter vertices

    const b1 = turf.bearing(pPrev, pCurr);
    const b2 = turf.bearing(pCurr, pNext);
    let delta = Math.abs(b2 - b1);
    if (delta > 180) delta = 360 - delta;

    if (delta >= minAngleDeg) {
      const last = corners[corners.length - 1];
      if (!last || accumKm - last.distanceFromStartKm > 0.12) {
        corners.push({
          coord: coords[i],
          angleDeg: Math.round(delta),
          distanceFromStartKm: Number(accumKm.toFixed(2)),
          severity: delta >= 105 ? 'hairpin' : 'sharp',
        });
      }
    }
  }
  return corners.slice(0, 40);
}

/** Real-time orbital SGP4 propagation from CelesTrak OMM JSON records. */
export function propagateOrbitalSatellites(ommList: any[], date = new Date()): { name: string; noradId: number; lat: number; lng: number; altKm: number }[] {
  const gmst = satellite.gstime(date);
  const out: { name: string; noradId: number; lat: number; lng: number; altKm: number }[] = [];

  for (const omm of ommList || []) {
    try {
      const satrec = satellite.json2satrec(omm);
      const pv = satellite.propagate(satrec, date);
      if (!pv || !pv.position || typeof pv.position === 'boolean') continue;
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const lat = satellite.degreesLat(geo.latitude);
      const lng = satellite.degreesLong(geo.longitude);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
      out.push({
        name: omm.OBJECT_NAME || `NORAD-${omm.NORAD_CAT_ID}`,
        noradId: Number(omm.NORAD_CAT_ID || 0),
        lat: Number(lat.toFixed(4)),
        lng: Number(lng.toFixed(4)),
        altKm: Math.round(geo.height || 400),
      });
    } catch {
      // skip invalid orbital record
    }
  }
  return out;
}

/** Computes overlapping polygon between two people's reachability isochrones ("Meet in the Middle"). */
export function computeMeetInMiddleOverlap(isoA: any, isoB: any): any | null {
  try {
    const featA = isoA?.features?.[0] || isoA;
    const featB = isoB?.features?.[0] || isoB;
    if (!featA?.geometry || !featB?.geometry) return null;
    const inter = turf.intersect(turf.featureCollection([featA, featB]));
    if (!inter) return null;
    const center = turf.centroid(inter);
    return {
      polygon: inter,
      center: { lng: center.geometry.coordinates[0], lat: center.geometry.coordinates[1] },
    };
  } catch {
    return null;
  }
}

export function bufferRouteForCorridor(coords: [number, number][], radiusKm = 0.8): any | null {
  if (!coords || coords.length < 2) return null;
  try {
    return turf.buffer(turf.lineString(coords), radiusKm, { units: 'kilometers' });
  } catch {
    return null;
  }
}

/** Exporters: GeoJSON, KML (Google Earth), GPX (GPS Track), and .mmap Cloud JSON. */
export function exportProjectToGeoJson(project: MasterMapsProject): string {
  const features: any[] = [];
  for (const pin of project.pins) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [pin.lng, pin.lat] },
      properties: { name: pin.name, note: pin.note || '', color: pin.color, category: pin.category || 'pin' },
    });
  }
  for (const poly of project.polygons) {
    const ring = [...poly.coordinates];
    if (ring.length >= 3 && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) {
      ring.push([...ring[0]] as [number, number]);
    }
    features.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {
        name: poly.name,
        color: poly.color,
        areaM2: poly.metrics.areaM2,
        perches: poly.metrics.perches,
        arp: poly.metrics.arpFormatted,
      },
    });
  }
  if (project.waypoints.length >= 2) {
    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: project.waypoints.map((w) => [w.lng, w.lat]) },
      properties: { name: `${project.title} Waypoints` },
    });
  }
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

function escapeXml(str: string): string {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function exportProjectToKml(project: MasterMapsProject): string {
  const placemarks: string[] = [];
  for (const p of project.pins) {
    placemarks.push(`
    <Placemark>
      <name>${escapeXml(p.name)}</name>
      <description>${escapeXml(p.note || '')}</description>
      <Point><coordinates>${p.lng},${p.lat},0</coordinates></Point>
    </Placemark>`);
  }
  for (const poly of project.polygons) {
    const ring = [...poly.coordinates, poly.coordinates[0]].filter(Boolean);
    const coordText = ring.map((c) => `${c[0]},${c[1]},0`).join(' ');
    placemarks.push(`
    <Placemark>
      <name>${escapeXml(poly.name)} (${escapeXml(poly.metrics.arpFormatted)})</name>
      <Polygon><outerBoundaryIs><LinearRing><coordinates>${coordText}</coordinates></LinearRing></outerBoundaryIs></Polygon>
    </Placemark>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(project.title)}</name>${placemarks.join('')}
  </Document>
</kml>`;
}

export function exportProjectToGpx(project: MasterMapsProject, routeCoords: [number, number][] = []): string {
  const wpts = project.pins
    .map((p) => `  <wpt lat="${p.lat}" lon="${p.lng}"><name>${escapeXml(p.name)}</name><desc>${escapeXml(p.note || '')}</desc></wpt>`)
    .join('\n');
  const trkPts = (routeCoords.length ? routeCoords : project.waypoints.map((w) => [w.lng, w.lat] as [number, number]))
    .map(([lng, lat]) => `      <trkpt lat="${lat}" lon="${lng}"></trkpt>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Master Maps Extreme">
${wpts}
  <trk>
    <name>${escapeXml(project.title)}</name>
    <trkseg>
${trkPts}
    </trkseg>
  </trk>
</gpx>`;
}

export function serializeMmapProjectJson(project: MasterMapsProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseMmapProjectJson(raw: string): MasterMapsProject | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.center)) return null;
    return {
      version: Number(parsed.version || 1),
      title: String(parsed.title || 'Untitled Master Map'),
      fileId: parsed.fileId || null,
      center: parsed.center,
      zoom: Number(parsed.zoom || 12),
      pitch: Number(parsed.pitch || 0),
      bearing: Number(parsed.bearing || 0),
      basemap: parsed.basemap || 'liberty',
      cameraMode: parsed.cameraMode || '3d-terrain',
      pins: Array.isArray(parsed.pins) ? parsed.pins : [],
      polygons: Array.isArray(parsed.polygons) ? parsed.polygons : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      waypoints: Array.isArray(parsed.waypoints) ? parsed.waypoints : [],
      homeTwinCoords: parsed.homeTwinCoords || null,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/** Parses CSV text containing lat/lng columns into BulkDatasetPoint items for Heatmap / 3D Clustering. */
export function parseBulkGeoCsv(csvText: string): MapsBulkDatasetPoint[] {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const latIdx = headers.findIndex((h) => ['lat', 'latitude', 'y'].includes(h));
  const lngIdx = headers.findIndex((h) => ['lng', 'lon', 'longitude', 'long', 'x'].includes(h));
  const labelIdx = headers.findIndex((h) => ['name', 'title', 'label', 'address', 'city', 'id'].includes(h));
  const valIdx = headers.findIndex((h) => ['value', 'weight', 'count', 'price', 'amount', 'score'].includes(h));

  if (latIdx === -1 || lngIdx === -1) return [];
  const out: MapsBulkDatasetPoint[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const lat = Number(cols[latIdx]);
    const lng = Number(cols[lngIdx]);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
    out.push({
      id: `csv-${i}`,
      label: labelIdx >= 0 && cols[labelIdx] ? cols[labelIdx] : `Point ${i}`,
      lat,
      lng,
      value: valIdx >= 0 && !Number.isNaN(Number(cols[valIdx])) ? Number(cols[valIdx]) : 1,
    });
  }
  return out;
}
