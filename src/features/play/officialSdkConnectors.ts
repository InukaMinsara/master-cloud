/**
 * Official Commercial Music SDK Connectors for MASTER PLAY:
 *  - Spotify Web Playback SDK (OAuth 2.0 PKCE + scdn.co/spotify-player.js)
 *  - Apple MusicKit JS v3 (Developer JWT + musickit.js + Music User Token)
 *  - TIDAL Developer Platform (OAuth 2.0 PKCE + login.tidal.com)
 *
 * Strictly zero client secrets, zero DRM bypass, zero stream extraction.
 */

export interface OfficialSessionsState {
  spotifyAccessToken: string;
  spotifyExpiresAt: number;
  spotifyUserName: string;
  spotifyIsPremium: boolean;
  spotifyDeviceId: string | null;

  appleMusicAuthorized: boolean;
  appleMusicStorefront: string;

  tidalAccessToken: string;
  tidalExpiresAt: number;
  tidalUserName: string;
}

const SESSION_KEY = 'master_play_official_sessions_v1';
const PKCE_VERIFIER_KEY = 'master_play_pkce_verifier';
const PKCE_STATE_KEY = 'master_play_pkce_state';
const PKCE_CLIENT_KEY = 'master_play_pkce_client';

export function loadOfficialSessions(): OfficialSessionsState {
  const empty: OfficialSessionsState = {
    spotifyAccessToken: '',
    spotifyExpiresAt: 0,
    spotifyUserName: '',
    spotifyIsPremium: false,
    spotifyDeviceId: null,
    appleMusicAuthorized: false,
    appleMusicStorefront: 'us',
    tidalAccessToken: '',
    tidalExpiresAt: 0,
    tidalUserName: '',
  };
  if (typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return empty;
    return { ...empty, ...JSON.parse(raw), spotifyDeviceId: null };
  } catch {
    return empty;
  }
}

export function saveOfficialSessions(patch: Partial<OfficialSessionsState>): OfficialSessionsState {
  const next = { ...loadOfficialSessions(), ...patch };
  if (typeof localStorage !== 'undefined') {
    try {
      const toStore = { ...next, spotifyDeviceId: null };
      localStorage.setItem(SESSION_KEY, JSON.stringify(toStore));
    } catch {}
  }
  return next;
}

export function clearOfficialSession(provider: 'spotify' | 'applemusic' | 'tidal'): OfficialSessionsState {
  if (provider === 'spotify') {
    if (spotifyPlayerInstance) {
      try { spotifyPlayerInstance.disconnect(); } catch {}
      spotifyPlayerInstance = null;
    }
    return saveOfficialSessions({
      spotifyAccessToken: '',
      spotifyExpiresAt: 0,
      spotifyUserName: '',
      spotifyIsPremium: false,
      spotifyDeviceId: null,
    });
  }
  if (provider === 'applemusic') {
    try {
      const mk = (window as any).MusicKit?.getInstance?.();
      mk?.unauthorize?.();
    } catch {}
    return saveOfficialSessions({ appleMusicAuthorized: false });
  }
  return saveOfficialSessions({ tidalAccessToken: '', tidalExpiresAt: 0, tidalUserName: '' });
}

function base64UrlEncode(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const arr = new Uint8Array(64);
  crypto.getRandomValues(arr);
  const verifier = base64UrlEncode(arr);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));
  return { verifier, challenge };
}

function getRedirectUri(): string {
  return `${window.location.origin}/play`;
}

/** Initiates Spotify Authorization Code + PKCE Flow (no client secret needed). */
export async function startSpotifyPkceLogin(clientId: string): Promise<void> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Enter your Spotify App Client ID first.');
  const { verifier, challenge } = await createPkcePair();
  const state = `spotify_pkce_${Math.random().toString(36).slice(2, 10)}`;
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(PKCE_STATE_KEY, state);
  sessionStorage.setItem(PKCE_CLIENT_KEY, cleanId);

  const scopes = [
    'streaming',
    'user-read-email',
    'user-read-private',
    'user-read-playback-state',
    'user-modify-playback-state',
  ].join(' ');

  const qs = new URLSearchParams({
    client_id: cleanId,
    response_type: 'code',
    redirect_uri: getRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: scopes,
    state,
  });
  window.location.href = `https://accounts.spotify.com/authorize?${qs.toString()}`;
}

