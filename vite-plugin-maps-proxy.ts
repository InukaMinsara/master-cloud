/**
 * vite-plugin-maps-proxy.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — MASTER MAPS EXTREME PROXY & TELEMETRY AGGREGATOR
 * Provides resilient, LRU-cached, rate-guarded server endpoints for:
 *  • Geocoding & Biased POI Search (Photon + Nominatim failover)
 *  • Rich Place Intelligence (Weather, Solar, AQI, Flood GloFAS, Marine, Elevation, Wiki, Commons)
 *  • Turn-by-Turn Multimodal Routing, Isochrones & Elevation (Valhalla + OSRM fallback)
 *  • Multi-Stop TSP Optimization (OSRM Trip up to 25 stops)
 *  • Federated Open Street View (Panoramax STAC)
 *  • Historical Satellite Time Machine (Esri Wayback 2014–2026)
 *  • Live Planetary Telemetry (ADSB.lol Flights, CelesTrak Orbital Satellites,
 *    RainViewer, NOAA Aurora, NASA FIRMS 24h Fires, GDACS Disasters, USGS Quakes,
 *    TeleGeography Submarine Fiber Cables, OpenAerialMap UAV Drones)
 *  • Live World Radio Globe (Radio-Browser) & Groq AI Geo-Copilot
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Plugin } from 'vite';
import { loadEnvLocal } from './vite-plugin-ai-proxy';
import { masterNetworkShield, masterApiShield } from './server/security/index.mjs';

interface CacheEntry {
  data: any;
  expiresAt: number;
}

const mapsCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 600;
const USER_AGENT = 'MasterCloudMapsExtreme/1.0 (+https://mastercloud.local)';

let lastNominatimTs = 0;

function getCache(key: string): any | null {
  const entry = mapsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    mapsCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key: string, data: any, ttlMs: number) {
  if (mapsCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = mapsCache.keys().next().value;
    if (firstKey) mapsCache.delete(firstKey);
  }
  mapsCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

async function fetchJsonSafe(url: string, init?: RequestInit, timeoutMs = 8000): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...(init?.headers || {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} from ${url}: ${text.slice(0, 120)}`);
  }
  return res.json();
}

async function fetchTextSafe(url: string, timeoutMs = 8000): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.text();
}

async function fetchNominatimRateLimited(url: string): Promise<any> {
  const now = Date.now();
  const scheduledAt = Math.max(now, lastNominatimTs + 1050);
  lastNominatimTs = scheduledAt;
  const waitMs = Math.max(0, scheduledAt - now);
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  return fetchJsonSafe(url, undefined, 7000);
}

async function readBody(req: any): Promise<any> {
  return masterApiShield.readJsonBody(req, 4 * 1024 * 1024, { requireJsonContentType: false });
}

/** Decode Google/Valhalla encoded polyline with precision 6 (or 5 for OSRM). */
export function decodePolyline(encoded: string, precision = 6): [number, number][] {
  if (!encoded) return [];
  const factor = Math.pow(10, precision);
  const coords: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b = 0;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    coords.push([lng / factor, lat / factor]);
  }
  return coords;
}

