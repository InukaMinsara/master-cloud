import { create } from 'zustand';
import {
  DownloadRecord,
  HistoryEntry,
  LyricsPayload,
  MusicAlbum,
  MusicArtist,
  MusicPlaylist,
  MusicTrack,
  PlayNavTab,
  PlayPreferences,
  ProviderCapabilities,
  ProviderId,
} from '../types';
import {
  musicProviderRegistry,
  parseYouTubeVideoId,
  ProviderSearchResult,
  validateDownloadPermission,
} from '../providers/providerRegistry';
import {
  deleteLocalTrackFromDb,
  getLocalAudioBlobUrl,
  isSupportedAudioFileName,
  loadAllLocalTracksFromDb,
  saveLocalTrackToDb,
  updateLocalTrackResumeInDb,
} from '../localAudioEngine';
import {
  DEFAULT_PLAY_PREFERENCES,
  fetchSupabaseUserPlayData,
  loadLocalPlayState,
  removePlaylistFromSupabase,
  saveLocalDownloads,
  saveLocalFavorites,
  saveLocalHistory,
  saveLocalPlaylists,
  saveLocalPreferences,
  saveTrackResumePosition,
  syncFavoriteToSupabase,
  syncHistoryToSupabase,
  syncPlaylistToSupabase,
  syncPreferencesToSupabase,
} from '../playPersistence';
import { parseLrcLyrics, playAudioController } from '../playAudioEngine';
import { youtubePlayerController } from '../youtubePlayerController';
import {
  authorizeAppleMusicKit,
  clearOfficialSession,
  controlAppleMusicKit,
  controlSpotifySdk,
  handleOfficialOAuthCallback,
  initSpotifySdkPlayer,
  loadOfficialSessions,
  OfficialSessionsState,
  playAppleMusicKitSong,
  playSpotifySdkTrack,
  saveOfficialSessions,
  startSpotifyPkceLogin,
  startTidalPkceLogin,
} from '../officialSdkConnectors';

export interface PlayDetailView {
  type: 'artist' | 'album' | 'playlist';
  title: string;
  subtitle: string;
  artworkUrl?: string;
  providerLabel: string;
  sourceUrl?: string;
  tracks: MusicTrack[];
  loading: boolean;
}

let audioEventsBound = false;
let lastResumeSaveTs = 0;

interface MasterPlayState {
  activeTab: PlayNavTab;
  capabilities: ProviderCapabilities[];

  // Live Provider Home / Discover Feeds (Never hardcoded fake songs!)
  discoverLoading: boolean;
  discoverError: string | null;
  selectedMood: string;
  audiusTracks: MusicTrack[];
  undergroundTracks: MusicTrack[];
  jamendoTracks: MusicTrack[];
  ccmixterTracks: MusicTrack[];
  audiusPlaylists: MusicPlaylist[];
  archiveTracks: MusicTrack[];
  fmaTracks: MusicTrack[];
  openverseTracks: MusicTrack[];
  somaChannels: MusicTrack[];
  radioStations: MusicTrack[];
  youtubeFeeds: MusicTrack[];
  itunesHot: MusicTrack[];
  officialSessions: OfficialSessionsState;
  deezerCharts: {
    tracks: MusicTrack[];
    artists: MusicArtist[];
    albums: MusicAlbum[];
    playlists: MusicPlaylist[];
  };
  freshReleases: Array<{ id: string; name: string; artist: string; artworkUrl: string; releaseDate?: string; sourceUrl: string }>;
  detailView: PlayDetailView | null;
  lyrics: LyricsPayload | null;
  lyricsLoading: boolean;
  envStatus: Record<string, boolean>;
  oauthClients: { spotifyClientId: string; tidalClientId: string; hasAppleMusicToken: boolean };

  // Unified Search Engine
  searchQuery: string;
  searchProvider: ProviderId | 'all';
  searchType: 'tracks' | 'artists' | 'albums' | 'playlists' | 'radio';
  searchPage: number;
  searchFullOnly: boolean;
  isSearching: boolean;
  searchError: string | null;
  searchResults: ProviderSearchResult;

  // Separate Personal Local Music Library
  localTracks: MusicTrack[];
  localSearchQuery: string;
  localSortBy: 'added' | 'title' | 'artist' | 'duration';
  localImportStatus: string | null;

  // Player & Queue
  queue: MusicTrack[];
  queueIndex: number;
  currentTrack: MusicTrack | null;
  youtubeVideoId: string | null;
  externalEmbedUrl: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  isFullscreenNowPlaying: boolean;
  isQueueOpen: boolean;
  isMiniMode: boolean;
  playbackNotice: string | null;
  playbackError: string | null;

  // User Data
  playlists: MusicPlaylist[];
  favorites: MusicTrack[];
  history: HistoryEntry[];
  downloads: DownloadRecord[];
  preferences: PlayPreferences;
  positions: Record<string, number>;
  toastMessage: string | null;

  // Actions
  setActiveTab: (tab: PlayNavTab) => void;
  initWorkspace: () => Promise<void>;
  fetchDiscoverHome: (mood?: string) => Promise<void>;
  refreshCapabilities: () => Promise<void>;
  openArtistDetail: (artistId: string, provider?: ProviderId, fallbackName?: string) => Promise<void>;
  openAlbumDetail: (album: MusicAlbum) => Promise<void>;
  openPlaylistDetail: (playlist: MusicPlaylist) => Promise<void>;
  closeDetailView: () => void;
  fetchCurrentLyrics: (track?: MusicTrack | null) => Promise<void>;
  startTrackRadio: (track: MusicTrack) => Promise<void>;
  connectSpotify: () => Promise<void>;
  connectAppleMusic: () => Promise<void>;
  connectTidal: () => Promise<void>;
  disconnectOfficialProvider: (provider: 'spotify' | 'applemusic' | 'tidal') => void;

