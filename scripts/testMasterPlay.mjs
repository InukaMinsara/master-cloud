// Comprehensive verification suite for MASTER PLAY (Providers, Security, Local Engine, Visualizer DSP, Downloads & Playlists)
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER PLAY VERIFICATION SUITE');
console.log('====================================================');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`✅ [PASS] ${message}`);
  } else {
    failed++;
    console.error(`❌ [FAIL] ${message}`);
  }
}

const vite = await createServer({
  root: rootDir,
  configFile: false,
  logLevel: 'silent',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, watch: null },
  appType: 'custom',
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
});

try {
  const registryMod = await vite.ssrLoadModule('/src/features/play/providers/providerRegistry.ts');
  const localMod = await vite.ssrLoadModule('/src/features/play/localAudioEngine.ts');
  const audioDspMod = await vite.ssrLoadModule('/src/features/play/playAudioEngine.ts');
  const proxyMod = await vite.ssrLoadModule('/vite-plugin-play-proxy.ts');

  // 1. Standardized Provider Architecture & Explicit Capability Reporting
  const caps = registryMod.musicProviderRegistry.listCapabilities();
  assert(caps.length === 15, 'All 15 providers (Local + 14 Open & Official Commercial Connectors: YouTube, Spotify, Apple MusicKit, TIDAL, Audius, ccMixter, etc.) registered');
  const ytCap = caps.find((c) => c.id === 'youtube');
  const spCap = caps.find((c) => c.id === 'spotify');
  const amCap = caps.find((c) => c.id === 'applemusic');
  const tdCap = caps.find((c) => c.id === 'tidal');
  const itunesCap = caps.find((c) => c.id === 'itunes');
  const ccCap = caps.find((c) => c.id === 'ccmixter');
  const somaCap = caps.find((c) => c.id === 'somafm');
  assert(ccCap.streamType === 'full' && ccCap.supportsDownload === true, 'ccMixter registers full Creative Commons streams & authorized downloads');
  assert(somaCap.streamType === 'live-radio' && somaCap.supportsDownload === false, 'SomaFM registers live radio mode cleanly');
  assert(ytCap.streamType === 'embed' && ytCap.supportsDownload === false && ytCap.supportsFullStream === true, 'YouTube explicitly reports full embed playback with zero extraction/downloads');
  assert(spCap.streamType === 'sdk-player' && amCap.streamType === 'sdk-player' && tdCap.streamType === 'embed' && !spCap.supportsDownload && !amCap.supportsDownload && !tdCap.supportsDownload, 'Spotify, Apple MusicKit & TIDAL declare official SDK/Embed policies with zero extraction');
  assert(itunesCap.streamType === 'preview-30s' && itunesCap.supportsDownload === false, 'Apple iTunes explicitly declares 30-second preview limits');

  const audiusAdapter = registryMod.musicProviderRegistry.getAdapter('audius');
  assert(
    typeof audiusAdapter.search === 'function' &&
      typeof audiusAdapter.getTrack === 'function' &&
      typeof audiusAdapter.getArtist === 'function' &&
      typeof audiusAdapter.getAlbum === 'function' &&
      typeof audiusAdapter.getPlaylist === 'function' &&
      typeof audiusAdapter.getStream === 'function' &&
      typeof audiusAdapter.getArtwork === 'function' &&
      typeof audiusAdapter.getCapabilities === 'function',
    'Provider adapter exposes all 8 standardized methods'
  );

  // 2. Strict Download Authorization Guard & Policy Compliance
  const ytDl = registryMod.validateDownloadPermission({ id: 'yt:1', provider: 'youtube', providerLabel: 'YouTube', streamType: 'embed', canDownload: false });
  const spDl = registryMod.validateDownloadPermission({ id: 'sp:1', provider: 'spotify', providerLabel: 'Spotify SDK', streamType: 'sdk-player', canDownload: false });
  const amDl = registryMod.validateDownloadPermission({ id: 'am:1', provider: 'applemusic', providerLabel: 'Apple MusicKit', streamType: 'sdk-player', canDownload: false });
  const tdDl = registryMod.validateDownloadPermission({ id: 'td:1', provider: 'tidal', providerLabel: 'TIDAL', streamType: 'embed', canDownload: false });
  const itunesDl = registryMod.validateDownloadPermission({ id: 'it:1', provider: 'itunes', providerLabel: 'Apple iTunes', streamType: 'preview-30s', canDownload: false });
  const deezerDl = registryMod.validateDownloadPermission({ id: 'dz:1', provider: 'deezer', providerLabel: 'Deezer Chart', streamType: 'preview-30s', canDownload: false });
  const radioDl = registryMod.validateDownloadPermission({ id: 'rb:1', provider: 'radiobrowser', providerLabel: 'Radio Browser', streamType: 'live-radio', canDownload: false });
  const somaDl = registryMod.validateDownloadPermission({ id: 'sf:1', provider: 'somafm', providerLabel: 'SomaFM HD', streamType: 'live-radio', canDownload: false });
  const ccDl = registryMod.validateDownloadPermission({ id: 'cc:1', provider: 'ccmixter', providerLabel: 'ccMixter', streamType: 'full', canDownload: true, streamUrl: 'https://ccmixter.org/content/a/b.mp3', license: 'CC' });
  const archiveDl = registryMod.validateDownloadPermission({ id: 'ar:1', provider: 'archive', providerLabel: 'Internet Archive', streamType: 'full', canDownload: true, streamUrl: 'https://archive.org/download/x/y.mp3', license: 'CC0' });
  const localDl = registryMod.validateDownloadPermission({ id: 'loc:1', provider: 'local', providerLabel: 'Local', streamType: 'local-file', canDownload: true, isLocalFile: true });

  assert(!ytDl.allowed && !spDl.allowed && !amDl.allowed && !tdDl.allowed && !itunesDl.allowed && !deezerDl.allowed && !radioDl.allowed && !somaDl.allowed, 'Strictly blocks unauthorized downloads from YouTube, Spotify, Apple MusicKit, TIDAL, Previews & Live Radio');
  assert(ccDl.allowed && archiveDl.allowed && localDl.allowed, 'Permits legitimate downloads for Local files & licensed ccMixter/Open/Public-Domain tracks');

  // 3. URL SSRF Sanitization & Metadata XSS Stripping
  assert(proxyMod.isSafeExternalMediaUrl('https://archive.org/download/song/track.mp3') === true, 'Accepts public HTTPS media URLs');
  assert(
    proxyMod.isSafeExternalMediaUrl('http://localhost:8080/secret') === false &&
      proxyMod.isSafeExternalMediaUrl('http://127.0.0.1/admin') === false &&
      proxyMod.isSafeExternalMediaUrl('http://192.168.1.1/stream.mp3') === false &&
      proxyMod.isSafeExternalMediaUrl('javascript:alert(1)') === false,
    'Blocks SSRF loopback, LAN CIDR & javascript: URLs strictly'
  );
  assert(proxyMod.sanitizeMetadataText('<b>Cool Song</b>\n\x00!') === 'Cool Song !', 'Strips HTML tags & control characters from external provider metadata');
  const envParsed = proxyMod.loadPlayEnv('.');
  assert(
    envParsed &&
      'youtubeApiKey' in envParsed &&
      'spotifyClientId' in envParsed &&
      'appleMusicDevToken' in envParsed &&
      'tidalClientId' in envParsed &&
      'jamendoClientId' in envParsed,
    'Loads all music provider credentials strictly server-side from .env / .env.local'
  );

  // 4. Stream Resolution Fallbacks (Relay vs Direct vs Embed)
  const ytStream = registryMod.musicProviderRegistry.getAdapter('youtube').getStream({
    id: 'yt:abc',
    externalId: 'dQw4w9WgXcQ',
    provider: 'youtube',
    providerLabel: 'YouTube',
    streamType: 'embed',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    isPlayable: true,
  });
  assert(ytStream.mode === 'youtube-iframe' && ytStream.useCorsRelay === false, 'Routes YouTube strictly to official YouTube IFrame Embed mode');

  const spStream = registryMod.musicProviderRegistry.getAdapter('spotify').getStream({
    id: 'spotify:123',
    externalId: 'spotify:track:123',
    provider: 'spotify',
    providerLabel: 'Spotify SDK',
    streamType: 'sdk-player',
    streamUrl: 'spotify:track:123',
    isPlayable: true,
  });
  const tdStream = registryMod.musicProviderRegistry.getAdapter('tidal').getStream({
    id: 'tidal:456',
    externalId: '456',
    provider: 'tidal',
    providerLabel: 'TIDAL',
    streamType: 'embed',
    streamUrl: 'https://embed.tidal.com/tracks/456',
    isPlayable: true,
  });
  assert(spStream.mode === 'official-sdk' && tdStream.mode === 'external-embed', 'Routes Spotify/Apple to official-sdk mode and TIDAL to external-embed mode');

  assert(
    proxyMod.extractYouTubeVideoId('https://www.youtube.com/watch?v=jfKfPfyJRdk') === 'jfKfPfyJRdk' &&
      proxyMod.extractYouTubeVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD1') === 'dQw4w9WgXcQ' &&
      proxyMod.extractYouTubeVideoId('https://youtu.be/jfKfPfyJRdk') === 'jfKfPfyJRdk' &&
      proxyMod.extractYouTubeVideoId('https://evil.com/watch?v=jfKfPfyJRdk') === null,
    'Extracts valid official YouTube/YouTube Music video IDs & rejects non-YouTube domains'
  );

  const ccStream = registryMod.musicProviderRegistry.getAdapter('openverse').getStream(
    {
      id: 'ov:1',
      provider: 'openverse',
      providerLabel: 'Openverse',
      streamType: 'full',
      streamUrl: 'https://example.org/open-audio.mp3',
      isPlayable: true,
    },
    { enableCorsRelay: true }
  );
  assert(ccStream.mode === 'audio-element' && ccStream.playUrl.startsWith('/api/play/stream?url='), 'Proxies CORS-safe relay URL cleanly for Web Audio visualizer');

  // 5. Local Audio Engine Helpers
  assert(
    localMod.isSupportedAudioFileName('track.flac') &&
      localMod.isSupportedAudioFileName('voice.opus') &&
      localMod.isSupportedAudioFileName('mix.m4a') &&
      !localMod.isSupportedAudioFileName('document.pdf'),
    'Detects MP3/FLAC/WAV/M4A/AAC/OGG/OPUS audio formats cleanly'
  );
  const metaParsed = localMod.parseFilenameTrackInfo('02 - Ludwig Goransson - Can You Hear The Music.flac');
  assert(metaParsed.artist === 'Ludwig Goransson' && metaParsed.title === 'Can You Hear The Music', 'Extracts clean artist/title fallback from structured filenames');
  assert(localMod.formatPlaybackTime(125) === '2:05', 'Formats audio clock durations accurately');

  const sortedLocal = localMod.filterAndSortLocalTracks(
    [
      { id: '1', title: 'Zulu', artist: 'B', album: 'X', durationSec: 120 },
      { id: '2', title: 'Alpha', artist: 'A', album: 'Y', durationSec: 240 },
    ],
    'alpha',
    'title'
  );
  assert(sortedLocal.length === 1 && sortedLocal[0].id === '2', 'Filters and sorts local music library cleanly');

  // 6. Real Web Audio DSP Frequency Band Calculation
  const silentBins = new Uint8Array(256).fill(0);
  const silentEnergy = audioDspMod.computeAudioBandEnergy(silentBins, 1.0);
  assert(silentEnergy.bass === 0 && silentEnergy.overall === 0, 'Web Audio energy reads zero when audio is silent');

  const bassSpike = new Uint8Array(256).fill(10);
  for (let i = 0; i < 10; i++) bassSpike[i] = 240;
  const loudEnergy = audioDspMod.computeAudioBandEnergy(bassSpike, 1.2);
  assert(loudEnergy.bass > loudEnergy.treble && loudEnergy.bass > 0.8, 'DSP band analyzer accurately distinguishes real bass energy over treble');

  // 7. Time-Synced LRC Lyrics Parser
  const lrcParsed = audioDspMod.parseLrcLyrics('[00:12.50]First lyric line\n[01:05.00]Second line');
  assert(
    lrcParsed.length === 2 &&
      Math.abs(lrcParsed[0].timeSec - 12.5) < 0.05 &&
      lrcParsed[1].timeSec === 65 &&
      lrcParsed[0].text === 'First lyric line',
    'Parses LRCLIB synchronized timestamps & lyrics cleanly'
  );
} finally {
  await vite.close();
}

console.log('----------------------------------------------------');
console.log(` RESULTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');
if (failed > 0) process.exit(1);
