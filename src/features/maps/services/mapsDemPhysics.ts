/**
 * mapsDemPhysics.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Zero-server browser DEM Terrain Physics engine using AWS Terrarium RGB tiles:
 *   elevation(m) = (R * 256 + G + B / 256) - 32768
 *
 * Computes:
 *   1. Real-time Slope % / Landslide Hazard raster overlay canvas
 *   2. Interactive +0..25m Coastal/River Flood-Surge inundation raster overlay
 *   3. 360° Viewshed visibility GeoJSON polygon (observer line-of-sight rays)
 *   4. 360° Mountain Horizon Skyline profile ("PeakFinder Mode")
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { decodeTerrariumElevationM } from '../mapsEngine';

export interface DemTilePatch {
  z: number;
  x: number;
  y: number;
  bounds: [number, number, number, number]; // [west, south, east, north]
  elevations: Float32Array; // 256 * 256 meters
  width: number;
  height: number;
}

function lngLatToTile(lng: number, lat: number, z: number): { x: number; y: number } {
  const n = Math.pow(2, z);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x, y };
}

function tileToLngLatBounds(x: number, y: number, z: number): [number, number, number, number] {
  const n = Math.pow(2, z);
  const tile2lon = (tx: number) => (tx / n) * 360 - 180;
  const tile2lat = (ty: number) => {
    const r = Math.PI - (2 * Math.PI * ty) / n;
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(r) - Math.exp(-r)));
  };
  return [tile2lon(x), tile2lat(y + 1), tile2lon(x + 1), tile2lat(y)];
}

const demTileCache = new Map<string, DemTilePatch>();

export async function fetchTerrariumDemTile(lng: number, lat: number, zoom = 12): Promise<DemTilePatch> {
  const z = Math.min(14, Math.max(8, Math.round(zoom)));
  const { x, y } = lngLatToTile(lng, lat, z);
  const key = `${z}/${x}/${y}`;
  const existing = demTileCache.get(key);
  if (existing) return existing;

  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const img = new Image();
  img.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load AWS Terrarium DEM tile'));
    img.src = url;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.drawImage(img, 0, 0, 256, 256);
  const px = ctx.getImageData(0, 0, 256, 256).data;

  const elevations = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) {
    const off = i * 4;
    elevations[i] = decodeTerrariumElevationM(px[off], px[off + 1], px[off + 2]);
  }

  const patch: DemTilePatch = {
    z,
    x,
    y,
    bounds: tileToLngLatBounds(x, y, z),
    elevations,
    width: 256,
    height: 256,
  };
  if (demTileCache.size > 24) {
    const first = demTileCache.keys().next().value;
    if (first) demTileCache.delete(first);
  }
  demTileCache.set(key, patch);
  return patch;
}

function samplePatchBilinear(patch: DemTilePatch, lng: number, lat: number): number {
  const [west, south, east, north] = patch.bounds;
  const u = ((lng - west) / (east - west)) * (patch.width - 1);
  const v = ((north - lat) / (north - south)) * (patch.height - 1);
  const px = Math.min(patch.width - 1, Math.max(0, Math.round(u)));
  const py = Math.min(patch.height - 1, Math.max(0, Math.round(v)));
  return patch.elevations[py * patch.width + px];
}

/** Generates a Slope & Landslide Risk DataURL image overlay matching patch.bounds. */
export function buildSlopeHeatmapOverlay(patch: DemTilePatch): { dataUrl: string; bounds: [number, number, number, number] } {
  const canvas = document.createElement('canvas');
  canvas.width = patch.width;
  canvas.height = patch.height;
  const ctx = canvas.getContext('2d')!;
  const out = ctx.createImageData(patch.width, patch.height);

  // Approx meters per pixel at mid latitude
  const midLat = (patch.bounds[1] + patch.bounds[3]) / 2;
  const cellM = Math.max(5, ((patch.bounds[2] - patch.bounds[0]) * 111320 * Math.cos((midLat * Math.PI) / 180)) / patch.width);

  for (let y = 1; y < patch.height - 1; y++) {
    for (let x = 1; x < patch.width - 1; x++) {
      const idx = y * patch.width + x;
      const dzdx = (patch.elevations[idx + 1] - patch.elevations[idx - 1]) / (2 * cellM);
      const dzdy = (patch.elevations[idx + patch.width] - patch.elevations[idx - patch.width]) / (2 * cellM);
      const slopeDeg = (Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy)) * 180) / Math.PI;

      const p = idx * 4;
      if (slopeDeg < 4) {
        // Gentle green
        out.data[p] = 34;
        out.data[p + 1] = 197;
        out.data[p + 2] = 94;
        out.data[p + 3] = 70;
      } else if (slopeDeg < 15) {
        // Moderate yellow
        out.data[p] = 234;
        out.data[p + 1] = 179;
        out.data[p + 2] = 8;
        out.data[p + 3] = 115;
      } else if (slopeDeg < 28) {
        // Steep orange
        out.data[p] = 249;
        out.data[p + 1] = 115;
        out.data[p + 2] = 22;
        out.data[p + 3] = 155;
      } else {
        // Landslide critical red
        out.data[p] = 239;
        out.data[p + 1] = 68;
        out.data[p + 2] = 68;
        out.data[p + 3] = 195;
      }
    }
  }
  ctx.putImageData(out, 0, 0);
  return { dataUrl: canvas.toDataURL('image/png'), bounds: patch.bounds };
}