/** Initiates TIDAL Authorization Code + PKCE Flow. */
export async function startTidalPkceLogin(clientId: string): Promise<void> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Enter your TIDAL App Client ID first.');
  const { verifier, challenge } = await createPkcePair();
  const state = `tidal_pkce_${Math.random().toString(36).slice(2, 10)}`;
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(PKCE_STATE_KEY, state);
  sessionStorage.setItem(PKCE_CLIENT_KEY, cleanId);

  const qs = new URLSearchParams({
    client_id: cleanId,
    response_type: 'code',
    redirect_uri: getRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: 'user.read playback search.read',
    state,
  });
  window.location.href = `https://login.tidal.com/authorize?${qs.toString()}`;
}

/** Completes Spotify or TIDAL OAuth PKCE exchange when redirected back to /play?code=... */
export async function handleOfficialOAuthCallback(): Promise<{
  handledProvider?: 'spotify' | 'tidal';
  session?: OfficialSessionsState;
  error?: string;
}> {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state') || '';
  if (!code || (!state.startsWith('spotify_pkce_') && !state.startsWith('tidal_pkce_'))) {
    return {};
  }

  const savedState = sessionStorage.getItem(PKCE_STATE_KEY);
  const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  const clientId = sessionStorage.getItem(PKCE_CLIENT_KEY);
  window.history.replaceState({}, document.title, window.location.pathname);

  if (!verifier || !clientId || savedState !== state) {
    return { error: 'OAuth PKCE session state mismatch; please try connecting again.' };
  }

  if (state.startsWith('spotify_pkce_')) {
    try {
      const body = new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(),
        code_verifier: verifier,
      });
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      if (!res.ok) throw new Error(`Spotify token HTTP ${res.status}`);
      const tok = await res.json();
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${tok.access_token}` },
      });
      const me = meRes.ok ? await meRes.json() : {};
      const updated = saveOfficialSessions({
        spotifyAccessToken: tok.access_token,
        spotifyExpiresAt: Date.now() + Number(tok.expires_in || 3600) * 1000,
        spotifyUserName: me.display_name || me.id || 'Spotify User',
        spotifyIsPremium: me.product === 'premium',
      });
      return { handledProvider: 'spotify', session: updated };
    } catch (err: any) {
      return { error: err?.message || 'Spotify PKCE login failed' };
    }
  }

  // TIDAL PKCE token exchange
  try {
    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: getRedirectUri(),
      code_verifier: verifier,
    });
    const res = await fetch('https://auth.tidal.com/v1/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!res.ok) throw new Error(`TIDAL token HTTP ${res.status}`);
    const tok = await res.json();
    const updated = saveOfficialSessions({
      tidalAccessToken: tok.access_token,
      tidalExpiresAt: Date.now() + Number(tok.expires_in || 3600) * 1000,
      tidalUserName: tok.user?.username || 'TIDAL User',
    });
    return { handledProvider: 'tidal', session: updated };
  } catch (err: any) {
    return { error: err?.message || 'TIDAL PKCE login failed' };
  }
}

// ─── 1. SPOTIFY WEB PLAYBACK SDK SINGLETON ───────────────────────────────────
let spotifyPlayerInstance: any = null;
let spotifyScriptLoaded = false;

export function initSpotifySdkPlayer(
  token: string,
  callbacks: {
    onReady: (deviceId: string) => void;
    onStateChange: (paused: boolean, positionMs: number, durationMs: number) => void;
    onError: (msg: string) => void;
  }
): void {
  if (typeof window === 'undefined' || !token) return;

  const boot = () => {
    if (spotifyPlayerInstance) return;
    const SpotifyCtor = (window as any).Spotify?.Player;
    if (!SpotifyCtor) return;

    const player = new SpotifyCtor({
      name: 'MASTER PLAY Web Studio',
      getOAuthToken: (cb: (t: string) => void) => cb(loadOfficialSessions().spotifyAccessToken || token),
      volume: 0.85,
    });

    player.addListener('ready', ({ device_id }: { device_id: string }) => callbacks.onReady(device_id));
    player.addListener('initialization_error', ({ message }: { message: string }) => callbacks.onError(message));
    player.addListener('authentication_error', ({ message }: { message: string }) => callbacks.onError(message));
    player.addListener('account_error', ({ message }: { message: string }) =>
      callbacks.onError(message || 'Spotify Web Playback SDK requires Spotify Premium.')
    );
    player.addListener('playback_error', ({ message }: { message: string }) => callbacks.onError(message));
    player.addListener('player_state_changed', (st: any) => {
      if (!st) return;
      callbacks.onStateChange(Boolean(st.paused), Number(st.position || 0), Number(st.duration || 0));
    });

    player.connect();
    spotifyPlayerInstance = player;
  };

  if ((window as any).Spotify?.Player) {
    boot();
    return;
  }

  (window as any).onSpotifyWebPlaybackSDKReady = boot;
  if (!spotifyScriptLoaded) {
    spotifyScriptLoaded = true;
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.async = true;
    document.head.appendChild(s);
  }
}

export async function playSpotifySdkTrack(uri: string, deviceId: string, token: string): Promise<void> {
  const res = await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uris: [uri] }),
  });
  if (!res.ok) {
    throw new Error(res.status === 403 ? 'Spotify Web Playback requires Spotify Premium' : `Spotify Play HTTP ${res.status}`);
  }
}

export async function controlSpotifySdk(action: 'toggle' | 'seek' | 'volume', val = 0): Promise<void> {
  if (!spotifyPlayerInstance) return;
  if (action === 'toggle') await spotifyPlayerInstance.togglePlay();
  if (action === 'seek') await spotifyPlayerInstance.seek(Math.max(0, Math.round(val * 1000)));
  if (action === 'volume') await spotifyPlayerInstance.setVolume(Math.max(0, Math.min(1, val)));
}

// ─── 2. APPLE MUSICKIT JS v3 CONNECTOR ───────────────────────────────────────
let musicKitLoaded = false;

function loadMusicKitScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as any).MusicKit) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onReady = () => resolve();
    document.addEventListener('musickitloaded', onReady, { once: true });
    if (!musicKitLoaded) {
      musicKitLoaded = true;
      const s = document.createElement('script');
      s.src = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';
      s.async = true;
      s.onerror = () => reject(new Error('Failed to load Apple MusicKit v3 script'));
      document.head.appendChild(s);
    }
  });
}

export async function authorizeAppleMusicKit(): Promise<{ storefront: string; authorized: boolean }> {
  const tokRes = await fetch('/api/play/musickit-init', { method: 'POST' });
  if (!tokRes.ok) {
    throw new Error('APPLE_MUSIC_DEV_TOKEN is not configured in .env or .env.local on the server.');
  }
  const { developerToken } = await tokRes.json();
  if (!developerToken) throw new Error('APPLE_MUSIC_DEV_TOKEN missing in .env');

  await loadMusicKitScript();
  const MusicKit = (window as any).MusicKit;
  await MusicKit.configure({
    developerToken,
    app: { name: 'MASTER PLAY', build: '1.0.0' },
  });
  const mk = MusicKit.getInstance();
  const userToken = await mk.authorize();
  const authorized = Boolean(userToken || mk.isAuthorized);
  const storefront = mk.storefrontId || 'us';
  saveOfficialSessions({ appleMusicAuthorized: authorized, appleMusicStorefront: storefront });
  return { storefront, authorized };
}

export async function playAppleMusicKitSong(songId: string): Promise<void> {
  await loadMusicKitScript();
  const MusicKit = (window as any).MusicKit;
  let mk = MusicKit.getInstance?.();
  if (!mk) {
    const tokRes = await fetch('/api/play/musickit-init', { method: 'POST' });
    if (!tokRes.ok) throw new Error('APPLE_MUSIC_DEV_TOKEN is not set in .env / .env.local');
    const { developerToken } = await tokRes.json();
    mk = await MusicKit.configure({
      developerToken,
      app: { name: 'MASTER PLAY', build: '1.0.0' },
    });
  }
  if (!mk) throw new Error('Apple MusicKit is not initialized.');
  if (!mk.isAuthorized) {
    await mk.authorize();
    saveOfficialSessions({ appleMusicAuthorized: Boolean(mk.isAuthorized), appleMusicStorefront: mk.storefrontId || 'us' });
  }
  await mk.setQueue({ song: songId });
  await mk.play();
}

export async function controlAppleMusicKit(action: 'toggle' | 'pause' | 'seek' | 'volume', val = 0): Promise<void> {
  const mk = (window as any).MusicKit?.getInstance?.();
  if (!mk) return;
  if (action === 'pause') await mk.pause();
  else if (action === 'toggle') {
    if (mk.isPlaying) await mk.pause();
    else await mk.play();
  } else if (action === 'seek') {
    await mk.seekToTime(Math.max(0, val));
  } else if (action === 'volume') {
    mk.volume = Math.max(0, Math.min(1, val));
  }
}
