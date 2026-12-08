import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Clock,
  Compass,
  Disc3,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  HardDrive,
  Heart,
  Home,
  ListMusic,
  Music,
  Music2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '@/services/api';
import { AUDIO_PRESETS } from '@/services/audioStudioEngine';
import { PlayNavTab, ProviderId, VisualizerMode } from '@/features/play/types';
import { filterAndSortLocalTracks } from '@/features/play/localAudioEngine';
import { parseYouTubeVideoId } from '@/features/play/providers/providerRegistry';
import { useMasterPlayStore } from '@/features/play/stores/useMasterPlayStore';
import { PlayTrackRow } from '@/features/play/components/PlayTrackRow';
import { PlayVisualizerCanvas } from '@/features/play/components/PlayVisualizerCanvas';
import { PlayPlayerBar } from '@/features/play/components/PlayPlayerBar';

const NAV_ITEMS: { id: PlayNavTab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home className="h-4 w-4" /> },
  { id: 'discover', label: 'Discover', icon: <Sparkles className="h-4 w-4" /> },
  { id: 'search', label: 'Search', icon: <Search className="h-4 w-4" /> },
  { id: 'explore', label: 'Explore', icon: <Compass className="h-4 w-4" /> },
  { id: 'library', label: 'My Library', icon: <HardDrive className="h-4 w-4" /> },
  { id: 'playlists', label: 'Playlists', icon: <ListMusic className="h-4 w-4" /> },
  { id: 'favorites', label: 'Favorites', icon: <Heart className="h-4 w-4" /> },
  { id: 'downloads', label: 'Downloads', icon: <Download className="h-4 w-4" /> },
  { id: 'radio', label: 'Internet Radio', icon: <Radio className="h-4 w-4" /> },
  { id: 'recent', label: 'Recently Played', icon: <Clock className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
];

const GENRES = ['Electronic', 'Jazz', 'Ambient', 'Lo-Fi', 'Classical', 'Rock', 'Acoustic', 'Synthwave'];
const RADIO_TAGS = ['top', 'pop', 'jazz', 'lo-fi', 'chillout', 'classical', 'news', 'sri lanka'];
const MOOD_CHIPS = [
  { id: '', label: 'All Vibes' },
  { id: 'Lo-Fi', label: 'Lo-Fi & Study' },
  { id: 'Electronic', label: 'Electronic' },
  { id: 'Pop', label: 'Pop & Vocals' },
  { id: 'Hip-Hop/Rap', label: 'Hip-Hop & Beats' },
  { id: 'House', label: 'House & Club' },
  { id: 'Acoustic', label: 'Acoustic' },
  { id: 'Jazz', label: 'Jazz & Soul' },
  { id: 'Classical', label: 'Classical & Piano' },
  { id: 'Ambient', label: 'Ambient & Sleep' },
];

