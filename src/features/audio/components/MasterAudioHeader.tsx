import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  AudioLines,
  ChevronDown,
  Cloud,
  Download,
  Globe,
  Loader2,
  Music,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DEMO_SONGS, parseMaudioBundle } from '../audioEngine';
import { useMasterAudioStore } from '../stores/useMasterAudioStore';
import { SeparationPreset } from '../types';

export const MasterAudioHeader: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openDemos, setOpenDemos] = useState(false);

  const title = useMasterAudioStore((s) => s.title);
  const separationPreset = useMasterAudioStore((s) => s.separationPreset);
  const isSeparating = useMasterAudioStore((s) => s.isSeparating);
  const isSaving = useMasterAudioStore((s) => s.isSaving);

  const setTitle = useMasterAudioStore((s) => s.setTitle);
  const loadAudioFile = useMasterAudioStore((s) => s.loadAudioFile);
  const loadMaudioBundle = useMasterAudioStore((s) => s.loadMaudioBundle);
  const loadDemoSong = useMasterAudioStore((s) => s.loadDemoSong);
  const changeSeparationPreset = useMasterAudioStore((s) => s.changeSeparationPreset);
  const saveMaudioToCloud = useMasterAudioStore((s) => s.saveMaudioToCloud);
  const setShowExportModal = useMasterAudioStore((s) => s.setShowExportModal);
  const setShowSearchModal = useMasterAudioStore((s) => s.setShowSearchModal);
  const setShowAiModal = useMasterAudioStore((s) => s.setShowAiModal);
  const setToast = useMasterAudioStore((s) => s.setToast);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'maudio' || ext === 'json') {
      const parsed = parseMaudioBundle(await file.text());
      if (parsed) loadMaudioBundle(parsed, null);
      else setToast('Invalid .maudio project file');
    } else {
      await loadAudioFile(file, file.name, null);
    }
  };

  return (
    <header className="relative z-30 flex min-h-12 flex-wrap shrink-0 items-center justify-between gap-2 border-b border-[#1f2430] bg-[#10131a] px-3 py-1.5 text-xs text-slate-200 select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.flac,.ogg,.aac,.maudio"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Left: Back, Brand, Title, Search/Upload, Demos */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <button
          onClick={() => navigate('/canvas')}
          title="Back to Master Canvas"
          className="flex items-center gap-1 rounded-lg bg-[#1b202b] px-2.5 py-1.5 text-slate-300 hover:bg-[#252c3b] hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden xl:inline font-medium">Canvas</span>
        </button>

        <div className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500/20 to-violet-500/20 border border-cyan-400/30 px-2.5 py-1.5 text-cyan-300 whitespace-nowrap">
          <AudioLines className="h-4 w-4 text-cyan-400" />
          <span className="font-bold tracking-tight">Master Audio</span>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Track Title"
          className="w-28 sm:w-40 rounded-lg border border-[#262c3a] bg-[#161a23] px-2.5 py-1 text-xs font-medium text-white outline-none focus:border-cyan-400"
        />

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isSeparating}
          className="flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition whitespace-nowrap"
        >
          {isSeparating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          <span>{isSeparating ? 'Separating...' : 'Upload Song'}</span>
        </button>

        <button
          onClick={() => setShowSearchModal(true)}
          disabled={isSeparating}
          className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-indigo-600/80 to-cyan-600/80 px-2.5 py-1.5 font-semibold text-white hover:opacity-90 disabled:opacity-50 transition whitespace-nowrap"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>Search Track</span>
        </button>

        {/* Demo Songs Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenDemos(!openDemos)}
            className="flex items-center gap-1 rounded-lg bg-[#1b202b] px-2.5 py-1.5 text-slate-200 hover:bg-[#262d3c] transition whitespace-nowrap"
          >
            <Music className="h-3.5 w-3.5 text-violet-400" />
            <span>Demo Tracks</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openDemos && (
            <div
              onMouseLeave={() => setOpenDemos(false)}
              className="absolute left-0 top-full mt-1 w-64 rounded-xl border border-[#2b3242] bg-[#161a24] p-1 shadow-2xl z-50"
            >
              {DEMO_SONGS.map((song) => (
                <button
                  key={song.id}
                  onClick={() => {
                    loadDemoSong(song.id);
                    setOpenDemos(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#222836] transition"
                >
                  <div>
                    <div className="font-semibold text-white">{song.title}</div>
                    <div className="text-[10px] text-slate-400">
                      {song.genre} • {song.bpm} BPM • {song.musicalKey}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center: Moises Stem Split Model Mode */}
      <div className="flex items-center gap-1 rounded-xl border border-[#242a38] bg-[#161a23] p-0.5 shrink-0">
        {([
          { id: '2-stems', label: '2 Stems' },
          { id: '4-stems', label: '4 Stems' },
          { id: '5-stems', label: '5 Stems' },
        ] as { id: SeparationPreset; label: string }[]).map((p) => (
          <button
            key={p.id}
            onClick={() => changeSeparationPreset(p.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              separationPreset === p.id
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Right: AI Coach, Save Cloud, Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => setShowAiModal(true)}
          className="flex items-center gap-1 rounded-lg bg-violet-600/25 border border-violet-500/40 px-2.5 py-1.5 font-medium text-violet-200 hover:bg-violet-600/40 transition"
        >
          <Sparkles className="h-3.5 w-3.5 text-violet-400" />
          <span className="hidden sm:inline">AI Coach</span>
        </button>

        <button
          onClick={saveMaudioToCloud}
          disabled={isSaving}
          className="flex items-center gap-1 rounded-lg bg-[#1b202b] border border-[#2b3242] px-2.5 py-1.5 font-medium text-slate-200 hover:bg-[#252c3b] disabled:opacity-50 transition"
        >
          <Cloud className="h-3.5 w-3.5 text-sky-400" />
          <span className="hidden md:inline">{isSaving ? 'Saving...' : 'Save'}</span>
        </button>

        <button
          onClick={() => setShowExportModal(true)}
          className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400 transition"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Stems</span>
        </button>
      </div>
    </header>
  );
};
