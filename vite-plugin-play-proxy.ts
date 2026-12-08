/**
 * vite-plugin-play-proxy.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — MASTER PLAY SECURE PROVIDER GATEWAY & AUDIO STREAM RELAY
 * Features:
 *  • LRU Cache + Per-Provider Rate Guard
 *  • SSRF-Hardened HTTP(S) URL Validator for streams & metadata
 *  • Real Integrations: Audius, Jamendo, Internet Archive, Free Music Archive,
 *    Radio Browser, Openverse, Apple iTunes Search, & YouTube Data API v3
 *  • Cors-Clean HTTP Range Audio Relay (/api/play/stream) for real Web Audio API
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Plugin } from 'vite';
import fs from 'fs';
import https from 'https';
import path from 'path';
import { Readable } from 'stream';
import { masterNetworkShield, masterApiShield, isPrivateOrReservedIp } from './server/security/index.mjs';

interface PlayEnvConfig {
  youtubeApiKey: string;
  jamendoClientId: string;
  spotifyClientId: string;
  spotifyClientSecret: string;
  appleMusicDevToken: string;
  tidalClientId: string;
  tidalClientSecret: string;
}

/** Reads music provider credentials strictly server-side from .env / .env.local (never client bundles). */
export function loadPlayEnv(rootDir: string): PlayEnvConfig {
  const rawMap: Record<string, string> = {};
  for (const file of ['.env', '.env.local']) {
    const full = path.resolve(rootDir, file);
    if (!fs.existsSync(full)) continue;
    try {
      const content = fs.readFileSync(full, 'utf-8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        const k = trimmed.slice(0, eq).trim();
        let v = trimmed.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (v) rawMap[k] = v;
      }
    } catch {}
  }
  const pick = (k: string) => (rawMap[k] || process.env[k] || '').trim();
  return {
    youtubeApiKey: pick('YOUTUBE_API_KEY'),
    jamendoClientId: pick('JAMENDO_CLIENT_ID'),
    spotifyClientId: pick('SPOTIFY_CLIENT_ID'),
    spotifyClientSecret: pick('SPOTIFY_CLIENT_SECRET'),
    appleMusicDevToken: pick('APPLE_MUSIC_DEV_TOKEN'),
    tidalClientId: pick('TIDAL_CLIENT_ID'),
    tidalClientSecret: pick('TIDAL_CLIENT_SECRET'),
  };
}

let cachedSpotifyServerTok: { token: string; exp: number } | null = null;
async function resolveSpotifyServerToken(clientId: string, clientSecret: string): Promise<string> {
  if (!clientId || !clientSecret) return '';
  if (cachedSpotifyServerTok && Date.now() < cachedSpotifyServerTok.exp - 30_000) return cachedSpotifyServerTok.token;
  try {
    const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return '';
    const d = await res.json();
    if (d.access_token) {
      cachedSpotifyServerTok = { token: d.access_token, exp: Date.now() + Number(d.expires_in || 3600) * 1000 };
      return d.access_token;
    }
  } catch {}
  return '';
}

let cachedTidalServerTok: { token: string; exp: number } | null = null;
async function resolveTidalServerToken(clientId: string, clientSecret: string): Promise<string> {
  if (!clientId || !clientSecret) return '';
  if (cachedTidalServerTok && Date.now() < cachedTidalServerTok.exp - 30_000) return cachedTidalServerTok.token;
  try {
    const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const res = await fetch('https://auth.tidal.com/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return '';
    const d = await res.json();
    if (d.access_token) {
      cachedTidalServerTok = { token: d.access_token, exp: Date.now() + Number(d.expires_in || 3600) * 1000 };
      return d.access_token;
    }
  } catch {}
  return '';
}

async function queryAppleMusicCatalogServer(q: string, devToken: string) {
  if (!devToken) return [];
  const res = await fetch(
    `https://api.music.apple.com/v1/catalog/us/search?term=${encodeURIComponent(q || 'top hits')}&types=songs&limit=15`,
    {
      headers: { Authorization: `Bearer ${devToken}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const songs: any[] = data?.results?.songs?.data || [];
  return songs.map((s: any) => {
    const attr = s.attributes || {};
    const art = String(attr.artwork?.url || '').replace('{w}', '500').replace('{h}', '500');
    return {
      id: `applemusic:${s.id}`,
      externalId: String(s.id),
      provider: 'applemusic',
      providerLabel: 'Apple MusicKit',
      title: sanitizeMetadataText(attr.name || 'Apple Music Song'),
      artist: sanitizeMetadataText(attr.artistName || 'Artist'),
      album: sanitizeMetadataText(attr.albumName || 'Apple Music'),
      genre: Array.isArray(attr.genreNames) ? sanitizeMetadataText(attr.genreNames[0]) : '',
      durationSec: Math.round(Number(attr.durationInMillis || 0) / 1000),
      artworkUrl: art,
      streamUrl: attr.previews?.[0]?.url || attr.url || '',
      streamType: 'sdk-player',
      canDownload: false,
      license: 'Apple MusicKit Official SDK (Authorized Apple Music Stream — No Extraction)',
      sourceUrl: attr.url || 'https://music.apple.com',
      isPlayable: true,
    };
  });
}

interface CacheEntry {
  data: any;
  expiresAt: number;
}

const playCache = new Map<string, CacheEntry>();
const MAX_CACHE = 500;
const UA = 'MasterCloudPlay/1.0 (+https://mastercloud.local)';

function getCache(key: string): any | null {
  const hit = playCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    playCache.delete(key);
    return null;
  }
  return hit.data;
}

function setCache(key: string, data: any, ttlMs: number) {
  if (playCache.size >= MAX_CACHE) {
    const first = playCache.keys().next().value;
    if (first) playCache.delete(first);
  }
  playCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function isSafeExternalMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const h = parsed.hostname.replace(/\.+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
    if (!h) return false;
    if (
      h === 'localhost' ||
      h.endsWith('.localhost') ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h === 'metadata.google.internal'
    ) {
      return false;
    }
    if (/^[0-9a-f:.]+$/i.test(h) && (h.includes('.') || h.includes(':'))) {
      if (isPrivateOrReservedIp(h)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function sanitizeMetadataText(raw: any, maxLen = 220): string {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/** Extracts an 11-char official YouTube video ID from youtube.com, music.youtube.com, or youtu.be URLs. */
export function extractYouTubeVideoId(raw: string): string | null {
  const txt = String(raw || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(txt)) return txt;
  try {
    const u = new URL(txt);
    const h = u.hostname.toLowerCase();
    if (!['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(h)) {
      return null;
    }
    let vid = '';
    if (h === 'youtu.be') {
      vid = u.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
      vid = u.pathname.split('/')[2] || '';
    } else {
      vid = u.searchParams.get('v') || '';
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(vid) ? vid : null;
  } catch {
    return null;
  }
}

async function fetchJson(url: string, timeoutMs = 12000): Promise<any> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Discovery Node cache for Audius
let cachedAudiusHost: { host: string; ts: number } | null = null;
async function resolveAudiusHost(): Promise<string> {
  if (cachedAudiusHost && Date.now() - cachedAudiusHost.ts < 300_000) {
    return cachedAudiusHost.host;
  }
  try {
    const data = await fetchJson('https://api.audius.co', 5000);
    const list: string[] = Array.isArray(data?.data) ? data.data : [];
    const pick = list.find((u) => typeof u === 'string' && u.startsWith('https://'));
    if (pick) {
      const clean = pick.replace(/\/$/, '');
      cachedAudiusHost = { host: clean, ts: Date.now() };
      return clean;
    }
  } catch {}
  return 'https://discoveryprovider.audius.co';
}

function mapAudiusTrack(t: any, host: string) {
  const id = String(t.id || '');
  const streamable = t.is_streamable !== false && t.access?.stream !== false;
  const isDownloadable = Boolean(t.is_downloadable && (t.downloadable !== false) && streamable);
  return {
    id: `audius:${id}`,
    externalId: id,
    provider: 'audius',
    providerLabel: 'Audius',
    title: sanitizeMetadataText(t.title || 'Untitled Track'),
    artist: sanitizeMetadataText(t.user?.name || t.user?.handle || 'Audius Artist'),
    artistId: t.user?.id ? `audius:${t.user.id}` : undefined,
    album: sanitizeMetadataText(t.genre || 'Independent Release'),
    genre: sanitizeMetadataText(t.genre || ''),
    durationSec: Number(t.duration || 0),
    artworkUrl: t.artwork?.['480x480'] || t.artwork?.['150x150'] || '',
    streamUrl: streamable ? `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=MasterCloudPlay` : '',
    streamType: streamable ? 'full' : 'unavailable',
    canDownload: isDownloadable,
    downloadUrl: isDownloadable
      ? `${host}/v1/tracks/${encodeURIComponent(id)}/download?app_name=MasterCloudPlay`
      : undefined,
    license: t.license || 'Audius Creator License',
    sourceUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co',
    playCount: Number(t.play_count || 0),
    isPlayable: streamable,
  };
}

async function queryAudius(q: string, kind = 'tracks', limit = 18, genre = '') {
  const host = await resolveAudiusHost();
  const base = `${host}/v1`;
  if (kind === 'trending') {
    const gParam = genre ? `&genre=${encodeURIComponent(genre)}&time=week` : '&time=week';
    const json = await fetchJson(`${base}/tracks/trending?app_name=MasterCloudPlay&limit=${limit}${gParam}`);
    return (json?.data || []).map((t: any) => mapAudiusTrack(t, host));
  }
  if (kind === 'underground') {
    const json = await fetchJson(`${base}/tracks/trending/underground?app_name=MasterCloudPlay&limit=${limit}`);
    return (json?.data || []).map((t: any) => mapAudiusTrack(t, host));
  }
  if (kind === 'artists') {
    const json = await fetchJson(`${base}/users/search?query=${encodeURIComponent(q)}&app_name=MasterCloudPlay&limit=${limit}`);
    return (json?.data || []).map((u: any) => ({
      id: `audius:${u.id}`,
      externalId: String(u.id),
      provider: 'audius',
      name: sanitizeMetadataText(u.name || u.handle),
      handle: sanitizeMetadataText(u.handle),
      artworkUrl: u.profile_picture?.['480x480'] || u.profile_picture?.['150x150'] || '',
      followers: Number(u.follower_count || 0),
      trackCount: Number(u.track_count || 0),
      bio: sanitizeMetadataText(u.bio || '', 260),
      sourceUrl: `https://audius.co/${u.handle}`,
    }));
  }
  if (kind === 'playlists') {
    const url = q
      ? `${base}/playlists/search?query=${encodeURIComponent(q)}&app_name=MasterCloudPlay&limit=${limit}`
      : `${base}/playlists/trending?app_name=MasterCloudPlay&limit=${limit}`;
    const json = await fetchJson(url);
    return (json?.data || []).map((p: any) => ({
      id: `audius:${p.id}`,
      externalId: String(p.id),
      provider: 'audius',
      name: sanitizeMetadataText(p.playlist_name || 'Audius Playlist'),
      description: sanitizeMetadataText(p.description || '', 220),
      creator: sanitizeMetadataText(p.user?.name || 'Creator'),
      artworkUrl: p.artwork?.['480x480'] || p.artwork?.['150x150'] || '',
      trackCount: Number(p.track_count || (p.tracks || []).length || 0),
      sourceUrl: p.permalink ? `https://audius.co${p.permalink}` : 'https://audius.co',
    }));
  }
  const json = await fetchJson(`${base}/tracks/search?query=${encodeURIComponent(q)}&app_name=MasterCloudPlay&limit=${limit}`);
  const mapped = (json?.data || []).map((t: any) => mapAudiusTrack(t, host));
  // Surface streamable tracks ahead of creator-gated/unavailable tracks
  return [...mapped.filter((t: any) => t.isPlayable), ...mapped.filter((t: any) => !t.isPlayable)];
}