export const MasterPlayPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const cloudFileId = searchParams.get('fileId');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const {
    activeTab,
    capabilities,
    discoverLoading,
    discoverError,
    selectedMood,
    audiusTracks,
    undergroundTracks,
    jamendoTracks,
    ccmixterTracks,
    audiusPlaylists,
    archiveTracks,
    fmaTracks,
    openverseTracks,
    somaChannels,
    radioStations,
    youtubeFeeds,
    itunesHot,
    deezerCharts,
    freshReleases,
    detailView,
    officialSessions,
    envStatus,
    oauthClients,
    searchQuery,
    searchProvider,
    searchType,
    searchPage,
    searchFullOnly,
    isSearching,
    searchError,
    searchResults,
    localTracks,
    localSearchQuery,
    localSortBy,
    localImportStatus,
    playlists,
    favorites,
    history,
    downloads,
    preferences,
    toastMessage,
    setActiveTab,
    initWorkspace,
    fetchDiscoverHome,
    refreshCapabilities,
    connectSpotify,
    connectAppleMusic,
    connectTidal,
    disconnectOfficialProvider,
    openArtistDetail,
    openAlbumDetail,
    openPlaylistDetail,
    closeDetailView,
    setSearchQuery,
    setSearchProvider,
    setSearchType,
    setSearchFullOnly,
    runSearch,
    playYouTubeUrl,
    importLocalFiles,
    setLocalSearchQuery,
    setLocalSortBy,
    playTrack,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTrack,
    playPlaylist,
    updatePreferences,
    clearHistory,
    setFullscreenNowPlaying,
    togglePlayPause,
    toggleMute,
    seekTo,
    setVolume,
    currentTime,
  } = useMasterPlayStore();

  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [cloudImporting, setCloudImporting] = useState(false);

  useEffect(() => {
    initWorkspace();
  }, [initWorkspace]);

  // Open audio file from Master Cloud Drive if ?fileId= is passed
  useEffect(() => {
    if (!cloudFileId) return;
    let cancelled = false;
    (async () => {
      try {
        const [meta, blob] = await Promise.all([api.getFileById(cloudFileId), api.getFileBlob(cloudFileId)]);
        if (cancelled || !blob || !meta) return;
        const audioFile = new File([blob], meta.name, { type: meta.mime_type || 'audio/mpeg' });
        const count = await importLocalFiles([audioFile]);
        if (count > 0) {
          setActiveTab('library');
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [cloudFileId, importLocalFiles, setActiveTab]);

  // Debounced Unified Search when typing on Search tab (skipping raw URL pastes)
  useEffect(() => {
    if (activeTab !== 'search') return;
    if (parseYouTubeVideoId(searchQuery)) return;
    const t = window.setTimeout(() => {
      if (searchQuery.trim() || searchProvider !== 'all') {
        runSearch(1);
      }
    }, 380);
    return () => window.clearTimeout(t);
  }, [searchQuery, searchProvider, searchType, searchFullOnly, activeTab, runSearch]);

  // Global Player Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        setFullscreenNowPlaying(true);
      } else if (e.key === 'Escape') {
        setFullscreenNowPlaying(false);
      } else if (e.key === 'ArrowRight') {
        seekTo(currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        seekTo(Math.max(0, currentTime - 10));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setVolume(preferences.volume + 0.08);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolume(preferences.volume - 0.08);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlayPause, toggleMute, setFullscreenNowPlaying, seekTo, currentTime, setVolume, preferences.volume]);

  const filteredLocal = useMemo(
    () => filterAndSortLocalTracks(localTracks, localSearchQuery, localSortBy),
    [localTracks, localSearchQuery, localSortBy]
  );

  const visibleHistory = useMemo(
    () =>
      preferences.audioOnlyMode
        ? history.filter((h) => h.track.provider !== 'youtube' && h.track.streamType !== 'embed')
        : history,
    [history, preferences.audioOnlyMode]
  );

  const visibleFavorites = useMemo(
    () =>
      preferences.audioOnlyMode
        ? favorites.filter((t) => t.provider !== 'youtube' && t.streamType !== 'embed')
        : favorites,
    [favorites, preferences.audioOnlyMode]
  );

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;

  const handleImportDriveAudio = async () => {
    setCloudImporting(true);
    try {
      const files = await api.getFiles(null, false);
      const audioFiles = files.filter((f) =>
        ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus'].includes(f.extension.toLowerCase()) ||
        f.mime_type.startsWith('audio/')
      );
      const picked: File[] = [];
      for (const item of audioFiles.slice(0, 12)) {
        const blob = await api.getFileBlob(item.id);
        if (blob) picked.push(new File([blob], item.name, { type: item.mime_type || 'audio/mpeg' }));
      }
      if (picked.length > 0) await importLocalFiles(picked);
    } catch {}
    setCloudImporting(false);
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-950 text-slate-100 overflow-hidden">
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Navigation Rail (11 Original Sections) */}
        <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-white/10 bg-slate-900/60 backdrop-blur-xl p-4 overflow-y-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 via-purple-600 to-cyan-500 shadow-lg shadow-fuchsia-500/20">
                <Disc3 className="h-5 w-5 text-white animate-spin" style={{ animationDuration: '9s' }} />
              </div>
              <div>
                <div className="text-sm font-black tracking-tight text-white">MASTER PLAY</div>
                <div className="text-[10px] font-semibold text-fuchsia-300/80">Free Open Music</div>
              </div>
            </div>
            <button
              onClick={() => navigate('/drive')}
              title="Back to Master Cloud"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          <nav className="space-y-1 flex-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  activeTab === item.id
                    ? 'bg-gradient-to-r from-fuchsia-600/30 to-indigo-600/30 text-white border border-fuchsia-500/30'
                    : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'library' && localTracks.length > 0 && (
                  <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">{localTracks.length}</span>
                )}
                {item.id === 'favorites' && favorites.length > 0 && (
                  <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">{favorites.length}</span>
                )}
              </button>
            ))}
          </nav>

          {/* Compact Audio-Reactive Visualizer Card in Sidebar */}
          <div className="mt-4 pt-3 border-t border-white/10">
            <div className="flex items-center justify-between mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1"><Activity className="h-3 w-3 text-cyan-400" /> Live Spectrum</span>
              <button onClick={() => setFullscreenNowPlaying(true)} className="text-fuchsia-400 hover:underline">Expand</button>
            </div>
            <PlayVisualizerCanvas mode={preferences.visualizerMode} sensitivity={preferences.visualizerSensitivity} height={64} compact />
          </div>
        </aside>

        {/* Main Scrolling Content Canvas */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-gradient-to-b from-[#130d24] via-slate-950 to-slate-950">
          {/* Mobile + Tablet Top Header Bar */}
          <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-950/70 px-4 sm:px-6 py-3 backdrop-blur-xl">
            <div className="flex items-center gap-2 md:hidden">
              <button onClick={() => navigate('/drive')} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <span className="font-black text-sm text-white">MASTER PLAY</span>
            </div>

            {/* Unified Header Quick Search / Direct YouTube Full-Song Link */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (parseYouTubeVideoId(searchQuery)) {
                  await playYouTubeUrl(searchQuery);
                  return;
                }
                setActiveTab('search');
                runSearch(1);
              }}
              className="flex flex-1 max-w-xl items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-1.5 focus-within:border-fuchsia-500/50"
            >
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search full songs, artists, radio, or paste link..."
                className="w-full bg-transparent text-xs sm:text-sm text-white outline-none placeholder:text-slate-500"
              />
              <button type="submit" className="rounded-xl bg-fuchsia-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-fuchsia-500">
                {parseYouTubeVideoId(searchQuery) ? 'Play' : 'Search'}
              </button>
            </form>

            <div className="hidden sm:flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Upload className="h-3.5 w-3.5" /> Import Audio
              </button>
            </div>
          </header>

          {/* Responsive Mobile Nav Tabs */}
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-slate-900/70 px-3 py-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                  activeTab === item.id ? 'bg-fuchsia-600 text-white' : 'bg-white/5 text-slate-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Scrollable View Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-28 space-y-8">
            {/* In-App Spotify / YT Music Artist, Album & Playlist Detail View */}
            {detailView && (
              <div className="rounded-3xl border border-white/15 bg-gradient-to-b from-fuchsia-950/60 via-slate-900/95 to-slate-950 p-5 sm:p-7 space-y-5 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-20 w-20 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-800 border border-white/15 shadow-lg">
                      {detailView.artworkUrl ? (
                        <img src={detailView.artworkUrl} alt={detailView.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-fuchsia-300">
                          <Disc3 className="h-10 w-10" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        {detailView.type}
                      </span>
                      <h2 className="text-xl sm:text-3xl font-black text-white truncate">{detailView.title}</h2>
                      <p className="text-xs sm:text-sm text-slate-300 truncate">{detailView.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {detailView.tracks.length > 0 && (
                      <>
                        <button
                          onClick={() => playTrack(detailView.tracks[0], detailView.tracks)}
                          className="flex items-center gap-1.5 rounded-full bg-fuchsia-600 px-5 py-2 text-xs font-bold text-white hover:bg-fuchsia-500"
                        >
                          <Play className="h-4 w-4 fill-white" /> Play All
                        </button>
                        <button
                          onClick={() => {
                            const shuffled = [...detailView.tracks].sort(() => Math.random() - 0.5);
                            playTrack(shuffled[0], shuffled);
                          }}
                          className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
                        >
                          <Shuffle className="h-3.5 w-3.5" /> Shuffle
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => closeDetailView()}
                      className="rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/20"
                    >
                      Close ✕
                    </button>
                  </div>
                </div>

                {detailView.loading ? (
                  <div className="py-8 text-center text-xs text-slate-400">Loading full tracklist...</div>
                ) : detailView.tracks.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">No playable tracks returned for this item.</div>
                ) : (
                  <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                    {detailView.tracks.map((t, i) => (
                      <PlayTrackRow key={t.id} track={t} contextList={detailView.tracks} indexNum={i + 1} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {!detailView && (
              <>
            {/* ==================== 1. HOME ==================== */}
            {activeTab === 'home' && (
              <>
                {/* YT Music Mood & Vibe Filter Bar (Auto-Populates Full Songs Per Vibe) */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {MOOD_CHIPS.map((m) => (
                    <button
                      key={m.id || 'all'}
                      onClick={() => fetchDiscoverHome(m.id)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
                        selectedMood === m.id
                          ? 'border-white bg-white text-slate-950 shadow-lg'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Hero Auto-Radio & Live Visualizer Showcase */}
                <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-fuchsia-950/60 via-indigo-950/50 to-cyan-950/40 p-5 sm:p-7">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className="lg:col-span-7 space-y-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-cyan-300">
                        <Sparkles className="h-3.5 w-3.5" /> Auto-Populated Full-Song Streaming + Live Radio + Lyrics
                      </span>
                      <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                        {selectedMood ? `${selectedMood} Mix & Trending Full Songs` : 'Your Daily Auto-Mix, Charts & Free Full Songs'}
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Continuous full-length music, global top charts, live HD radio stations, and synchronized karaoke lyrics.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {audiusTracks.length > 0 && (
                          <button
                            onClick={() => {
                              const fullFeed = [...audiusTracks, ...jamendoTracks, ...ccmixterTracks, ...fmaTracks].filter((t) => t.isPlayable);
                              if (fullFeed[0]) playTrack(fullFeed[0], fullFeed);
                            }}
                            className="flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-4 py-2 text-xs font-bold text-white hover:bg-fuchsia-500 shadow-lg shadow-fuchsia-600/20"
                          >
                            <Play className="h-3.5 w-3.5 fill-white" /> Play Auto-Mix ({audiusTracks.length + jamendoTracks.length + ccmixterTracks.length})
                          </button>
                        )}
                        <button
                          onClick={() => fetchDiscoverHome()}
                          disabled={discoverLoading}
                          className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${discoverLoading ? 'animate-spin' : ''}`} />
                          Refresh Feeds
                        </button>
                        <button
                          onClick={() => updatePreferences({ audioOnlyMode: !preferences.audioOnlyMode })}
                          title="Keep Master Play strictly audio-only (no video streams)"
                          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                            preferences.audioOnlyMode
                              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                              : 'border-white/15 bg-white/10 text-slate-300'
                          }`}
                        >
                          <Music2 className="h-3.5 w-3.5" /> {preferences.audioOnlyMode ? 'Audio Only: ON' : 'Include Video Sources'}
                        </button>
                        <button
                          onClick={() => setActiveTab('library')}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <HardDrive className="h-3.5 w-3.5" /> My Local Library ({localTracks.length})
                        </button>
                      </div>
                    </div>
                    <div className="lg:col-span-5">
                      <PlayVisualizerCanvas mode={preferences.visualizerMode} sensitivity={preferences.visualizerSensitivity} height={150} />
                    </div>
                  </div>
                </div>

                {discoverError && (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 flex items-center justify-between">
                    <span>{discoverError}</span>
                    <button onClick={() => fetchDiscoverHome()} className="rounded-lg bg-amber-500/20 px-3 py-1 font-bold">Retry</button>
                  </div>
                )}

                {visibleHistory.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold text-white">Listen Again</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {visibleHistory.slice(0, 4).map((h) => (
                        <PlayTrackRow key={h.track.id} track={h.track} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Quick Picks Full-Song Mix (Audius + ccMixter) */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-white">Quick Picks · Full-Length Songs</h2>
                    <button onClick={() => { setSearchProvider('all'); setSearchFullOnly(true); setActiveTab('search'); runSearch(1); }} className="text-xs font-semibold text-fuchsia-400 hover:underline">
                      Browse All Full Songs →
                    </button>
                  </div>
                  {discoverLoading && audiusTracks.length === 0 ? (
                    <div className="text-xs text-slate-400">Loading live full-length catalogs...</div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {[...audiusTracks.slice(0, 6), ...ccmixterTracks.slice(0, 4)].map((t, i, arr) => (
                        <PlayTrackRow key={t.id} track={t} contextList={arr} indexNum={i + 1} />
                      ))}
                    </div>
                  )}
                </section>

                {/* Featured Audio Picks Full Songs */}
                {jamendoTracks.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-white">Featured Audio Picks · Full Songs</h2>
                      <button
                        onClick={() => { setSearchProvider('all'); setSearchType('tracks'); setActiveTab('search'); runSearch(1); }}
                        className="text-xs font-semibold text-amber-400 hover:underline"
                      >
                        Explore More →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {jamendoTracks.slice(0, 8).map((t, i) => (
                        <PlayTrackRow key={t.id} track={t} contextList={jamendoTracks} indexNum={i + 1} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Video Releases (only shown when Audio Only mode is disabled) */}
                {!preferences.audioOnlyMode && youtubeFeeds.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-white">Trending Music Releases</h2>
                      <button onClick={() => setActiveTab('settings')} className="text-xs font-semibold text-red-400 hover:underline">
                        Configure Provider Keys →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {youtubeFeeds.slice(0, 8).map((t, i) => (
                        <PlayTrackRow key={t.id} track={t} contextList={youtubeFeeds} indexNum={i + 1} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Audius Underground & Rising Artists Full Songs */}
                {undergroundTracks.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold text-white">Rising Underground Picks (Full Tracks)</h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {undergroundTracks.slice(0, 6).map((t, i) => (
                        <PlayTrackRow key={t.id} track={t} contextList={undergroundTracks} indexNum={i + 1} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Global Top Artists & Trending Albums (Deezer Charts — Clickable In-App Profiles) */}
                {(deezerCharts.artists.length > 0 || deezerCharts.albums.length > 0) && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-white">Global Charting Artists &amp; Albums</h2>
                      <span className="text-[11px] text-slate-400">Click any card to open tracklist inside Master Play</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                      {deezerCharts.artists.slice(0, 6).map((ar) => (
                        <div
                          key={ar.id}
                          onClick={() => openArtistDetail(ar.id, 'deezer', ar.name)}
                          className="group cursor-pointer rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-center hover:bg-white/[0.09] transition"
                        >
                          <div className="relative aspect-square rounded-full bg-slate-800 overflow-hidden mb-2.5 mx-auto">
                            {ar.artworkUrl ? (
                              <img src={ar.artworkUrl} alt={ar.name} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-fuchsia-400"><Music className="h-7 w-7" /></div>
                            )}
                          </div>
                          <div className="truncate text-xs font-bold text-white">{ar.name}</div>
                          <div className="truncate text-[10px] text-slate-400">Top Artist</div>
                        </div>
                      ))}
                      {deezerCharts.albums.slice(0, 6).map((al) => (
                        <div
                          key={al.id}
                          onClick={() => openAlbumDetail(al)}
                          className="group cursor-pointer rounded-2xl border border-white/10 bg-white/[0.04] p-3 hover:bg-white/[0.09] transition"
                        >
                          <div className="relative aspect-square rounded-xl bg-slate-800 overflow-hidden mb-2.5">
                            {al.artworkUrl ? (
                              <img src={al.artworkUrl} alt={al.name} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-cyan-400"><Disc3 className="h-8 w-8" /></div>
                            )}
                            <div className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-fuchsia-600 text-white shadow-lg opacity-0 group-hover:opacity-100 transition">
                              <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                            </div>
                          </div>
                          <div className="truncate text-xs font-bold text-white">{al.name}</div>
                          <div className="truncate text-[10px] text-slate-400">{al.artist}</div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Open-Licensed Full Tracks */}
                <section className="space-y-3">
                  <h2 className="text-base font-bold text-white">Open &amp; Public Domain Full Tracks</h2>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {[...fmaTracks.slice(0, 4), ...archiveTracks.slice(0, 3), ...openverseTracks.slice(0, 3)].map((t, _, arr) => (
                      <PlayTrackRow key={t.id} track={t} contextList={arr} />
                    ))}
                  </div>
                </section>

                {/* Curated Provider Playlists (Audius + Deezer Editorial Playlists) */}
                {(audiusPlaylists.length > 0 || deezerCharts.playlists.length > 0) && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold text-white">Curated Playlists</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      {[...audiusPlaylists, ...deezerCharts.playlists].slice(0, 12).map((pl) => (
                        <div
                          key={pl.id}
                          onClick={() => openPlaylistDetail(pl)}
                          className="group cursor-pointer rounded-2xl border border-white/10 bg-white/[0.04] p-3 hover:bg-white/[0.09] transition"
                        >
                          <div className="relative aspect-square rounded-xl bg-slate-800 overflow-hidden mb-2.5">
                            {pl.artworkUrl ? (
                              <img src={pl.artworkUrl} alt={pl.name} loading="lazy" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-fuchsia-400"><ListMusic className="h-8 w-8" /></div>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                playPlaylist(pl);
                              }}
                              title="Play Playlist Immediately"
                              className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-fuchsia-600 text-white shadow-lg opacity-0 group-hover:opacity-100 transition hover:scale-105"
                            >
                              <Play className="h-4 w-4 fill-white ml-0.5" />
                            </button>
                          </div>
                          <div className="truncate text-xs font-bold text-white">{pl.name}</div>
                          <div className="truncate text-[10px] text-slate-400">{pl.creator || 'Curated Playlist'}</div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* SomaFM Commercial-Free HD + Global Radio */}
                {(somaChannels.length > 0 || radioStations.length > 0) && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-white">Commercial-Free HD &amp; Live Radio</h2>
                      <button onClick={() => setActiveTab('radio')} className="text-xs font-semibold text-cyan-400 hover:underline">
                        All 50+ Stations →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {[...somaChannels.slice(0, 4), ...radioStations.slice(0, 4)].map((st, _, arr) => (
                        <PlayTrackRow key={st.id} track={st} contextList={arr} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Deezer / Apple Global Chart Previews */}
                {(deezerCharts.tracks.length > 0 || itunesHot.length > 0) && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold text-white">Global Pop Charts (30s Preview + Find Full Match)</h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {[...deezerCharts.tracks.slice(0, 4), ...itunesHot.slice(0, 4)].map((t, _, arr) => (
                        <PlayTrackRow key={t.id} track={t} contextList={arr} />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* ==================== 2. DISCOVER BY GENRE & FRESH RELEASES ==================== */}
            {activeTab === 'discover' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-xl font-black text-white">Discover Genres, Fresh Releases &amp; Underground Full Tracks</h1>
                  <p className="text-xs text-slate-400 mt-1">Automatically updated feeds, fresh releases &amp; curated pure audio songs.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {GENRES.map((g) => (
                    <button
                      key={g}
                      onClick={() => {
                        setSearchQuery(g);
                        setSearchProvider('all');
                        setSearchType('tracks');
                        setSearchFullOnly(true);
                        setActiveTab('search');
                        setTimeout(() => runSearch(1), 0);
                      }}
                      className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white hover:border-fuchsia-500/50 hover:bg-fuchsia-500/15 transition"
                    >
                      ♪ {g}
                    </button>
                  ))}
                </div>

                {freshReleases.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Fresh Releases</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {freshReleases.map((rel) => (
                        <button
                          key={rel.id}
                          onClick={() => {
                            setSearchQuery(`${rel.name} ${rel.artist}`);
                            setSearchProvider('all');
                            setSearchType('tracks');
                            setActiveTab('search');
                            setTimeout(() => runSearch(1), 0);
                          }}
                          className="text-left rounded-2xl border border-white/10 bg-white/[0.04] p-3 hover:bg-white/10 transition"
                        >
                          <div className="aspect-square rounded-xl bg-slate-800 overflow-hidden mb-2">
                            {rel.artworkUrl ? (
                              <img src={rel.artworkUrl} alt={rel.name} loading="lazy" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-cyan-400"><Disc3 className="h-8 w-8" /></div>
                            )}
                          </div>
                          <div className="truncate text-xs font-bold text-white">{rel.name}</div>
                          <div className="truncate text-[11px] text-slate-400">{rel.artist}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {[...audiusTracks, ...undergroundTracks, ...ccmixterTracks, ...fmaTracks, ...openverseTracks].map((t, _, arr) => (
                    <PlayTrackRow key={t.id} track={t} contextList={arr} />
                  ))}
                </div>
              </div>
            )}

            {/* ==================== 3. UNIFIED MULTI-PROVIDER SEARCH ==================== */}
            {activeTab === 'search' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(['tracks', 'artists', 'albums', 'playlists', 'radio'] as const).map((tp) => (
                      <button
                        key={tp}
                        onClick={() => setSearchType(tp)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize ${
                          searchType === tp ? 'bg-white text-slate-950' : 'bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {tp}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {searchType === 'tracks' && searchProvider === 'all' && (
                      <>
                        <button
                          onClick={() => updatePreferences({ audioOnlyMode: !preferences.audioOnlyMode })}
                          title="Exclude video players so all songs play strictly as pure audio with Visualizer"
                          className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                            preferences.audioOnlyMode
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
                          }`}
                        >
                          {preferences.audioOnlyMode ? '✓ Audio Only (No Video)' : 'Include YouTube Video'}
                        </button>
                        <button
                          onClick={() => setSearchFullOnly(!searchFullOnly)}
                          title="Filter out 30-second iTunes previews and show Full Songs Only"
                          className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                            searchFullOnly
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
                          }`}
                        >
                          {searchFullOnly ? '✓ Full Songs Only' : 'Include 30s Previews'}
                        </button>
                      </>
                    )}
                    <select
                      aria-label="Catalog Filter"
                      value={searchProvider}
                      onChange={(e) => setSearchProvider(e.target.value as any)}
                      className="rounded-full border border-white/15 bg-slate-900 px-3 py-1 text-[11px] font-semibold text-slate-200 outline-none"
                    >
                      <option value="all">All Music</option>
                      {(!preferences.audioOnlyMode
                        ? ['audius', 'jamendo', 'ccmixter', 'archive', 'fma', 'openverse', 'somafm', 'radiobrowser', 'youtube', 'spotify', 'applemusic', 'tidal', 'deezer', 'itunes']
                        : ['audius', 'jamendo', 'ccmixter', 'archive', 'fma', 'openverse', 'somafm', 'radiobrowser', 'spotify', 'applemusic', 'deezer', 'itunes']
                      ).map((p) => (
                        <option key={p} value={p}>
                          {p.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {searchProvider === 'youtube' && (
                  <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      YouTube policy requires keeping the official player visible (minimum 200×200px) during playback. For 100% pure audio with zero video, use <strong>All Providers (Audio Only)</strong>, <strong>Audius</strong>, <strong>Jamendo</strong>, or <strong>ccMixter</strong>.
                    </span>
                    <button
                      onClick={() => {
                        updatePreferences({ audioOnlyMode: true });
                        setSearchProvider('all');
                        setTimeout(() => runSearch(1), 0);
                      }}
                      className="rounded-lg bg-cyan-500/25 px-3 py-1 font-bold text-white hover:bg-cyan-500/40"
                    >
                      Switch to Audio Only
                    </button>
                  </div>
                )}

                {searchResults.warnings.map((w, i) => (
                  <div key={i} className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                    {w}
                  </div>
                ))}

                {searchError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between">
                    <span>{searchError}</span>
                    <button onClick={() => runSearch(searchPage)} className="rounded-lg bg-rose-500/20 px-3 py-1 font-bold">Retry</button>
                  </div>
                )}

                {isSearching ? (
                  <div className="py-12 text-center text-sm text-slate-400">Querying connected music providers...</div>
                ) : (
                  <div className="space-y-4">
                    {searchType === 'artists' && searchResults.artists.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {searchResults.artists.map((ar) => (
                          <div
                            key={ar.id}
                            onClick={() => openArtistDetail(ar.id, ar.provider, ar.name)}
                            className="cursor-pointer rounded-2xl border border-white/10 bg-white/5 p-3.5 space-y-2 hover:bg-white/10 transition"
                          >
                            {ar.artworkUrl && (
                              <img src={ar.artworkUrl} alt={ar.name} className="aspect-square w-full rounded-full object-cover mb-2" />
                            )}
                            <div className="font-bold text-sm text-white truncate">{ar.name}</div>
                            <div className="text-[11px] text-slate-400">Open Artist Profile →</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {searchType === 'albums' && searchResults.albums.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        {searchResults.albums.map((al) => (
                          <div
                            key={al.id}
                            onClick={() => openAlbumDetail(al)}
                            className="cursor-pointer rounded-2xl border border-white/10 bg-white/5 p-3 hover:bg-white/10 transition"
                          >
                            {al.artworkUrl && <img src={al.artworkUrl} alt={al.name} className="aspect-square w-full rounded-xl object-cover mb-2" />}
                            <div className="truncate text-xs font-bold text-white">{al.name}</div>
                            <div className="truncate text-[11px] text-slate-400">{al.artist}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {searchType === 'playlists' && searchResults.playlists.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {searchResults.playlists.map((pl) => (
                          <div
                            key={pl.id}
                            onClick={() => openPlaylistDetail(pl)}
                            className="cursor-pointer rounded-2xl border border-white/10 bg-white/5 p-3 hover:bg-white/10 transition"
                          >
                            {pl.artworkUrl && <img src={pl.artworkUrl} alt={pl.name} className="aspect-square w-full rounded-xl object-cover mb-2" />}
                            <div className="truncate text-xs font-bold text-white">{pl.name}</div>
                            <div className="truncate text-[11px] text-slate-400">{pl.creator || 'Curated Playlist'}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {(searchType === 'tracks' || searchType === 'radio') && (
                      <>
                        {searchResults.tracks.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-xs text-slate-400">
                            Enter a song title, artist, tag, or radio station above and click Search.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {searchResults.tracks.map((t, i) => (
                              <PlayTrackRow key={t.id} track={t} contextList={searchResults.tracks} indexNum={i + 1} />
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {/* Pagination */}
                    {searchResults.tracks.length > 0 && (
                      <div className="flex items-center justify-center gap-3 pt-2">
                        <button
                          onClick={() => runSearch(Math.max(1, searchPage - 1))}
                          disabled={searchPage <= 1}
                          className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold disabled:opacity-35"
                        >
                          Prev Page
                        </button>
                        <span className="text-xs text-slate-400">Page {searchPage}</span>
                        <button
                          onClick={() => runSearch(searchPage + 1)}
                          className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold"
                        >
                          Next Page
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== 4. EXPLORE PROVIDERS & CAPABILITIES ==================== */}
            {activeTab === 'explore' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-black text-white">Connected Music Providers &amp; Capabilities</h1>
                    <p className="text-xs text-slate-400 mt-1">Transparent per-provider licensing, streaming mode, and download permissions.</p>
                  </div>
                  <button onClick={() => refreshCapabilities()} className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20">
                    Refresh Status
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {capabilities.map((cap) => (
                    <div key={cap.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-extrabold text-white">{cap.name}</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              cap.available ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {cap.available ? 'Connected' : cap.requiresApiKey ? 'Key Needed' : 'Unavailable'}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-400 leading-relaxed">{cap.policyNote}</p>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                        <span className="rounded bg-white/10 px-2 py-0.5 text-slate-200">Stream: {cap.streamType}</span>
                        {cap.supportsDownload && <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">Legal Download</span>}
                        {!cap.supportsDownload && <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-400">Stream Only</span>}
                      </div>

                      {cap.id !== 'local' && (
                        <button
                          onClick={() => {
                            if (cap.id === 'radiobrowser') setActiveTab('radio');
                            else {
                              setSearchProvider(cap.id as ProviderId);
                              setSearchType('tracks');
                              setActiveTab('search');
                              setTimeout(() => runSearch(1), 0);
                            }
                          }}
                          className="w-full rounded-xl bg-white/10 py-2 text-xs font-bold text-white hover:bg-white/20"
                        >
                          Browse {cap.name}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ==================== 5. MY LIBRARY (PERSONAL LOCAL ENGINE) ==================== */}
            {activeTab === 'library' && (
              <div className="space-y-5">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    importLocalFiles(e.dataTransfer.files);
                  }}
                  className="rounded-3xl border-2 border-dashed border-emerald-500/40 bg-emerald-950/15 p-6 text-center space-y-3"
                >
                  <Upload className="h-8 w-8 text-emerald-400 mx-auto" />
                  <h2 className="text-lg font-extrabold text-white">Personal Local Music Engine</h2>
                  <p className="text-xs text-slate-300 max-w-xl mx-auto">
                    Drag &amp; drop MP3, WAV, FLAC, M4A, AAC, OGG, or OPUS files here. Audio metadata &amp; album art are extracted locally and stored strictly separate from online providers in IndexedDB with playback position memory.
                  </p>
                  {localImportStatus && <div className="text-xs font-bold text-emerald-300">{localImportStatus}</div>}
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button onClick={() => fileInputRef.current?.click()} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500">
                      Select Audio Files
                    </button>
                    <button onClick={() => folderInputRef.current?.click()} className="flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20">
                      <FolderOpen className="h-4 w-4" /> Import Folder
                    </button>
                    <button onClick={handleImportDriveAudio} disabled={cloudImporting} className="rounded-xl bg-indigo-600/80 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50">
                      {cloudImporting ? 'Loading Drive Audio...' : 'Import from Master Drive'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    value={localSearchQuery}
                    onChange={(e) => setLocalSearchQuery(e.target.value)}
                    placeholder="Filter local songs by title, artist, album, format..."
                    className="w-full sm:w-72 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white outline-none"
                  />
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400">Sort:</span>
                    <select
                      value={localSortBy}
                      onChange={(e) => setLocalSortBy(e.target.value as any)}
                      className="rounded-xl border border-white/10 bg-slate-900 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="added">Recently Added</option>
                      <option value="title">Title A–Z</option>
                      <option value="artist">Artist A–Z</option>
                      <option value="duration">Longest Duration</option>
                    </select>
                  </div>
                </div>

                {filteredLocal.length === 0 ? (
                  <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-10 text-center text-xs text-slate-400">
                    No local audio files imported yet. Drop audio files above to start your personal library!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredLocal.map((t, i) => (
                      <PlayTrackRow key={t.id} track={t} contextList={filteredLocal} showRemoveLocal indexNum={i + 1} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== 6. PLAYLISTS ==================== */}
            {activeTab === 'playlists' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newPlName.trim()) return;
                      const id = createPlaylist(newPlName, newPlDesc);
                      setSelectedPlaylistId(id);
                      setNewPlName('');
                      setNewPlDesc('');
                    }}
                    className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-white">Create Local Playlist</div>
                    <input
                      value={newPlName}
                      onChange={(e) => setNewPlName(e.target.value)}
                      placeholder="Playlist title..."
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white outline-none"
                    />
                    <input
                      value={newPlDesc}
                      onChange={(e) => setNewPlDesc(e.target.value)}
                      placeholder="Short description (optional)..."
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white outline-none"
                    />
                    <button type="submit" className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-fuchsia-600 py-2 text-xs font-bold text-white hover:bg-fuchsia-500">
                      <Plus className="h-4 w-4" /> Create Playlist
                    </button>
                  </form>

                  <div className="space-y-1.5">
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        onClick={() => {
                          setSelectedPlaylistId(pl.id);
                          setRenameTitle(pl.name);
                        }}
                        className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left transition ${
                          selectedPlaylist?.id === pl.id
                            ? 'border-fuchsia-500/50 bg-fuchsia-500/15'
                            : 'border-white/5 bg-white/[0.03] hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-white">{pl.name}</div>
                          <div className="text-[11px] text-slate-400">Local Playlist · {pl.tracks.length} tracks</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-8">
                  {selectedPlaylist ? (
                    <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <input
                              value={renameTitle || selectedPlaylist.name}
                              onChange={(e) => setRenameTitle(e.target.value)}
                              onBlur={() => renameTitle.trim() && renamePlaylist(selectedPlaylist.id, renameTitle)}
                              className="bg-transparent text-xl font-black text-white outline-none border-b border-transparent focus:border-fuchsia-500"
                            />
                          </div>
                          <p className="text-xs text-slate-400">
                            {selectedPlaylist.description || 'Stored locally (does not alter external streaming services).'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => playPlaylist(selectedPlaylist, false)}
                            className="flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-fuchsia-500"
                          >
                            <Play className="h-3.5 w-3.5 fill-white" /> Play
                          </button>
                          <button
                            onClick={() => playPlaylist(selectedPlaylist, true)}
                            className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                          >
                            <Shuffle className="h-3.5 w-3.5" /> Shuffle
                          </button>
                          <button
                            onClick={() => deletePlaylist(selectedPlaylist.id)}
                            className="rounded-xl bg-rose-500/15 p-2 text-rose-400 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {selectedPlaylist.tracks.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400">
                          Click the <strong>+</strong> icon on any song across Search, Home, or My Library to add tracks here.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {selectedPlaylist.tracks.map((tr, idx) => (
                            <div key={`${tr.id}-${idx}`} className="flex items-center gap-2">
                              <div className="flex-1 min-w-0">
                                <PlayTrackRow track={tr} contextList={selectedPlaylist.tracks} indexNum={idx + 1} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <button
                                  onClick={() => reorderPlaylistTrack(selectedPlaylist.id, idx, idx - 1)}
                                  disabled={idx === 0}
                                  className="rounded bg-white/5 p-1 text-slate-400 hover:text-white disabled:opacity-25"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => reorderPlaylistTrack(selectedPlaylist.id, idx, idx + 1)}
                                  disabled={idx === selectedPlaylist.tracks.length - 1}
                                  className="rounded bg-white/5 p-1 text-slate-400 hover:text-white disabled:opacity-25"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                              </div>
                              <button
                                onClick={() => removeTrackFromPlaylist(selectedPlaylist.id, idx)}
                                className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/15"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/10 p-10 text-center text-xs text-slate-400">
                      Create your first local playlist on the left.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== 7. FAVORITES ==================== */}
            {activeTab === 'favorites' && (
              <div className="space-y-4">
                <h1 className="text-xl font-black text-white">Favorites ({visibleFavorites.length})</h1>
                {visibleFavorites.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 p-10 text-center text-xs text-slate-400">
                    Click ♥ on any track or radio station to bookmark it here.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleFavorites.map((t, i) => (
                      <PlayTrackRow key={t.id} track={t} contextList={visibleFavorites} indexNum={i + 1} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== 8. AUTHORIZED DOWNLOAD MANAGER ==================== */}
            {activeTab === 'downloads' && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl font-black text-white">Authorized Download Manager</h1>
                  <p className="text-xs text-slate-400 mt-1">
                    Supports user-owned local files &amp; explicitly download-permitted Creative Commons / Public Domain tracks only. Protected services (YouTube / iTunes Previews / Radio) are strictly excluded.
                  </p>
                </div>
                {downloads.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 p-10 text-center text-xs text-slate-400">
                    No downloads started yet. Look for the green Download icon on Internet Archive, FMA, Openverse, or Local Library tracks.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {downloads.map((d) => (
                      <div key={d.id} className="rounded-2xl border border-white/10 bg-white/5 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-white">{d.title}</div>
                          <div className="text-xs text-slate-400">{d.artist} · {d.format} · {d.storageLocation}</div>
                          <div className="text-[11px] text-emerald-400 mt-0.5">License: {d.license}</div>
                        </div>
                        <div className="text-right text-xs">
                          <span className={`font-bold ${d.status === 'completed' ? 'text-emerald-400' : d.status === 'failed' ? 'text-rose-400' : 'text-amber-400'}`}>
                            {d.status.toUpperCase()} ({d.progressPct}%)
                          </span>
                          {d.fileSizeBytes && (
                            <div className="text-[11px] text-slate-400">{(d.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== 9. INTERNET RADIO ==================== */}
            {activeTab === 'radio' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-black text-white flex items-center gap-2">
                      <Globe className="h-5 w-5 text-cyan-400" /> Live Internet Radio Directory
                    </h1>
                    <p className="text-xs text-slate-400 mt-1">Global live public radio stations &amp; curated streaming channels.</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {RADIO_TAGS.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => {
                          setSearchQuery(tag === 'top' ? '' : tag);
                          setSearchProvider('radiobrowser');
                          setSearchType('radio');
                          setActiveTab('search');
                          setTimeout(() => runSearch(1), 0);
                        }}
                        className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300 capitalize hover:bg-cyan-500/20"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
                {somaChannels.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-300">Commercial-Free HD Channels</h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {somaChannels.map((st) => (
                        <PlayTrackRow key={st.id} track={st} contextList={somaChannels} />
                      ))}
                    </div>
                  </section>
                )}
                <section className="space-y-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Global Live Radio Stations</h2>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {radioStations.map((st) => (
                      <PlayTrackRow key={st.id} track={st} contextList={radioStations} />
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* ==================== 10. RECENTLY PLAYED ==================== */}
            {activeTab === 'recent' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-xl font-black text-white">Recently Played History ({visibleHistory.length})</h1>
                  {visibleHistory.length > 0 && (
                    <button onClick={clearHistory} className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20">
                      Clear History
                    </button>
                  )}
                </div>
                {visibleHistory.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 p-10 text-center text-xs text-slate-400">
                    Your listening history appears here automatically as you play tracks.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleHistory.map((h) => (
                      <PlayTrackRow key={`${h.track.id}-${h.playedAt}`} track={h.track} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== 11. SETTINGS & PRIVACY ==================== */}
            {activeTab === 'settings' && (
              <div className="max-w-3xl space-y-6">
                <h1 className="text-xl font-black text-white">Master Play Settings &amp; Privacy</h1>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Sliders className="h-4 w-4 text-fuchsia-400" /> Audio, Equalizer &amp; Visualizer
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Default Visualizer Mode</label>
                      <select
                        value={preferences.visualizerMode}
                        onChange={(e) => updatePreferences({ visualizerMode: e.target.value as VisualizerMode })}
                        className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-white"
                      >
                        <option value="bars">Frequency Bars</option>
                        <option value="spectrum">Spectrum Analyzer</option>
                        <option value="waveform">Waveform Oscilloscope</option>
                        <option value="circular">Circular Radial</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">10-Band EQ Preset</label>
                      <select
                        value={preferences.eqPreset}
                        onChange={(e) => updatePreferences({ eqPreset: e.target.value })}
                        className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-white"
                      >
                        {Object.entries(AUDIO_PRESETS).map(([k, p]) => (
                          <option key={k} value={k}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer pt-1">
                    <span>Pure Audio-Only Mode (hide video-based tracks from Home &amp; All Search so zero video players appear)</span>
                    <input
                      type="checkbox"
                      checked={preferences.audioOnlyMode}
                      onChange={(e) => updatePreferences({ audioOnlyMode: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer pt-1">
                    <span>Use Master Cloud CORS Audio Relay (enables Web Audio Visualizer on radio/public streams)</span>
                    <input
                      type="checkbox"
                      checked={preferences.enableCorsRelay}
                      onChange={(e) => updatePreferences({ enableCorsRelay: e.target.checked })}
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span>Autoplay Infinite Song Radio (automatically queues similar full-length songs when queue ends)</span>
                    <input
                      type="checkbox"
                      checked={preferences.autoplayRadio}
                      onChange={(e) => updatePreferences({ autoplayRadio: e.target.checked })}
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span>Sync Playlists, Favorites &amp; History to Master Cloud Supabase Account (when logged in)</span>
                    <input
                      type="checkbox"
                      checked={preferences.syncToSupabase}
                      onChange={(e) => updatePreferences({ syncToSupabase: e.target.checked })}
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" /> Server `.env` / `.env.local` Key Status &amp; Official Sign-In
                    </div>
                    <button
                      onClick={() => refreshCapabilities()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Reload Status
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">
                    All API keys &amp; secrets live strictly on the server inside <code className="text-emerald-300">.env</code> or <code className="text-emerald-300">.env.local</code> (zero secrets stored in browser UI or localStorage). Put the variable names below in your env file and click Reload Status:
                  </p>

                  {/* Strictly Read-Only .env Key Presence Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {[
                      { key: 'YOUTUBE_API_KEY', label: 'YouTube Data API v3 Search', link: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com' },
                      { key: 'JAMENDO_CLIENT_ID', label: 'Jamendo Creative Commons Catalog', link: 'https://devportal.jamendo.com/' },
                      { key: 'SPOTIFY_CLIENT_ID', label: 'Spotify OAuth / Catalog ID', link: 'https://developer.spotify.com/dashboard' },
                      { key: 'SPOTIFY_CLIENT_SECRET', label: 'Spotify Server Search Secret', link: 'https://developer.spotify.com/dashboard' },
                      { key: 'APPLE_MUSIC_DEV_TOKEN', label: 'Apple MusicKit Developer JWT', link: 'https://developer.apple.com/' },
                      { key: 'TIDAL_CLIENT_ID', label: 'TIDAL OAuth Client ID', link: 'https://developer.tidal.com/' },
                      { key: 'TIDAL_CLIENT_SECRET', label: 'TIDAL Server Search Secret', link: 'https://developer.tidal.com/' },
                    ].map((item) => {
                      const active = Boolean(envStatus?.[item.key]);
                      return (
                        <div key={item.key} className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5">
                          <div className="min-w-0">
                            <code className="font-mono text-[11px] font-bold text-slate-100">{item.key}</code>
                            <div className="text-[10px] text-slate-400 truncate">{item.label}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-500'}`}>
                              {active ? 'Loaded' : 'Not Set'}
                            </span>
                            <a href={item.link} target="_blank" rel="noopener noreferrer" title="Developer Portal" className="text-cyan-400 hover:text-cyan-300">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* User Account OAuth / MusicKit Connect Buttons (Requires matching .env variable) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-3.5 space-y-2">
                      <div className="font-bold text-white">Spotify Account</div>
                      <div className="text-[10px] text-slate-400">
                        {officialSessions.spotifyAccessToken
                          ? `Signed in: ${officialSessions.spotifyUserName}`
                          : oauthClients.spotifyClientId
                          ? 'Ready to sign in via PKCE'
                          : 'Set SPOTIFY_CLIENT_ID in .env'}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => connectSpotify()}
                          disabled={!oauthClients.spotifyClientId}
                          className="flex-1 rounded-lg bg-[#1db954] py-1.5 font-bold text-slate-950 disabled:opacity-35"
                        >
                          {officialSessions.spotifyAccessToken ? 'Reconnect' : 'Connect'}
                        </button>
                        {officialSessions.spotifyAccessToken && (
                          <button onClick={() => disconnectOfficialProvider('spotify')} className="rounded-lg bg-rose-500/20 px-2.5 py-1.5 font-bold text-rose-300">
                            Out
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-rose-500/20 bg-rose-950/15 p-3.5 space-y-2">
                      <div className="font-bold text-white">Apple MusicKit</div>
                      <div className="text-[10px] text-slate-400">
                        {officialSessions.appleMusicAuthorized
                          ? `Authorized (${officialSessions.appleMusicStorefront})`
                          : oauthClients.hasAppleMusicToken
                          ? 'Ready for Apple sign-in'
                          : 'Set APPLE_MUSIC_DEV_TOKEN in .env'}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => connectAppleMusic()}
                          disabled={!oauthClients.hasAppleMusicToken}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 font-bold text-white disabled:opacity-35"
                        >
                          {officialSessions.appleMusicAuthorized ? 'Re-Auth' : 'Authorize'}
                        </button>
                        {officialSessions.appleMusicAuthorized && (
                          <button onClick={() => disconnectOfficialProvider('applemusic')} className="rounded-lg bg-white/10 px-2.5 py-1.5 font-bold text-rose-300">
                            Out
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/15 p-3.5 space-y-2">
                      <div className="font-bold text-white">TIDAL Account</div>
                      <div className="text-[10px] text-slate-400">
                        {officialSessions.tidalAccessToken
                          ? `Signed in: ${officialSessions.tidalUserName}`
                          : oauthClients.tidalClientId
                          ? 'Ready to connect via PKCE'
                          : 'Set TIDAL_CLIENT_ID in .env'}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => connectTidal()}
                          disabled={!oauthClients.tidalClientId}
                          className="flex-1 rounded-lg bg-cyan-600 py-1.5 font-bold text-white disabled:opacity-35"
                        >
                          {officialSessions.tidalAccessToken ? 'Reconnect' : 'Connect'}
                        </button>
                        {officialSessions.tidalAccessToken && (
                          <button onClick={() => disconnectOfficialProvider('tidal')} className="rounded-lg bg-white/10 px-2.5 py-1.5 font-bold text-cyan-300">
                            Out
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Persistent Player Bar + Fullscreen Visualizer */}
      <PlayPlayerBar />

      {toastMessage && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-slate-900/95 px-4 py-2 text-xs font-bold text-white shadow-2xl">
          {toastMessage}
        </div>
      )}

      {/* Hidden File & Folder Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.weba"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importLocalFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        // @ts-ignore webkitdirectory folder picker support
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importLocalFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
};

export default MasterPlayPage;
