import { create } from 'zustand';
import {
  MasterVidsProjectTab,
  VidsAspectRatio,
  VidsAssetTab,
  VidsClip,
  VidsClipTransform,
  VidsColorGrade,
  VidsFilterPreset,
  VidsMediaAsset,
  VidsTrack,
  VidsTransitionType,
  VidsUiSkin,
} from '../types';
import { BUILTIN_ASSETS, genVidId, VIDS_TEMPLATES } from '../vidsTemplates';
import {
  generateWaveformBars,
  getProjectTotalDuration,
  splitClipAtTime,
  trimClipEdges,
} from '../vidsEngine';
import { api } from '@/services/api';

const STORAGE_SKIN_KEY = 'master_vids_ui_skin';
const STORAGE_DRAFT_KEY = 'master_vids_autosave_v1';

const getInitialSkin = (): VidsUiSkin => {
  try {
    const raw = localStorage.getItem(STORAGE_SKIN_KEY);
    if (raw === 'capcut-dark' || raw === 'capcut-teal' || raw === 'wps-light' || raw === 'app') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'capcut-dark';
};

const createInitialProject = (
  templateId: string = 'saas-promo',
  customTitle?: string,
  author: string = 'Master Cloud User'
): MasterVidsProjectTab => {
  const tpl = VIDS_TEMPLATES.find((t) => t.id === templateId) || VIDS_TEMPLATES[0];
  const built = tpl.buildProject(customTitle);
  return {
    id: genVidId('proj'),
    fileId: null,
    title: customTitle || tpl.name,
    aspectRatio: tpl.aspectRatio,
    fps: 30,
    bgColor: '#090d16',
    assets: built.assets,
    tracks: built.tracks,
    clips: built.clips,
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author,
  };
};

function snapshot(proj: MasterVidsProjectTab) {
  return {
    tracks: JSON.parse(JSON.stringify(proj.tracks)) as VidsTrack[],
    clips: JSON.parse(JSON.stringify(proj.clips)) as VidsClip[],
  };
}

function updateActiveProject(
  proj: MasterVidsProjectTab,
  updater: (p: MasterVidsProjectTab) => Partial<MasterVidsProjectTab>,
  recordHistory = true
): MasterVidsProjectTab {
  const past = recordHistory ? [...proj.historyPast.slice(-39), snapshot(proj)] : proj.historyPast;
  return {
    ...proj,
    ...updater(proj),
    historyPast: past,
    historyFuture: recordHistory ? [] : proj.historyFuture,
    isDirty: true,
  };
}

interface MasterVidsState {
  tabs: MasterVidsProjectTab[];
  activeTabId: string;
  selectedClipId: string | null;

  // Transport & Timeline View
  isPlaying: boolean;
  currentTimeSec: number;
  timelineZoom: number; // px per second
  snapEnabled: boolean;
  activeAssetTab: VidsAssetTab;
  uiSkin: VidsUiSkin;

  // Modals
  isBackstageOpen: boolean;
  backstageSection: 'info' | 'new' | 'open' | 'export';
  isExportModalOpen: boolean;
  isRecorderOpen: boolean;
  isCommandPaletteOpen: boolean;
  isShortcutsOpen: boolean;
  isSaving: boolean;

  // Transport Actions
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setCurrentTimeSec: (t: number) => void;
  setTimelineZoom: (pxPerSec: number) => void;
  toggleSnap: () => void;
  setActiveAssetTab: (tab: VidsAssetTab) => void;
  setUiSkin: (skin: VidsUiSkin) => void;
  setSelectedClipId: (clipId: string | null) => void;

  // Modal Controls
  openBackstage: (sec?: MasterVidsState['backstageSection']) => void;
  closeBackstage: () => void;
  setIsExportModalOpen: (open: boolean) => void;
  setIsRecorderOpen: (open: boolean) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;

  // Project Tab CRUD
  setActiveTabId: (id: string) => void;
  openNewProject: (templateId?: string, customTitle?: string) => void;
  openImportedProject: (data: any, fileId?: string | null, fallbackTitle?: string) => void;
  closeTab: (id: string) => void;
  updateTitle: (title: string) => void;
  setAspectRatio: (ratio: VidsAspectRatio) => void;
  setFps: (fps: 24 | 30 | 60) => void;
  saveProject: () => Promise<void>;

  // Media Import & Track Additions
  importMediaFile: (file: File) => Promise<VidsMediaAsset>;
  registerAssetAndAddClip: (asset: VidsMediaAsset, insertAtSec?: number) => string;
  addAssetToTimeline: (assetId: string, insertAtSec?: number) => string | null;
  addTextClip: (text: string, preset?: { fontSize?: number; bgColor?: string; textColor?: string; animation?: VidsClip['textAnimation'] }) => string;
  addStickerClip: (emoji: string, label?: string) => string;
  generateAutoCaptions: () => number;

  // NLE Clip Edits
  splitClipAtPlayhead: () => boolean;
  moveClip: (clipId: string, nextStartSec: number, nextTrackId?: string, skipHistory?: boolean) => void;
  resizeClipTrim: (clipId: string, nextStartSec: number, nextDurationSec: number, nextOffsetSec: number, skipHistory?: boolean) => void;
  commitSnapshot: (prevSnap: { tracks: VidsTrack[]; clips: VidsClip[] }) => void;
  duplicateClip: (clipId?: string) => void;
  deleteClip: (clipId?: string) => void;
  rippleDeleteClip: (clipId?: string) => void;

  updateClipProps: (clipId: string, patch: Partial<VidsClip>, skipHistory?: boolean) => void;
  updateClipTransform: (clipId: string, patch: Partial<VidsClipTransform>, skipHistory?: boolean) => void;
  updateClipColor: (clipId: string, patch: Partial<VidsColorGrade>) => void;
  applyFilterPresetToSelected: (preset: VidsFilterPreset) => void;
  applyTransitionToSelected: (type: VidsTransitionType, durationSec?: number) => void;

  // Track Management
  toggleTrackMute: (trackId: string) => void;
  toggleTrackVisible: (trackId: string) => void;
  toggleTrackLock: (trackId: string) => void;

  // Undo / Redo
  undo: () => void;
  redo: () => void;
}

export const useMasterVidsStore = create<MasterVidsState>((set, get) => ({
  tabs: [createInitialProject('saas-promo')],
  activeTabId: '',
  selectedClipId: null,

  isPlaying: false,
  currentTimeSec: 0,
  timelineZoom: 68,
  snapEnabled: true,
  activeAssetTab: 'media',
  uiSkin: getInitialSkin(),

  isBackstageOpen: false,
  backstageSection: 'info',
  isExportModalOpen: false,
  isRecorderOpen: false,
  isCommandPaletteOpen: false,
  isShortcutsOpen: false,
  isSaving: false,

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlay: () => {
    const s = get();
    const active = s.tabs.find((t) => t.id === (s.activeTabId || s.tabs[0]?.id));
    const total = active ? getProjectTotalDuration(active.clips) : 5;
    if (!s.isPlaying && s.currentTimeSec >= total - 0.05) {
      set({ currentTimeSec: 0, isPlaying: true });
    } else {
      set({ isPlaying: !s.isPlaying });
    }
  },
  setCurrentTimeSec: (t) => {
    const s = get();
    const active = s.tabs.find((tab) => tab.id === (s.activeTabId || s.tabs[0]?.id));
    const total = active ? getProjectTotalDuration(active.clips) : 5;
    set({ currentTimeSec: Math.max(0, Math.min(total, t)) });
  },
  setTimelineZoom: (pxPerSec) => set({ timelineZoom: Math.max(24, Math.min(180, pxPerSec)) }),
  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  setActiveAssetTab: (activeAssetTab) => set({ activeAssetTab }),
  setUiSkin: (skin) => {
    try {
      localStorage.setItem(STORAGE_SKIN_KEY, skin);
    } catch {
      // ignore
    }
    set({ uiSkin: skin });
  },
  setSelectedClipId: (selectedClipId) => set({ selectedClipId }),

  openBackstage: (sec = 'info') => set({ isBackstageOpen: true, backstageSection: sec, isPlaying: false }),
  closeBackstage: () => set({ isBackstageOpen: false }),
  setIsExportModalOpen: (open) => set({ isExportModalOpen: open, isPlaying: false }),
  setIsRecorderOpen: (open) => set({ isRecorderOpen: open, isPlaying: false }),
  setIsCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),

  setActiveTabId: (id) =>
    set({ activeTabId: id, selectedClipId: null, isPlaying: false, currentTimeSec: 0 }),

  openNewProject: (templateId = 'saas-promo', customTitle) => {
    const proj = createInitialProject(templateId, customTitle);
    set((s) => ({
      tabs: [...s.tabs, proj],
      activeTabId: proj.id,
      selectedClipId: proj.clips[0]?.id || null,
      isBackstageOpen: false,
      isPlaying: false,
      currentTimeSec: 0,
    }));
  },

  openImportedProject: (data, fileId = null, fallbackTitle = 'Imported Edit') => {
    const built = VIDS_TEMPLATES[2].buildProject();
    const proj: MasterVidsProjectTab = {
      id: genVidId('proj'),
      fileId,
      title: data?.title || fallbackTitle,
      aspectRatio: data?.aspectRatio || '16:9',
      fps: data?.fps || 30,
      bgColor: data?.bgColor || '#090d16',
      assets: Array.isArray(data?.assets) && data.assets.length > 0 ? data.assets : [...BUILTIN_ASSETS],
      tracks: Array.isArray(data?.tracks) && data.tracks.length > 0 ? data.tracks : built.tracks,
      clips: Array.isArray(data?.clips) ? data.clips : [],
      historyPast: [],
      historyFuture: [],
      isDirty: false,
      lastSavedAt: fileId ? new Date().toISOString() : null,
      author: data?.author || 'Master Cloud User',
    };
    set((s) => ({
      tabs: [...s.tabs, proj],
      activeTabId: proj.id,
      selectedClipId: proj.clips[0]?.id || null,
      isBackstageOpen: false,
      isPlaying: false,
      currentTimeSec: 0,
    }));
  },

  closeTab: (id) => {
    const s = get();
    if (s.tabs.length <= 1) {
      const fresh = createInitialProject('blank-timeline', 'Untitled Project');
      set({ tabs: [fresh], activeTabId: fresh.id, selectedClipId: null, currentTimeSec: 0, isPlaying: false });
      return;
    }
    const remaining = s.tabs.filter((t) => t.id !== id);
    const active = s.activeTabId || s.tabs[0]?.id;
    const nextActive = active === id ? remaining[remaining.length - 1].id : active;
    set({ tabs: remaining, activeTabId: nextActive, selectedClipId: null, currentTimeSec: 0, isPlaying: false });
  },

  updateTitle: (title) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, title, isDirty: true } : t)),
      };
    }),

  setAspectRatio: (aspectRatio) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, aspectRatio, isDirty: true } : t)),
      };
    }),

  setFps: (fps) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) => (t.id === activeId ? { ...t, fps, isDirty: true } : t)),
      };
    }),

  saveProject: async () => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    if (!proj) return;
    set({ isSaving: true });
    try {
      const payload = JSON.stringify(
        {
          format: 'mvid',
          version: '1.0',
          title: proj.title,
          aspectRatio: proj.aspectRatio,
          fps: proj.fps,
          bgColor: proj.bgColor,
          assets: proj.assets,
          tracks: proj.tracks,
          clips: proj.clips,
          author: proj.author,
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      );
      try {
        localStorage.setItem(STORAGE_DRAFT_KEY, payload);
      } catch {
        // ignore quota errors
      }
      const blob = new Blob([payload], { type: 'application/x-master-vids' });
      const fileName = `${proj.title.trim() || 'Untitled Edit'}.mvid`;
      const uploaded = await api.uploadFile(
        new File([blob], fileName, { type: 'application/x-master-vids' }),
        null
      );
      set((st) => ({
        isSaving: false,
        tabs: st.tabs.map((t) =>
          t.id === proj.id
            ? {
                ...t,
                fileId: t.fileId || uploaded?.id || null,
                isDirty: false,
                lastSavedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
    } catch {
      set({ isSaving: false });
    }
  },

  importMediaFile: async (file) => {
    const url = URL.createObjectURL(file);
    const mime = file.type.toLowerCase();
    const ext = file.name.split('.').pop()?.toLowerCase() || '';

    let kind: VidsMediaAsset['kind'] = 'image';
    if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext)) kind = 'video';
    else if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'aac', 'm4a'].includes(ext)) kind = 'audio';

    let durationSec = 5;
    let width = 1280;
    let height = 720;

    if (kind === 'video') {
      await new Promise<void>((resolve) => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.src = url;
        v.onloadedmetadata = () => {
          if (isFinite(v.duration) && v.duration > 0.2) durationSec = Number(v.duration.toFixed(2));
          if (v.videoWidth) width = v.videoWidth;
          if (v.videoHeight) height = v.videoHeight;
          resolve();
        };
        v.onerror = () => resolve();
      });
    } else if (kind === 'audio') {
      await new Promise<void>((resolve) => {
        const a = document.createElement('audio');
        a.preload = 'metadata';
        a.src = url;
        a.onloadedmetadata = () => {
          if (isFinite(a.duration) && a.duration > 0.2) durationSec = Number(a.duration.toFixed(2));
          resolve();
        };
        a.onerror = () => resolve();
      });
    } else {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.src = url;
        img.onload = () => {
          width = img.naturalWidth || 1280;
          height = img.naturalHeight || 720;
          resolve();
        };
        img.onerror = () => resolve();
      });
    }

    const asset: VidsMediaAsset = {
      id: genVidId('asset'),
      name: file.name,
      kind,
      durationSec,
      srcUrl: url,
      width,
      height,
      waveform: kind === 'audio' ? generateWaveformBars(file.name, 60) : undefined,
    };

    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    set((st) => ({
      tabs: st.tabs.map((t) =>
        t.id === activeId ? { ...t, assets: [asset, ...t.assets], isDirty: true } : t
      ),
    }));
    return asset;
  },

  registerAssetAndAddClip: (asset, insertAtSec) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    set((st) => ({
      tabs: st.tabs.map((t) =>
        t.id === activeId ? { ...t, assets: [asset, ...t.assets], isDirty: true } : t
      ),
    }));
    return get().addAssetToTimeline(asset.id, insertAtSec) || '';
  },

  addAssetToTimeline: (assetId, insertAtSec) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    const asset = proj?.assets.find((a) => a.id === assetId);
    if (!proj || !asset) return null;

    const targetTrackType =
      asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'overlay' : 'video';
    const track = proj.tracks.find((tr) => tr.type === targetTrackType) || proj.tracks[0];
    const startSec =
      typeof insertAtSec === 'number'
        ? insertAtSec
        : proj.clips
            .filter((c) => c.trackId === track.id)
            .reduce((acc, c) => Math.max(acc, c.startSec + c.durationSec), 0);

    const clipId = genVidId('c');
    const newClip: VidsClip = {
      id: clipId,
      assetId: asset.id,
      trackId: track.id,
      type: asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'image' : 'video',
      name: asset.name,
      startSec: Number(startSec.toFixed(2)),
      durationSec: Math.min(asset.durationSec, asset.kind === 'image' ? 4 : asset.durationSec),
      sourceOffsetSec: 0,
      sourceDurationSec: Math.max(asset.durationSec, 12),
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      transform: {
        x: 0,
        y: 0,
        scale: asset.kind === 'image' ? 0.55 : 1,
        rotation: 0,
        opacity: 1,
      },
      color: { brightness: 0, contrast: 0, saturation: 0, filterPreset: 'none' },
      transitionIn: { type: 'none', durationSec: 0 },
      waveform: asset.waveform,
      accentColor: asset.accentColor,
    };

    set((st) => ({
      selectedClipId: clipId,
      tabs: st.tabs.map((t) =>
        t.id === activeId
          ? updateActiveProject(t, (p) => ({ clips: [...p.clips, newClip] }))
          : t
      ),
    }));
    return clipId;
  },

  addTextClip: (text, preset) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    const track = proj?.tracks.find((tr) => tr.type === 'text') || proj?.tracks[0];
    const clipId = genVidId('txt');
    const newClip: VidsClip = {
      id: clipId,
      assetId: 'builtin_text',
      trackId: track?.id || 'tr_text',
      type: 'text',
      name: text.replace(/\n/g, ' ').slice(0, 22) || 'Text Caption',
      startSec: Number(s.currentTimeSec.toFixed(2)),
      durationSec: 3.5,
      sourceOffsetSec: 0,
      sourceDurationSec: 20,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
      color: { brightness: 0, contrast: 0, saturation: 0, filterPreset: 'none' },
      transitionIn: { type: 'fade', durationSec: 0.2 },
      text,
      fontSize: preset?.fontSize || 48,
      textColor: preset?.textColor || '#ffffff',
      bgColor: preset?.bgColor ?? 'rgba(6, 182, 212, 0.85)',
      fontWeight: 'extrabold',
      textAnimation: preset?.animation || 'pop',
    };
    set((st) => ({
      selectedClipId: clipId,
      tabs: st.tabs.map((t) =>
        t.id === activeId ? updateActiveProject(t, (p) => ({ clips: [...p.clips, newClip] })) : t
      ),
    }));
    return clipId;
  },

  addStickerClip: (emoji, label = '') => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    const track = proj?.tracks.find((tr) => tr.type === 'overlay') || proj?.tracks[0];
    const clipId = genVidId('stk');
    const newClip: VidsClip = {
      id: clipId,
      assetId: 'builtin_sticker',
      trackId: track?.id || 'tr_overlay',
      type: 'sticker',
      name: `${emoji} ${label || 'Sticker'}`,
      startSec: Number(s.currentTimeSec.toFixed(2)),
      durationSec: 3,
      sourceOffsetSec: 0,
      sourceDurationSec: 20,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      transform: { x: 0, y: -40, scale: 1, rotation: 0, opacity: 1 },
      color: { brightness: 0, contrast: 0, saturation: 0, filterPreset: 'none' },
      transitionIn: { type: 'zoom-in', durationSec: 0.3 },
      emoji,
      text: label,
    };
    set((st) => ({
      selectedClipId: clipId,
      tabs: st.tabs.map((t) =>
        t.id === activeId ? updateActiveProject(t, (p) => ({ clips: [...p.clips, newClip] })) : t
      ),
    }));
    return clipId;
  },

  generateAutoCaptions: () => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    if (!proj) return 0;
    const videoClips = proj.clips
      .filter((c) => c.type === 'video')
      .sort((a, b) => a.startSec - b.startSec);
    if (videoClips.length === 0) return 0;

    const textTrack = proj.tracks.find((tr) => tr.type === 'text') || proj.tracks[0];
    const generated: VidsClip[] = videoClips.map((vc, i) => ({
      id: genVidId('cap'),
      assetId: 'builtin_text',
      trackId: textTrack.id,
      type: 'text',
      name: `Caption #${i + 1}`,
      startSec: vc.startSec + 0.15,
      durationSec: Math.max(1, vc.durationSec - 0.3),
      sourceOffsetSec: 0,
      sourceDurationSec: 15,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      transform: { x: 0, y: 210, scale: 1, rotation: 0, opacity: 1 },
      color: { brightness: 0, contrast: 0, saturation: 0, filterPreset: 'none' },
      transitionIn: { type: 'fade', durationSec: 0.2 },
      text: `${vc.name.replace(/^Scene \d+:\s*/i, '')} · Auto-Synced`,
      fontSize: 34,
      textColor: '#ffffff',
      bgColor: 'rgba(15, 23, 42, 0.85)',
      fontWeight: 'bold',
      textAnimation: 'slide-up',
    }));

    set((st) => ({
      selectedClipId: generated[0].id,
      tabs: st.tabs.map((t) =>
        t.id === activeId
          ? updateActiveProject(t, (p) => ({
              clips: [...p.clips, ...generated],
            }))
          : t
      ),
    }));
    return generated.length;
  },

  splitClipAtPlayhead: () => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    if (!proj) return false;
    const cut = s.currentTimeSec;

    const candidate =
      (s.selectedClipId &&
        proj.clips.find(
          (c) =>
            c.id === s.selectedClipId &&
            cut > c.startSec + 0.15 &&
            cut < c.startSec + c.durationSec - 0.15
        )) ||
      proj.clips.find(
        (c) => cut > c.startSec + 0.15 && cut < c.startSec + c.durationSec - 0.15
      );

    if (!candidate) return false;
    const splitRes = splitClipAtTime(candidate, cut);
    if (!splitRes) return false;
    const [leftClip, rightClip] = splitRes;

    set((st) => ({
      selectedClipId: rightClip.id,
      tabs: st.tabs.map((t) =>
        t.id === activeId
          ? updateActiveProject(t, (p) => ({
              clips: p.clips.flatMap((c) => (c.id === candidate.id ? [leftClip, rightClip] : [c])),
            }))
          : t
      ),
    }));
    return true;
  },

  moveClip: (clipId, nextStartSec, nextTrackId, skipHistory = false) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(
                t,
                (p) => ({
                  clips: p.clips.map((c) =>
                    c.id === clipId
                      ? {
                          ...c,
                          startSec: Math.max(0, Number(nextStartSec.toFixed(3))),
                          trackId: nextTrackId || c.trackId,
                        }
                      : c
                  ),
                }),
                !skipHistory
              )
            : t
        ),
      };
    }),

  resizeClipTrim: (clipId, nextStartSec, nextDurationSec, nextOffsetSec, skipHistory = false) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(
                t,
                (p) => ({
                  clips: p.clips.map((c) =>
                    c.id === clipId
                      ? { ...c, ...trimClipEdges(c, nextStartSec, nextDurationSec, nextOffsetSec) }
                      : c
                  ),
                }),
                !skipHistory
              )
            : t
        ),
      };
    }),

  commitSnapshot: (prevSnap) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                historyPast: [...t.historyPast.slice(-39), prevSnap],
                historyFuture: [],
                isDirty: true,
              }
            : t
        ),
      };
    }),

  duplicateClip: (clipId) =>
    set((s) => {
      const targetId = clipId || s.selectedClipId;
      if (!targetId) return s;
      const activeId = s.activeTabId || s.tabs[0]?.id;
      let nextId: string | null = null;
      const nextTabs = s.tabs.map((t) =>
        t.id === activeId
          ? updateActiveProject(t, (p) => {
              const src = p.clips.find((c) => c.id === targetId);
              if (!src) return {};
              const copy: VidsClip = {
                ...JSON.parse(JSON.stringify(src)),
                id: genVidId('c'),
                startSec: Number((src.startSec + src.durationSec).toFixed(2)),
              };
              nextId = copy.id;
              return { clips: [...p.clips, copy] };
            })
          : t
      );
      return {
        tabs: nextTabs,
        selectedClipId: nextId || s.selectedClipId,
      };
    }),

  deleteClip: (clipId) =>
    set((s) => {
      const targetId = clipId || s.selectedClipId;
      if (!targetId) return s;
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedClipId: s.selectedClipId === targetId ? null : s.selectedClipId,
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(t, (p) => ({
                clips: p.clips.filter((c) => c.id !== targetId),
              }))
            : t
        ),
      };
    }),

  rippleDeleteClip: (clipId) =>
    set((s) => {
      const targetId = clipId || s.selectedClipId;
      if (!targetId) return s;
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedClipId: s.selectedClipId === targetId ? null : s.selectedClipId,
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(t, (p) => {
                const doomed = p.clips.find((c) => c.id === targetId);
                if (!doomed) return {};
                return {
                  clips: p.clips
                    .filter((c) => c.id !== targetId)
                    .map((c) =>
                      c.trackId === doomed.trackId && c.startSec > doomed.startSec
                        ? { ...c, startSec: Math.max(0, Number((c.startSec - doomed.durationSec).toFixed(3))) }
                        : c
                    ),
                };
              })
            : t
        ),
      };
    }),

  updateClipProps: (clipId, patch, skipHistory = false) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(
                t,
                (p) => ({
                  clips: p.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
                }),
                !skipHistory
              )
            : t
        ),
      };
    }),

  updateClipTransform: (clipId, patch, skipHistory = false) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(
                t,
                (p) => ({
                  clips: p.clips.map((c) =>
                    c.id === clipId ? { ...c, transform: { ...c.transform, ...patch } } : c
                  ),
                }),
                !skipHistory
              )
            : t
        ),
      };
    }),

  updateClipColor: (clipId, patch) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? updateActiveProject(t, (p) => ({
                clips: p.clips.map((c) =>
                  c.id === clipId ? { ...c, color: { ...c.color, ...patch } } : c
                ),
              }))
            : t
        ),
      };
    }),

  applyFilterPresetToSelected: (preset) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    if (!proj) return;
    const targetId =
      s.selectedClipId ||
      proj.clips.find(
        (c) =>
          c.type === 'video' &&
          s.currentTimeSec >= c.startSec &&
          s.currentTimeSec <= c.startSec + c.durationSec
      )?.id;
    if (!targetId) return;
    s.updateClipColor(targetId, { filterPreset: preset });
  },

  applyTransitionToSelected: (type, durationSec = 0.45) => {
    const s = get();
    const activeId = s.activeTabId || s.tabs[0]?.id;
    const proj = s.tabs.find((t) => t.id === activeId);
    if (!proj) return;
    const targetId =
      s.selectedClipId ||
      proj.clips.find(
        (c) =>
          c.type === 'video' &&
          s.currentTimeSec >= c.startSec &&
          s.currentTimeSec <= c.startSec + c.durationSec
      )?.id;
    if (!targetId) return;
    s.updateClipProps(targetId, { transitionIn: { type, durationSec } });
  },

  toggleTrackMute: (trackId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                tracks: t.tracks.map((tr) => (tr.id === trackId ? { ...tr, muted: !tr.muted } : tr)),
              }
            : t
        ),
      };
    }),

  toggleTrackVisible: (trackId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                tracks: t.tracks.map((tr) =>
                  tr.id === trackId ? { ...tr, visible: tr.visible === false ? true : false } : tr
                ),
              }
            : t
        ),
      };
    }),

  toggleTrackLock: (trackId) =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        tabs: s.tabs.map((t) =>
          t.id === activeId
            ? {
                ...t,
                tracks: t.tracks.map((tr) => (tr.id === trackId ? { ...tr, locked: !tr.locked } : tr)),
              }
            : t
        ),
      };
    }),

  undo: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedClipId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.historyPast.length === 0) return t;
          const prev = t.historyPast[t.historyPast.length - 1];
          return {
            ...t,
            tracks: prev.tracks,
            clips: prev.clips,
            historyPast: t.historyPast.slice(0, -1),
            historyFuture: [snapshot(t), ...t.historyFuture.slice(0, 39)],
            isDirty: true,
          };
        }),
      };
    }),

  redo: () =>
    set((s) => {
      const activeId = s.activeTabId || s.tabs[0]?.id;
      return {
        selectedClipId: null,
        tabs: s.tabs.map((t) => {
          if (t.id !== activeId || t.historyFuture.length === 0) return t;
          const next = t.historyFuture[0];
          return {
            ...t,
            tracks: next.tracks,
            clips: next.clips,
            historyPast: [...t.historyPast.slice(-39), snapshot(t)],
            historyFuture: t.historyFuture.slice(1),
            isDirty: true,
          };
        }),
      };
    }),
}));

const initVid = useMasterVidsStore.getState();
if (!initVid.activeTabId && initVid.tabs.length > 0) {
  useMasterVidsStore.setState({
    activeTabId: initVid.tabs[0].id,
    selectedClipId: initVid.tabs[0].clips[0]?.id || null,
  });
}