function parseClockToSec(ps: string): number {
  const parts = String(ps || '').split(':').map((n) => Number(n));
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) return parts[0] * 60 + parts[1];
  return 0;
}

function fetchJsonLargeHeaders(url: string, timeoutMs = 12000): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { maxHeaderSize: 131072, headers: { 'User-Agent': UA, Accept: 'application/json' }, timeout: timeoutMs },
      (resp) => {
        if ((resp.statusCode || 0) >= 400) {
          resp.resume();
          return reject(new Error(`HTTP ${resp.statusCode}`));
        }
        let body = '';
        resp.setEncoding('utf8');
        resp.on('data', (c) => { body += c; });
        resp.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Request timeout'));
    });
    req.on('error', reject);
  });
}

async function queryCcMixter(q: string, limit = 8) {
  const ql = String(q || '').toLowerCase().trim();
  const moodTagMap: Record<string, string> = {
    'lo-fi': 'chill',
    'hip-hop/rap': 'hip_hop',
    'hip-hop': 'hip_hop',
    classical: 'classical',
    electronic: 'electronic',
    pop: 'pop',
    house: 'house',
    acoustic: 'acoustic',
    jazz: 'jazz',
    ambient: 'ambient',
  };
  const cleanTag =
    moodTagMap[ql] ||
    ql
      .replace(/[^a-z0-9\s_]/g, ' ')
      .trim()
      .split(/\s+/)[0] ||
    'chill';
  const cacheKey = `ccmixter:${cleanTag}`;
  let rows: any[] | null = getCache(cacheKey);
  if (!rows) {
    try {
      const parsed = await fetchJsonLargeHeaders(
        `https://ccmixter.org/api/query?f=json&limit=${Math.min(limit, 8)}&tags=${encodeURIComponent(cleanTag)}`
      );
      if (Array.isArray(parsed) && parsed.length > 0) rows = parsed;
    } catch {}
    if (!rows && cleanTag !== 'chill') {
      try {
        const parsed = await fetchJsonLargeHeaders(
          `https://ccmixter.org/api/query?f=json&limit=${Math.min(limit, 8)}&tags=chill`
        );
        if (Array.isArray(parsed)) rows = parsed;
      } catch {}
    }
    if (rows && rows.length > 0) setCache(cacheKey, rows, 180_000);
  }
  return (rows || [])
    .map((r: any) => {
      const files: any[] = Array.isArray(r.files) ? r.files : [];
      const mp3 = files.find((f) => typeof f.download_url === 'string' && isSafeExternalMediaUrl(f.download_url));
      if (!mp3) return null;
      const tags = sanitizeMetadataText(r.upload_extra?.usertags || '', 120);
      return {
        id: `ccmixter:${r.upload_id}`,
        externalId: String(r.upload_id),
        provider: 'ccmixter',
        providerLabel: 'ccMixter',
        title: sanitizeMetadataText(r.upload_name || 'ccMixter Track'),
        artist: sanitizeMetadataText(r.user_real_name || r.user_name || 'ccMixter Creator'),
        album: sanitizeMetadataText(r.upload_extra?.usertags ? `CC Remix · ${tags.split(',')[0]}` : 'ccMixter Open Catalog'),
        genre: sanitizeMetadataText(tags.split(',')[0] || 'Remix'),
        durationSec: parseClockToSec(mp3.file_format_info?.ps || ''),
        fileSizeBytes: Number(mp3.file_rawsize || 0) || undefined,
        format: String(mp3.file_format_info?.['default-ext'] || 'mp3').toLowerCase(),
        artworkUrl: '',
        streamUrl: mp3.download_url,
        streamType: 'full',
        canDownload: true,
        downloadUrl: mp3.download_url,
        license: sanitizeMetadataText(r.license_name || 'Creative Commons (ccMixter)', 160),
        sourceUrl: r.file_page_url && isSafeExternalMediaUrl(r.file_page_url) ? r.file_page_url : `https://ccmixter.org/files/${r.user_name}/${r.upload_id}`,
        isPlayable: true,
      };
    })
    .filter(Boolean);
}

async function querySomaFM(q = '', limit = 30) {
  const cacheKey = 'somafm:channels';
  let channels: any[] | null = getCache(cacheKey);
  if (!channels) {
    const data = await fetchJson('https://somafm.com/channels.json', 8500);
    channels = Array.isArray(data?.channels) ? data.channels : [];
    setCache(cacheKey, channels, 600_000);
  }
  const ql = q.toLowerCase().trim();
  const filtered = ql
    ? channels.filter((c: any) => `${c.title} ${c.genre} ${c.description} ${c.lastPlaying || ''}`.toLowerCase().includes(ql))
    : channels;
  return filtered.slice(0, limit).map((ch: any) => {
    const cid = encodeURIComponent(String(ch.id || 'groovesalad'));
    const streamUrl = `https://ice6.somafm.com/${cid}-128-mp3`;
    return {
      id: `somafm:${ch.id}`,
      externalId: String(ch.id),
      provider: 'somafm',
      providerLabel: 'SomaFM HD',
      title: sanitizeMetadataText(ch.title || 'SomaFM Channel'),
      artist: sanitizeMetadataText(ch.lastPlaying ? `Live: ${ch.lastPlaying}` : `DJ ${ch.dj || 'SomaFM'} · ${ch.listeners || 0} listeners`),
      album: sanitizeMetadataText(ch.description || ch.genre || 'Commercial-Free Radio', 120),
      genre: sanitizeMetadataText(ch.genre || 'Radio'),
      durationSec: 0,
      artworkUrl: (ch.xlimage || ch.largeimage || ch.image || '').replace(/^http:/, 'https:'),
      streamUrl,
      streamType: 'live-radio',
      canDownload: false,
      codec: 'MP3',
      bitrateKbps: 128,
      votes: Number(ch.listeners || 0),
      license: 'SomaFM Commercial-Free Public Stream',
      sourceUrl: `https://somafm.com/${ch.id}/`,
      isPlayable: true,
    };
  });
}

function mapDeezerTrack(r: any) {
  const hasPreview = typeof r.preview === 'string' && isSafeExternalMediaUrl(r.preview);
  return {
    id: `deezer:${r.id}`,
    externalId: String(r.id),
    provider: 'deezer',
    providerLabel: 'Deezer Chart',
    title: sanitizeMetadataText(r.title || r.title_short || 'Deezer Track'),
    artist: sanitizeMetadataText(r.artist?.name || 'Deezer Artist'),
    artistId: r.artist?.id ? `deezer:${r.artist.id}` : undefined,
    album: sanitizeMetadataText(r.album?.title || 'Deezer Release'),
    genre: '',
    durationSec: 30,
    artworkUrl: r.album?.cover_big || r.album?.cover_medium || r.artist?.picture_big || '',
    streamUrl: hasPreview ? r.preview : '',
    streamType: hasPreview ? 'preview-30s' : 'metadata-only',
    canDownload: false,
    license: 'Deezer Editorial 30s Preview (Stream Only)',
    sourceUrl: r.link && isSafeExternalMediaUrl(r.link) ? r.link : `https://www.deezer.com/track/${r.id}`,
    isPlayable: hasPreview,
  };
}

