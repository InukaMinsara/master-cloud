import exifr from 'exifr';
import {
  computeRouteEnergyPhysics,
  detectSharpCorners,
} from '../mapsEngine';
import {
  MapsExifPhotoPin,
  MapsPlaceIntel,
  MapsRadioStation,
  MapsRouteData,
  MapsRouteProfile,
  MapsSearchResult,
  MapsStreetPhoto,
  MapsWaybackRelease,
  MapsWaypoint,
} from '../types';

export const mapsApiService = {
  async search(q: string, lat?: number, lng?: number, limit = 10): Promise<MapsSearchResult[]> {
    const params = new URLSearchParams({ q, limit: String(limit) });
    if (typeof lat === 'number' && typeof lng === 'number') {
      params.set('lat', String(lat));
      params.set('lon', String(lng));
    }
    const res = await fetch(`/api/maps/search?${params}`);
    const data = await res.json();
    return Array.isArray(data.results) ? data.results : [];
  },

  async reverse(lat: number, lng: number): Promise<any> {
    const res = await fetch(`/api/maps/reverse?lat=${lat}&lon=${lng}`);
    return res.json();
  },

  async nearby(lat: number, lng: number, category: string, limit = 14): Promise<MapsSearchResult[]> {
    const res = await fetch(
      `/api/maps/nearby?lat=${lat}&lon=${lng}&category=${encodeURIComponent(category)}&limit=${limit}`
    );
    const data = await res.json();
    return Array.isArray(data.results) ? data.results : [];
  },

  async fetchPlaceIntel(lat: number, lng: number): Promise<MapsPlaceIntel> {
    const res = await fetch(`/api/maps/place-intel?lat=${lat}&lon=${lng}`);
    return res.json();
  },

  async computeRoute(params: {
    waypoints: MapsWaypoint[];
    profile: MapsRouteProfile;
    avoidHighways?: boolean;
    avoidTolls?: boolean;
    avoidFerries?: boolean;
    avoidUnpaved?: boolean;
  }): Promise<MapsRouteData> {
    const res = await fetch('/api/maps/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Routing failed');

    const enriched: MapsRouteData = {
      ...data,
      energyEstimate: computeRouteEnergyPhysics(
        data.distanceKm || 0,
        data.elevationGainM || 0,
        data.elevationLossM || 0,
        params.profile
      ),
      sharpCorners: detectSharpCorners(data.coordinates || [], 55),
    };
    return enriched;
  },

  async optimizeMultiStopTrip(stops: MapsWaypoint[], roundtrip = false): Promise<any> {
    const res = await fetch('/api/maps/trip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stops, roundtrip }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Optimization failed');
    return data;
  },

  async fetchIsochrone(lat: number, lng: number, profile: MapsRouteProfile, minutes: number[] = [10, 20, 30]): Promise<any> {
    const res = await fetch('/api/maps/isochrone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat, lng, profile, minutes }),
    });
    return res.json();
  },

  async fetchStreetView(lat: number, lng: number, delta = 0.025): Promise<MapsStreetPhoto[]> {
    const res = await fetch(`/api/maps/streetview?lat=${lat}&lon=${lng}&delta=${delta}`);
    const data = await res.json();
    return Array.isArray(data.features) ? data.features : [];
  },

  async fetchWaybackReleases(): Promise<MapsWaybackRelease[]> {
    const res = await fetch('/api/maps/wayback');
    const data = await res.json();
    return Array.isArray(data.releases) ? data.releases : [];
  },

  async fetchRadar(layer: string, lat = 6.9271, lng = 79.8612, extraQuery = ''): Promise<any> {
    const res = await fetch(`/api/maps/radar?layer=${encodeURIComponent(layer)}&lat=${lat}&lon=${lng}${extraQuery}`);
    return res.json();
  },

  async fetchRadioStations(country = 'LK'): Promise<MapsRadioStation[]> {
    const res = await fetch(`/api/maps/radio?country=${encodeURIComponent(country)}`);
    const data = await res.json();
    return Array.isArray(data.stations) ? data.stations : [];
  },

  async runAiPlan(prompt: string, centerLat: number, centerLng: number): Promise<any> {
    const res = await fetch('/api/maps/ai-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, centerLat, centerLng }),
    });
    return res.json();
  },

  /** Extracts GPS EXIF tags completely client-side from image Files for Photo Memory Globe. */
  async extractExifPhotos(files: File[]): Promise<MapsExifPhotoPin[]> {
    const pins: MapsExifPhotoPin[] = [];
    for (const f of files) {
      if (!f.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic)$/i.test(f.name)) continue;
      try {
        const gps = await exifr.gps(f);
        if (!gps || typeof gps.latitude !== 'number' || typeof gps.longitude !== 'number') continue;
        const meta = await exifr.parse(f, ['Model', 'DateTimeOriginal']).catch(() => null);
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(f);
        });
        pins.push({
          id: `exif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: f.name,
          lat: gps.latitude,
          lng: gps.longitude,
          dataUrl,
          cameraModel: meta?.Model,
          takenAt: meta?.DateTimeOriginal ? new Date(meta.DateTimeOriginal).toISOString() : undefined,
        });
      } catch {
        // photo has no GPS EXIF
      }
    }
    return pins;
  },

  /** Calls Master Pics Imagen Super-Res / AI Studio endpoint on captured satellite screenshot crop. */
  async aiEnhanceHouseCrop(imageDataUrl: string, promptHint = ''): Promise<string | null> {
    try {
      const res = await fetch('/api/pics/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'black-forest-labs/flux.1-kontext-pro',
          prompt:
            promptHint ||
            'Enhance aerial satellite rooftop photograph to sharp ultra-clear architectural aerial detail, preserve exact roof shapes, roads, walls and trees faithfully, natural daylight',
          imageDataUrl,
        }),
      });
      const data = await res.json();
      if (data?.ok && data?.dataUrl) return data.dataUrl;
      return null;
    } catch {
      return null;
    }
  },
};

/** Speak navigation or Scenic Tour instructions using browser Web Speech TTS. */
export function speakGeoPrompt(text: string, muted = false) {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {}
}

/** Browser IndexedDB Offline Region & Project Vault. */
const DB_NAME = 'master_maps_offline_vault';
const STORE_NAME = 'snapshots';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineRegionSnapshot(record: {
  id: string;
  name: string;
  center: [number, number];
  zoom: number;
  projectJson: string;
  tileCount: number;
  savedAt: string;
}): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOfflineRegionSnapshots(): Promise<any[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openVaultDb();
  const rows = await new Promise<any[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows;
}

export async function deleteOfflineRegionSnapshot(id: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