  // Search
  setSearchQuery: (q: string) => void;
  setSearchProvider: (p: ProviderId | 'all') => void;
  setSearchType: (t: 'tracks' | 'artists' | 'albums' | 'playlists' | 'radio') => void;
  setSearchFullOnly: (fullOnly: boolean) => void;
  runSearch: (page?: number) => Promise<void>;
  playYouTubeUrl: (urlOrId: string) => Promise<boolean>;
  loadProviderPlaylistTracks: (playlist: MusicPlaylist) => Promise<MusicTrack[]>;

  // Local Engine
  importLocalFiles: (files: FileList | File[]) => Promise<number>;
  removeLocalTrack: (id: string) => Promise<void>;
  setLocalSearchQuery: (q: string) => void;
  setLocalSortBy: (s: 'added' | 'title' | 'artist' | 'duration') => void;

  // Playback Controls
  playTrack: (track: MusicTrack, contextList?: MusicTrack[]) => Promise<void>;
  enqueueTrack: (track: MusicTrack) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  togglePlayPause: () => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setPlaybackRate: (rate: number) => void;
  setFullscreenNowPlaying: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  setMiniMode: (mini: boolean) => void;

  // Playlists CRUD
  createPlaylist: (name: string, description?: string) => string;
  renamePlaylist: (id: string, name: string, description?: string) => void;
  deletePlaylist: (id: string) => void;
  addTrackToPlaylist: (playlistId: string, track: MusicTrack) => void;
  removeTrackFromPlaylist: (playlistId: string, index: number) => void;
  reorderPlaylistTrack: (playlistId: string, fromIdx: number, toIdx: number) => void;
  playPlaylist: (playlist: MusicPlaylist, shuffled?: boolean) => Promise<void>;

  // Favorites & Downloads & Preferences
  toggleFavorite: (track: MusicTrack) => void;
  downloadTrack: (track: MusicTrack) => Promise<void>;
  updatePreferences: (patch: Partial<PlayPreferences>) => void;
  clearHistory: () => void;
  setToastMessage: (msg: string | null) => void;
}

const persisted = loadLocalPlayState();