async function queryDeezerCharts(limit = 12) {
  const data = await fetchJson(`https://api.deezer.com/chart/0?limit=${limit}`, 8000);
  let chartAlbums = (data?.albums?.data || []).map((al: any) => ({
    id: `deezer:${al.id}`,
    externalId: String(al.id),
    provider: 'deezer',
    name: sanitizeMetadataText(al.title),
    artist: sanitizeMetadataText(al.artist?.name || 'Various Artists'),
    artworkUrl: al.cover_xl || al.cover_big || al.cover_medium || '',
    trackCount: Number(al.nb_tracks || 0),
    sourceUrl: al.link || `https://www.deezer.com/album/${al.id}`,
  }));
  if (chartAlbums.length < 6) {
    const extraAlbums = await queryDeezer('top hits', 'albums', limit).catch(() => []);
    const seen = new Set(chartAlbums.map((a: any) => a.id));
    chartAlbums = [...chartAlbums, ...extraAlbums.filter((a: any) => !seen.has(a.id))];
  }
  return {
    tracks: (data?.tracks?.data || []).map(mapDeezerTrack),
    artists: (data?.artists?.data || []).map((a: any) => ({
      id: `deezer:${a.id}`,
      externalId: String(a.id),
      provider: 'deezer',
      name: sanitizeMetadataText(a.name),
      artworkUrl: a.picture_xl || a.picture_big || a.picture_medium || '',
      followers: Number(a.nb_fan || 0),
      sourceUrl: a.link || `https://www.deezer.com/artist/${a.id}`,
    })),
    albums: chartAlbums,
    playlists: (data?.playlists?.data || []).map((p: any) => ({
      id: `deezer:${p.id}`,
      externalId: String(p.id),
      provider: 'deezer',
      name: sanitizeMetadataText(p.title),
      description: 'Deezer Editorial Chart Playlist',
      creator: sanitizeMetadataText(p.user?.name || 'Deezer'),
      artworkUrl: p.picture_xl || p.picture_big || p.picture_medium || '',
      trackCount: Number(p.nb_tracks || 0),
      sourceUrl: p.link || `https://www.deezer.com/playlist/${p.id}`,
    })),
  };
}

async function queryDeezer(q: string, kind: 'tracks' | 'artists' | 'albums' | 'playlists' = 'tracks', limit = 12) {
  const term = q || 'top hits';
  const ep = kind === 'artists' ? 'artist' : kind === 'albums' ? 'album' : kind === 'playlists' ? 'playlist' : 'track';
  const data = await fetchJson(`https://api.deezer.com/search/${ep}?q=${encodeURIComponent(term)}&limit=${limit}`, 8000);
  const rows = Array.isArray(data?.data) ? data.data : [];
  if (kind === 'artists') {
    return rows.map((a: any) => ({
      id: `deezer:${a.id}`,
      externalId: String(a.id),
      provider: 'deezer',
      name: sanitizeMetadataText(a.name),
      artworkUrl: a.picture_big || a.picture_medium || '',
      followers: Number(a.nb_fan || 0),
      trackCount: Number(a.nb_album || 0),
      sourceUrl: a.link || `https://www.deezer.com/artist/${a.id}`,
    }));
  }
  if (kind === 'albums') {
    return rows.map((al: any) => ({
      id: `deezer:${al.id}`,
      externalId: String(al.id),
      provider: 'deezer',
      name: sanitizeMetadataText(al.title),
      artist: sanitizeMetadataText(al.artist?.name || 'Artist'),
      artworkUrl: al.cover_big || al.cover_medium || '',
      trackCount: Number(al.nb_tracks || 0),
      sourceUrl: al.link || `https://www.deezer.com/album/${al.id}`,
    }));
  }
  if (kind === 'playlists') {
    return rows.map((p: any) => ({
      id: `deezer:${p.id}`,
      externalId: String(p.id),
      provider: 'deezer',
      name: sanitizeMetadataText(p.title),
      description: 'Deezer Public Playlist',
      creator: sanitizeMetadataText(p.user?.name || 'Deezer User'),
      artworkUrl: p.picture_big || p.picture_medium || '',
      trackCount: Number(p.nb_tracks || 0),
      sourceUrl: p.link || `https://www.deezer.com/playlist/${p.id}`,
    }));
  }
  return rows.map(mapDeezerTrack);
}

async function queryListenBrainzFresh(limit = 10) {
  const data = await fetchJson('https://api.listenbrainz.org/1/explore/fresh-releases/?days=14&sort=release_date', 9000);
  const releases: any[] = Array.isArray(data?.payload?.releases) ? data.payload.releases : [];
  const withArt = releases.filter((r) => Boolean(r.caa_release_mbid));
  const picked = (withArt.length >= limit ? withArt : releases).slice(0, limit);
  return picked.map((r: any) => ({
    id: `listenbrainz:${r.release_mbid}`,
    externalId: String(r.release_mbid),
    provider: 'archive',
    name: sanitizeMetadataText(r.release_name || 'New Release'),
    artist: sanitizeMetadataText(r.artist_credit_name || 'Artist'),
    artworkUrl: r.caa_release_mbid ? `https://coverartarchive.org/release/${encodeURIComponent(r.caa_release_mbid)}/front-250` : '',
    releaseDate: sanitizeMetadataText(r.release_date || ''),
    sourceUrl: `https://musicbrainz.org/release/${r.release_mbid}`,
  }));
}

async function queryInternetArchive(q: string, fmaOnly = false, limit = 16) {
  const scope = fmaOnly
    ? 'collection:freemusicarchive AND mediatype:audio'
    : 'mediatype:audio AND (collection:audio_music OR collection:netlabels OR collection:etree OR subject:music)';
  let queryExpr = q ? `${scope} AND (${q})` : scope;
  let advUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(queryExpr)}&fl[]=identifier,title,creator,licenseurl,downloads,format&sort[]=downloads+desc&rows=${limit}&page=1&output=json`;
  let data = await fetchJson(advUrl, 9000);
  let docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];

  // Fallback to general mediatype:audio only when specific search yields fewer than 3 music hits
  if (!fmaOnly && q && docs.length < 3) {
    queryExpr = `mediatype:audio AND (${q})`;
    advUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(queryExpr)}&fl[]=identifier,title,creator,licenseurl,downloads,format&sort[]=downloads+desc&rows=${limit}&page=1&output=json`;
    const broadData = await fetchJson(advUrl, 9000).catch(() => null);
    if (Array.isArray(broadData?.response?.docs) && broadData.response.docs.length > docs.length) {
      docs = broadData.response.docs;
    }
  }

  const provider = fmaOnly ? 'fma' : 'archive';
  const providerLabel = fmaOnly ? 'Free Music Archive' : 'Internet Archive';

  const resolved: any[] = [];
  // Fetch direct playable audio filename for top items cleanly in parallel
  const slice = docs.slice(0, Math.min(12, docs.length));
  await Promise.all(
    slice.map(async (d: any) => {
      const ident = String(d.identifier || '');
      if (!ident) return;
      try {
        const meta = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(ident)}`, 6500);
        const files: any[] = Array.isArray(meta?.files) ? meta.files : [];
        const audioFile =
          files.find((f) => typeof f.name === 'string' && /\.mp3$/i.test(f.name) && f.private !== 'true') ||
          files.find((f) => typeof f.name === 'string' && /\.(ogg|m4a|flac)$/i.test(f.name) && f.private !== 'true');
        if (!audioFile) return;

        const streamUrl = `https://archive.org/download/${encodeURIComponent(ident)}/${encodeURIComponent(audioFile.name).replace(/%2F/g, '/')}`;
        const ext = audioFile.name.split('.').pop()?.toLowerCase() || 'mp3';
        resolved.push({
          id: `${provider}:${ident}`,
          externalId: ident,
          provider,
          providerLabel,
          title: sanitizeMetadataText(meta?.metadata?.title || d.title || ident),
          artist: sanitizeMetadataText(
            Array.isArray(meta?.metadata?.creator) ? meta.metadata.creator[0] : meta?.metadata?.creator || d.creator || providerLabel
          ),
          album: sanitizeMetadataText(meta?.metadata?.collection?.[0] || providerLabel),
          durationSec: Number(audioFile.length || 0) || 0,
          fileSizeBytes: Number(audioFile.size || 0) || undefined,
          format: ext,
          artworkUrl: `https://archive.org/services/img/${encodeURIComponent(ident)}`,
          streamUrl,
          streamType: 'full',
          canDownload: true,
          downloadUrl: streamUrl,
          license: sanitizeMetadataText(meta?.metadata?.licenseurl || d.licenseurl || 'Public Domain / Open License', 180),
          sourceUrl: `https://archive.org/details/${encodeURIComponent(ident)}`,
          playCount: Number(d.downloads || 0),
          isPlayable: true,
        });
      } catch {}
    })
  );
  return resolved;
}

