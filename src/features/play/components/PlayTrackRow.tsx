import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Heart,
  ListPlus,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MusicTrack } from '../types';
import { formatPlaybackTime } from '../localAudioEngine';
import { validateDownloadPermission } from '../providers/providerRegistry';
import { useMasterPlayStore } from '../stores/useMasterPlayStore';

interface Props {
  track: MusicTrack;
  contextList?: MusicTrack[];
  showRemoveLocal?: boolean;
  indexNum?: number;
}

export const PlayTrackRow: React.FC<Props> = ({
  track,
  contextList,
  showRemoveLocal = false,
  indexNum,
}) => {
  const {
    currentTrack,
    isPlaying,
    favorites,
    playlists,
    playTrack,
    togglePlayPause,
    toggleFavorite,
    enqueueTrack,
    addTrackToPlaylist,
    downloadTrack,
    removeLocalTrack,
    setSearchQuery,
    setSearchProvider,
    setSearchType,
    setSearchFullOnly,
    setActiveTab,
    runSearch,
    openArtistDetail,
    startTrackRadio,
  } = useMasterPlayStore();

  const [plMenuOpen, setPlMenuOpen] = useState(false);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [track.artworkUrl]);

  const isCurrent = currentTrack?.id === track.id;
  const isFav = favorites.some((f) => f.id === track.id);
  const dlCheck = validateDownloadPermission(track);

  const badgeTone =
    track.streamType === 'preview-30s'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : track.streamType === 'live-radio'
      ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

  const streamLabel =
    track.streamType === 'preview-30s'
      ? '30s Preview'
      : track.streamType === 'live-radio'
      ? 'Live Radio'
      : track.isLocalFile
      ? (track.format || 'LOCAL').toUpperCase()
      : '';

  const cleanAlbum =
    track.album &&
    track.album !== track.artist &&
    track.album !== track.providerLabel &&
    !/Embedded Player/i.test(track.album)
      ? track.album
      : '';

  return (
    <div
      className={`group relative flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition ${
        isCurrent
          ? 'border-fuchsia-500/50 bg-white/10 shadow-lg shadow-fuchsia-500/10'
          : 'border-white/5 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.07]'
      }`}
    >
      {indexNum !== undefined && (
        <span className="hidden sm:inline-block w-5 text-center text-xs font-mono text-slate-500">
          {indexNum}
        </span>
      )}

      {/* Artwork + Play Overlay */}
      <button
        onClick={() => (isCurrent ? togglePlayPause() : playTrack(track, contextList))}
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-800 border border-white/10"
      >
        {track.artworkUrl && !imgErr ? (
          <img
            src={track.artworkUrl}
            alt=""
            loading="lazy"
            onError={() => setImgErr(true)}
            className="h-full w-full object-cover"
          />
        ) : track.streamType === 'live-radio' ? (
          <div className="flex h-full w-full items-center justify-center text-cyan-400">
            <Radio className="h-5 w-5" />
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400">
            <Music2 className="h-5 w-5" />
          </div>
        )}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/50 transition ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-5 w-5 text-white fill-white" />
          ) : (
            <Play className="h-5 w-5 text-white fill-white ml-0.5" />
          )}
        </div>
      </button>

      {/* Track Info + Explicit Provider Attribution */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            onClick={() => (isCurrent ? togglePlayPause() : playTrack(track, contextList))}
            className={`cursor-pointer truncate text-sm font-semibold ${
              isCurrent ? 'text-fuchsia-300' : 'text-white'
            }`}
          >
            {track.title}
          </span>
          {!track.isPlayable && (
            <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
              Unavailable
            </span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <button
            type="button"
            onClick={() => {
              if (track.artistId && (track.provider === 'audius' || track.provider === 'deezer')) {
                openArtistDetail(track.artistId, track.provider, track.artist);
              } else {
                setSearchQuery(track.artist);
                setSearchProvider('all');
                setSearchType('tracks');
                setActiveTab('search');
                setTimeout(() => runSearch(1), 0);
              }
            }}
            className="truncate max-w-[180px] text-slate-300 hover:text-white hover:underline text-left"
          >
            {track.artist}
          </button>
          {streamLabel && (
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeTone}`}>
              {streamLabel}
            </span>
          )}
          {cleanAlbum && (
            <span className="hidden sm:inline truncate max-w-[200px] text-[11px] text-slate-500">
              {cleanAlbum}
            </span>
          )}
        </div>
      </div>

      {/* Duration & Actions */}
      <div className="flex items-center gap-1 shrink-0">
        {track.streamType === 'preview-30s' && (
          <button
            onClick={() => {
              setSearchQuery(`${track.title} ${track.artist}`);
              setSearchProvider('all');
              setSearchType('tracks');
              setSearchFullOnly(true);
              setActiveTab('search');
              setTimeout(() => runSearch(1), 0);
            }}
            title="Find full-length audio versions"
            className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/15 px-2 py-1 text-[10px] font-bold text-fuchsia-200 hover:bg-fuchsia-500/30 mr-1"
          >
            <Search className="h-3 w-3" /> Find Full
          </button>
        )}
        {track.durationSec > 0 && (
          <span className="hidden md:inline text-xs font-mono text-slate-400 mr-2">
            {formatPlaybackTime(track.durationSec)}
          </span>
        )}

        <button
          onClick={() => toggleFavorite(track)}
          title={isFav ? 'Remove Favorite' : 'Add to Favorites'}
          className={`rounded-xl p-2 transition ${
            isFav ? 'text-rose-400 hover:bg-rose-500/10' : 'text-slate-400 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-500' : ''}`} />
        </button>

        <button
          onClick={() => enqueueTrack(track)}
          title="Add to Queue"
          className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <ListPlus className="h-4 w-4" />
        </button>

        {track.streamType !== 'live-radio' && (
          <button
            onClick={() => startTrackRadio(track)}
            title="Start Infinite Song Radio based on this track"
            className="hidden md:flex rounded-xl p-2 text-slate-400 hover:bg-fuchsia-500/15 hover:text-fuchsia-300"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        )}

        {/* Add to Local Playlist Dropdown */}
        <div className="relative">
          <button
            onClick={() => setPlMenuOpen((v) => !v)}
            title="Add to Playlist"
            className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          {plMenuOpen && (
            <div className="absolute right-0 bottom-10 w-52 rounded-2xl border border-white/15 bg-slate-900 p-2 shadow-2xl z-50">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Save to Playlist
              </div>
              {playlists.length === 0 ? (
                <div className="px-2 py-2 text-xs text-slate-500">
                  No local playlists yet — create one in Playlists tab.
                </div>
              ) : (
                playlists.map((pl) => (
                  <button
                    key={pl.id}
                    onClick={() => {
                      addTrackToPlaylist(pl.id, track);
                      setPlMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"
                  >
                    <span className="truncate">{pl.name}</span>
                    {pl.tracks.some((t) => t.id === track.id) && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Strict Authorized Download Button */}
        <button
          onClick={() => downloadTrack(track)}
          title={dlCheck.allowed ? `Download (${dlCheck.reason})` : `Download Unavailable: ${dlCheck.reason}`}
          className={`hidden sm:flex rounded-xl p-2 transition ${
            dlCheck.allowed
              ? 'text-emerald-400 hover:bg-emerald-500/15'
              : 'text-slate-600 opacity-45 cursor-not-allowed'
          }`}
        >
          <Download className="h-4 w-4" />
        </button>

        {track.provider === 'openverse' && track.sourceUrl && (
          <a
            href={track.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="License & attribution"
            className="hidden sm:flex rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        )}

        {showRemoveLocal && track.isLocalFile && (
          <button
            onClick={() => removeLocalTrack(track.id)}
            title="Remove from Local Library"
            className="rounded-xl p-2 text-rose-400 hover:bg-rose-500/15"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
};