/** Generates interactive Flood-Surge inundation mask up to `waterLevelM` above sea level or base elevation. */
export function buildFloodSurgeOverlay(
  patch: DemTilePatch,
  floodThresholdM: number
): { dataUrl: string; bounds: [number, number, number, number]; submergedPct: number } {
  const canvas = document.createElement('canvas');
  canvas.width = patch.width;
  canvas.height = patch.height;
  const ctx = canvas.getContext('2d')!;
  const out = ctx.createImageData(patch.width, patch.height);
  let submergedCount = 0;

  for (let i = 0; i < patch.elevations.length; i++) {
    const elev = patch.elevations[i];
    const off = i * 4;
    if (elev <= floodThresholdM) {
      submergedCount++;
      const depth = Math.min(1, Math.max(0.15, (floodThresholdM - elev) / 15));
      out.data[off] = 6;
      out.data[off + 1] = Math.round(182 - depth * 80);
      out.data[off + 2] = 240;
      out.data[off + 3] = Math.round(105 + depth * 115);
    } else {
      out.data[off + 3] = 0;
    }
  }

  ctx.putImageData(out, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    bounds: patch.bounds,
    submergedPct: Number(((submergedCount / patch.elevations.length) * 100).toFixed(1)),
  };
}

/** Casts 72 rays across real Terrarium DEM to generate an approximate 360° Viewshed visibility GeoJSON Polygon. */
export function computeViewshedPolygonGeoJson(
  patch: DemTilePatch,
  observerLng: number,
  observerLat: number,
  observerHeightM = 15,
  maxRadiusKm = 4.5
): any {
  const obsElev = samplePatchBilinear(patch, observerLng, observerLat) + observerHeightM;
  const [west, south, east, north] = patch.bounds;
  const rays = 72;
  const steps = 28;
  const ring: [number, number][] = [];

  for (let r = 0; r < rays; r++) {
    const angle = (r / rays) * Math.PI * 2;
    let maxPitch = -Infinity;
    let furthestLng = observerLng;
    let furthestLat = observerLat;

    for (let s = 1; s <= steps; s++) {
      const distKm = (s / steps) * maxRadiusKm;
      const dLat = (distKm / 111.32) * Math.cos(angle);
      const dLng = (distKm / (111.32 * Math.cos((observerLat * Math.PI) / 180))) * Math.sin(angle);
      const tLng = observerLng + dLng;
      const tLat = observerLat + dLat;
      if (tLng < west || tLng > east || tLat < south || tLat > north) break;

      const tElev = samplePatchBilinear(patch, tLng, tLat);
      const pitch = (tElev - obsElev) / (distKm * 1000);
      if (pitch >= maxPitch) {
        maxPitch = pitch;
        furthestLng = tLng;
        furthestLat = tLat;
      }
    }
    ring.push([Number(furthestLng.toFixed(5)), Number(furthestLat.toFixed(5))]);
  }
  if (ring.length > 0) ring.push(ring[0]);

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: { observerElevM: Math.round(obsElev), maxRadiusKm },
      },
    ],
  };
}

/** Samples 72 compass directions around observer to construct a PeakFinder-style 360° mountain skyline profile. */
export function computeHorizonSkyline(
  patch: DemTilePatch,
  observerLng: number,
  observerLat: number,
  observerHeightM = 2
): { azimuthDeg: number; maxElevationAngleDeg: number; peakElevM: number; distanceKm: number }[] {
  const obsElev = samplePatchBilinear(patch, observerLng, observerLat) + observerHeightM;
  const [west, south, east, north] = patch.bounds;
  const samples: { azimuthDeg: number; maxElevationAngleDeg: number; peakElevM: number; distanceKm: number }[] = [];

  for (let az = 0; az < 360; az += 5) {
    const rad = (az * Math.PI) / 180;
    let bestAngle = -10;
    let peakElev = obsElev;
    let peakDist = 0.5;

    for (let s = 1; s <= 24; s++) {
      const distKm = s * 0.25;
      const dLat = (distKm / 111.32) * Math.cos(rad);
      const dLng = (distKm / (111.32 * Math.cos((observerLat * Math.PI) / 180))) * Math.sin(rad);
      const tLng = observerLng + dLng;
      const tLat = observerLat + dLat;
      if (tLng < west || tLng > east || tLat < south || tLat > north) break;

      const tElev = samplePatchBilinear(patch, tLng, tLat);
      const ang = (Math.atan2(tElev - obsElev, distKm * 1000) * 180) / Math.PI;
      if (ang > bestAngle) {
        bestAngle = ang;
        peakElev = Math.round(tElev);
        peakDist = Number(distKm.toFixed(2));
      }
    }

    samples.push({
      azimuthDeg: az,
      maxElevationAngleDeg: Number(bestAngle.toFixed(1)),
      peakElevM: peakElev,
      distanceKm: peakDist,
    });
  }

  return samples;
}