async function queryOpenverseAudio(q: string, page = 1, limit = 16) {
  const term = q || 'ambient';
  const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(term)}&page=${page}&page_size=${limit}`;
  const data = await fetchJson(url, 8500);
  const results = Array.isArray(data?.results) ? data.results : [];
  return results
    .filter((r: any) => typeof r.url === 'string' && isSafeExternalMediaUrl(r.url))
    .map((r: any) => ({
      id: `openverse:${r.id}`,
      externalId: String(r.id),
      provider: 'openverse',
      providerLabel: 'Openverse',
      title: sanitizeMetadataText(r.title || 'Openverse Audio'),
      artist: sanitizeMetadataText(r.creator || 'Openverse Creator'),
      album: sanitizeMetadataText(r.source || 'CC Open Audio'),
      durationSec: r.duration ? Math.round(Number(r.duration) / 1000) : 0,
      artworkUrl: r.thumbnail || '',
      streamUrl: r.url,
      streamType: 'full',
      canDownload: true,
      downloadUrl: r.url,
      format: (r.filetype || 'mp3').toLowerCase(),
      license: sanitizeMetadataText(`${(r.license || 'cc').toUpperCase()} ${r.license_version || ''} ${r.license_url || ''}`, 180),
      sourceUrl: r.foreign_landing_url || r.url,
      isPlayable: true,
    }));
}

async function queryItunes(q: string, entity: 'song' | 'album' | 'musicArtist' = 'song', limit = 18) {
  const term = q || 'top hits';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=${entity}&limit=${limit}`;
  const data = await fetchJson(url, 8000);
  const results = Array.isArray(data?.results) ? data.results : [];

  if (entity === 'musicArtist') {
    return results.map((r: any) => ({
      id: `itunes:${r.artistId}`,
      externalId: String(r.artistId),
      provider: 'itunes',
      name: sanitizeMetadataText(r.artistName),
      genre: sanitizeMetadataText(r.primaryGenreName || ''),
      artworkUrl: '',
      sourceUrl: r.artistLinkUrl || 'https://music.apple.com',
    }));
  }

  if (entity === 'album') {
    return results.map((r: any) => ({
      id: `itunes:${r.collectionId}`,
      externalId: String(r.collectionId),
      provider: 'itunes',
      name: sanitizeMetadataText(r.collectionName),
      artist: sanitizeMetadataText(r.artistName),
      artworkUrl: String(r.artworkUrl100 || '').replace('100x100', '600x600'),
      trackCount: Number(r.trackCount || 0),
      genre: sanitizeMetadataText(r.primaryGenreName || ''),
      sourceUrl: r.collectionViewUrl || 'https://music.apple.com',
    }));
  }

  return results.map((r: any) => ({
    id: `itunes:${r.trackId}`,
    externalId: String(r.trackId),
    provider: 'itunes',
    providerLabel: 'Apple iTunes',
    title: sanitizeMetadataText(r.trackName || r.collectionName),
    artist: sanitizeMetadataText(r.artistName),
    artistId: r.artistId ? `itunes:${r.artistId}` : undefined,
    album: sanitizeMetadataText(r.collectionName || ''),
    genre: sanitizeMetadataText(r.primaryGenreName || ''),
    durationSec: 30,
    artworkUrl: String(r.artworkUrl100 || '').replace('100x100', '600x600'),
    streamUrl: r.previewUrl && isSafeExternalMediaUrl(r.previewUrl) ? r.previewUrl : '',
    streamType: r.previewUrl ? 'preview-30s' : 'metadata-only',
    canDownload: false,
    license: 'Apple iTunes 30s Preview (Stream Only)',
    sourceUrl: r.trackViewUrl || 'https://music.apple.com',
    isPlayable: Boolean(r.previewUrl),
  }));
}

async function queryRadioBrowser(q: string, tag = '', limit = 24) {
  let url = `https://de1.api.radio-browser.info/json/stations/topvote/${limit}`;
  if (tag) {
    url = `https://de1.api.radio-browser.info/json/stations/bytag/${encodeURIComponent(tag)}?hidebroken=true&order=votes&reverse=true&limit=${limit}`;
  } else if (q) {
    url = `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(q)}&hidebroken=true&order=votes&reverse=true&limit=${limit}`;
  }
  const data = await fetchJson(url, 8000);
  const rows = Array.isArray(data) ? data : [];
  return rows
    .filter((st: any) => typeof (st.url_resolved || st.url) === 'string' && isSafeExternalMediaUrl(st.url_resolved || st.url))
    .map((st: any) => ({
      id: `radiobrowser:${st.stationuuid}`,
      externalId: String(st.stationuuid),
      provider: 'radiobrowser',
      providerLabel: 'Radio Browser',
      title: sanitizeMetadataText(st.name || 'Live Radio'),
      artist: sanitizeMetadataText([st.country, st.language].filter(Boolean).join(' · ') || 'Internet Radio'),
      album: sanitizeMetadataText(st.tags || 'Live Broadcast', 100),
      genre: sanitizeMetadataText((st.tags || '').split(',')[0] || 'Radio'),
      durationSec: 0,
      artworkUrl: st.favicon && isSafeExternalMediaUrl(st.favicon) ? st.favicon : '',
      streamUrl: st.url_resolved || st.url,
      streamType: 'live-radio',
      canDownload: false,
      codec: sanitizeMetadataText(st.codec || 'MP3'),
      bitrateKbps: Number(st.bitrate || 0),
      country: sanitizeMetadataText(st.country || ''),
      votes: Number(st.votes || 0),
      license: 'Live Public Internet Radio Broadcast',
      sourceUrl: st.homepage && isSafeExternalMediaUrl(st.homepage) ? st.homepage : st.url_resolved || st.url,
      isPlayable: true,
    }));
}

async function queryJamendo(q: string, clientId: string, limit = 16) {
  if (!clientId) {
    return {
      items: [],
      requiresApiKey: true,
      message: 'Jamendo Client ID not configured. Add JAMENDO_CLIENT_ID in .env or .env.local on the server to unlock Jamendo catalog.',
    };
  }
  const searchParam = q ? `&namesearch=${encodeURIComponent(q)}` : '&order=popularity_total';
  const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}&format=json&limit=${limit}&include=musicinfo+licenses&audioformat=mp32${searchParam}`;
  const data = await fetchJson(url, 8000);
  const rows = Array.isArray(data?.results) ? data.results : [];
  const items = rows.map((r: any) => ({
    id: `jamendo:${r.id}`,
    externalId: String(r.id),
    provider: 'jamendo',
    providerLabel: 'Jamendo',
    title: sanitizeMetadataText(r.name),
    artist: sanitizeMetadataText(r.artist_name),
    artistId: r.artist_id ? `jamendo:${r.artist_id}` : undefined,
    album: sanitizeMetadataText(r.album_name || 'Jamendo Single'),
    genre: sanitizeMetadataText(r.musicinfo?.tags?.genres?.[0] || ''),
    durationSec: Number(r.duration || 0),
    artworkUrl: r.album_image || r.image || '',
    streamUrl: r.audio || '',
    streamType: r.audio ? 'full' : 'unavailable',
    canDownload: Boolean(r.audiodownload_allowed && r.audiodownload),
    downloadUrl: r.audiodownload_allowed && r.audiodownload ? r.audiodownload : undefined,
    license: sanitizeMetadataText(r.license_ccurl || 'Jamendo Standard / CC License', 180),
    sourceUrl: r.shareurl || 'https://www.jamendo.com',
    isPlayable: Boolean(r.audio),
  }));
  return { items, requiresApiKey: false };
}

async function queryYouTube(q: string, apiKey: string, limit = 12) {
  if (!apiKey) {
    return {
      items: [],
      requiresApiKey: true,
      message: 'YouTube Data API v3 Key not configured. Add YOUTUBE_API_KEY in .env or .env.local on the server to search official embedded YouTube Music videos.',
    };
  }
  const term = q || 'live acoustic session music';
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=${limit}&q=${encodeURIComponent(term)}&key=${encodeURIComponent(apiKey)}`;
  const data = await fetchJson(url, 8000);
  const rows = Array.isArray(data?.items) ? data.items : [];
  const items = rows
    .filter((it: any) => it.id?.videoId)
    .map((it: any) => ({
      id: `youtube:${it.id.videoId}`,
      externalId: String(it.id.videoId),
      provider: 'youtube',
      providerLabel: 'YouTube Music',
      title: sanitizeMetadataText(it.snippet?.title || 'YouTube Track'),
      artist: sanitizeMetadataText(it.snippet?.channelTitle || 'Artist'),
      album: sanitizeMetadataText(it.snippet?.channelTitle || 'YouTube Music'),
      durationSec: 0,
      artworkUrl: it.snippet?.thumbnails?.high?.url || it.snippet?.thumbnails?.medium?.url || '',
      streamUrl: `https://www.youtube.com/watch?v=${it.id.videoId}`,
      streamType: 'embed',
      canDownload: false,
      license: 'YouTube Music',
      sourceUrl: `https://www.youtube.com/watch?v=${it.id.videoId}`,
      isPlayable: true,
    }));
  return { items, requiresApiKey: false };
}

const YOUTUBE_MUSIC_RSS_CHANNELS = [
  { id: 'q-Fj5jknLsUf-MWSy4_brA', label: 'T-Series Music' },
  { id: 'e4LM_eKc9ywRmVuBm5pjQg', label: 'Atlantic Records' },
  { id: '_aEa8K-EOJ3D6gOs7HcyNg', label: 'NCS Releases' },
  { id: 'SJ4gkVC6NrvII8umztf0Ow', label: 'Lofi Girl' },
];

function decodeXmlEntities(raw: string): string {
  return String(raw || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

/** Fetches official YouTube public UULF (long-form music videos only) XML feeds with ZERO API key. */
async function queryYouTubeMusicRssFeeds(q = '', limitPerChannel = 6) {
  const cacheKey = 'yt:rss:feeds';
  let allItems: any[] | null = getCache(cacheKey);
  if (!allItems) {
    const fetched = await Promise.all(
      YOUTUBE_MUSIC_RSS_CHANNELS.map(async (ch) => {
        try {
          const res = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${ch.id}`, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(9000),
          });
          if (!res.ok) return [];
          const xml = await res.text();
          const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, limitPerChannel);
          return entries
            .map((m) => {
              const block = m[1];
              const vid = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim() || '';
              if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) return null;
              const title = sanitizeMetadataText(decodeXmlEntities(block.match(/<title>([^<]+)<\/title>/)?.[1] || 'YouTube Track'));
              const author = sanitizeMetadataText(decodeXmlEntities(block.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1] || ch.label));
              return {
                id: `youtube:${vid}`,
                externalId: vid,
                provider: 'youtube',
                providerLabel: 'YouTube Music',
                title,
                artist: author,
                album: ch.label,
                durationSec: 0,
                artworkUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                streamUrl: `https://www.youtube.com/watch?v=${vid}`,
                streamType: 'embed',
                canDownload: false,
                license: 'YouTube Music',
                sourceUrl: `https://www.youtube.com/watch?v=${vid}`,
                isPlayable: true,
              };
            })
            .filter(Boolean);
        } catch {
          return [];
        }
      })
    );
    allItems = fetched.flat();
    if (allItems.length > 0) setCache(cacheKey, allItems, 300_000);
  }
  const ql = q.toLowerCase().trim();
  if (!ql) return allItems;
  return allItems.filter((it) => `${it.title} ${it.artist} ${it.album}`.toLowerCase().includes(ql));
}

