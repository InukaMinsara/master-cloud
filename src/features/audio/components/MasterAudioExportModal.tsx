import React, { useEffect, useState } from 'react';
import { Archive, Cloud, Download, Globe, Loader2, Music, Search, Sparkles, X } from 'lucide-react';
import { serializeMaudioBundle } from '../audioEngine';
import { useMasterAudioStore } from '../stores/useMasterAudioStore';
import { StemId } from '../types';

export const MasterAudioModals: React.FC = () => {
  const [question, setQuestion] = useState('Suggest an easy acoustic guitar strumming pattern for these chords');
  const [searchQuery, setSearchQuery] = useState('chill pop');

  const title = useMasterAudioStore((s) => s.title);
  const stems = useMasterAudioStore((s) => s.stems);
  const transposeSemitones = useMasterAudioStore((s) => s.transposeSemitones);
  const showExportModal = useMasterAudioStore((s) => s.showExportModal);
  const showSearchModal = useMasterAudioStore((s) => s.showSearchModal);
  const showAiModal = useMasterAudioStore((s) => s.showAiModal);
  const isAiBusy = useMasterAudioStore((s) => s.isAiBusy);
  const aiTip = useMasterAudioStore((s) => s.aiTip);
  const isSaving = useMasterAudioStore((s) => s.isSaving);
  const isSearchingOnline = useMasterAudioStore((s) => s.isSearchingOnline);
  const onlineSearchResults = useMasterAudioStore((s) => s.onlineSearchResults);

  const setShowExportModal = useMasterAudioStore((s) => s.setShowExportModal);
  const setShowSearchModal = useMasterAudioStore((s) => s.setShowSearchModal);
  const setShowAiModal = useMasterAudioStore((s) => s.setShowAiModal);
  const renderStemOrMixToWavBlob = useMasterAudioStore((s) => s.renderStemOrMixToWavBlob);
  const exportAllStemsZipBlob = useMasterAudioStore((s) => s.exportAllStemsZipBlob);
  const saveWavToCloud = useMasterAudioStore((s) => s.saveWavToCloud);
  const searchOnlineTracks = useMasterAudioStore((s) => s.searchOnlineTracks);
  const loadOnlineTrack = useMasterAudioStore((s) => s.loadOnlineTrack);
  const askAudioAi = useMasterAudioStore((s) => s.askAudioAi);

  useEffect(() => {
    if (showSearchModal && onlineSearchResults.length === 0) {
      searchOnlineTracks(searchQuery);
    }
  }, [showSearchModal]);

  const triggerDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadWav = (target: StemId | 'mix') => {
    const blob = renderStemOrMixToWavBlob(target);
    if (!blob) return;
    const safe = (title || 'MasterAudio').replace(/[\\/:*?"<>|]/g, '_');
    const pitchSuffix = transposeSemitones !== 0 ? `_${transposeSemitones > 0 ? `+${transposeSemitones}` : transposeSemitones}st` : '';
    triggerDownload(blob, `${safe}_${target}${pitchSuffix}.wav`);
  };

  const handleDownloadZipAll = async () => {
    const zipBlob = await exportAllStemsZipBlob();
    if (!zipBlob) return;
    const safe = (title || 'MasterAudio').replace(/[\\/:*?"<>|]/g, '_');
    triggerDownload(zipBlob, `${safe}_AllStems.zip`);
  };

  const handleDownloadMaudio = () => {
    const s = useMasterAudioStore.getState();
    const json = serializeMaudioBundle({
      format: 'master-audio-v1',
      title: s.title,
      artist: s.artist,
      updatedAt: new Date().toISOString(),
      duration: s.duration,
      sampleRate: s.sampleRate,
      separationPreset: s.separationPreset,
      bpm: s.bpm,
      musicalKey: s.musicalKey,
      transposeSemitones: s.transposeSemitones,
      tempoScale: s.tempoScale,
      metronomeEnabled: s.metronomeEnabled,
      metronomeVolume: s.metronomeVolume,
      masteringPreset: s.masteringPreset,
      stems: s.stems,
      beats: s.beats,
      chords: s.chords,
      sections: s.sections,
      lyrics: s.lyrics,
    });
    const safe = (s.title || 'MasterAudio').replace(/[\\/:*?"<>|]/g, '_');
    triggerDownload(new Blob([json], { type: 'application/json' }), `${safe}.maudio`);
  };

  return (
    <>
      {showSearchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-[#2a3142] bg-[#131722] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Globe className="h-4 w-4 text-cyan-400" />
                <span>Search & Separate Any Full Track (Direct Stream)</span>
              </div>
              <button
                onClick={() => setShowSearchModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#1e2433] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchOnlineTracks(searchQuery);
              }}
              className="flex gap-2 mb-3"
            >
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#283042] bg-[#0c0f16] px-3 py-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search song name, artist, rock, pop, guitar, vocals..."
                  className="w-full bg-transparent text-xs text-white outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isSearchingOnline}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                {isSearchingOnline ? 'Searching...' : 'Search'}
              </button>
            </form>

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {isSearchingOnline ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-400" /> Searching playable tracks...
                </div>
              ) : onlineSearchResults.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No direct tracks found. Try another keyword or upload any local MP3/WAV file!
                </div>
              ) : (
                onlineSearchResults.map((tr) => (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#232a3b] bg-[#171c28] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">{tr.title}</div>
                      <div className="truncate text-[10px] text-slate-400">
                        {tr.artist} • {tr.provider.toUpperCase()}
                      </div>
                    </div>
                    <button
                      onClick={() => loadOnlineTrack(tr)}
                      className="shrink-0 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-90"
                    >
                      Separate Stems
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#2a3142] bg-[#131722] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Music className="h-4 w-4 text-cyan-400" />
                <span>Export Stems & Mixes — {title}</span>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#1e2433] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3">
              <div>
                <div className="text-xs font-bold text-white">Current Mixed Audio (Custom Stems)</div>
                <div className="text-[10px] text-cyan-300">Applies current Mute / Solo / Pan / Pitch / Overdub</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleDownloadWav('mix')}
                  className="flex items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-300"
                >
                  <Download className="h-3.5 w-3.5" /> WAV
                </button>
                <button
                  disabled={isSaving}
                  onClick={() => saveWavToCloud('mix')}
                  className="flex items-center gap-1 rounded-lg bg-[#1e2536] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2a3349]"
                >
                  <Cloud className="h-3.5 w-3.5 text-sky-400" /> Cloud
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {stems.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between rounded-xl border border-[#232a3b] bg-[#171c28] px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: st.color }} />
                    <span className="text-xs font-medium text-white">{st.label} Stem</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleDownloadWav(st.id)}
                      className="rounded-md bg-[#22293b] px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-[#2e3850]"
                    >
                      Download .wav
                    </button>
                    <button
                      disabled={isSaving}
                      onClick={() => saveWavToCloud(st.id)}
                      className="rounded-md bg-[#22293b] px-2 py-1 text-[11px] text-sky-300 hover:bg-[#2e3850]"
                    >
                      Save Cloud
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#222837] pt-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadZipAll}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Archive className="h-3.5 w-3.5" /> Export All Stems (.zip)
                </button>
                <button
                  onClick={handleDownloadMaudio}
                  className="text-xs font-medium text-slate-300 hover:text-white underline"
                >
                  .maudio Project
                </button>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="rounded-lg bg-[#222837] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2c3448]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#2a3142] bg-[#131722] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Sparkles className="h-4 w-4 text-violet-400" />
                <span>Master Audio AI Music Coach</span>
              </div>
              <button
                onClick={() => setShowAiModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#1e2433] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-xl border border-[#283042] bg-[#0c0f16] p-2.5 text-xs text-white outline-none focus:border-violet-400"
            />
            {aiTip && (
              <div className="mt-3 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-xs leading-relaxed text-slate-200">
                {aiTip}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowAiModal(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2433]"
              >
                Close
              </button>
              <button
                disabled={isAiBusy || !question.trim()}
                onClick={() => askAudioAi(question)}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-600 px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {isAiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>{isAiBusy ? 'Analyzing...' : 'Ask AI Coach'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
