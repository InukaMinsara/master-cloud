import { MediaFormatDetector } from '@/services/mediaFormatDetector';
import { MusicTrack } from './types';

export const SUPPORTED_AUDIO_EXTENSIONS = [
  'mp3',
  'wav',
  'flac',
  'm4a',
  'aac',
  'ogg',
  'opus',
  'weba',
  'webm',
];

const DB_NAME = 'MasterPlayLocalAudioDB_v1';
const DB_VERSION = 1;
const STORE_BLOBS = 'audioBlobs';
const STORE_TRACKS = 'tracksMeta';

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryBlobs = new Map<string, Blob>();
const memoryTracks = new Map<string, MusicTrack>();

export function isSupportedAudioFileName(fileName: string, mimeType = ''): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return SUPPORTED_AUDIO_EXTENSIONS.includes(ext) || mimeType.toLowerCase().startsWith('audio/');
}

/** Extracts clean Artist & Title fallback from filenames like "01 - Hans Zimmer - Time.flac". */
export function parseFilenameTrackInfo(fileName: string): { title: string; artist: string } {
  const withoutExt = String(fileName || 'Unknown Track').replace(/\.[^/.]+$/, '');
  const withoutTrackNum = withoutExt.replace(/^\d{1,3}[\s._-]+/, '');
  const parts = withoutTrackNum.split(/\s+-\s+|\s+–\s+/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim() || 'Local Artist',
      title: parts.slice(1).join(' - ').trim() || withoutTrackNum,
    };
  }
  return {
    title: withoutTrackNum.trim() || 'Local Audio',
    artist: 'Local Library',
  };
}

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function filterAndSortLocalTracks(
  tracks: MusicTrack[],
  query: string,
  sortBy: 'added' | 'title' | 'artist' | 'duration' = 'added'
): MusicTrack[] {
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? tracks.filter((t) =>
        `${t.title} ${t.artist} ${t.album} ${t.genre || ''} ${t.format || ''}`.toLowerCase().includes(q)
      )
    : [...tracks];

  return filtered.sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title);
    if (sortBy === 'artist') return a.artist.localeCompare(b.artist);
    if (sortBy === 'duration') return (b.durationSec || 0) - (a.durationSec || 0);
    return (b.addedAt || '').localeCompare(a.addedAt || '');
  });
}

function openLocalAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function probeAudioDurationSec(blob: Blob): Promise<number> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return 0;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const done = (dur: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) ? Math.round(dur) : 0);
    };
    const timer = window.setTimeout(() => done(0), 2500);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    audio.src = url;
  });
}

export async function saveLocalTrackToDb(file: File): Promise<MusicTrack> {
  const id = `local:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp3';
  const parsedName = parseFilenameTrackInfo(file.name);

  let detectedMeta: any = {};
  try {
    const inspected = await MediaFormatDetector.inspectFile(file);
    detectedMeta = inspected.metadata || {};
  } catch {}

  const durationSec = await probeAudioDurationSec(file);

  const track: MusicTrack = {
    id,
    externalId: id,
    provider: 'local',
    providerLabel: 'Local Library',
    title: detectedMeta.title || parsedName.title,
    artist: detectedMeta.artist || parsedName.artist,
    album: detectedMeta.album || 'Local Collection',
    genre: detectedMeta.genre || '',
    durationSec,
    artworkUrl: detectedMeta.artworkUrl || '',
    streamUrl: '',
    streamType: 'local-file',
    canDownload: true,
    format: ext,
    fileSizeBytes: file.size,
    license: 'User-Owned Local File',
    sourceUrl: file.name,
    isPlayable: true,
    isLocalFile: true,
    localFileKey: id,
    resumePositionSec: 0,
    addedAt: new Date().toISOString(),
  };

  memoryBlobs.set(id, file);
  memoryTracks.set(id, track);

  const db = await openLocalAudioDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_BLOBS, STORE_TRACKS], 'readwrite');
      tx.objectStore(STORE_BLOBS).put({ id, blob: file });
      tx.objectStore(STORE_TRACKS).put(track);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
  return track;
}

export async function loadAllLocalTracksFromDb(): Promise<MusicTrack[]> {
  const db = await openLocalAudioDb();
  if (!db) return Array.from(memoryTracks.values());
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
      req.onsuccess = () => resolve((req.result as MusicTrack[]) || []);
      req.onerror = () => resolve(Array.from(memoryTracks.values()));
    } catch {
      resolve(Array.from(memoryTracks.values()));
    }
  });
}

export async function getLocalAudioBlobUrl(trackId: string): Promise<string | null> {
  const mem = memoryBlobs.get(trackId);
  if (mem) return URL.createObjectURL(mem);

  const db = await openLocalAudioDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(trackId);
      req.onsuccess = () => {
        const rec = req.result as { id: string; blob: Blob } | undefined;
        if (rec?.blob) {
          memoryBlobs.set(trackId, rec.blob);
          resolve(URL.createObjectURL(rec.blob));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function updateLocalTrackResumeInDb(trackId: string, positionSec: number): Promise<void> {
  const mem = memoryTracks.get(trackId);
  if (mem) mem.resumePositionSec = positionSec;
  const db = await openLocalAudioDb();
  if (!db) return;
  const tx = db.transaction(STORE_TRACKS, 'readwrite');
  const store = tx.objectStore(STORE_TRACKS);
  const req = store.get(trackId);
  req.onsuccess = () => {
    const t = req.result as MusicTrack | undefined;
    if (t) {
      t.resumePositionSec = positionSec;
      store.put(t);
    }
  };
}

export async function deleteLocalTrackFromDb(trackId: string): Promise<void> {
  memoryBlobs.delete(trackId);
  memoryTracks.delete(trackId);
  const db = await openLocalAudioDb();
  if (!db) return;
  const tx = db.transaction([STORE_BLOBS, STORE_TRACKS], 'readwrite');
  tx.objectStore(STORE_BLOBS).delete(trackId);
  tx.objectStore(STORE_TRACKS).delete(trackId);
}
