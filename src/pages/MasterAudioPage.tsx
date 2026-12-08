import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MasterAudioChordsAndTools } from '@/features/audio/components/MasterAudioChordsAndTools';
import { MasterAudioModals } from '@/features/audio/components/MasterAudioExportModal';
import { MasterAudioHeader } from '@/features/audio/components/MasterAudioHeader';
import { MasterAudioMixer } from '@/features/audio/components/MasterAudioMixer';
import { MasterAudioTransport } from '@/features/audio/components/MasterAudioTransport';
import { MasterAudioWaveformTimeline } from '@/features/audio/components/MasterAudioWaveformTimeline';
import { parseMaudioBundle } from '@/features/audio/audioEngine';
import { useMasterAudioStore } from '@/features/audio/stores/useMasterAudioStore';
import { api } from '@/services/api';

export function MasterAudioPage() {
  const [searchParams] = useSearchParams();
  const { trackId } = useParams();
  const activeFileId = searchParams.get('fileId') || trackId || null;

  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const toastMessage = useMasterAudioStore((s) => s.toastMessage);
  const isSeparating = useMasterAudioStore((s) => s.isSeparating);
  const separationProgress = useMasterAudioStore((s) => s.separationProgress);
  const isCountingIn = useMasterAudioStore((s) => s.isCountingIn);
  const countInBeat = useMasterAudioStore((s) => s.countInBeat);
  const loadAudioFile = useMasterAudioStore((s) => s.loadAudioFile);
  const loadMaudioBundle = useMasterAudioStore((s) => s.loadMaudioBundle);
  const setToast = useMasterAudioStore((s) => s.setToast);

  useEffect(() => {
    return () => {
      useMasterAudioStore.getState().stop();
    };
  }, []);

  useEffect(() => {
    if (!activeFileId) return;
    let cancelled = false;

    (async () => {
      setIsLoadingCloud(true);
      try {
        const meta = await api.getFileById(activeFileId);
        const blob = meta?.storage_path ? await api.getFileBlob(meta.storage_path) : null;
        if (cancelled || !blob) {
          setIsLoadingCloud(false);
          return;
        }
        const name = meta?.name || 'Cloud Audio';
        const ext = (meta?.extension || name.split('.').pop() || '').toLowerCase();
        if (ext === 'maudio' || ext === 'json') {
          const parsed = parseMaudioBundle(await blob.text());
          if (parsed) loadMaudioBundle(parsed, activeFileId);
        } else {
          await loadAudioFile(blob, name, activeFileId);
        }
      } catch (err: any) {
        setToast(err?.message || 'Failed to load audio track from Master Cloud');
      } finally {
        if (!cancelled) setIsLoadingCloud(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeFileId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const s = useMasterAudioStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        s.saveMaudioToCloud();
        return;
      }

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault();
          s.togglePlay();
          break;
        case 'm':
          s.setMetronomeEnabled(!s.metronomeEnabled);
          break;
        case 'l':
          s.toggleLoop();
          break;
        case 'arrowleft':
          s.seek(s.currentTime - 5);
          break;
        case 'arrowright':
          s.seek(s.currentTime + 5);
          break;
        case '[':
          s.setLoopRegion(s.currentTime, Math.max(s.currentTime + 4, s.loopEnd), true);
          break;
        case ']':
          s.setLoopRegion(s.loopStart, s.currentTime, true);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'maudio') {
      const parsed = parseMaudioBundle(await file.text());
      if (parsed) loadMaudioBundle(parsed, null);
    } else {
      await loadAudioFile(file, file.name, null);
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className="flex h-screen w-full flex-col overflow-hidden bg-[#0b0e15] text-slate-100"
    >
      <MasterAudioHeader />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex flex-1 flex-col min-w-0 overflow-hidden">
          <MasterAudioMixer />
          <MasterAudioWaveformTimeline />

          {/* Count-In 1-2-3-4 Visual Countdown Overlay */}
          {isCountingIn && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-sm">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-amber-400 bg-[#111520] text-5xl font-black text-amber-300 shadow-2xl">
                {countInBeat}
              </div>
            </div>
          )}

          {/* Live STFT + HPSS Separation Progress Modal */}
          {(isLoadingCloud || isSeparating) && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-2xl border border-cyan-500/40 bg-[#131722] p-5 shadow-2xl space-y-3">
                <div className="text-sm font-bold text-white">
                  {separationProgress ? separationProgress.stage : 'Analyzing & Separating Audio Stems...'}
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0a0d13]">
                  <div
                    style={{ width: `${separationProgress?.percent || 25}%` }}
                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-150"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-cyan-300">
                  <span>UVR5 MDX-Net Neural + STFT Engine</span>
                  <span className="font-mono font-bold">{separationProgress?.percent || 25}%</span>
                </div>
              </div>
            </div>
          )}

          {toastMessage && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-40 rounded-full border border-cyan-400/40 bg-[#111622]/95 px-4 py-1.5 text-xs font-medium text-cyan-200 shadow-2xl backdrop-blur">
              {toastMessage}
            </div>
          )}
        </main>

        <div className="hidden lg:flex">
          <MasterAudioChordsAndTools />
        </div>
      </div>

      <MasterAudioTransport />
      <MasterAudioModals />
    </div>
  );
}

export default MasterAudioPage;
