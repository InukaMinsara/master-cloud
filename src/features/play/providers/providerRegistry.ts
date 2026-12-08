import {
  MusicAlbum,
  MusicArtist,
  MusicPlaylist,
  MusicTrack,
  ProviderCapabilities,
  ProviderId,
} from '../types';

export interface ProviderSearchOptions {
  type?: 'tracks' | 'artists' | 'albums' | 'playlists' | 'radio';
  page?: number;
  fullOnly?: boolean;
  audioOnly?: boolean;
  spotifyToken?: string;
  appleMusicAuthorized?: boolean;
  tidalToken?: string;
}

/** Extracts an 11-char official YouTube video ID from youtube.com, music.youtube.com, or youtu.be URLs. */
export function parseYouTubeVideoId(raw: string): string | null {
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

export interface ProviderSearchResult {
  tracks: MusicTrack[];
  artists: MusicArtist[];
  albums: MusicAlbum[];
  playlists: MusicPlaylist[];
  warnings: string[];
}

export interface ResolvedStreamInfo {
  playUrl: string;
  mode: 'audio-element' | 'youtube-iframe' | 'official-sdk' | 'external-embed' | 'unavailable';
  useCorsRelay: boolean;
  streamType: MusicTrack['streamType'];
  notice?: string;
}

export interface IMusicProviderAdapter {
  id: ProviderId;
  getCapabilities(): ProviderCapabilities;
  search(query: string, opts?: ProviderSearchOptions): Promise<ProviderSearchResult>;
  getTrack(id: string): Promise<MusicTrack | null>;
  getArtist(id: string, opts?: ProviderSearchOptions): Promise<{ artist: MusicArtist | null; tracks: MusicTrack[] }>;
  getAlbum(id: string): Promise<{ album: MusicAlbum | null; tracks: MusicTrack[] }>;
  getPlaylist(id: string): Promise<MusicPlaylist | null>;
  getStream(track: MusicTrack, opts?: { enableCorsRelay?: boolean }): ResolvedStreamInfo;
  getArtwork(item: { artworkUrl?: string }): string;
}

/** Validates external media URLs strictly (HTTPS/HTTP/blob only, never javascript:/data: scripts/localhost). */
export function isValidPlayableUrl(raw?: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('blob:') || raw.startsWith('/api/play/stream')) return true;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || /^192\.168\./.test(h) || /^10\./.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

/** Explicit Download Authorization Guard: blocks YouTube/iTunes/DRM/Live-Radio extraction strictly! */
export function validateDownloadPermission(track: MusicTrack): { allowed: boolean; reason: string } {
  if (track.provider === 'spotify' || track.provider === 'applemusic' || track.provider === 'tidal' || track.streamType === 'sdk-player') {
    return { allowed: false, reason: `${track.providerLabel} tracks play via official SDK only and cannot be extracted or downloaded.` };
  }
  if (track.provider === 'youtube' || track.streamType === 'embed') {
    return { allowed: false, reason: 'Embedded catalog content cannot be downloaded or extracted.' };
  }
  if (track.provider === 'itunes' || track.provider === 'deezer' || track.streamType === 'preview-30s') {
    return { allowed: false, reason: 'Music preview clips are stream-only catalog samples.' };
  }
  if (track.provider === 'radiobrowser' || track.provider === 'somafm' || track.streamType === 'live-radio') {
    return { allowed: false, reason: 'Live Internet Radio broadcasts cannot be downloaded as tracks.' };
  }
  if (track.isLocalFile || track.provider === 'local') {
    return { allowed: true, reason: 'User-owned local audio file' };
  }
  if (!track.canDownload || (!track.downloadUrl && !track.streamUrl)) {
    return { allowed: false, reason: `${track.providerLabel} track creator has disabled downloads.` };
  }
  if (!['archive', 'fma', 'openverse', 'jamendo', 'audius', 'ccmixter'].includes(track.provider)) {
    return { allowed: false, reason: 'Provider does not grant download permission.' };
  }
  return { allowed: true, reason: track.license || 'Authorized open/creative license download' };
}

export const STATIC_PROVIDER_CATALOG: Record<ProviderId, ProviderCapabilities> = {
  local: {
    id: 'local',
    name: 'Local Library',
    accentColor: '#10b981',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: true,
    supportsPlaylists: true,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: true,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'local-file',
    policyNote: 'Your own imported MP3/FLAC/WAV/M4A/OGG/OPUS files processed 100% locally in IndexedDB.',
  },
  audius: {
    id: 'audius',
    name: 'Audius',
    accentColor: '#cc0fe0',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: false,
    supportsPlaylists: true,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: false,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'full',
    policyNote: 'Independent creator catalog streamed legally from Audius decentralized discovery nodes.',
  },
  jamendo: {
    id: 'jamendo',
    name: 'Jamendo',
    accentColor: '#ff4f81',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: true,
    supportsPlaylists: true,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: true,
    supportsVisualizer: true,
    requiresApiKey: true,
    available: false,
    streamType: 'full',
    policyNote: 'Creative Commons independent catalog. Requires JAMENDO_CLIENT_ID in .env / .env.local.',
  },
  archive: {
    id: 'archive',
    name: 'Internet Archive',
    accentColor: '#f59e0b',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: true,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'full',
    policyNote: 'Open public-domain & CC audio collections hosted by archive.org.',
  },
  fma: {
    id: 'fma',
    name: 'Free Music Archive',
    accentColor: '#ea580c',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: true,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'full',
    policyNote: 'Curated Creative Commons releases from the Free Music Archive open index.',
  },
  ccmixter: {
    id: 'ccmixter',
    name: 'ccMixter',
    accentColor: '#14b8a6',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: true,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'full',
    policyNote: 'Open Creative Commons vocal remixes, electronic & acoustic full songs.',
  },
  somafm: {
    id: 'somafm',
    name: 'SomaFM HD',
    accentColor: '#0ea5e9',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: true,
    supportsFullStream: true,
    supportsDownload: false,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'live-radio',
    policyNote: 'Curated commercial-free underground & ambient HD live stations.',
  },
  deezer: {
    id: 'deezer',
    name: 'Deezer Charts',
    accentColor: '#a855f7',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: true,
    supportsPlaylists: true,
    supportsRadio: false,
    supportsFullStream: false,
    supportsDownload: false,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'preview-30s',
    policyNote: 'Global Top Charts, Artists, Albums & Playlists metadata + 30s samples.',
  },
  radiobrowser: {
    id: 'radiobrowser',
    name: 'Radio Browser',
    accentColor: '#06b6d4',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: true,
    supportsFullStream: true,
    supportsDownload: false,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'live-radio',
    policyNote: 'Community directory of live global public Internet Radio stations.',
  },
  openverse: {
    id: 'openverse',
    name: 'Openverse',
    accentColor: '#8b5cf6',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: true,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'full',
    policyNote: 'Openly licensed CC audio indexed by Openverse with creator & license attribution.',
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube Music',
    accentColor: '#ef4444',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: false,
    supportsVisualizer: false,
    requiresApiKey: true,
    available: true,
    streamType: 'embed',
    policyNote: 'Official YouTube Channel RSS Feeds (no key) + YouTube Data API v3 Search & IFrame Player (full free streams).',
  },
  spotify: {
    id: 'spotify',
    name: 'Spotify SDK',
    accentColor: '#1db954',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: true,
    supportsPlaylists: true,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: false,
    supportsVisualizer: false,
    requiresApiKey: true,
    available: false,
    streamType: 'sdk-player',
    policyNote: 'Official Spotify Web Playback SDK (OAuth PKCE). Requires user Spotify Premium login for full tracks.',
  },
  applemusic: {
    id: 'applemusic',
    name: 'Apple MusicKit',
    accentColor: '#fa243c',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: true,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: true,
    supportsDownload: false,
    supportsVisualizer: false,
    requiresApiKey: true,
    available: false,
    streamType: 'sdk-player',
    policyNote: 'Official Apple MusicKit JS v3 SDK (100M+ tracks). Requires Apple Developer JWT & Apple Music account.',
  },
  tidal: {
    id: 'tidal',
    name: 'TIDAL',
    accentColor: '#00ffff',
    supportsSearch: true,
    supportsArtists: false,
    supportsAlbums: false,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: false,
    supportsDownload: false,
    supportsVisualizer: false,
    requiresApiKey: true,
    available: false,
    streamType: 'embed',
    policyNote: 'Official TIDAL Developer OpenAPI v2 (OAuth PKCE) + embed.tidal.com Hi-Res player.',
  },
  itunes: {
    id: 'itunes',
    name: 'Apple iTunes',
    accentColor: '#f43f5e',
    supportsSearch: true,
    supportsArtists: true,
    supportsAlbums: true,
    supportsPlaylists: false,
    supportsRadio: false,
    supportsFullStream: false,
    supportsDownload: false,
    supportsVisualizer: true,
    requiresApiKey: false,
    available: true,
    streamType: 'preview-30s',
    policyNote: 'Official Apple Search metadata, artwork & 30-second AAC previews. Full playback on Apple Music.',
  },
};

function buildHeaders(opts?: ProviderSearchOptions): Record<string, string> {
  const h: Record<string, string> = {};
  if (opts?.spotifyToken) h['x-spotify-token'] = opts.spotifyToken;
  if (opts?.appleMusicAuthorized) h['x-apple-music-auth'] = '1';
  if (opts?.tidalToken) h['x-tidal-token'] = opts.tidalToken;
  return h;
}

function createRemoteAdapter(id: ProviderId): IMusicProviderAdapter {
  return {
    id,
    getCapabilities: () => STATIC_PROVIDER_CATALOG[id],

    async search(query, opts = {}) {
      const qs = new URLSearchParams({
        q: query,
        provider: id,
        type: opts.type || 'tracks',
        page: String(opts.page || 1),
        fullOnly: opts.fullOnly ? '1' : '0',
      });
      const res = await fetch(`/api/play/search?${qs.toString()}`, { headers: buildHeaders(opts) });
      if (!res.ok) throw new Error(`Provider ${id} search HTTP ${res.status}`);
      const data = await res.json();
      const playlists: MusicPlaylist[] = (data.playlists || []).map((p: any) => ({
        id: p.id,
        name: p.name,
        description: p.description || '',
        artworkUrl: p.artworkUrl,
        provider: id,
        isLocalOnly: false,
        tracks: [],
        creator: p.creator,
        sourceUrl: p.sourceUrl,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));
      return {
        tracks: [...(data.tracks || []), ...(data.stations || [])],
        artists: data.artists || [],
        albums: data.albums || [],
        playlists,
        warnings: data.warnings || [],
      };
    },

    async getTrack(trackId) {
      const res = await fetch(`/api/play/search?q=${encodeURIComponent(trackId)}&provider=${id}`);
      if (!res.ok) return null;
      const d = await res.json();
      return (d.tracks || []).find((t: MusicTrack) => t.id === trackId || t.externalId === trackId) || d.tracks?.[0] || null;
    },

    async getArtist(artistId, opts) {
      if (id === 'audius' || id === 'deezer') {
        const res = await fetch(`/api/play/artist?provider=${id}&id=${encodeURIComponent(artistId)}`);
        const d = await res.json();
        return { artist: d.artist || null, tracks: d.tracks || [] };
      }
      const res = await this.search(artistId.replace(/^[a-z]+:/, ''), opts);
      return { artist: res.artists[0] || null, tracks: res.tracks };
    },

    async getAlbum(albumId) {
      if (id === 'deezer') {
        const res = await fetch(`/api/play/album?provider=deezer&id=${encodeURIComponent(albumId)}`);
        const d = await res.json();
        return { album: d.album || null, tracks: d.tracks || [] };
      }
      const res = await this.search(albumId.replace(/^[a-z]+:/, ''), { type: 'albums' });
      return { album: res.albums[0] || null, tracks: [] };
    },

    async getPlaylist(playlistId) {
      if (id === 'audius' || id === 'deezer') {
        const res = await fetch(`/api/play/playlist?provider=${id}&id=${encodeURIComponent(playlistId)}`);
        const d = await res.json();
        return {
          id: playlistId,
          name: d.name || `${id === 'deezer' ? 'Deezer' : 'Audius'} Playlist`,
          description: '',
          provider: id,
          isLocalOnly: false,
          tracks: d.tracks || [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      return null;
    },

    getStream(track, opts = {}) {
      if (track.provider === 'spotify' || track.provider === 'applemusic' || track.streamType === 'sdk-player') {
        return {
          playUrl: track.externalId || track.streamUrl,
          mode: 'official-sdk',
          useCorsRelay: false,
          streamType: 'sdk-player',
          notice: `Playing via Official ${track.providerLabel} SDK`,
        };
      }
      if (track.provider === 'tidal') {
        return {
          playUrl: track.streamUrl,
          mode: 'external-embed',
          useCorsRelay: false,
          streamType: 'embed',
        };
      }
      if (track.provider === 'youtube' || track.streamType === 'embed') {
        return {
          playUrl: track.sourceUrl || `https://www.youtube.com/watch?v=${track.externalId}`,
          mode: 'youtube-iframe',
          useCorsRelay: false,
          streamType: 'embed',
        };
      }
      if (!track.isPlayable || !track.streamUrl || !isValidPlayableUrl(track.streamUrl)) {
        return {
          playUrl: '',
          mode: 'unavailable',
          useCorsRelay: false,
          streamType: 'unavailable',
          notice: `${track.providerLabel} did not provide a playable stream for this item.`,
        };
      }
      const useRelay = opts.enableCorsRelay !== false && track.streamUrl.startsWith('http');
      const playUrl = useRelay ? `/api/play/stream?url=${encodeURIComponent(track.streamUrl)}` : track.streamUrl;
      return {
        playUrl,
        mode: 'audio-element',
        useCorsRelay: useRelay,
        streamType: track.streamType,
        notice: track.streamType === 'preview-30s' ? 'Apple iTunes 30-Second Preview' : undefined,
      };
    },

    getArtwork(item) {
      return isValidPlayableUrl(item.artworkUrl) ? item.artworkUrl! : '';
    },
  };
}

export class MusicProviderRegistry {
  private adapters = new Map<ProviderId, IMusicProviderAdapter>();

  constructor() {
    (['local', 'audius', 'ccmixter', 'jamendo', 'archive', 'fma', 'somafm', 'radiobrowser', 'openverse', 'deezer', 'youtube', 'spotify', 'applemusic', 'tidal', 'itunes'] as ProviderId[]).forEach(
      (id) => this.adapters.set(id, createRemoteAdapter(id))
    );
  }

  getAdapter(id: ProviderId): IMusicProviderAdapter {
    return this.adapters.get(id) || createRemoteAdapter(id);
  }

  listCapabilities(liveCaps?: Record<string, any>): ProviderCapabilities[] {
    return (Object.keys(STATIC_PROVIDER_CATALOG) as ProviderId[]).map((id) => {
      const base = { ...STATIC_PROVIDER_CATALOG[id] };
      const serverState = liveCaps?.[id];
      if (serverState) {
        base.available = Boolean(serverState.available);
        base.requiresApiKey = Boolean(serverState.requiresApiKey);
      }
      return base;
    });
  }

  /** Searches one or all providers cleanly with unified aggregation, provider attribution & error isolation. */
  async unifiedSearch(
    query: string,
    provider: ProviderId | 'all',
    opts: ProviderSearchOptions = {}
  ): Promise<ProviderSearchResult> {
    if (provider !== 'all') {
      return this.getAdapter(provider).search(query, opts);
    }
    const qs = new URLSearchParams({
      q: query,
      provider: 'all',
      type: opts.type || 'tracks',
      page: String(opts.page || 1),
      fullOnly: opts.fullOnly ? '1' : '0',
      audioOnly: opts.audioOnly ? '1' : '0',
    });
    const res = await fetch(`/api/play/search?${qs.toString()}`, { headers: buildHeaders(opts) });
    if (!res.ok) throw new Error(`Unified search failed (${res.status})`);
    const data = await res.json();
    const playlists: MusicPlaylist[] = (data.playlists || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      description: p.description || '',
      artworkUrl: p.artworkUrl,
      provider: p.provider || 'audius',
      isLocalOnly: false,
      tracks: [],
      creator: p.creator,
      sourceUrl: p.sourceUrl,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    return {
      tracks: [...(data.tracks || []), ...(data.stations || [])],
      artists: data.artists || [],
      albums: data.albums || [],
      playlists,
      warnings: data.warnings || [],
    };
  }
}

export const musicProviderRegistry = new MusicProviderRegistry();
