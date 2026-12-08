export type ProviderId =
  | 'local'
  | 'audius'
  | 'ccmixter'
  | 'jamendo'
  | 'archive'
  | 'fma'
  | 'somafm'
  | 'radiobrowser'
  | 'openverse'
  | 'deezer'
  | 'youtube'
  | 'spotify'
  | 'applemusic'
  | 'tidal'
  | 'itunes';

export type StreamType =
  | 'local-file'
  | 'full'
  | 'preview-30s'
  | 'live-radio'
  | 'embed'
  | 'sdk-player'
  | 'metadata-only'
  | 'unavailable';

export type PlayNavTab =
  | 'home'
  | 'discover'
  | 'search'
  | 'explore'
  | 'library'
  | 'playlists'
  | 'favorites'
  | 'downloads'
  | 'radio'
  | 'recent'
  | 'settings';

export type VisualizerMode = 'bars' | 'spectrum' | 'waveform' | 'circular';

export interface ProviderCapabilities {
  id: ProviderId;
  name: string;
  accentColor: string;
  supportsSearch: boolean;
  supportsArtists: boolean;
  supportsAlbums: boolean;
  supportsPlaylists: boolean;
  supportsRadio: boolean;
  supportsFullStream: boolean;
  supportsDownload: boolean;
  supportsVisualizer: boolean;
  requiresApiKey: boolean;
  available: boolean;
  streamType: StreamType;
  policyNote: string;
}

export interface MusicTrack {
  id: string;
  externalId: string;
  provider: ProviderId;
  providerLabel: string;
  title: string;
  artist: string;
  artistId?: string;
  album: string;
  genre?: string;
  durationSec: number;
  artworkUrl: string;
  streamUrl: string;
  streamType: StreamType;
  canDownload: boolean;
  downloadUrl?: string;
  format?: string;
  codec?: string;
  bitrateKbps?: number;
  fileSizeBytes?: number;
  license: string;
  sourceUrl: string;
  playCount?: number;
  country?: string;
  votes?: number;
  isPlayable: boolean;
  // Local-only properties (kept strictly separated from cloud providers)
  isLocalFile?: boolean;
  localFileKey?: string;
  resumePositionSec?: number;
  addedAt?: string;
}

export interface MusicArtist {
  id: string;
  externalId: string;
  provider: ProviderId;
  name: string;
  handle?: string;
  genre?: string;
  artworkUrl: string;
  followers?: number;
  trackCount?: number;
  bio?: string;
  sourceUrl: string;
}

export interface MusicAlbum {
  id: string;
  externalId: string;
  provider: ProviderId;
  name: string;
  artist: string;
  artworkUrl: string;
  trackCount?: number;
  genre?: string;
  sourceUrl: string;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  description: string;
  artworkUrl?: string;
  provider: 'local' | ProviderId;
  isLocalOnly: boolean;
  tracks: MusicTrack[];
  creator?: string;
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEntry {
  track: MusicTrack;
  playedAt: string;
  positionSec: number;
}

export interface DownloadRecord {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  provider: ProviderId;
  status: 'downloading' | 'completed' | 'failed';
  progressPct: number;
  fileSizeBytes?: number;
  format: string;
  license: string;
  storageLocation: 'Device Download' | 'IndexedDB Local Cache';
  createdAt: string;
  error?: string;
}

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsPayload {
  found: boolean;
  trackName?: string;
  artistName?: string;
  syncedLines: LyricLine[];
  plainLyrics?: string;
  source?: string;
}

export interface PlayPreferences {
  visualizerMode: VisualizerMode;
  visualizerSensitivity: number;
  eqPreset: string;
  enableCorsRelay: boolean;
  enableYouTube: boolean;
  audioOnlyMode: boolean;
  autoplayRadio: boolean;
  volume: number;
  playbackRate: number;
  syncToSupabase: boolean;
}