async function sampleElevationProfile(coords: [number, number][], maxSamples = 36): Promise<{ distanceKm: number; elevationM: number; lng: number; lat: number }[]> {
  if (!coords || coords.length === 0) return [];
  const step = Math.max(1, Math.floor(coords.length / maxSamples));
  const picked: [number, number][] = [];
  for (let i = 0; i < coords.length; i += step) {
    picked.push(coords[i]);
  }
  const last = coords[coords.length - 1];
  if (picked[picked.length - 1] !== last) picked.push(last);

  // Cumulative haversine distances
  const dists: number[] = [0];
  for (let i = 1; i < picked.length; i++) {
    const [lon1, lat1] = picked[i - 1];
    const [lon2, lat2] = picked[i];
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    dists.push(dists[i - 1] + 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  try {
    const lats = picked.map((c) => c[1].toFixed(5)).join(',');
    const lngs = picked.map((c) => c[0].toFixed(5)).join(',');
    const data = await fetchJsonSafe(
      `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`,
      undefined,
      6000
    );
    const elevs: number[] = Array.isArray(data?.elevation) ? data.elevation : [];
    return picked.map(([lng, lat], i) => ({
      distanceKm: Number(dists[i].toFixed(2)),
      elevationM: typeof elevs[i] === 'number' ? Math.round(elevs[i]) : 0,
      lng,
      lat,
    }));
  } catch {
    return picked.map(([lng, lat], i) => ({
      distanceKm: Number(dists[i].toFixed(2)),
      elevationM: 0,
      lng,
      lat,
    }));
  }
}

export function createMapsProxyMiddleware(rootDir: string) {
  return async (req: any, res: any, next: any) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/api/maps/')) {
      return next();
    }

    const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, { methods: 'GET, POST, OPTIONS' });
    if (cors.handled) return;

    res.setHeader('Content-Type', 'application/json');
    const ip = masterNetworkShield.getClientIp(req);
    const rate = masterNetworkShield.checkRateLimit(`maps:${ip}`, 120, 60_000);
    if (!rate.allowed) {
      res.statusCode = 429;
      return res.end(JSON.stringify({ error: 'Maps API rate limit exceeded' }));
    }

    const parsed = new URL(rawUrl, 'http://localhost');
    const pathname = parsed.pathname;

    // 1. GET /api/maps/health
    if (pathname === '/api/maps/health' && req.method === 'GET') {
      return res.end(
        JSON.stringify({
          ok: true,
          cacheEntries: mapsCache.size,
          engines: [
            'OpenFreeMap Vector 3D',
            'VersaTiles Vector Failover',
            'Esri HD Satellite + Clarity',
            'Esri Wayback (199 Vintages)',
            'OpenAerialMap Drone STAC',
            'AWS Terrarium DEM',
            'Valhalla + OSRM Routing',
            'Photon + Nominatim Search',
            'Panoramax Street View',
            'ADSB.lol Flights',
            'CelesTrak Satellites',
            'Open-Meteo Flood/Marine/AQI/Forecast',
            'RainViewer + NOAA Aurora + NASA FIRMS + USGS + GDACS',
            'TeleGeography Submarine Cables',
            'Radio-Browser World FM',
          ],
        })
      );
    }

    // 2. GET /api/maps/search?q=...&lat=...&lon=...&limit=...
    if (pathname === '/api/maps/search' && req.method === 'GET') {
      const q = (parsed.searchParams.get('q') || '').trim();
      const lat = parsed.searchParams.get('lat');
      const lon = parsed.searchParams.get('lon');
      const limit = Math.min(20, Math.max(1, Number(parsed.searchParams.get('limit') || 8)));
      if (!q) {
        return res.end(JSON.stringify({ results: [] }));
      }

      const cacheKey = `search:${q.toLowerCase()}:${lat || ''}:${lon || ''}:${limit}`;
      const cached = getCache(cacheKey);
      if (cached) return res.end(JSON.stringify({ results: cached, cached: true }));

      try {
        let photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=en`;
        if (lat && lon && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lon))) {
          photonUrl += `&lat=${lat}&lon=${lon}`;
        }
        const pData = await fetchJsonSafe(photonUrl, undefined, 6000);
        const results = (pData?.features || []).map((f: any, idx: number) => {
          const p = f.properties || {};
          const [lng, lt] = f.geometry?.coordinates || [0, 0];
          const labelParts = [p.name, p.street, p.district || p.city || p.county, p.state, p.country].filter(Boolean);
          return {
            id: `photon-${p.osm_id || idx}-${lt}-${lng}`,
            name: p.name || labelParts[0] || q,
            displayName: labelParts.join(', '),
            category: p.osm_value || p.osm_key || 'place',
            osmKey: p.osm_key,
            osmValue: p.osm_value,
            lat: lt,
            lng,
            country: p.country,
            city: p.city || p.county || p.state,
            extent: p.extent,
            source: 'photon',
          };
        });
        setCache(cacheKey, results, 5 * 60 * 1000);
        return res.end(JSON.stringify({ results }));
      } catch {
        try {
          const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&extratags=1&limit=${limit}`;
          const nData = await fetchNominatimRateLimited(nomUrl);
          const results = (Array.isArray(nData) ? nData : []).map((n: any) => ({
            id: `nom-${n.place_id}`,
            name: n.name || n.display_name?.split(',')[0] || q,
            displayName: n.display_name || q,
            category: n.type || n.category || 'place',
            lat: Number(n.lat),
            lng: Number(n.lon),
            country: n.address?.country,
            city: n.address?.city || n.address?.town || n.address?.county,
            extratags: n.extratags,
            source: 'nominatim',
          }));
          setCache(cacheKey, results, 5 * 60 * 1000);
          return res.end(JSON.stringify({ results, fallback: 'nominatim' }));
        } catch (err: any) {
          res.statusCode = 502;
          return res.end(JSON.stringify({ error: err?.message || 'Search failed', results: [] }));
        }
      }
    }

    // 3. GET /api/maps/reverse?lat=...&lon=...
    if (pathname === '/api/maps/reverse' && req.method === 'GET') {
      const lat = Number(parsed.searchParams.get('lat'));
      const lon = Number(parsed.searchParams.get('lon'));
      if (Number.isNaN(lat) || Number.isNaN(lon)) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: 'Valid lat & lon required' }));
      }

      const cacheKey = `rev:${lat.toFixed(5)}:${lon.toFixed(5)}`;
      const cached = getCache(cacheKey);
      if (cached) return res.end(JSON.stringify({ ...cached, cached: true }));

      try {
        const [nom, elev] = await Promise.all([
          fetchNominatimRateLimited(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&addressdetails=1&extratags=1`
          ).catch(() => null),
          fetchJsonSafe(
            `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`,
            undefined,
            4000
          ).catch(() => null),
        ]);

        const payload = {
          lat,
          lng: lon,
          name: nom?.name || nom?.address?.road || nom?.address?.suburb || nom?.address?.city || nom?.display_name?.split(',')[0] || `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
          displayName: nom?.display_name || `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
          address: nom?.address || {},
          extratags: nom?.extratags || {},
          category: nom?.type || nom?.category || 'pin',
          elevationM: Array.isArray(elev?.elevation) ? Math.round(elev.elevation[0]) : null,
        };
        setCache(cacheKey, payload, 20 * 60 * 1000);
        return res.end(JSON.stringify(payload));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Reverse geocode failed' }));
      }
    }

    // 4. GET /api/maps/nearby?lat=...&lon=...&category=...&limit=...
    if (pathname === '/api/maps/nearby' && req.method === 'GET') {
      const { lat, lng: lon } = masterApiShield.validateFiniteCoords(
        parsed.searchParams.get('lat') ?? 6.9271,
        parsed.searchParams.get('lon') ?? 79.8612
      );
      const category = (parsed.searchParams.get('category') || 'restaurant').trim().slice(0, 64);
      const limit = masterApiShield.parseBoundedInt(parsed.searchParams.get('limit'), 12, 1, 20);

      const cacheKey = `nearby:${lat.toFixed(3)}:${lon.toFixed(3)}:${category}:${limit}`;
      const cached = getCache(cacheKey);
      if (cached) return res.end(JSON.stringify({ results: cached, cached: true }));

      try {
        const pData = await fetchJsonSafe(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(category)}&lat=${lat}&lon=${lon}&limit=${limit}&lang=en`,
          undefined,
          6000
        );
        const results = (pData?.features || []).map((f: any, idx: number) => {
          const p = f.properties || {};
          const [lng, lt] = f.geometry?.coordinates || [0, 0];
          const labelParts = [p.name, p.street, p.city || p.district || p.country].filter(Boolean);
          return {
            id: `near-${p.osm_id || idx}-${lt}-${lng}`,
            name: p.name || category,
            displayName: labelParts.join(', '),
            category: p.osm_value || category,
            lat: lt,
            lng,
            source: 'photon-nearby',
          };
        });
        setCache(cacheKey, results, 10 * 60 * 1000);
        return res.end(JSON.stringify({ results }));
      } catch {
        // Nominatim viewbox fallback (~12km box)
        try {
          const d = 0.08;
          const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(category)}&viewbox=${lon - d},${lat + d},${lon + d},${lat - d}&bounded=1&format=jsonv2&extratags=1&limit=${limit}`;
          const nData = await fetchNominatimRateLimited(nomUrl);
          const results = (Array.isArray(nData) ? nData : []).map((n: any) => ({
            id: `near-nom-${n.place_id}`,
            name: n.name || n.display_name?.split(',')[0] || category,
            displayName: n.display_name,
            category: n.type || category,
            lat: Number(n.lat),
            lng: Number(n.lon),
            extratags: n.extratags,
            source: 'nominatim-nearby',
          }));
          setCache(cacheKey, results, 10 * 60 * 1000);
          return res.end(JSON.stringify({ results }));
        } catch (err: any) {
          res.statusCode = 502;
          return res.end(JSON.stringify({ error: err?.message || 'Nearby query failed', results: [] }));
        }
      }
    }

    // 5. GET /api/maps/place-intel?lat=...&lon=...
    if (pathname === '/api/maps/place-intel' && req.method === 'GET') {
      const lat = Number(parsed.searchParams.get('lat'));
      const lon = Number(parsed.searchParams.get('lon'));
      if (Number.isNaN(lat) || Number.isNaN(lon)) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: 'lat & lon required' }));
      }

      const cacheKey = `intel:${lat.toFixed(3)}:${lon.toFixed(3)}`;
      const cached = getCache(cacheKey);
      if (cached) return res.end(JSON.stringify({ ...cached, cached: true }));

      const [weather, aqi, elev, flood, marine, wiki, commons] = await Promise.all([
        fetchJsonSafe(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,shortwave_radiation&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,uv_index_max,shortwave_radiation_sum&timezone=auto&forecast_days=5`,
          undefined,
          5000
        ).catch(() => null),
        fetchJsonSafe(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5,nitrogen_dioxide,ozone,us_aqi`,
          undefined,
          5000
        ).catch(() => null),
        fetchJsonSafe(
          `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`,
          undefined,
          4000
        ).catch(() => null),
        fetchJsonSafe(
          `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge,river_discharge_mean,river_discharge_max&forecast_days=7`,
          undefined,
          5000
        ).catch(() => null),
        fetchJsonSafe(
          `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=wave_height,wave_direction,wave_period,swell_wave_height`,
          undefined,
          5000
        ).catch(() => null),
        fetchJsonSafe(
          `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=geosearch&gscoord=${lat}|${lon}&gsradius=3000&gslimit=5`,
          undefined,
          5000
        ).catch(() => null),
        fetchJsonSafe(
          `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggsnamespace=6&ggscoord=${lat}|${lon}&ggsradius=2500&ggslimit=8&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480`,
          undefined,
          5000
        ).catch(() => null),
      ]);

      const wikiArticles = (wiki?.query?.geosearch || []).map((w: any) => ({
        pageId: w.pageid,
        title: w.title,
        distM: Math.round(w.dist || 0),
        lat: w.lat,
        lng: w.lon,
        url: `https://en.wikipedia.org/?curid=${w.pageid}`,
      }));

      const rawPages = commons?.query?.pages || {};
      const photos = Object.values(rawPages)
        .map((pg: any) => {
          const info = pg?.imageinfo?.[0];
          const url = info?.thumburl || info?.url;
          if (!url || !/\.(jpg|jpeg|png|webp)/i.test(url)) return null;
          return {
            title: String(pg.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
            thumbUrl: info?.thumburl || info?.url,
            fullUrl: info?.url,
          };
        })
        .filter(Boolean)
        .slice(0, 6);

      const payload = {
        lat,
        lng: lon,
        elevationM: Array.isArray(elev?.elevation) ? Math.round(elev.elevation[0]) : null,
        weather: weather || null,
        aqi: aqi?.current || null,
        flood: flood?.daily || null,
        marine: marine?.current || null,
        wikipedia: wikiArticles,
        photos,
      };
      setCache(cacheKey, payload, 5 * 60 * 1000);
      return res.end(JSON.stringify(payload));
    }

    // 6. POST /api/maps/route (Valhalla Multi-Modal + Avoids + Elevation + OSRM Failover)
    if (pathname === '/api/maps/route' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const waypoints: { lat: number; lng: number; name?: string }[] = Array.isArray(body.waypoints) ? body.waypoints : [];
        if (waypoints.length < 2) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'At least 2 waypoints required' }));
        }

        const profile = String(body.profile || 'auto'); // auto | motor_scooter | bicycle | pedestrian | truck
        const avoidHighways = Boolean(body.avoidHighways);
        const avoidTolls = Boolean(body.avoidTolls);
        const avoidFerries = Boolean(body.avoidFerries);
        const avoidUnpaved = Boolean(body.avoidUnpaved);

        const cacheKey = `route:${profile}:${avoidHighways}:${avoidTolls}:${avoidFerries}:${avoidUnpaved}:${waypoints
          .map((w) => `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`)
          .join(';')}`;
        const cached = getCache(cacheKey);
        if (cached) return res.end(JSON.stringify({ ...cached, cached: true }));

        try {
          const valhallaReq: any = {
            locations: waypoints.map((w) => ({ lat: w.lat, lon: w.lng })),
            costing: profile,
            directions_options: { units: 'kilometers' },
            alternates: 1,
          };
          const costingOpts: any = {};
          if (avoidHighways) costingOpts.use_highways = 0;
          if (avoidTolls) costingOpts.use_tolls = 0;
          if (avoidFerries) costingOpts.use_ferry = 0;
          if (avoidUnpaved) costingOpts.use_tracks = 0;
          if (Object.keys(costingOpts).length > 0) {
            valhallaReq.costing_options = { [profile]: costingOpts };
          }

          const vData = await fetchJsonSafe(
            'https://valhalla1.openstreetmap.de/route',
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(valhallaReq) },
            9000
          );

          const trip = vData?.trip;
          if (!trip?.legs?.length) throw new Error('No Valhalla trip legs returned');

          const mergedCoords: [number, number][] = [];
          const maneuvers: any[] = [];
          for (const leg of trip.legs) {
            const pts = decodePolyline(leg.shape, 6);
            mergedCoords.push(...pts);
            for (const m of leg.maneuvers || []) {
              const coord = pts[m.begin_shape_index] || pts[0];
              maneuvers.push({
                instruction: m.instruction,
                verbalInstruction: m.verbal_pre_transition_instruction || m.instruction,
                type: m.type,
                lengthKm: Number((m.length || 0).toFixed(2)),
                timeSec: Math.round(m.time || 0),
                streetNames: m.street_names || [],
                coord,
              });
            }
          }

          const elevationProfile = await sampleElevationProfile(mergedCoords, 32);
          let gainM = 0;
          let lossM = 0;
          for (let i = 1; i < elevationProfile.length; i++) {
            const diff = elevationProfile[i].elevationM - elevationProfile[i - 1].elevationM;
            if (diff > 0) gainM += diff;
            else lossM += Math.abs(diff);
          }

          const alternatives = (vData?.alternates || []).slice(0, 1).map((alt: any) => {
            const altCoords: [number, number][] = [];
            for (const l of alt?.trip?.legs || []) altCoords.push(...decodePolyline(l.shape, 6));
            return {
              distanceKm: Number((alt?.trip?.summary?.length || 0).toFixed(2)),
              durationSec: Math.round(alt?.trip?.summary?.time || 0),
              coordinates: altCoords,
            };
          });

          const result = {
            engine: 'valhalla',
            profile,
            distanceKm: Number((trip.summary?.length || 0).toFixed(2)),
            durationSec: Math.round(trip.summary?.time || 0),
            coordinates: mergedCoords,
            maneuvers,
            elevationProfile,
            elevationGainM: Math.round(gainM),
            elevationLossM: Math.round(lossM),
            alternatives,
          };
          setCache(cacheKey, result, 5 * 60 * 1000);
          return res.end(JSON.stringify(result));
        } catch {
          // OSRM Fallback (supports ultra-long cross-country routes)
          const osrmMode = profile === 'bicycle' ? 'bike' : profile === 'pedestrian' ? 'foot' : 'driving';
          const coordStr = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
          const osrmData = await fetchJsonSafe(
            `https://router.project-osrm.org/route/v1/${osrmMode}/${coordStr}?overview=full&geometries=geojson&steps=true`,
            undefined,
            8000
          );
          const route = osrmData?.routes?.[0];
          if (!route) throw new Error('OSRM routing failed');
          const mergedCoords: [number, number][] = route.geometry?.coordinates || [];
          const maneuvers: any[] = [];
          for (const leg of route.legs || []) {
            for (const st of leg.steps || []) {
              maneuvers.push({
                instruction: `${st.maneuver?.type || 'Continue'}${st.maneuver?.modifier ? ' ' + st.maneuver.modifier : ''}${st.name ? ' onto ' + st.name : ''}`,
                verbalInstruction: st.name ? `Turn ${st.maneuver?.modifier || 'ahead'} onto ${st.name}` : 'Continue ahead',
                lengthKm: Number(((st.distance || 0) / 1000).toFixed(2)),
                timeSec: Math.round(st.duration || 0),
                streetNames: st.name ? [st.name] : [],
                coord: st.maneuver?.location,
              });
            }
          }
          const elevationProfile = await sampleElevationProfile(mergedCoords, 32);
          let gainM = 0;
          let lossM = 0;
          for (let i = 1; i < elevationProfile.length; i++) {
            const diff = elevationProfile[i].elevationM - elevationProfile[i - 1].elevationM;
            if (diff > 0) gainM += diff;
            else lossM += Math.abs(diff);
          }
          const result = {
            engine: 'osrm-fallback',
            profile,
            distanceKm: Number(((route.distance || 0) / 1000).toFixed(2)),
            durationSec: Math.round(route.duration || 0),
            coordinates: mergedCoords,
            maneuvers,
            elevationProfile,
            elevationGainM: Math.round(gainM),
            elevationLossM: Math.round(lossM),
            alternatives: [],
          };
          setCache(cacheKey, result, 5 * 60 * 1000);
          return res.end(JSON.stringify(result));
        }
      } catch (err: any) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ error: err?.message || 'Routing failed' }));
      }
    }

    // 7. POST /api/maps/trip (OSRM 25-Stop TSP Delivery Optimizer + Local NN Failover)
    if (pathname === '/api/maps/trip' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const stops: { lat: number; lng: number; name?: string }[] = Array.isArray(body.stops) ? body.stops.slice(0, 25) : [];
        if (stops.length < 3) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'At least 3 stops needed to optimize' }));
        }
        const roundtrip = Boolean(body.roundtrip);

        try {
          const validStops = stops.map((s) => masterApiShield.validateFiniteCoords(s?.lat, s?.lng));
          const coordStr = validStops.map((s) => `${s.lng},${s.lat}`).join(';');
          const url = `https://router.project-osrm.org/trip/v1/driving/${coordStr}?source=first${roundtrip ? '&roundtrip=true' : '&roundtrip=false&destination=last'}&overview=simplified&geometries=geojson`;
          const data = await fetchJsonSafe(url, undefined, 10000);
          const trip = data?.trips?.[0];
          if (!trip) throw new Error('Optimization failed');

          const orderedStops = (data.waypoints || [])
            .map((wp: any, i: number) => ({
              originalIndex: i,
              waypointIndex: wp.waypoint_index,
              name: stops[i]?.name || wp.name || `Stop ${i + 1}`,
              lat: stops[i]?.lat ?? wp.location[1],
              lng: stops[i]?.lng ?? wp.location[0],
            }))
            .sort((a: any, b: any) => a.waypointIndex - b.waypointIndex);

          const coords: [number, number][] = trip.geometry?.coordinates || [];
          const elevationProfile = await sampleElevationProfile(coords, 30);

          return res.end(
            JSON.stringify({
              ok: true,
              engine: 'osrm-trip',
              distanceKm: Number(((trip.distance || 0) / 1000).toFixed(2)),
              durationSec: Math.round(trip.duration || 0),
              coordinates: coords,
              orderedStops,
              elevationProfile,
            })
          );
        } catch {
          // Local Greedy Nearest-Neighbor TSP order fallback preserving first (& optionally last) stop
          const hav = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
            const R = 6371;
            const dLat = ((b.lat - a.lat) * Math.PI) / 180;
            const dLon = ((b.lng - a.lng) * Math.PI) / 180;
            const s =
              Math.sin(dLat / 2) ** 2 +
              Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
            return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
          };

          const remaining = stops.slice(1, roundtrip ? stops.length : stops.length - 1).map((s, idx) => ({ ...s, orig: idx + 1 }));
          const ordered: any[] = [{ ...stops[0], originalIndex: 0, waypointIndex: 0 }];
          let curr = stops[0];
          let approxKm = 0;

          while (remaining.length > 0) {
            let bestI = 0;
            let bestD = Infinity;
            for (let i = 0; i < remaining.length; i++) {
              const d = hav(curr, remaining[i]);
              if (d < bestD) {
                bestD = d;
                bestI = i;
              }
            }
            const [picked] = remaining.splice(bestI, 1);
            approxKm += bestD;
            ordered.push({ ...picked, originalIndex: picked.orig, waypointIndex: ordered.length });
            curr = picked;
          }

          if (!roundtrip && stops.length > 2) {
            const last = stops[stops.length - 1];
            approxKm += hav(curr, last);
            ordered.push({ ...last, originalIndex: stops.length - 1, waypointIndex: ordered.length });
          }

          return res.end(
            JSON.stringify({
              ok: true,
              engine: 'local-nn-fallback',
              distanceKm: Number((approxKm * 1.25).toFixed(2)),
              durationSec: Math.round(approxKm * 80),
              coordinates: ordered.map((s) => [s.lng, s.lat]),
              orderedStops: ordered,
              elevationProfile: [],
            })
          );
        }
      } catch (err: any) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ error: err?.message || 'TSP trip optimization failed' }));
      }
    }

    // 8. POST /api/maps/isochrone (Valhalla Time-Reachability Polygons)
    if (pathname === '/api/maps/isochrone' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const lat = Number(body.lat);
        const lng = Number(body.lng);
        const profile = String(body.profile || 'auto');
        const contours: number[] = Array.isArray(body.minutes) ? body.minutes.slice(0, 4) : [10, 20, 30];

        const cacheKey = `iso:${lat.toFixed(4)}:${lng.toFixed(4)}:${profile}:${contours.join(',')}`;
        const cached = getCache(cacheKey);
        if (cached) return res.end(JSON.stringify({ ...cached, cached: true }));

        const vData = await fetchJsonSafe(
          'https://valhalla1.openstreetmap.de/isochrone',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              locations: [{ lat, lon: lng }],
              costing: profile,
              contours: contours.map((m) => ({ time: m })),
              polygons: true,
              denoise: 0.5,
              generalize: 50,
            }),
          },
          8000
        );
        setCache(cacheKey, vData, 15 * 60 * 1000);
        return res.end(JSON.stringify(vData));
      } catch (err: any) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ error: err?.message || 'Isochrone failed' }));
      }
    }

    // 9. GET /api/maps/streetview?lat=...&lon=... (Panoramax Federated STAC)
    if (pathname === '/api/maps/streetview' && req.method === 'GET') {
      const lat = Number(parsed.searchParams.get('lat'));
      const lon = Number(parsed.searchParams.get('lon'));
      const delta = Number(parsed.searchParams.get('delta') || 0.06);
      if (Number.isNaN(lat) || Number.isNaN(lon)) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: 'lat & lon required' }));
      }

      const bbox = `${(lon - delta).toFixed(4)},${(lat - delta).toFixed(4)},${(lon + delta).toFixed(4)},${(lat + delta).toFixed(4)}`;
      const cacheKey = `panoramax:${bbox}`;
      const cached = getCache(cacheKey);
      if (cached) return res.end(JSON.stringify({ features: cached, cached: true }));

      try {
        const data = await fetchJsonSafe(`https://api.panoramax.xyz/api/search?bbox=${bbox}&limit=40`, undefined, 8000);
        const features = (data?.features || []).map((f: any) => {
          const [lng, lt] = f.geometry?.coordinates || [lon, lat];
          return {
            id: f.id,
            lat: lt,
            lng,
            heading: f.properties?.['view:azimuth'] ?? f.properties?.['exif:GPSImgDirection'] ?? 0,
            is360: f.properties?.['pers:interior_orientation']?.field_of_view >= 350 || f.properties?.['geovisio:image'] === 'equirectangular',
            capturedAt: f.properties?.datetime || f.properties?.created,
            thumbUrl: f.assets?.thumb?.href || f.assets?.sd?.href,
            sdUrl: f.assets?.sd?.href || f.assets?.hd?.href,
            hdUrl: f.assets?.hd?.href || f.assets?.sd?.href,
          };
        }).filter((f: any) => f.sdUrl || f.thumbUrl);
        setCache(cacheKey, features, 15 * 60 * 1000);
        return res.end(JSON.stringify({ features }));
      } catch (err: any) {
        return res.end(JSON.stringify({ features: [], error: err?.message }));
      }
    }

    // 10. GET /api/maps/wayback (Esri 2014-2026 199-date Historical Satellite Catalog)
    if (pathname === '/api/maps/wayback' && req.method === 'GET') {
      const cached = getCache('wayback:releases');
      if (cached) return res.end(JSON.stringify({ releases: cached, cached: true }));

      try {
        const raw = await fetchJsonSafe('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', undefined, 9000);
        const releases = Object.entries(raw || {})
          .map(([key, v]: [string, any]) => {
            const title = String(v.itemTitle || '');
            const dateMatch = title.match(/(\d{4}-\d{2}-\d{2})/);
            const releaseNum = v.releaseNum || Number(key);
            return {
              releaseNum,
              date: dateMatch ? dateMatch[1] : '2020-01-01',
              title,
              tileUrl: `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${releaseNum}/{z}/{y}/{x}`,
            };
          })
          .filter((r) => r.releaseNum && r.date)
          .sort((a, b) => a.date.localeCompare(b.date));

        setCache('wayback:releases', releases, 12 * 60 * 60 * 1000);
        return res.end(JSON.stringify({ releases }));
      } catch (err: any) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ error: err?.message || 'Wayback fetch failed', releases: [] }));
      }
    }

    // 11. GET /api/maps/radar?layer=...&lat=...&lon=...
    if (pathname === '/api/maps/radar' && req.method === 'GET') {
      const layer = parsed.searchParams.get('layer') || 'rainviewer';
      const lat = Number(parsed.searchParams.get('lat') || 6.9271);
      const lon = Number(parsed.searchParams.get('lon') || 79.8612);

      try {
        if (layer === 'rainviewer') {
          const cached = getCache('radar:rainviewer');
          if (cached) return res.end(JSON.stringify(cached));
          const d = await fetchJsonSafe('https://api.rainviewer.com/public/weather-maps.json', undefined, 5000);
          const payload = {
            host: d.host || 'https://tilecache.rainviewer.com',
            past: (d.radar?.past || []).slice(-10),
            nowcast: (d.radar?.nowcast || []).slice(0, 4),
          };
          setCache('radar:rainviewer', payload, 3 * 60 * 1000);
          return res.end(JSON.stringify(payload));
        }

        if (layer === 'flights') {
          const cacheKey = `radar:flights:${lat.toFixed(1)}:${lon.toFixed(1)}`;
          const cached = getCache(cacheKey);
          if (cached) return res.end(JSON.stringify(cached));
          const d = await fetchJsonSafe(`https://api.adsb.lol/v2/lat/${lat.toFixed(3)}/lon/${lon.toFixed(3)}/dist/250`, undefined, 6000);
          const aircraft = (d?.ac || [])
            .filter((a: any) => typeof a.lat === 'number' && typeof a.lon === 'number')
            .slice(0, 150)
            .map((a: any) => ({
              hex: a.hex,
              callsign: String(a.flight || a.r || a.hex).trim(),
              registration: a.r || '',
              aircraftType: a.t || '',
              lat: a.lat,
              lng: a.lon,
              altFt: typeof a.alt_baro === 'number' ? a.alt_baro : 0,
              speedKts: Math.round(a.gs || 0),
              track: Math.round(a.track || 0),
              squawk: a.squawk || '',
            }));
          const payload = { aircraft, count: aircraft.length };
          setCache(cacheKey, payload, 15 * 1000);
          return res.end(JSON.stringify(payload));
        }

        if (layer === 'satellites') {
          const group = parsed.searchParams.get('group') || 'stations';
          const cacheKey = `radar:sats:${group}`;
          const cached = getCache(cacheKey);
          if (cached) return res.end(JSON.stringify(cached));
          const list = await fetchTextSafe(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${encodeURIComponent(group)}&FORMAT=json`, 8000);
          const parsedList = JSON.parse(list).slice(0, 60);
          const payload = { satellites: parsedList };
          setCache(cacheKey, payload, 30 * 60 * 1000);
          return res.end(JSON.stringify(payload));
        }

        if (layer === 'quakes') {
          const cached = getCache('radar:quakes');
          if (cached) return res.end(JSON.stringify(cached));
          const d = await fetchJsonSafe('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', undefined, 6000);
          setCache('radar:quakes', d, 3 * 60 * 1000);
          return res.end(JSON.stringify(d));
        }

        if (layer === 'fires') {
          const cached = getCache('radar:fires');
          if (cached) return res.end(JSON.stringify(cached));
          const csv = await fetchTextSafe(
            'https://firms.modaps.eosdis.nasa.gov/data/active_fire/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_South_Asia_24h.csv',
            9000
          ).catch(() =>
            fetchTextSafe('https://firms.modaps.eosdis.nasa.gov/data/active_fire/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Global_24h.csv', 9000)
          );
          const lines = csv.split(/\r?\n/);
          const features: any[] = [];
          for (let i = 1; i < Math.min(lines.length, 900); i++) {
            const cols = lines[i].split(',');
            if (cols.length < 12) continue;
            const lt = Number(cols[0]);
            const lg = Number(cols[1]);
            const frp = Number(cols[11]) || 0;
            if (Number.isNaN(lt) || Number.isNaN(lg)) continue;
            features.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [lg, lt] },
              properties: {
                brightness: Number(cols[2]) || 300,
                acqDate: cols[5],
                acqTime: cols[6],
                confidence: cols[8],
                frp,
              },
            });
          }
          const fc = { type: 'FeatureCollection', features };
          setCache('radar:fires', fc, 20 * 60 * 1000);
          return res.end(JSON.stringify(fc));
        }

        if (layer === 'disasters') {
          const cached = getCache('radar:gdacs');
          if (cached) return res.end(JSON.stringify(cached));
          const xml = await fetchTextSafe('https://www.gdacs.org/xml/rss.xml', 8000);
          const items: any[] = [];
          const itemRegex = /<item>([\s\S]*?)<\/item>/g;
          let m: RegExpExecArray | null;
          while ((m = itemRegex.exec(xml)) !== null && items.length < 80) {
            const block = m[1];
            const title = (block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
            const pt = block.match(/<georss:point>([-\d.]+)\s+([-\d.]+)<\/georss:point>/) || [
              null,
              block.match(/<geo:lat>([-\d.]+)<\/geo:lat>/)?.[1],
              block.match(/<geo:long>([-\d.]+)<\/geo:long>/)?.[1],
            ];
            const eventType = block.match(/<gdacs:eventtype>(.*?)<\/gdacs:eventtype>/)?.[1] || 'ALERT';
            const alertLevel = block.match(/<gdacs:alertlevel>(.*?)<\/gdacs:alertlevel>/)?.[1] || 'Green';
            const link = block.match(/<link>(.*?)<\/link>/)?.[1] || '';
            const lt = Number(pt?.[1]);
            const lg = Number(pt?.[2]);
            if (!Number.isNaN(lt) && !Number.isNaN(lg)) {
              items.push({
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [lg, lt] },
                properties: { title, eventType, alertLevel, link },
              });
            }
          }
          const fc = { type: 'FeatureCollection', features: items };
          setCache('radar:gdacs', fc, 15 * 60 * 1000);
          return res.end(JSON.stringify(fc));
        }

        if (layer === 'aurora') {
          const cached = getCache('radar:aurora');
          if (cached) return res.end(JSON.stringify(cached));
          const d = await fetchJsonSafe('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', undefined, 8000);
          const features = (d?.coordinates || [])
            .filter((pt: [number, number, number]) => pt[2] >= 12)
            .filter((_: any, i: number) => i % 3 === 0)
            .map(([lngRaw, lt, prob]: [number, number, number]) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [lngRaw > 180 ? lngRaw - 360 : lngRaw, lt] },
              properties: { probability: prob },
            }));
          const fc = { type: 'FeatureCollection', features, forecastTime: d['Forecast Time'] };
          setCache('radar:aurora', fc, 20 * 60 * 1000);
          return res.end(JSON.stringify(fc));
        }

        if (layer === 'cables') {
          const cached = getCache('radar:cables');
          if (cached) return res.end(JSON.stringify(cached));
          const [cables, landings] = await Promise.all([
            fetchJsonSafe('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json', undefined, 10000),
            fetchJsonSafe('https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json', undefined, 9000),
          ]);
          const payload = { cables, landings };
          setCache('radar:cables', payload, 24 * 60 * 60 * 1000);
          return res.end(JSON.stringify(payload));
        }

        if (layer === 'drones') {
          const d = 0.7;
          const bbox = `${(lon - d).toFixed(2)},${(lat - d).toFixed(2)},${(lon + d).toFixed(2)},${(lat + d).toFixed(2)}`;
          const cacheKey = `radar:oam:${bbox}`;
          const cached = getCache(cacheKey);
          if (cached) return res.end(JSON.stringify(cached));
          const oam = await fetchJsonSafe(`https://api.openaerialmap.org/meta?bbox=${bbox}&limit=12`, undefined, 8000);
          const results = (oam?.results || []).map((r: any) => ({
            id: r._id,
            title: r.title || 'Drone Orthophoto',
            gsdM: r.gsd,
            acquiredAt: r.acquisition_end || r.uploaded_at,
            tmsUrl: r.properties?.tms,
            thumbnailUrl: r.properties?.thumbnail,
            bbox: r.bbox,
            geometry: r.geojson,
          }));
          const payload = { results, total: oam?.meta?.found || results.length };
          setCache(cacheKey, payload, 30 * 60 * 1000);
          return res.end(JSON.stringify(payload));
        }

        if (layer === 'wind-grid') {
          const cacheKey = `radar:wind:${lat.toFixed(1)}:${lon.toFixed(1)}`;
          const cached = getCache(cacheKey);
          if (cached) return res.end(JSON.stringify(cached));
          const lats: number[] = [];
          const lngs: number[] = [];
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              lats.push(Number((lat + dy * 1.2).toFixed(2)));
              lngs.push(Number((lon + dx * 1.2).toFixed(2)));
            }
          }
          const wData = await fetchJsonSafe(
            `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lngs.join(',')}&current=wind_speed_10m,wind_direction_10m`,
            undefined,
            7000
          );
          const points = (Array.isArray(wData) ? wData : [wData]).map((w: any, idx: number) => ({
            lat: lats[idx],
            lng: lngs[idx],
            speed: w?.current?.wind_speed_10m ?? 10,
            direction: w?.current?.wind_direction_10m ?? 220,
          }));
          setCache(cacheKey, { points }, 10 * 60 * 1000);
          return res.end(JSON.stringify({ points }));
        }

        return res.end(JSON.stringify({ error: `Unknown radar layer: ${layer}` }));
      } catch (err: any) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ error: err?.message || `Radar ${layer} failed` }));
      }
    }

    // 12. GET /api/maps/radio?country=LK&lat=...&lon=...
    if (pathname === '/api/maps/radio' && req.method === 'GET') {
      const country = (parsed.searchParams.get('country') || 'LK').toUpperCase().slice(0, 2);
      const cacheKey = `radio:${country}`;
      const cached = getCache(cacheKey);
      if (cached) return res.end(JSON.stringify({ stations: cached, cached: true }));
      try {
        const list = await fetchJsonSafe(
          `https://de1.api.radio-browser.info/json/stations/search?countrycode=${encodeURIComponent(country)}&hidebroken=true&order=votes&reverse=true&limit=25`,
          undefined,
          7000
        );
        const stations = (Array.isArray(list) ? list : [])
          .filter((s: any) => s.url_resolved || s.url)
          .map((s: any) => ({
            id: s.stationuuid,
            name: s.name,
            country: s.country,
            countryCode: s.countrycode,
            state: s.state,
            tags: s.tags,
            streamUrl: s.url_resolved || s.url,
            favicon: s.favicon,
            bitrate: s.bitrate,
            lat: typeof s.geo_lat === 'number' ? s.geo_lat : null,
            lng: typeof s.geo_long === 'number' ? s.geo_long : null,
          }));
        setCache(cacheKey, stations, 15 * 60 * 1000);
        return res.end(JSON.stringify({ stations }));
      } catch (err: any) {
        return res.end(JSON.stringify({ stations: [], error: err?.message }));
      }
    }

    // 13. POST /api/maps/ai-plan (Master AI Geo-Copilot via Groq)
    if (pathname === '/api/maps/ai-plan' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const prompt = String(body.prompt || '').trim();
        const centerLat = Number(body.centerLat || 6.9271);
        const centerLng = Number(body.centerLng || 79.8612);
        if (!prompt) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Prompt required' }));
        }

        const envConfig = loadEnvLocal(rootDir);
        const sysPrompt = `You are Master Maps Geo-Copilot, an extreme spatial intelligence planner. The map is currently centered at (${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}).
Return STRICT JSON ONLY (no markdown backticks) matching:
{
  "title": "Short trip or analysis title",
  "summary": "Concise 2-sentence insight",
  "mode": "route" | "explore" | "isochrone" | "survey",
  "profile": "auto" | "motor_scooter" | "bicycle" | "pedestrian" | "truck",
  "avoidHighways": false,
  "avoidTolls": false,
  "waypoints": [
    { "name": "Stop Name", "lat": 6.9271, "lng": 79.8612, "note": "Why visit / timing", "category": "attraction|food|fuel|hotel|stay|landmark" }
  ],
  "tips": ["Practical tip 1", "Practical tip 2"]
}
Always provide accurate real-world WGS84 decimal lat/lng coordinates for all stops.`;

        let plan: any = null;
        if (envConfig.groqApiKey) {
          try {
            const gRes = await fetch(`${envConfig.groqEndpoint}/chat/completions`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${envConfig.groqApiKey}`,
              },
              body: JSON.stringify({
                model: 'openai/gpt-oss-20b',
                messages: [
                  { role: 'system', content: sysPrompt },
                  { role: 'user', content: prompt },
                ],
                temperature: 0.35,
                max_tokens: 900,
              }),
              signal: AbortSignal.timeout(10000),
            });
            if (gRes.ok) {
              const gJson = await gRes.json();
              const content = gJson?.choices?.[0]?.message?.content || '';
              const cleaned = content.replace(/```json|```/g, '').trim();
              plan = JSON.parse(cleaned);
            }
          } catch {}
        }

        // Fallback using Photon Search extraction if offline/no Groq response
        if (!plan) {
          const words = prompt.replace(/from|to|via|plan|trip|route|in|near|find|around/gi, ' ').trim();
          const pData = await fetchJsonSafe(
            `https://photon.komoot.io/api/?q=${encodeURIComponent(words || 'Colombo')}&lat=${centerLat}&lon=${centerLng}&limit=4`,
            undefined,
            5000
          ).catch(() => ({ features: [] }));
          const wps = (pData?.features || []).map((f: any) => ({
            name: f.properties?.name || f.properties?.city || 'Pin',
            lat: f.geometry?.coordinates?.[1] ?? centerLat,
            lng: f.geometry?.coordinates?.[0] ?? centerLng,
            note: [f.properties?.city, f.properties?.country].filter(Boolean).join(', ') || 'Discovered location',
            category: 'landmark',
          }));
          plan = {
            title: 'AI Spatial Plan',
            summary: `Generated geo-plan near ${centerLat.toFixed(3)}, ${centerLng.toFixed(3)} for "${prompt}".`,
            mode: wps.length >= 2 ? 'route' : 'explore',
            profile: 'auto',
            avoidHighways: false,
            avoidTolls: false,
            waypoints: wps.length > 0 ? wps : [{ name: 'Selected Focus', lat: centerLat, lng: centerLng, note: prompt, category: 'landmark' }],
            tips: ['Enable Terrain & Elevation Profile to verify mountain grades.', 'Switch to Satellite + Wayback to inspect ground visibility.'],
          };
        }

        return res.end(JSON.stringify({ ok: true, plan }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'AI plan failed' }));
      }
    }

    res.statusCode = 404;
    return res.end(JSON.stringify({ error: `Unknown maps endpoint: ${pathname}` }));
  };
}

export function mapsProxyPlugin(): Plugin {
  let rootDir = process.cwd();
  return {
    name: 'vite-plugin-maps-proxy',
    configResolved(config) {
      rootDir = config.root || process.cwd();
    },
    configureServer(server) {
      server.middlewares.use(createMapsProxyMiddleware(rootDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMapsProxyMiddleware(rootDir));
    },
  };
}