export const useMasterPlayStore = create<MasterPlayState>((set, get) => ({
  activeTab: 'home',
  capabilities: musicProviderRegistry.listCapabilities(),

  discoverLoading: false,
  discoverError: null,
  selectedMood: '',
  audiusTracks: [],
  undergroundTracks: [],
  jamendoTracks: [],
  ccmixterTracks: [],
  audiusPlaylists: [],
  archiveTracks: [],
  fmaTracks: [],
  openverseTracks: [],
  somaChannels: [],
  radioStations: [],
  youtubeFeeds: [],
  itunesHot: [],
  officialSessions: loadOfficialSessions(),
  deezerCharts: { tracks: [], artists: [], albums: [], playlists: [] },
  freshReleases: [],
  detailView: null,
  lyrics: null,
  lyricsLoading: false,
  envStatus: {},
  oauthClients: { spotifyClientId: '', tidalClientId: '', hasAppleMusicToken: false },

  searchQuery: '',
  searchProvider: 'all',
  searchType: 'tracks',
  searchPage: 1,
  searchFullOnly: true,
  isSearching: false,
  searchError: null,
  searchResults: { tracks: [], artists: [], albums: [], playlists: [], warnings: [] },

  localTracks: [],
  localSearchQuery: '',
  localSortBy: 'added',
  localImportStatus: null,

  queue: [],
  queueIndex: -1,
  currentTrack: null,
  youtubeVideoId: null,
  externalEmbedUrl: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  muted: false,
  shuffle: false,
  repeatMode: 'off',
  isFullscreenNowPlaying: false,
  isQueueOpen: false,
  isMiniMode: false,
  playbackNotice: null,
  playbackError: null,

  playlists: persisted.playlists,
  favorites: persisted.favorites,
  history: persisted.history,
  downloads: persisted.downloads,
  preferences: { ...DEFAULT_PLAY_PREFERENCES, ...persisted.preferences },
  positions: persisted.positions,
  toastMessage: null,

  setActiveTab: (activeTab) => set({ activeTab, detailView: null }),
  setToastMessage: (toastMessage) => set({ toastMessage }),
  setFullscreenNowPlaying: (isFullscreenNowPlaying) => set({ isFullscreenNowPlaying }),
  setQueueOpen: (isQueueOpen) => set({ isQueueOpen }),
  setMiniMode: (isMiniMode) => set({ isMiniMode }),

  initWorkspace: async () => {
    // 1. Bind single Audio Engine event pipeline cleanly
    if (!audioEventsBound) {
      audioEventsBound = true;
      const audio = playAudioController.ensureAudioElement();
      const { preferences } = get();
      playAudioController.setVolume(preferences.volume, false);
      playAudioController.setPlaybackRate(preferences.playbackRate);
      playAudioController.applyEqPreset(preferences.eqPreset);

      audio.addEventListener('timeupdate', () => {
        const cur = audio.currentTime || 0;
        const dur = Number.isFinite(audio.duration) ? audio.duration : get().currentTrack?.durationSec || 0;
        set({ currentTime: cur, duration: dur });

        const now = Date.now();
        const active = get().currentTrack;
        if (active && cur > 1 && now - lastResumeSaveTs > 3000) {
          lastResumeSaveTs = now;
          saveTrackResumePosition(active.id, cur);
          if (active.isLocalFile) {
            updateLocalTrackResumeInDb(active.id, cur);
          }
          set((s) => ({ positions: { ...s.positions, [active.id]: cur } }));
        }
      });

      audio.addEventListener('play', () => set({ isPlaying: true, playbackError: null }));
      audio.addEventListener('pause', () => set({ isPlaying: false }));
      audio.addEventListener('ended', () => {
        const st = get();
        if (st.repeatMode === 'one' && st.currentTrack) {
          playAudioController.seekTo(0);
          playAudioController.resume().catch(() => {});
        } else {
          st.playNext();
        }
      });
      audio.addEventListener('error', () => {
        set({
          isPlaying: false,
          playbackError: 'Stream unavailable or format unsupported by browser.',
        });
      });

      youtubePlayerController.setCallbacks({
        onTimeUpdate: (cur, dur) => {
          if (!get().youtubeVideoId) return;
          set({ currentTime: cur, duration: dur });
          const now = Date.now();
          const active = get().currentTrack;
          if (active && cur > 1 && now - lastResumeSaveTs > 3000) {
            lastResumeSaveTs = now;
            saveTrackResumePosition(active.id, cur);
            set((s) => ({ positions: { ...s.positions, [active.id]: cur } }));
          }
        },
        onPlayStateChange: (playing) => {
          if (!get().youtubeVideoId) return;
          set({ isPlaying: playing, ...(playing ? { playbackError: null } : {}) });
        },
        onEnded: () => {
          const st = get();
          if (!st.youtubeVideoId) return;
          if (st.repeatMode === 'one') {
            youtubePlayerController.seekTo(0);
            youtubePlayerController.play();
          } else {
            st.playNext();
          }
        },
        onError: (message) => {
          if (!get().youtubeVideoId) return;
          set({ isPlaying: false, playbackError: message });
        },
      });
    }

    // 2. Complete any pending Spotify/TIDAL OAuth PKCE callback cleanly
    const oauthResult = await handleOfficialOAuthCallback();
    if (oauthResult.error) {
      set({ toastMessage: oauthResult.error });
      setTimeout(() => set({ toastMessage: null }), 4000);
    } else if (oauthResult.session) {
      set({
        officialSessions: oauthResult.session,
        toastMessage: `Connected ${oauthResult.handledProvider === 'spotify' ? 'Spotify' : 'TIDAL'} cleanly!`,
      });
      setTimeout(() => set({ toastMessage: null }), 3000);
    }

    // Boot Spotify Web Playback SDK silently if Premium user already signed in
    const sess = get().officialSessions;
    if (sess.spotifyAccessToken && Date.now() < sess.spotifyExpiresAt) {
      initSpotifySdkPlayer(sess.spotifyAccessToken, {
        onReady: (deviceId) => {
          set((s) => ({ officialSessions: { ...s.officialSessions, spotifyDeviceId: deviceId } }));
        },
        onStateChange: (paused, posMs, durMs) => {
          if (get().currentTrack?.provider === 'spotify') {
            set({ isPlaying: !paused, currentTime: posMs / 1000, duration: durMs / 1000 });
          }
        },
        onError: (msg) => {
          if (get().currentTrack?.provider === 'spotify') {
            set({ playbackNotice: msg });
          }
        },
      });
    }

    // 3. Load IndexedDB local library + optionally merge Supabase user data
    const localTracks = await loadAllLocalTracksFromDb();
    set({ localTracks });

    if (get().preferences.syncToSupabase) {
      const remote = await fetchSupabaseUserPlayData();
      if (remote) {
        if (remote.playlists && remote.playlists.length > 0 && get().playlists.length === 0) {
          saveLocalPlaylists(remote.playlists);
          set({ playlists: remote.playlists });
        }
        if (remote.favorites && remote.favorites.length > 0 && get().favorites.length === 0) {
          saveLocalFavorites(remote.favorites);
          set({ favorites: remote.favorites });
        }
      }
    }

    await Promise.all([get().refreshCapabilities(), get().fetchDiscoverHome()]);
  },

  refreshCapabilities: async () => {
    try {
      const { officialSessions } = get();
      const headers: Record<string, string> = {};
      if (officialSessions.spotifyAccessToken) headers['x-spotify-token'] = officialSessions.spotifyAccessToken;
      if (officialSessions.appleMusicAuthorized) headers['x-apple-music-auth'] = '1';
      if (officialSessions.tidalAccessToken) headers['x-tidal-token'] = officialSessions.tidalAccessToken;
      const res = await fetch('/api/play/capabilities', { headers });
      if (res.ok) {
        const d = await res.json();
        set({
          capabilities: musicProviderRegistry.listCapabilities(d.providers),
          envStatus: d.envStatus || {},
          oauthClients: d.oauthClients || { spotifyClientId: '', tidalClientId: '', hasAppleMusicToken: false },
        });
      }
    } catch {}
  },

  connectSpotify: async () => {
    try {
      const clientId = get().oauthClients.spotifyClientId;
      if (!clientId) throw new Error('Add SPOTIFY_CLIENT_ID in .env or .env.local and restart server first.');
      await startSpotifyPkceLogin(clientId);
    } catch (err: any) {
      set({ toastMessage: err?.message || 'Configure SPOTIFY_CLIENT_ID in .env / .env.local first' });
      setTimeout(() => set({ toastMessage: null }), 3200);
    }
  },

  connectAppleMusic: async () => {
    try {
      const { storefront, authorized } = await authorizeAppleMusicKit();
      const next = saveOfficialSessions({ appleMusicAuthorized: authorized, appleMusicStorefront: storefront });
      set({
        officialSessions: next,
        toastMessage: authorized ? 'Connected Apple MusicKit cleanly!' : 'Apple Music authorization incomplete',
      });
      setTimeout(() => set({ toastMessage: null }), 3000);
      await get().refreshCapabilities();
    } catch (err: any) {
      set({ toastMessage: err?.message || 'Apple MusicKit authorization failed' });
      setTimeout(() => set({ toastMessage: null }), 3400);
    }
  },

  connectTidal: async () => {
    try {
      const clientId = get().oauthClients.tidalClientId;
      if (!clientId) throw new Error('Add TIDAL_CLIENT_ID in .env or .env.local first.');
      await startTidalPkceLogin(clientId);
    } catch (err: any) {
      set({ toastMessage: err?.message || 'Configure TIDAL_CLIENT_ID in .env / .env.local first' });
      setTimeout(() => set({ toastMessage: null }), 3200);
    }
  },

  disconnectOfficialProvider: (provider) => {
    const next = clearOfficialSession(provider);
    set({ officialSessions: next, toastMessage: `Disconnected ${provider}` });
    setTimeout(() => set({ toastMessage: null }), 2200);
    get().refreshCapabilities();
  },

  fetchDiscoverHome: async (mood) => {
    const nextMood = mood !== undefined ? mood : get().selectedMood;
    set({ discoverLoading: true, discoverError: null, selectedMood: nextMood });
    try {
      const qs = nextMood ? `?mood=${encodeURIComponent(nextMood)}` : '';
      const res = await fetch(`/api/play/home${qs}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      const mapPlaylist = (p: any, fallbackProv: ProviderId): MusicPlaylist => ({
        id: p.id,
        name: p.name,
        description: p.description || '',
        artworkUrl: p.artworkUrl,
        provider: p.provider || fallbackProv,
        isLocalOnly: false,
        tracks: [],
        creator: p.creator,
        sourceUrl: p.sourceUrl,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      set({
        discoverLoading: false,
        audiusTracks: d.audiusTracks || [],
        undergroundTracks: d.undergroundTracks || [],
        jamendoTracks: d.jamendoTracks || [],
        ccmixterTracks: d.ccmixterTracks || [],
        audiusPlaylists: (d.audiusPlaylists || []).map((p: any) => mapPlaylist(p, 'audius')),
        archiveTracks: d.archiveTracks || [],
        fmaTracks: d.fmaTracks || [],
        openverseTracks: d.openverseTracks || [],
        somaChannels: d.somaChannels || [],
        radioStations: d.radioStations || [],
        youtubeFeeds: d.youtubeFeeds || [],
        itunesHot: d.itunesHot || [],
        deezerCharts: {
          tracks: d.deezerCharts?.tracks || [],
          artists: d.deezerCharts?.artists || [],
          albums: d.deezerCharts?.albums || [],
          playlists: (d.deezerCharts?.playlists || []).map((p: any) => mapPlaylist(p, 'deezer')),
        },
        freshReleases: d.freshReleases || [],
      });
    } catch (err: any) {
      set({
        discoverLoading: false,
        discoverError: err?.message || 'Unable to load discovery feeds. Offline Local Library remains available.',
      });
    }
  },

  closeDetailView: () => set({ detailView: null }),

  openArtistDetail: async (artistId, provider, fallbackName) => {
    const inferred: ProviderId = provider || (artistId.startsWith('deezer:') ? 'deezer' : 'audius');
    set({
      detailView: {
        type: 'artist',
        title: fallbackName || 'Artist Profile',
        subtitle: inferred === 'deezer' ? 'Deezer Chart Artist (30s samples)' : 'Audius Creator Catalog (Full Tracks)',
        providerLabel: inferred === 'deezer' ? 'Deezer' : 'Audius',
        tracks: [],
        loading: true,
      },
    });
    try {
      const res = await musicProviderRegistry.getAdapter(inferred).getArtist(artistId);
      set({
        detailView: {
          type: 'artist',
          title: res.artist?.name || fallbackName || 'Artist',
          subtitle: res.artist?.followers
            ? `${res.artist.followers.toLocaleString()} followers · ${res.tracks.length} tracks`
            : `${res.tracks.length} tracks`,
          artworkUrl: res.artist?.artworkUrl,
          providerLabel: inferred === 'deezer' ? 'Deezer' : 'Audius',
          sourceUrl: res.artist?.sourceUrl,
          tracks: res.tracks,
          loading: false,
        },
      });
    } catch {
      set((s) => (s.detailView ? { detailView: { ...s.detailView, loading: false } } : {}));
    }
  },

  openAlbumDetail: async (album) => {
    set({
      detailView: {
        type: 'album',
        title: album.name,
        subtitle: album.artist,
        artworkUrl: album.artworkUrl,
        providerLabel: 'Deezer Album',
        sourceUrl: album.sourceUrl,
        tracks: [],
        loading: true,
      },
    });
    try {
      const res = await musicProviderRegistry.getAdapter(album.provider).getAlbum(album.id);
      set({
        detailView: {
          type: 'album',
          title: res.album?.name || album.name,
          subtitle: `${res.album?.artist || album.artist} · ${res.tracks.length} tracks`,
          artworkUrl: res.album?.artworkUrl || album.artworkUrl,
          providerLabel: 'Deezer Album',
          sourceUrl: res.album?.sourceUrl || album.sourceUrl,
          tracks: res.tracks,
          loading: false,
        },
      });
    } catch {
      set((s) => (s.detailView ? { detailView: { ...s.detailView, loading: false } } : {}));
    }
  },

  openPlaylistDetail: async (playlist) => {
    set({
      detailView: {
        type: 'playlist',
        title: playlist.name,
        subtitle: playlist.creator ? `Curated by ${playlist.creator}` : playlist.description || 'Curated Playlist',
        artworkUrl: playlist.artworkUrl,
        providerLabel: playlist.provider === 'deezer' ? 'Deezer Playlist' : 'Audius Playlist',
        sourceUrl: playlist.sourceUrl,
        tracks: playlist.tracks || [],
        loading: !playlist.tracks || playlist.tracks.length === 0,
      },
    });
    try {
      const tracks = await get().loadProviderPlaylistTracks(playlist);
      set((s) =>
        s.detailView
          ? {
              detailView: {
                ...s.detailView,
                tracks,
                loading: false,
              },
            }
          : {}
      );
    } catch {
      set((s) => (s.detailView ? { detailView: { ...s.detailView, loading: false } } : {}));
    }
  },

  fetchCurrentLyrics: async (trackArg) => {
    const t = trackArg ?? get().currentTrack;
    if (!t || t.streamType === 'live-radio') {
      set({ lyrics: null, lyricsLoading: false });
      return;
    }
    set({ lyricsLoading: true, lyrics: null });
    try {
      const qs = new URLSearchParams({ artist: t.artist || '', title: t.title || '' });
      const res = await fetch(`/api/play/lyrics?${qs.toString()}`);
      if (!res.ok) throw new Error('Lyrics HTTP error');
      const d = await res.json();
      set({
        lyricsLoading: false,
        lyrics: {
          found: Boolean(d.found),
          trackName: d.trackName,
          artistName: d.artistName,
          syncedLines: d.syncedLyrics ? parseLrcLyrics(d.syncedLyrics) : [],
          plainLyrics: d.plainLyrics || '',
          source: d.source,
        },
      });
    } catch {
      set({ lyricsLoading: false, lyrics: { found: false, syncedLines: [] } });
    }
  },

  startTrackRadio: async (track) => {
    const seed = track.genre || track.artist || track.title || 'electronic';
    set({ toastMessage: `Building Auto-Radio from "${track.title}"...` });
    try {
      const res = await fetch(`/api/play/radio-seed?seed=${encodeURIComponent(seed)}&exclude=${encodeURIComponent(track.id)}`);
      const d = await res.json();
      const radioTracks: MusicTrack[] = d?.tracks || [];
      if (radioTracks.length === 0) {
        set({ toastMessage: 'No additional radio tracks returned right now' });
        setTimeout(() => set({ toastMessage: null }), 2200);
        return;
      }
      const nextQueue = [track, ...radioTracks];
      await get().playTrack(track, nextQueue);
      set({ isQueueOpen: true, toastMessage: `Song Radio started (${radioTracks.length} full tracks queued)` });
      setTimeout(() => set({ toastMessage: null }), 2500);
    } catch {
      set({ toastMessage: 'Unable to reach Song Radio right now' });
      setTimeout(() => set({ toastMessage: null }), 2200);
    }
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSearchProvider: (searchProvider) => set({ searchProvider }),
  setSearchType: (searchType) => set({ searchType }),
  setSearchFullOnly: (searchFullOnly) => set({ searchFullOnly }),

  runSearch: async (page = 1) => {
    const { searchQuery, searchProvider, searchType, searchFullOnly, preferences, officialSessions } = get();
    set({ isSearching: true, searchError: null, searchPage: page });
    try {
      const result = await musicProviderRegistry.unifiedSearch(searchQuery, searchProvider, {
        type: searchType,
        page,
        fullOnly: searchFullOnly,
        audioOnly: preferences.audioOnlyMode && searchProvider === 'all',
        spotifyToken: officialSessions.spotifyAccessToken,
        appleMusicAuthorized: officialSessions.appleMusicAuthorized,
        tidalToken: officialSessions.tidalAccessToken,
      });
      set({ isSearching: false, searchResults: result });
    } catch (err: any) {
      set({
        isSearching: false,
        searchError: err?.message || 'Search failed',
      });
    }
  },

  playYouTubeUrl: async (urlOrId) => {
    const vid = parseYouTubeVideoId(urlOrId);
    if (!vid) return false;
    try {
      const res = await fetch(`/api/play/youtube-url?url=${encodeURIComponent(urlOrId.trim())}`);
      if (res.ok) {
        const d = await res.json();
        if (d?.track) {
          await get().playTrack(d.track);
          return true;
        }
      }
    } catch {}
    const canonical = `https://www.youtube.com/watch?v=${vid}`;
    await get().playTrack({
      id: `youtube:${vid}`,
      externalId: vid,
      provider: 'youtube',
      providerLabel: 'YouTube Music',
      title: `YouTube Track (${vid})`,
      artist: 'YouTube Music',
      album: 'YouTube Music',
      durationSec: 0,
      artworkUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      streamUrl: canonical,
      streamType: 'embed',
      canDownload: false,
      license: 'YouTube Music',
      sourceUrl: canonical,
      isPlayable: true,
    });
    return true;
  },

  loadProviderPlaylistTracks: async (playlist) => {
    if (playlist.tracks && playlist.tracks.length > 0) return playlist.tracks;
    if (playlist.provider === 'audius' || playlist.provider === 'deezer') {
      const fetched = await musicProviderRegistry.getAdapter(playlist.provider).getPlaylist(playlist.id);
      return fetched?.tracks || [];
    }
    return [];
  },

  importLocalFiles: async (files) => {
    const arr = Array.from(files || []).filter((f) => isSupportedAudioFileName(f.name, f.type));
    if (arr.length === 0) {
      set({ toastMessage: 'No supported audio files found (MP3, WAV, FLAC, M4A, AAC, OGG, OPUS)' });
      setTimeout(() => set({ toastMessage: null }), 2800);
      return 0;
    }
    set({ localImportStatus: `Importing ${arr.length} local audio file(s)...` });
    const imported: MusicTrack[] = [];
    for (const f of arr) {
      const t = await saveLocalTrackToDb(f);
      imported.push(t);
    }
    set((s) => ({
      localTracks: [...imported, ...s.localTracks],
      localImportStatus: null,
      toastMessage: `Imported ${imported.length} tracks into Local Library 🎵`,
    }));
    setTimeout(() => set({ toastMessage: null }), 2600);
    return imported.length;
  },

  removeLocalTrack: async (id) => {
    await deleteLocalTrackFromDb(id);
    set((s) => ({
      localTracks: s.localTracks.filter((t) => t.id !== id),
    }));
  },

  setLocalSearchQuery: (localSearchQuery) => set({ localSearchQuery }),
  setLocalSortBy: (localSortBy) => set({ localSortBy }),

  playTrack: async (track, contextList) => {
    const st = get();
    let nextQueue = st.queue;
    let nextIdx = st.queueIndex;

    if (contextList && contextList.length > 0) {
      nextQueue = contextList;
      nextIdx = contextList.findIndex((t) => t.id === track.id);
      if (nextIdx < 0) nextIdx = 0;
    } else {
      const existingIdx = st.queue.findIndex((t) => t.id === track.id);
      if (existingIdx >= 0) {
        nextIdx = existingIdx;
      } else {
        nextQueue = [track, ...st.queue];
        nextIdx = 0;
      }
    }

    // Update History
    const entry: HistoryEntry = {
      track,
      playedAt: new Date().toISOString(),
      positionSec: st.positions[track.id] || 0,
    };
    const nextHistory = [entry, ...st.history.filter((h) => h.track.id !== track.id)].slice(0, 80);
    saveLocalHistory(nextHistory);
    if (st.preferences.syncToSupabase) syncHistoryToSupabase(track, entry.positionSec);

    // Media Session OS Integration
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album || track.providerLabel,
          artwork: track.artworkUrl ? [{ src: track.artworkUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
        });
        navigator.mediaSession.setActionHandler('play', () => get().togglePlayPause());
        navigator.mediaSession.setActionHandler('pause', () => get().togglePlayPause());
        navigator.mediaSession.setActionHandler('previoustrack', () => get().playPrevious());
        navigator.mediaSession.setActionHandler('nexttrack', () => get().playNext());
      } catch {}
    }

    // Route 1: YouTube Music Stream via Official IFrame Player API
    if (track.provider === 'youtube' || (track.streamType === 'embed' && track.provider !== 'tidal')) {
      if (st.preferences.audioOnlyMode) {
        youtubePlayerController.destroy();
        playAudioController.pause();
        set({
          youtubeVideoId: null,
          externalEmbedUrl: null,
          isPlaying: false,
          playbackError: 'Audio-Only Mode is active (no video shown). Turn Audio-Only OFF only if you allow YouTube\'s visible 200x200 player.',
        });
        return;
      }
      playAudioController.pause();
      set({
        queue: nextQueue,
        queueIndex: nextIdx,
        currentTrack: track,
        youtubeVideoId: track.externalId,
        externalEmbedUrl: null,
        isPlaying: true,
        currentTime: 0,
        duration: track.durationSec || 0,
        history: nextHistory,
        playbackNotice: null,
        playbackError: null,
      });
      get().fetchCurrentLyrics(track);
      return;
    }

    // Route 2: Official Spotify SDK (Premium) or Fallback Player
    if (track.provider === 'spotify') {
      youtubePlayerController.destroy();
      playAudioController.pause();
      const sess = st.officialSessions;
      const trackShortId = track.id.replace(/^spotify:/, '');
      if (sess.spotifyAccessToken && sess.spotifyDeviceId && sess.spotifyIsPremium) {
        set({
          queue: nextQueue,
          queueIndex: nextIdx,
          currentTrack: track,
          youtubeVideoId: null,
          externalEmbedUrl: null,
          history: nextHistory,
          playbackNotice: null,
          playbackError: null,
        });
        get().fetchCurrentLyrics(track);
        try {
          await playSpotifySdkTrack(track.externalId, sess.spotifyDeviceId, sess.spotifyAccessToken);
          set({ isPlaying: true });
        } catch (err: any) {
          set({
            externalEmbedUrl: `https://open.spotify.com/embed/track/${encodeURIComponent(trackShortId)}`,
            playbackNotice: err?.message || 'Spotify playback fallback active',
          });
        }
      } else {
        set({
          queue: nextQueue,
          queueIndex: nextIdx,
          currentTrack: track,
          youtubeVideoId: null,
          externalEmbedUrl: `https://open.spotify.com/embed/track/${encodeURIComponent(trackShortId)}`,
          isPlaying: true,
          history: nextHistory,
          playbackNotice: 'Connect Spotify Premium in Settings for direct full-track playback.',
          playbackError: null,
        });
        get().fetchCurrentLyrics(track);
      }
      return;
    }

    // Route 3: Official Apple MusicKit JS v3 SDK
    if (track.provider === 'applemusic') {
      youtubePlayerController.destroy();
      playAudioController.pause();
      set({
        queue: nextQueue,
        queueIndex: nextIdx,
        currentTrack: track,
        youtubeVideoId: null,
        externalEmbedUrl: null,
        history: nextHistory,
        playbackNotice: null,
        playbackError: null,
      });
      get().fetchCurrentLyrics(track);
      try {
        await playAppleMusicKitSong(track.externalId);
        set({ isPlaying: true });
      } catch (err: any) {
        set({ isPlaying: false, playbackError: err?.message || 'Apple MusicKit playback failed' });
      }
      return;
    }

    // Route 4: TIDAL Player
    if (track.provider === 'tidal') {
      youtubePlayerController.destroy();
      playAudioController.pause();
      set({
        queue: nextQueue,
        queueIndex: nextIdx,
        currentTrack: track,
        youtubeVideoId: null,
        externalEmbedUrl: track.streamUrl || `https://embed.tidal.com/tracks/${encodeURIComponent(track.externalId)}`,
        isPlaying: true,
        history: nextHistory,
        playbackNotice: null,
        playbackError: null,
      });
      get().fetchCurrentLyrics(track);
      return;
    }

    youtubePlayerController.destroy();
    set({
      queue: nextQueue,
      queueIndex: nextIdx,
      currentTrack: track,
      youtubeVideoId: null,
      externalEmbedUrl: null,
      history: nextHistory,
      playbackError: null,
      playbackNotice: null,
    });
    get().fetchCurrentLyrics(track);

    try {
      let playUrl = '';
      let isBlob = false;
      if (track.isLocalFile) {
        const blobUrl = await getLocalAudioBlobUrl(track.id);
        if (!blobUrl) throw new Error('Local audio file not found in browser storage');
        playUrl = blobUrl;
        isBlob = true;
      } else {
        const resolved = musicProviderRegistry
          .getAdapter(track.provider)
          .getStream(track, { enableCorsRelay: st.preferences.enableCorsRelay });
        if (resolved.mode === 'unavailable' || !resolved.playUrl) {
          throw new Error(resolved.notice || 'No stream URL available');
        }
        playUrl = resolved.playUrl;
        set({ playbackNotice: resolved.notice || null });
      }

      const resumeAt = track.streamType === 'live-radio' ? 0 : st.positions[track.id] || track.resumePositionSec || 0;
      await playAudioController.loadAndPlay(playUrl, isBlob, resumeAt);
      playAudioController.setPlaybackRate(track.streamType === 'live-radio' ? 1 : st.preferences.playbackRate);
      playAudioController.applyEqPreset(st.preferences.eqPreset);
      set({ isPlaying: true });
    } catch (err: any) {
      set({
        isPlaying: false,
        playbackError: err?.message || 'Could not start audio playback',
      });
    }
  },

  enqueueTrack: (track) => {
    set((s) => ({
      queue: [...s.queue, track],
      toastMessage: `Added "${track.title}" to Queue`,
    }));
    setTimeout(() => set({ toastMessage: null }), 2000);
  },

  removeFromQueue: (idx) => {
    set((s) => {
      const next = s.queue.filter((_, i) => i !== idx);
      let nextIdx = s.queueIndex;
      if (idx < nextIdx) nextIdx -= 1;
      if (idx === nextIdx) nextIdx = Math.min(next.length - 1, nextIdx);
      return { queue: next, queueIndex: nextIdx };
    });
  },

  clearQueue: () => set({ queue: [], queueIndex: -1 }),

  togglePlayPause: async () => {
    const st = get();
    if (!st.currentTrack) return;
    if (st.youtubeVideoId) {
      if (st.isPlaying) {
        youtubePlayerController.pause();
        set({ isPlaying: false });
      } else {
        youtubePlayerController.play();
        set({ isPlaying: true, playbackError: null });
      }
      return;
    }
    if (st.externalEmbedUrl) {
      set({ isPlaying: !st.isPlaying });
      return;
    }
    if (st.currentTrack.provider === 'spotify' && st.officialSessions.spotifyDeviceId) {
      await controlSpotifySdk('toggle');
      set({ isPlaying: !st.isPlaying });
      return;
    }
    if (st.currentTrack.provider === 'applemusic') {
      await controlAppleMusicKit('toggle');
      set({ isPlaying: !st.isPlaying });
      return;
    }
    if (st.isPlaying) {
      playAudioController.pause();
      set({ isPlaying: false });
    } else {
      try {
        await playAudioController.resume();
        set({ isPlaying: true, playbackError: null });
      } catch (err: any) {
        set({ playbackError: err?.message || 'Resume failed' });
      }
    }
  },

  playNext: async () => {
    const st = get();
    if (st.queue.length === 0) return;
    let nextIdx = st.queueIndex + 1;
    if (st.shuffle && st.queue.length > 1) {
      nextIdx = Math.floor(Math.random() * st.queue.length);
      if (nextIdx === st.queueIndex) nextIdx = (nextIdx + 1) % st.queue.length;
    } else if (nextIdx >= st.queue.length) {
      if (st.repeatMode === 'all') {
        nextIdx = 0;
      } else if (st.preferences.autoplayRadio && st.currentTrack && st.currentTrack.streamType !== 'live-radio') {
        // Auto-queue similar full-length songs just like Spotify Radio / YT Music Autoplay
        try {
          const seed = st.currentTrack.genre || st.currentTrack.artist || 'electronic';
          const exclude = st.queue.map((t) => t.id).slice(-25).join(',');
          const res = await fetch(`/api/play/radio-seed?seed=${encodeURIComponent(seed)}&exclude=${encodeURIComponent(exclude)}`);
          const d = await res.json();
          const more: MusicTrack[] = d?.tracks || [];
          if (more.length > 0) {
            const expanded = [...st.queue, ...more];
            await st.playTrack(more[0], expanded);
            return;
          }
        } catch {}
        set({ isPlaying: false });
        return;
      } else {
        set({ isPlaying: false });
        return;
      }
    }
    const target = st.queue[nextIdx];
    if (target) await st.playTrack(target, st.queue);
  },

  playPrevious: async () => {
    const st = get();
    if (st.currentTime > 4) {
      st.seekTo(0);
      return;
    }
    if (st.queue.length === 0) return;
    const prevIdx = st.queueIndex > 0 ? st.queueIndex - 1 : st.queue.length - 1;
    const target = st.queue[prevIdx];
    if (target) await st.playTrack(target, st.queue);
  },

  seekTo: (sec) => {
    const st = get();
    const target = Math.max(0, sec);
    if (st.youtubeVideoId) {
      youtubePlayerController.seekTo(target);
    } else if (st.currentTrack?.provider === 'spotify' && st.officialSessions.spotifyDeviceId) {
      controlSpotifySdk('seek', target);
    } else if (st.currentTrack?.provider === 'applemusic') {
      controlAppleMusicKit('seek', target);
    } else {
      playAudioController.seekTo(target);
    }
    set({ currentTime: target });
  },

  setVolume: (vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    playAudioController.setVolume(clamped, false);
    youtubePlayerController.setVolume(clamped, clamped === 0);
    controlSpotifySdk('volume', clamped);
    controlAppleMusicKit('volume', clamped);
    get().updatePreferences({ volume: clamped });
    set({ muted: clamped === 0 });
  },

  toggleMute: () => {
    const st = get();
    const nextMute = !st.muted;
    playAudioController.setVolume(st.preferences.volume, nextMute);
    youtubePlayerController.setVolume(st.preferences.volume, nextMute);
    set({ muted: nextMute });
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

  cycleRepeat: () =>
    set((s) => ({
      repeatMode: s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off',
    })),

  setPlaybackRate: (rate) => {
    playAudioController.setPlaybackRate(rate);
    youtubePlayerController.setPlaybackRate(rate);
    get().updatePreferences({ playbackRate: rate });
  },

  createPlaylist: (name, description = '') => {
    const id = `pl-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const pl: MusicPlaylist = {
      id,
      name: name.trim() || 'New Playlist',
      description,
      provider: 'local',
      isLocalOnly: true,
      tracks: [],
      createdAt: now,
      updatedAt: now,
    };
    const next = [pl, ...get().playlists];
    saveLocalPlaylists(next);
    set({ playlists: next, toastMessage: `Created local playlist "${pl.name}"` });
    setTimeout(() => set({ toastMessage: null }), 2200);
    if (get().preferences.syncToSupabase) syncPlaylistToSupabase(pl);
    return id;
  },

  renamePlaylist: (id, name, description) => {
    const next = get().playlists.map((p) =>
      p.id === id
        ? { ...p, name: name.trim() || p.name, description: description ?? p.description, updatedAt: new Date().toISOString() }
        : p
    );
    saveLocalPlaylists(next);
    set({ playlists: next });
    const updated = next.find((p) => p.id === id);
    if (updated && get().preferences.syncToSupabase) syncPlaylistToSupabase(updated);
  },

  deletePlaylist: (id) => {
    const next = get().playlists.filter((p) => p.id !== id);
    saveLocalPlaylists(next);
    set({ playlists: next });
    if (get().preferences.syncToSupabase) removePlaylistFromSupabase(id);
  },

  addTrackToPlaylist: (playlistId, track) => {
    const next = get().playlists.map((p) => {
      if (p.id !== playlistId) return p;
      const artworkUrl = p.artworkUrl || track.artworkUrl;
      return {
        ...p,
        artworkUrl,
        tracks: [...p.tracks, track],
        updatedAt: new Date().toISOString(),
      };
    });
    saveLocalPlaylists(next);
    set({ playlists: next, toastMessage: `Added "${track.title}" to playlist 🎶` });
    setTimeout(() => set({ toastMessage: null }), 2000);
    const updated = next.find((p) => p.id === playlistId);
    if (updated && get().preferences.syncToSupabase) syncPlaylistToSupabase(updated);
  },

  removeTrackFromPlaylist: (playlistId, index) => {
    const next = get().playlists.map((p) =>
      p.id === playlistId ? { ...p, tracks: p.tracks.filter((_, i) => i !== index), updatedAt: new Date().toISOString() } : p
    );
    saveLocalPlaylists(next);
    set({ playlists: next });
    const updated = next.find((p) => p.id === playlistId);
    if (updated && get().preferences.syncToSupabase) syncPlaylistToSupabase(updated);
  },

  reorderPlaylistTrack: (playlistId, fromIdx, toIdx) => {
    const next = get().playlists.map((p) => {
      if (p.id !== playlistId || toIdx < 0 || toIdx >= p.tracks.length) return p;
      const arr = [...p.tracks];
      const [item] = arr.splice(fromIdx, 1);
      arr.splice(toIdx, 0, item);
      return { ...p, tracks: arr, updatedAt: new Date().toISOString() };
    });
    saveLocalPlaylists(next);
    set({ playlists: next });
    const updated = next.find((p) => p.id === playlistId);
    if (updated && get().preferences.syncToSupabase) syncPlaylistToSupabase(updated);
  },

  playPlaylist: async (playlist, shuffled = false) => {
    const tracks = await get().loadProviderPlaylistTracks(playlist);
    if (tracks.length === 0) {
      set({ toastMessage: 'Playlist has no playable tracks' });
      setTimeout(() => set({ toastMessage: null }), 2000);
      return;
    }
    const ordered = shuffled ? [...tracks].sort(() => Math.random() - 0.5) : tracks;
    set({ shuffle: shuffled });
    await get().playTrack(ordered[0], ordered);
  },

  toggleFavorite: (track) => {
    const cur = get().favorites;
    const exists = cur.some((f) => f.id === track.id);
    const next = exists ? cur.filter((f) => f.id !== track.id) : [track, ...cur];
    saveLocalFavorites(next);
    set({
      favorites: next,
      toastMessage: exists ? 'Removed from Favorites' : `Saved "${track.title}" to Favorites ♥`,
    });
    setTimeout(() => set({ toastMessage: null }), 1800);
    if (get().preferences.syncToSupabase) syncFavoriteToSupabase(track, !exists);
  },

  downloadTrack: async (track) => {
    const check = validateDownloadPermission(track);
    if (!check.allowed) {
      set({ toastMessage: `Download disabled: ${check.reason}` });
      setTimeout(() => set({ toastMessage: null }), 3400);
      return;
    }

    const dlId = `dl-${Date.now()}`;
    const ext = track.format || 'mp3';
    const record: DownloadRecord = {
      id: dlId,
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      provider: track.provider,
      status: 'downloading',
      progressPct: 25,
      fileSizeBytes: track.fileSizeBytes,
      format: ext.toUpperCase(),
      license: check.reason,
      storageLocation: 'Device Download',
      createdAt: new Date().toISOString(),
    };
    set((s) => ({ downloads: [record, ...s.downloads] }));

    try {
      let blobUrl: string | null = null;
      let size = track.fileSizeBytes;
      if (track.isLocalFile) {
        blobUrl = await getLocalAudioBlobUrl(track.id);
      } else {
        const rawTarget = track.downloadUrl || track.streamUrl;
        const relayUrl = `/api/play/stream?url=${encodeURIComponent(rawTarget)}`;
        const res = await fetch(relayUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        size = blob.size;
        blobUrl = URL.createObjectURL(blob);
      }
      if (!blobUrl) throw new Error('Audio blob unavailable');

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${track.artist} - ${track.title}.${ext}`.replace(/[\\/:*?"<>|]/g, '_');
      a.click();
      setTimeout(() => blobUrl && URL.revokeObjectURL(blobUrl), 2500);

      set((s) => {
        const nextDls = s.downloads.map((d) =>
          d.id === dlId ? { ...d, status: 'completed' as const, progressPct: 100, fileSizeBytes: size } : d
        );
        saveLocalDownloads(nextDls);
        return { downloads: nextDls, toastMessage: `Downloaded "${track.title}" (${ext.toUpperCase()})` };
      });
      setTimeout(() => set({ toastMessage: null }), 2600);
    } catch (err: any) {
      set((s) => {
        const nextDls = s.downloads.map((d) =>
          d.id === dlId ? { ...d, status: 'failed' as const, progressPct: 0, error: err?.message } : d
        );
        saveLocalDownloads(nextDls);
        return { downloads: nextDls, toastMessage: 'Download failed — provider stream refused transfer' };
      });
      setTimeout(() => set({ toastMessage: null }), 2800);
    }
  },

  updatePreferences: (patch) => {
    const next = { ...get().preferences, ...patch };
    saveLocalPreferences(next);
    if (patch.eqPreset) playAudioController.applyEqPreset(patch.eqPreset);
    if (patch.audioOnlyMode === true && get().youtubeVideoId) {
      youtubePlayerController.destroy();
      set({ preferences: next, youtubeVideoId: null, isPlaying: false });
    } else {
      set({ preferences: next });
    }
    if (patch.audioOnlyMode !== undefined && get().activeTab === 'search') {
      setTimeout(() => get().runSearch(1), 0);
    }
    if (next.syncToSupabase) syncPreferencesToSupabase(next);
  },

  clearHistory: () => {
    saveLocalHistory([]);
    set({ history: [] });
  },
}));