async function querySpotifyApi(q: string, kind: 'tracks' | 'artists' | 'albums' | 'playlists', token: string) {
  if (!token) return { items: [], requiresAuth: true };
  const sType = kind === 'artists' ? 'artist' : kind === 'albums' ? 'album' : kind === 'playlists' ? 'playlist' : 'track';
  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(q || 'top hits')}&type=${sType}&limit=16`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) {
    const rawErr = await res.text().catch(() => '');
    let detail = rawErr;
    try {
      const parsedErr = JSON.parse(rawErr);
      detail = parsedErr?.error?.message || rawErr;
    } catch {}
    const cleanDetail = sanitizeMetadataText(String(detail || '').slice(0, 240));
    throw new Error(cleanDetail ? `Spotify HTTP ${res.status}: ${cleanDetail}` : `Spotify HTTP ${res.status}`);
  }
  const data = await res.json();

  if (kind === 'artists') {
    return {
      requiresAuth: false,
      items: (data?.artists?.items || []).map((a: any) => ({
        id: `spotify:${a.id}`,
        externalId: a.uri || a.id,
        provider: 'spotify',
        name: sanitizeMetadataText(a.name),
        artworkUrl: a.images?.[0]?.url || '',
        followers: Number(a.followers?.total || 0),
        sourceUrl: a.external_urls?.spotify || 'https://open.spotify.com',
      })),
    };
  }
  if (kind === 'albums') {
    return {
      requiresAuth: false,
      items: (data?.albums?.items || []).map((al: any) => ({
        id: `spotify:${al.id}`,
        externalId: String(al.id),
        provider: 'spotify',
        name: sanitizeMetadataText(al.name),
        artist: sanitizeMetadataText((al.artists || []).map((x: any) => x.name).join(', ')),
        artworkUrl: al.images?.[0]?.url || '',
        trackCount: Number(al.total_tracks || 0),
        sourceUrl: al.external_urls?.spotify || 'https://open.spotify.com',
      })),
    };
  }
  if (kind === 'playlists') {
    return {
      requiresAuth: false,
      items: (data?.playlists?.items || []).filter(Boolean).map((p: any) => ({
        id: `spotify:${p.id}`,
        externalId: String(p.id),
        provider: 'spotify',
        name: sanitizeMetadataText(p.name),
        description: sanitizeMetadataText(p.description || ''),
        creator: sanitizeMetadataText(p.owner?.display_name || 'Spotify'),
        artworkUrl: p.images?.[0]?.url || '',
        trackCount: Number(p.tracks?.total || 0),
        sourceUrl: p.external_urls?.spotify || 'https://open.spotify.com',
      })),
    };
  }

  return {
    requiresAuth: false,
    items: (data?.tracks?.items || []).map((t: any) => ({
      id: `spotify:${t.id}`,
      externalId: t.uri || `spotify:track:${t.id}`,
      provider: 'spotify',
      providerLabel: 'Spotify',
      title: sanitizeMetadataText(t.name),
      artist: sanitizeMetadataText((t.artists || []).map((x: any) => x.name).join(', ') || 'Spotify Artist'),
      album: sanitizeMetadataText(t.album?.name || ''),
      durationSec: Math.round(Number(t.duration_ms || 0) / 1000),
      artworkUrl: t.album?.images?.[0]?.url || '',
      streamUrl: t.uri || `https://open.spotify.com/track/${t.id}`,
      streamType: 'sdk-player',
      canDownload: false,
      license: 'Spotify Catalog',
      sourceUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
      isPlayable: true,
    })),
  };
}

async function queryTidalApi(q: string, token: string) {
  if (!token) return { items: [], requiresAuth: true };
  const term = q || 'top hits';
  const url = `https://openapi.tidal.com/v2/searchresults/${encodeURIComponent(term)}/relationships/tracks?countryCode=US&include=tracks,tracks.artists,tracks.albums`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.api+json' },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`TIDAL HTTP ${res.status}`);
  const json = await res.json();
  const included: any[] = Array.isArray(json?.included) ? json.included : [];
  const byKey = new Map<string, any>();
  for (const inc of included) byKey.set(`${inc.type}:${inc.id}`, inc);

  const trackRefs: any[] = Array.isArray(json?.data) ? json.data : [];
  const items = trackRefs
    .map((ref) => byKey.get(`tracks:${ref.id}`) || ref)
    .filter((tr) => tr && tr.id)
    .slice(0, 15)
    .map((tr: any) => {
      const attr = tr.attributes || {};
      const artistId = tr.relationships?.artists?.data?.[0]?.id;
      const albumId = tr.relationships?.albums?.data?.[0]?.id;
      const artistName = artistId ? byKey.get(`artists:${artistId}`)?.attributes?.name : '';
      const albumObj = albumId ? byKey.get(`albums:${albumId}`)?.attributes : null;
      const cover = albumObj?.imageLinks?.[0]?.href || '';
      return {
        id: `tidal:${tr.id}`,
        externalId: String(tr.id),
        provider: 'tidal',
        providerLabel: 'TIDAL',
        title: sanitizeMetadataText(attr.title || `TIDAL Track ${tr.id}`),
        artist: sanitizeMetadataText(artistName || 'TIDAL Artist'),
        album: sanitizeMetadataText(albumObj?.title || 'TIDAL Hi-Res'),
        durationSec: 0,
        artworkUrl: cover && isSafeExternalMediaUrl(cover) ? cover : '',
        streamUrl: `https://embed.tidal.com/tracks/${encodeURIComponent(tr.id)}`,
        streamType: 'embed',
        canDownload: false,
        license: 'TIDAL Catalog',
        sourceUrl: `https://tidal.com/browse/track/${encodeURIComponent(tr.id)}`,
        isPlayable: true,
      };
    });
  return { items, requiresAuth: false };
}

