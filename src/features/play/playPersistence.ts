import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  DownloadRecord,
  HistoryEntry,
  MusicPlaylist,
  MusicTrack,
  PlayPreferences,
} from './types';

const KEYS = {
  playlists: 'master_play_playlists_v1',
  favorites: 'master_play_favorites_v1',
  history: 'master_play_history_v1',
  downloads: 'master_play_downloads_v1',
  prefs: 'master_play_prefs_v1',
  positions: 'master_play_positions_v1',
};

export const DEFAULT_PLAY_PREFERENCES: PlayPreferences = {
  visualizerMode: 'bars',
  visualizerSensitivity: 1.2,
  eqPreset: 'flat',
  enableCorsRelay: true,
  enableYouTube: true,
  audioOnlyMode: false,
  autoplayRadio: true,
  volume: 0.85,
  playbackRate: 1.0,
  syncToSupabase: true,
};

function readJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? ({ ...(typeof fallback === 'object' && !Array.isArray(fallback) ? fallback : {}), ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function readArr<T>(key: string): T[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJson(key: string, val: any) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function normalizeStoredTrack(t: MusicTrack): MusicTrack {
  if (!t || typeof t !== 'object') return t;
  const legacyAlbums = new Set(['Official YouTube Embedded Player', 'YouTube Music', 'Jamendo Single']);
  const nextLabel =
    t.providerLabel === 'YouTube Embed'
      ? 'YouTube Music'
      : t.providerLabel === 'Spotify SDK'
      ? 'Spotify'
      : t.providerLabel;
  const nextAlbum = legacyAlbums.has(t.album) ? '' : t.album;
  const nextLicense = /Embedded Player Policy/i.test(t.license || '') ? 'YouTube Music' : t.license;
  return {
    ...t,
    providerLabel: nextLabel,
    album: nextAlbum || '',
    license: nextLicense,
  };
}

export function loadLocalPlayState() {
  const playlists = readArr<MusicPlaylist>(KEYS.playlists).map((pl) => ({
    ...pl,
    tracks: Array.isArray(pl.tracks) ? pl.tracks.map(normalizeStoredTrack) : [],
  }));
  const favorites = readArr<MusicTrack>(KEYS.favorites).map(normalizeStoredTrack);
  const history = readArr<HistoryEntry>(KEYS.history).map((h) => ({
    ...h,
    track: normalizeStoredTrack(h.track),
  }));
  return {
    playlists,
    favorites,
    history,
    downloads: readArr<DownloadRecord>(KEYS.downloads),
    preferences: readJson<PlayPreferences>(KEYS.prefs, DEFAULT_PLAY_PREFERENCES),
    positions: readJson<Record<string, number>>(KEYS.positions, {}),
  };
}

export function saveLocalPlaylists(playlists: MusicPlaylist[]) {
  writeJson(KEYS.playlists, playlists);
}

export function saveLocalFavorites(favorites: MusicTrack[]) {
  writeJson(KEYS.favorites, favorites);
}

export function saveLocalHistory(history: HistoryEntry[]) {
  writeJson(KEYS.history, history.slice(0, 80));
}

export function saveLocalDownloads(downloads: DownloadRecord[]) {
  writeJson(KEYS.downloads, downloads.slice(0, 60));
}

export function saveLocalPreferences(prefs: PlayPreferences) {
  writeJson(KEYS.prefs, prefs);
}

export function saveTrackResumePosition(trackId: string, sec: number) {
  const cur = readJson<Record<string, number>>(KEYS.positions, {});
  cur[trackId] = Math.round(sec * 10) / 10;
  writeJson(KEYS.positions, cur);
}

async function getAuthenticatedUserId(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user?.id || null;
  } catch {
    return null;
  }
}

/** Syncs user playlist cleanly to Supabase when authenticated (RLS auth.uid() = user_id). */
export async function syncPlaylistToSupabase(playlist: MusicPlaylist): Promise<void> {
  const uid = await getAuthenticatedUserId();
  if (!uid) return;
  try {
    await supabase.from('play_playlists').upsert({
      id: playlist.id,
      user_id: uid,
      name: playlist.name,
      description: playlist.description,
      artwork_url: playlist.artworkUrl || null,
      tracks: playlist.tracks,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Graceful no-op if schema hasn't been pushed to remote Supabase yet
  }
}

export async function removePlaylistFromSupabase(playlistId: string): Promise<void> {
  const uid = await getAuthenticatedUserId();
  if (!uid) return;
  try {
    await supabase.from('play_playlists').delete().eq('id', playlistId).eq('user_id', uid);
  } catch {}
}

export async function syncFavoriteToSupabase(track: MusicTrack, add: boolean): Promise<void> {
  const uid = await getAuthenticatedUserId();
  if (!uid) return;
  try {
    if (add) {
      await supabase.from('play_favorites').upsert({
        id: track.id,
        user_id: uid,
        provider: track.provider,
        track_data: track,
      });
    } else {
      await supabase.from('play_favorites').delete().eq('id', track.id).eq('user_id', uid);
    }
  } catch {}
}

export async function syncHistoryToSupabase(track: MusicTrack, positionSec = 0): Promise<void> {
  const uid = await getAuthenticatedUserId();
  if (!uid) return;
  try {
    await supabase.from('play_history').insert({
      user_id: uid,
      track_id: track.id,
      provider: track.provider,
      track_data: track,
      position_sec: positionSec,
    });
  } catch {}
}

export async function syncPreferencesToSupabase(prefs: PlayPreferences): Promise<void> {
  const uid = await getAuthenticatedUserId();
  if (!uid) return;
  try {
    await supabase.from('play_preferences').upsert({
      user_id: uid,
      visualizer_mode: prefs.visualizerMode,
      visualizer_sensitivity: prefs.visualizerSensitivity,
      eq_preset: prefs.eqPreset,
      enable_cors_relay: prefs.enableCorsRelay,
      enable_youtube: prefs.enableYouTube,
      volume: prefs.volume,
      playback_rate: prefs.playbackRate,
      updated_at: new Date().toISOString(),
    });
  } catch {}
}

export async function fetchSupabaseUserPlayData(): Promise<{
  playlists?: MusicPlaylist[];
  favorites?: MusicTrack[];
} | null> {
  const uid = await getAuthenticatedUserId();
  if (!uid) return null;
  try {
    const [{ data: pls }, { data: favs }] = await Promise.all([
      supabase.from('play_playlists').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
      supabase.from('play_favorites').select('*').eq('user_id', uid).order('added_at', { ascending: false }),
    ]);
    return {
      playlists: Array.isArray(pls)
        ? pls.map((r: any) => ({
            id: r.id,
            name: r.name,
            description: r.description || '',
            artworkUrl: r.artwork_url,
            provider: 'local',
            isLocalOnly: true,
            tracks: Array.isArray(r.tracks) ? r.tracks : [],
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          }))
        : undefined,
      favorites: Array.isArray(favs) ? favs.map((f: any) => f.track_data).filter(Boolean) : undefined,
    };
  } catch {
    return null;
  }
}