export function playProxyPlugin(): Plugin {
  return {
    name: 'vite-plugin-play-proxy',
    configureServer(server) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const rawUrl = req.url || '';
        if (!rawUrl.startsWith('/api/play/')) return next();

        const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, { methods: 'GET, POST, OPTIONS' });
        if (cors.handled) return;

        const ip = masterNetworkShield.getClientIp(req);
        const rate = masterNetworkShield.checkRateLimit(`play:${ip}`, 150, 60_000);
        if (!rate.allowed) {
          res.statusCode = 429;
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ ok: false, error: 'Rate limit exceeded' }));
        }

        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const pathname = parsedUrl.pathname;
        const playEnv = loadPlayEnv(server.config.root);

        const jamendoClientId = playEnv.jamendoClientId;
        const youtubeApiKey = playEnv.youtubeApiKey;
        const userSpotifyToken = String(req.headers['x-spotify-token'] || '').trim();
        const appleMusicAuthorized = req.headers['x-apple-music-auth'] === '1';
        const userTidalToken = String(req.headers['x-tidal-token'] || '').trim();

        // 1. Safe Audio / Radio CORS Relay (GET /api/play/stream?url=...)
        if (pathname === '/api/play/stream' && req.method === 'GET') {
          const target = parsedUrl.searchParams.get('url') || '';
          try {
            await masterNetworkShield.assertSafeExternalUrl(target);
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: 'Invalid or blocked external media URL' }));
          }
          try {
            const headers: Record<string, string> = { 'User-Agent': UA };
            if (req.headers.range) headers['Range'] = String(req.headers.range);

            const targetHost = new URL(target).hostname.toLowerCase();
            if (targetHost === 'ccmixter.org' || targetHost.endsWith('.ccmixter.org')) {
              headers['Referer'] = 'https://ccmixter.org/';
              return await new Promise<void>((resolve) => {
                const upReq = https.get(target, { headers, maxHeaderSize: 131072, timeout: 15000 }, (upRes) => {
                  const sc = upRes.statusCode || 502;
                  if (sc >= 400 && sc !== 206) {
                    upRes.resume();
                    res.statusCode = sc;
                    res.end();
                    return resolve();
                  }
                  const ct = String(upRes.headers['content-type'] || 'audio/mpeg').toLowerCase();
                  if (!/^(audio\/|video\/|application\/(vnd\.apple\.mpegurl|x-mpegurl|ogg|octet-stream))/.test(ct)) {
                    upRes.resume();
                    res.statusCode = 415;
                    res.end('Upstream MIME type not permitted for media relay');
                    return resolve();
                  }
                  res.statusCode = sc;
                  res.setHeader('Content-Type', ct);
                  res.setHeader('Cache-Control', 'no-store');
                  if (upRes.headers['accept-ranges']) res.setHeader('Accept-Ranges', upRes.headers['accept-ranges']);
                  if (upRes.headers['content-length']) res.setHeader('Content-Length', upRes.headers['content-length']);
                  if (upRes.headers['content-range']) res.setHeader('Content-Range', upRes.headers['content-range']);
                  upRes.on('end', resolve);
                  upRes.on('error', () => { if (!res.writableEnded) res.end(); resolve(); });
                  upRes.pipe(res);
                });
                upReq.on('timeout', () => {
                  upReq.destroy();
                  if (!res.headersSent) { res.statusCode = 504; res.end('Upstream media timeout'); }
                  resolve();
                });
                upReq.on('error', () => {
                  if (!res.headersSent) { res.statusCode = 502; res.end('Stream relay error'); }
                  resolve();
                });
              });
            }

            const upstream = await masterNetworkShield.safeFetch(target, {
              headers,
              signal: AbortSignal.timeout(15000),
            }, { maxRedirects: 2 });
            if (!upstream.ok && upstream.status !== 206) {
              res.statusCode = upstream.status || 502;
              return res.end();
            }

            const ct = (upstream.headers.get('content-type') || 'audio/mpeg').toLowerCase();
            if (!/^(audio\/|video\/|application\/(vnd\.apple\.mpegurl|x-mpegurl|ogg|octet-stream))/.test(ct)) {
              res.statusCode = 415;
              return res.end('Upstream MIME type not permitted for media relay');
            }

            res.statusCode = upstream.status;
            res.setHeader('Content-Type', ct);
            res.setHeader('Cache-Control', 'no-store');
            const acceptRanges = upstream.headers.get('accept-ranges');
            const contentLength = upstream.headers.get('content-length');
            const contentRange = upstream.headers.get('content-range');
            if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
            if (contentLength) res.setHeader('Content-Length', contentLength);
            if (contentRange) res.setHeader('Content-Range', contentRange);

            if (!upstream.body) return res.end();
            const nodeStream = Readable.fromWeb(upstream.body as any);
            nodeStream.on('error', () => {
              if (!res.writableEnded) res.end();
            });
            return nodeStream.pipe(res);
          } catch {
            res.statusCode = 502;
            return res.end('Stream relay timeout');
          }
        }

        res.setHeader('Content-Type', 'application/json');

        // 2. GET /api/play/capabilities
        if (pathname === '/api/play/capabilities' && req.method === 'GET') {
          const spotifyReady = Boolean(userSpotifyToken || (playEnv.spotifyClientId && playEnv.spotifyClientSecret));
          const appleReady = Boolean(appleMusicAuthorized || playEnv.appleMusicDevToken);
          const tidalReady = Boolean(userTidalToken || (playEnv.tidalClientId && playEnv.tidalClientSecret));
          return res.end(
            JSON.stringify({
              ok: true,
              envStatus: {
                YOUTUBE_API_KEY: Boolean(youtubeApiKey),
                JAMENDO_CLIENT_ID: Boolean(jamendoClientId),
                SPOTIFY_CLIENT_ID: Boolean(playEnv.spotifyClientId),
                SPOTIFY_CLIENT_SECRET: Boolean(playEnv.spotifyClientSecret),
                APPLE_MUSIC_DEV_TOKEN: Boolean(playEnv.appleMusicDevToken),
                TIDAL_CLIENT_ID: Boolean(playEnv.tidalClientId),
                TIDAL_CLIENT_SECRET: Boolean(playEnv.tidalClientSecret),
              },
              oauthClients: {
                spotifyClientId: playEnv.spotifyClientId,
                tidalClientId: playEnv.tidalClientId,
                hasAppleMusicToken: Boolean(playEnv.appleMusicDevToken),
              },
              providers: {
                audius: { id: 'audius', available: true, requiresApiKey: false, streamType: 'full', supportsPlaylists: true, canDownload: false },
                ccmixter: { id: 'ccmixter', available: true, requiresApiKey: false, streamType: 'full', supportsPlaylists: false, canDownload: true },
                jamendo: { id: 'jamendo', available: Boolean(jamendoClientId), requiresApiKey: !jamendoClientId, streamType: 'full', canDownload: true },
                archive: { id: 'archive', available: true, requiresApiKey: false, streamType: 'full', canDownload: true },
                fma: { id: 'fma', available: true, requiresApiKey: false, streamType: 'full', canDownload: true },
                openverse: { id: 'openverse', available: true, requiresApiKey: false, streamType: 'full', canDownload: true },
                somafm: { id: 'somafm', available: true, requiresApiKey: false, streamType: 'live-radio', canDownload: false },
                radiobrowser: { id: 'radiobrowser', available: true, requiresApiKey: false, streamType: 'live-radio', canDownload: false },
                deezer: { id: 'deezer', available: true, requiresApiKey: false, streamType: 'preview-30s', canDownload: false },
                youtube: { id: 'youtube', available: true, requiresApiKey: !youtubeApiKey, streamType: 'embed', canDownload: false },
                spotify: { id: 'spotify', available: spotifyReady, requiresApiKey: !spotifyReady, streamType: 'sdk-player', canDownload: false },
                applemusic: { id: 'applemusic', available: appleReady, requiresApiKey: !appleReady, streamType: 'sdk-player', canDownload: false },
                tidal: { id: 'tidal', available: tidalReady, requiresApiKey: !tidalReady, streamType: 'embed', canDownload: false },
                itunes: { id: 'itunes', available: true, requiresApiKey: false, streamType: 'preview-30s', canDownload: false },
              },
            })
          );
        }

        // 2b. POST /api/play/musickit-init (Authenticated capability/session required — never leaks token to public/cross-site callers)
        if (pathname === '/api/play/musickit-init' && req.method === 'POST') {
          const auth = await masterApiShield.verifyRequestAuth(req);
          if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
            res.statusCode = 401;
            return res.end(JSON.stringify({ ok: false, error: 'Authentication required for MusicKit initialization' }));
          }
          if (!playEnv.appleMusicDevToken) {
            res.statusCode = 404;
            return res.end(JSON.stringify({ ok: false, error: 'APPLE_MUSIC_DEV_TOKEN not configured in .env or .env.local' }));
          }
          return res.end(JSON.stringify({ ok: true, developerToken: playEnv.appleMusicDevToken }));
        }

        // 3. GET /api/play/home?mood=... (Spotify/YT Music-style Rich Auto-Populated Catalog)
        if (pathname === '/api/play/home' && req.method === 'GET') {
          const rawMood = (parsedUrl.searchParams.get('mood') || '').trim();
          const hasJamendo = Boolean(jamendoClientId);
          const cacheKey = `play:home:${rawMood || 'all'}:${hasJamendo ? 'jm' : 'nojm'}`;
          const cached = getCache(cacheKey);
          if (cached) return res.end(JSON.stringify({ ...cached, cached: true }));

          const moodQuery = rawMood || 'chill';
          // Two gentle waves prevent concurrent TLS socket spikes so every catalog populates reliably
          const [
            audiusTracks,
            undergroundTracks,
            jamendoRes,
            ccmixterTracks,
            audiusPlaylists,
            somaChannels,
            deezerCharts,
          ] = await Promise.all([
            queryAudius('', 'trending', 14, rawMood).catch(() => []),
            queryAudius('', 'underground', 10).catch(() => []),
            jamendoClientId ? queryJamendo(rawMood || '', jamendoClientId, 12).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
            queryCcMixter(moodQuery, 8).catch(() => []),
            queryAudius('', 'playlists', 8).catch(() => []),
            querySomaFM('', 16).catch(() => []),
            queryDeezerCharts(12).catch(() => ({ tracks: [], artists: [], albums: [], playlists: [] })),
          ]);

          const [
            archiveTracks,
            fmaTracks,
            openverseTracks,
            radioStations,
            freshReleases,
            itunesHot,
            youtubeFeeds,
          ] = await Promise.all([
            queryInternetArchive(rawMood || 'jazz OR piano OR acoustic', false, 8).catch(() => []),
            queryInternetArchive(rawMood || 'ambient OR instrumental', true, 8).catch(() => []),
            queryOpenverseAudio(rawMood || 'electronic synth', 1, 6).catch(() => []),
            queryRadioBrowser('', '', 10).catch(() => []),
            queryListenBrainzFresh(10).catch(() => []),
            queryItunes('top global hits', 'song', 8).catch(() => []),
            queryYouTubeMusicRssFeeds('', 5).catch(() => []),
          ]);

          const payload = {
            ok: true,
            mood: rawMood || 'All',
            audiusTracks,
            undergroundTracks,
            jamendoTracks: jamendoRes.items || [],
            ccmixterTracks,
            audiusPlaylists,
            archiveTracks,
            fmaTracks,
            openverseTracks,
            somaChannels,
            radioStations,
            deezerCharts,
            freshReleases,
            itunesHot,
            youtubeFeeds,
          };
          if (audiusTracks.length > 0 && somaChannels.length > 0 && deezerCharts.artists.length > 0) {
            setCache(cacheKey, payload, 180_000);
          }
          return res.end(JSON.stringify(payload));
        }

        // 4. GET /api/play/search?q=...&provider=all|...&type=tracks|artists|albums|playlists|radio&page=1&fullOnly=1
        if (pathname === '/api/play/search' && req.method === 'GET') {
          const q = (parsedUrl.searchParams.get('q') || '').trim();
          const provider = (parsedUrl.searchParams.get('provider') || 'all').toLowerCase();
          const type = (parsedUrl.searchParams.get('type') || 'tracks').toLowerCase();
          const page = Math.max(1, Number(parsedUrl.searchParams.get('page') || 1));
          const fullOnly = parsedUrl.searchParams.get('fullOnly') === '1';
          const audioOnly = parsedUrl.searchParams.get('audioOnly') === '1';

          const activeSpotifyToken = userSpotifyToken || (await resolveSpotifyServerToken(playEnv.spotifyClientId, playEnv.spotifyClientSecret));
          const activeTidalToken = userTidalToken || (await resolveTidalServerToken(playEnv.tidalClientId, playEnv.tidalClientSecret));
          const hasUserTokens = Boolean(userSpotifyToken || userTidalToken || activeSpotifyToken || activeTidalToken || playEnv.appleMusicDevToken);
          const cacheKey = `search:${provider}:${type}:${q}:${page}:${fullOnly ? 'full' : 'all'}:${audioOnly ? 'ao' : 'av'}`;
          const cached = hasUserTokens ? null : getCache(cacheKey);
          if (cached) return res.end(JSON.stringify({ ...cached, cached: true }));

          const warnings: string[] = [];
          let tracks: any[] = [];
          let artists: any[] = [];
          let albums: any[] = [];
          let playlists: any[] = [];
          let stations: any[] = [];

          const tasks: Promise<void>[] = [];

          if ((provider === 'all' || provider === 'audius') && type !== 'radio') {
            tasks.push(
              (async () => {
                try {
                  if (type === 'artists') artists.push(...(await queryAudius(q || 'electronic', 'artists', 12)));
                  else if (type === 'playlists') playlists.push(...(await queryAudius(q, 'playlists', 12)));
                  else tracks.push(...(await queryAudius(q || 'electronic', q ? 'tracks' : 'trending', 16)));
                } catch {}
              })()
            );
          }

          if ((provider === 'all' || provider === 'ccmixter') && type === 'tracks') {
            tasks.push(
              queryCcMixter(q || 'chill', 12)
                .then((r) => { tracks.push(...r); })
                .catch(() => {})
            );
          }

          if ((provider === 'all' || provider === 'archive') && type === 'tracks') {
            tasks.push(
              queryInternetArchive(q || 'music', false, 12)
                .then((r) => { tracks.push(...r); })
                .catch(() => {})
            );
          }

          if ((provider === 'all' || provider === 'fma') && type === 'tracks') {
            tasks.push(
              queryInternetArchive(q || 'instrumental', true, 12)
                .then((r) => { tracks.push(...r); })
                .catch(() => {})
            );
          }

          if ((provider === 'all' || provider === 'openverse') && type === 'tracks') {
            tasks.push(
              queryOpenverseAudio(q || 'acoustic', page, 12)
                .then((r) => { tracks.push(...r); })
                .catch(() => {})
            );
          }

          const skipPreviewsInFullMode = fullOnly && provider === 'all' && type === 'tracks';

          if ((provider === 'all' || provider === 'deezer') && type !== 'radio' && !(skipPreviewsInFullMode && type === 'tracks')) {
            tasks.push(
              (async () => {
                try {
                  if (type === 'artists') artists.push(...(await queryDeezer(q || 'pop', 'artists', 12)));
                  else if (type === 'albums') albums.push(...(await queryDeezer(q || 'hits', 'albums', 12)));
                  else if (type === 'playlists') playlists.push(...(await queryDeezer(q || 'hits', 'playlists', 12)));
                  else tracks.push(...(await queryDeezer(q || 'top', 'tracks', 12)));
                } catch {}
              })()
            );
          }

          if ((provider === 'all' || provider === 'itunes') && type !== 'radio' && type !== 'playlists' && !skipPreviewsInFullMode) {
            tasks.push(
              (async () => {
                try {
                  if (type === 'artists') artists.push(...(await queryItunes(q || 'pop', 'musicArtist', 12)));
                  else if (type === 'albums') albums.push(...(await queryItunes(q || 'hits', 'album', 12)));
                  else tracks.push(...(await queryItunes(q || 'chill', 'song', 10)));
                } catch {}
              })()
            );
          }

          if ((provider === 'all' || provider === 'somafm') && (type === 'radio' || provider === 'somafm')) {
            tasks.push(
              querySomaFM(q, 24)
                .then((r) => { stations.push(...r); })
                .catch(() => {})
            );
          }

          if ((provider === 'all' || provider === 'radiobrowser') && (type === 'radio' || provider === 'radiobrowser')) {
            tasks.push(
              queryRadioBrowser(q, '', 20)
                .then((r) => { stations.push(...r); })
                .catch(() => {})
            );
          }

          if ((provider === 'jamendo' || (provider === 'all' && jamendoClientId)) && type === 'tracks') {
            tasks.push(
              queryJamendo(q, jamendoClientId, 16).then((r) => {
                tracks.push(...r.items);
                if (r.message && provider === 'jamendo') warnings.push(r.message);
              }).catch(() => {})
            );
          }

          if ((provider === 'youtube' || (provider === 'all' && youtubeApiKey && !audioOnly)) && type === 'tracks') {
            tasks.push(
              (async () => {
                if (youtubeApiKey) {
                  await queryYouTube(q, youtubeApiKey, 12).then((r) => {
                    tracks.push(...r.items);
                  }).catch(() => {});
                } else {
                  const rssHits = await queryYouTubeMusicRssFeeds(q, 8).catch(() => []);
                  tracks.push(...rssHits);
                  warnings.push('Showing official YouTube Channel Feeds. Configure YOUTUBE_API_KEY in .env / .env.local on the server to unlock universal YouTube search.');
                }
              })()
            );
          }

          if ((provider === 'spotify' || (provider === 'all' && activeSpotifyToken)) && type !== 'radio') {
            tasks.push(
              (async () => {
                if (!activeSpotifyToken) {
                  if (provider === 'spotify') warnings.push('Configure SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET in .env / .env.local (or connect your account) to search Spotify.');
                  return;
                }
                try {
                  const kind = type === 'artists' ? 'artists' : type === 'albums' ? 'albums' : type === 'playlists' ? 'playlists' : 'tracks';
                  const sp = await querySpotifyApi(q, kind, activeSpotifyToken);
                  if (kind === 'artists') artists.push(...sp.items);
                  else if (kind === 'albums') albums.push(...sp.items);
                  else if (kind === 'playlists') playlists.push(...sp.items);
                  else tracks.push(...sp.items);
                } catch (e: any) {
                  if (provider === 'spotify') warnings.push(e?.message || 'Spotify server token/session unavailable.');
                }
              })()
            );
          }

          if ((provider === 'applemusic' || (provider === 'all' && playEnv.appleMusicDevToken)) && type === 'tracks') {
            tasks.push(
              (async () => {
                if (!playEnv.appleMusicDevToken) {
                  if (provider === 'applemusic') warnings.push('Configure APPLE_MUSIC_DEV_TOKEN in .env / .env.local on the server to search Apple Music catalog.');
                  return;
                }
                const amTracks = await queryAppleMusicCatalogServer(q, playEnv.appleMusicDevToken).catch(() => []);
                tracks.push(...amTracks);
              })()
            );
          }

          if ((provider === 'tidal' || (provider === 'all' && activeTidalToken)) && type === 'tracks') {
            tasks.push(
              (async () => {
                if (!activeTidalToken) {
                  if (provider === 'tidal') warnings.push('Configure TIDAL_CLIENT_ID & TIDAL_CLIENT_SECRET in .env / .env.local (or connect your account) to search TIDAL.');
                  return;
                }
                try {
                  const td = await queryTidalApi(q, activeTidalToken);
                  tracks.push(...td.items);
                } catch (e: any) {
                  if (provider === 'tidal') warnings.push(e?.message || 'TIDAL server token/session unavailable.');
                }
              })()
            );
          }

          await Promise.all(tasks);

          // Rank full-length playable tracks & official SDK/Embed songs first, 30s previews last
          const rankTrack = (t: any) => {
            if (!t.isPlayable && t.streamType === 'unavailable') return 99;
            if (t.streamType === 'preview-30s') return 50;
            if (t.streamType === 'live-radio') return 40;
            if (t.streamType === 'sdk-player') return 1;
            if (t.streamType === 'embed') return 15;
            if (t.streamType === 'full') {
              const dur = Number(t.durationSec || 0);
              const isShortClip = dur > 0 && dur < 25;
              if (isShortClip) return 30;
              if (t.provider === 'audius' || t.provider === 'jamendo' || t.provider === 'ccmixter') return 0;
              if (t.provider === 'fma' || t.provider === 'archive') return 5;
              return 10;
            }
            return 60;
          };
          tracks.sort((a, b) => rankTrack(a) - rankTrack(b));
          if (audioOnly && provider === 'all' && type === 'tracks') {
            tracks = tracks.filter((t) => t.provider !== 'youtube' && t.streamType !== 'embed');
          }
          if (fullOnly && provider === 'all' && type === 'tracks') {
            tracks = tracks.filter((t) => t.streamType === 'full' || t.streamType === 'embed' || t.streamType === 'sdk-player');
          }

          const payload = { ok: true, q, provider, type, page, fullOnly, tracks, artists, albums, playlists, stations, warnings };
          if (!hasUserTokens) setCache(cacheKey, payload, 90_000);
          return res.end(JSON.stringify(payload));
        }

        // 4b. GET /api/play/youtube-url?url=... (Resolves valid YouTube link for Official IFrame Embed)
        if (pathname === '/api/play/youtube-url' && req.method === 'GET') {
          const rawLink = parsedUrl.searchParams.get('url') || '';
          const vid = extractYouTubeVideoId(rawLink);
          if (!vid) {
            res.statusCode = 400;
            return res.end(JSON.stringify({ ok: false, error: 'Invalid YouTube / YouTube Music URL or 11-char Video ID' }));
          }
          const canonical = `https://www.youtube.com/watch?v=${vid}`;
          let title = `YouTube Official Track (${vid})`;
          let artist = 'YouTube Music';
          let artworkUrl = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          try {
            const oe = await fetchJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(canonical)}&format=json`, 4500);
            if (oe?.title) title = sanitizeMetadataText(oe.title);
            if (oe?.author_name) artist = sanitizeMetadataText(oe.author_name);
            if (oe?.thumbnail_url && isSafeExternalMediaUrl(oe.thumbnail_url)) artworkUrl = oe.thumbnail_url;
          } catch {}
          return res.end(
            JSON.stringify({
              ok: true,
              track: {
                id: `youtube:${vid}`,
                externalId: vid,
                provider: 'youtube',
                providerLabel: 'YouTube Music',
                title,
                artist,
                album: artist || 'YouTube Music',
                durationSec: 0,
                artworkUrl,
                streamUrl: canonical,
                streamType: 'embed',
                canDownload: false,
                license: 'YouTube Music',
                sourceUrl: canonical,
                isPlayable: true,
              },
            })
          );
        }

        // 5. GET /api/play/artist?provider=audius|deezer&id=...
        if (pathname === '/api/play/artist' && req.method === 'GET') {
          const rawId = parsedUrl.searchParams.get('id') || '';
          const provider = (parsedUrl.searchParams.get('provider') || (rawId.startsWith('deezer:') ? 'deezer' : 'audius')).toLowerCase();
          const id = rawId.replace(/^(audius|deezer):/, '');
          if (!id) return res.end(JSON.stringify({ ok: false, tracks: [] }));
          try {
            if (provider === 'deezer') {
              const [artistInfo, topData] = await Promise.all([
                fetchJson(`https://api.deezer.com/artist/${encodeURIComponent(id)}`, 8000).catch(() => null),
                fetchJson(`https://api.deezer.com/artist/${encodeURIComponent(id)}/top?limit=25`, 8000),
              ]);
              return res.end(
                JSON.stringify({
                  ok: true,
                  artist: artistInfo
                    ? {
                        id: `deezer:${artistInfo.id}`,
                        externalId: String(artistInfo.id),
                        provider: 'deezer',
                        name: sanitizeMetadataText(artistInfo.name),
                        artworkUrl: artistInfo.picture_xl || artistInfo.picture_big || '',
                        followers: Number(artistInfo.nb_fan || 0),
                        sourceUrl: artistInfo.link || `https://www.deezer.com/artist/${id}`,
                      }
                    : null,
                  tracks: (topData?.data || []).map(mapDeezerTrack),
                })
              );
            }
            const host = await resolveAudiusHost();
            const [userRes, tracksRes] = await Promise.all([
              fetchJson(`${host}/v1/users/${encodeURIComponent(id)}?app_name=MasterCloudPlay`).catch(() => null),
              fetchJson(`${host}/v1/users/${encodeURIComponent(id)}/tracks?app_name=MasterCloudPlay&limit=24`),
            ]);
            const u = userRes?.data;
            const tracks = (tracksRes?.data || []).map((t: any) => mapAudiusTrack(t, host));
            return res.end(
              JSON.stringify({
                ok: true,
                artist: u
                  ? {
                      id: `audius:${u.id}`,
                      externalId: String(u.id),
                      provider: 'audius',
                      name: sanitizeMetadataText(u.name || u.handle),
                      handle: sanitizeMetadataText(u.handle),
                      artworkUrl: u.profile_picture?.['480x480'] || u.profile_picture?.['150x150'] || '',
                      followers: Number(u.follower_count || 0),
                      trackCount: Number(u.track_count || 0),
                      bio: sanitizeMetadataText(u.bio || '', 260),
                      sourceUrl: `https://audius.co/${u.handle}`,
                    }
                  : null,
                tracks,
              })
            );
          } catch {
            return res.end(JSON.stringify({ ok: false, tracks: [] }));
          }
        }

        // 6. GET /api/play/album?provider=deezer&id=...
        if (pathname === '/api/play/album' && req.method === 'GET') {
          const rawId = parsedUrl.searchParams.get('id') || '';
          const id = rawId.replace(/^deezer:/, '');
          if (!id) return res.end(JSON.stringify({ ok: false, tracks: [] }));
          try {
            const albumData = await fetchJson(`https://api.deezer.com/album/${encodeURIComponent(id)}`, 8000);
            const cover = albumData.cover_xl || albumData.cover_big || albumData.cover_medium || '';
            const albumName = sanitizeMetadataText(albumData.title || 'Album');
            const tracks = (albumData?.tracks?.data || []).map((t: any) =>
              mapDeezerTrack({ ...t, album: { title: albumName, cover_big: cover } })
            );
            return res.end(
              JSON.stringify({
                ok: true,
                album: {
                  id: `deezer:${albumData.id}`,
                  externalId: String(albumData.id),
                  provider: 'deezer',
                  name: albumName,
                  artist: sanitizeMetadataText(albumData.artist?.name || 'Artist'),
                  artworkUrl: cover,
                  trackCount: tracks.length,
                  sourceUrl: albumData.link || `https://www.deezer.com/album/${id}`,
                },
                tracks,
              })
            );
          } catch {
            return res.end(JSON.stringify({ ok: false, tracks: [] }));
          }
        }

        // 7. GET /api/play/playlist?provider=audius|deezer&id=...
        if (pathname === '/api/play/playlist' && req.method === 'GET') {
          const rawId = parsedUrl.searchParams.get('id') || '';
          const provider = (parsedUrl.searchParams.get('provider') || (rawId.startsWith('deezer:') ? 'deezer' : 'audius')).toLowerCase();
          const id = rawId.replace(/^(audius|deezer):/, '');
          if (!id) return res.end(JSON.stringify({ ok: false, tracks: [] }));
          try {
            if (provider === 'deezer') {
              const pData = await fetchJson(`https://api.deezer.com/playlist/${encodeURIComponent(id)}`, 8000);
              const tracks = (pData?.tracks?.data || []).map(mapDeezerTrack);
              return res.end(JSON.stringify({ ok: true, name: sanitizeMetadataText(pData?.title), tracks }));
            }
            const host = await resolveAudiusHost();
            const json = await fetchJson(`${host}/v1/playlists/${encodeURIComponent(id)}/tracks?app_name=MasterCloudPlay`);
            const tracks = (json?.data || []).map((t: any) => mapAudiusTrack(t, host));
            return res.end(JSON.stringify({ ok: true, tracks }));
          } catch {
            return res.end(JSON.stringify({ ok: false, tracks: [] }));
          }
        }

        // 8. GET /api/play/lyrics?artist=...&title=... (Real Time-Synced Lyrics via Open LRCLIB API)
        if (pathname === '/api/play/lyrics' && req.method === 'GET') {
          const artist = (parsedUrl.searchParams.get('artist') || '').trim();
          const title = (parsedUrl.searchParams.get('title') || '').trim();
          if (!title) return res.end(JSON.stringify({ ok: true, found: false }));
          const cacheKey = `lyrics:${artist.toLowerCase()}:${title.toLowerCase()}`;
          const cached = getCache(cacheKey);
          if (cached) return res.end(JSON.stringify(cached));
          try {
            const cleanTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').trim() || title;
            let hit: any = null;
            if (artist) {
              hit = await fetchJson(
                `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(cleanTitle)}`,
                6000
              ).catch(() => null);
            }
            if (!hit || (!hit.syncedLyrics && !hit.plainLyrics)) {
              const qStr = `${cleanTitle} ${artist}`.trim();
              const list = await fetchJson(`https://lrclib.net/api/search?q=${encodeURIComponent(qStr)}`, 6000).catch(() => []);
              if (Array.isArray(list) && list.length > 0) {
                hit = list.find((x: any) => x.syncedLyrics) || list.find((x: any) => x.plainLyrics) || null;
              }
            }
            const payload = hit
              ? {
                  ok: true,
                  found: Boolean(hit.syncedLyrics || hit.plainLyrics),
                  trackName: sanitizeMetadataText(hit.trackName || title),
                  artistName: sanitizeMetadataText(hit.artistName || artist),
                  syncedLyrics: hit.syncedLyrics || '',
                  plainLyrics: hit.plainLyrics || '',
                  source: 'LRCLIB Open Lyrics',
                }
              : { ok: true, found: false, syncedLyrics: '', plainLyrics: '' };
            setCache(cacheKey, payload, 300_000);
            return res.end(JSON.stringify(payload));
          } catch {
            return res.end(JSON.stringify({ ok: true, found: false, syncedLyrics: '', plainLyrics: '' }));
          }
        }

        // 9. GET /api/play/radio-seed?seed=...&exclude=id1,id2 (Autoplay Infinite Song Radio across full-song APIs)
        if (pathname === '/api/play/radio-seed' && req.method === 'GET') {
          const seed = (parsedUrl.searchParams.get('seed') || 'electronic').trim();
          const excludeSet = new Set((parsedUrl.searchParams.get('exclude') || '').split(',').filter(Boolean));
          try {
            const [audiusSeed, ccSeed, fmaSeed] = await Promise.all([
              queryAudius(seed, 'tracks', 12).catch(() => []),
              queryCcMixter(seed, 8).catch(() => []),
              queryInternetArchive(seed, true, 6).catch(() => []),
            ]);
            const combined = [...audiusSeed, ...ccSeed, ...fmaSeed].filter(
              (t: any) => t && t.isPlayable && t.streamType === 'full' && !excludeSet.has(t.id)
            );
            return res.end(JSON.stringify({ ok: true, tracks: combined.slice(0, 14) }));
          } catch {
            return res.end(JSON.stringify({ ok: false, tracks: [] }));
          }
        }

        res.statusCode = 404;
        return res.end(JSON.stringify({ error: 'Unknown /api/play route' }));
      });
    },
  };
}
