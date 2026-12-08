import React, { useRef, useState } from 'react';
import {
  Captions,
  Upload,
  Sliders,
  Check,
  X,
  Plus,
  Clock,
  Palette,
  Type,
  Layout,
  Sparkles,
  Languages,
} from 'lucide-react';
import { useVideoPlayerStore, SubtitleSettings } from '@/stores/videoPlayerStore';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { groqService } from '@/features/ai/services/groqService';
import { translateSubtitlesWithAI } from '@/services/subtitleParser';

export function SubtitleStudioModal() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const subtitleTracks = useVideoPlayerStore((s) => s.subtitleTracks);
  const activeSubtitleTrackId = useVideoPlayerStore((s) => s.activeSubtitleTrackId);
  const subtitleOffset = useVideoPlayerStore((s) => s.subtitleOffset);
  const subtitleStyles = useVideoPlayerStore((s) => s.subtitleStyles);

  const loadSubtitleFile = useVideoPlayerStore((s) => s.loadSubtitleFile);
  const setActiveSubtitleTrack = useVideoPlayerStore((s) => s.setActiveSubtitleTrack);
  const setSubtitleOffset = useVideoPlayerStore((s) => s.setSubtitleOffset);
  const updateSubtitleStyles = useVideoPlayerStore((s) => s.updateSubtitleStyles);
  const setActivePanel = useVideoPlayerStore((s) => s.setActivePanel);

  const [isGeneratingAiSubtitles, setIsGeneratingAiSubtitles] = useState(false);
  const [targetLang, setTargetLang] = useState('Spanish');
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateProgress, setTranslateProgress] = useState(0);

  const handleTranslateSubtitles = async () => {
    const activeTrack = subtitleTracks.find((t) => t.id === activeSubtitleTrackId);
    if (!activeTrack || activeTrack.cues.length === 0) {
      toast.error('Select an active subtitle track with cues to translate.');
      return;
    }

    setIsTranslating(true);
    setTranslateProgress(0);
    toast.info(`Master Extreme translating ${activeTrack.cues.length} cues to ${targetLang}...`);

    try {
      const translated = await translateSubtitlesWithAI(
        activeTrack.cues,
        targetLang,
        (pct) => setTranslateProgress(pct)
      );

      const trackId = `sub_trans_${Date.now()}`;
      const newTrack = {
        id: trackId,
        label: `[${targetLang.slice(0, 2).toUpperCase()}] ${activeTrack.label} (${targetLang})`,
        language: targetLang.toLowerCase(),
        cues: translated,
      };

      useVideoPlayerStore.setState((state) => ({
        subtitleTracks: [...state.subtitleTracks, newTrack],
        activeSubtitleTrackId: trackId,
      }));

      toast.success(`Subtitles successfully translated to ${targetLang}!`);
    } catch (err: any) {
      toast.error(`AI Translation error: ${err.message || err}`);
    } finally {
      setIsTranslating(false);
      setTranslateProgress(0);
    }
  };

  const handleAutoGenerateSubtitles = async () => {
    const { videoSrc, videoFile, duration } = useVideoPlayerStore.getState();
    const mediaSource = videoFile || videoSrc;
    if (!mediaSource) {
      toast.error('No video source loaded.');
      return;
    }
    setIsGeneratingAiSubtitles(true);
    toast.info('🎙️ Groq Whisper is analyzing speech in this video...');
    try {
      let audioBlob: Blob | File;
      if (videoFile instanceof File) {
        audioBlob = videoFile;
      } else if (videoSrc) {
        const fetchRes = await fetch(videoSrc);
        audioBlob = await fetchRes.blob();
      } else {
        toast.error('No video source available for transcription.');
        return;
      }
      const res = await groqService.transcribeAudio(audioBlob);
      if (!res?.text || !res.text.trim()) {
        toast.warning('No spoken speech detected in this audio/video stream.');
        return;
      }

      // Break transcript into natural sentences / phrases
      const rawSentences = res.text
        .replace(/([.?!])\s+/g, '$1|')
        .split('|')
        .map((s: string) => s.trim())
        .filter((s: string) => s.length > 0);

      const totalDuration = duration > 0 ? duration : 60;
      const step = totalDuration / (rawSentences.length || 1);

      const trackId = `ai_track_${Date.now()}`;
      const newTrack = {
        id: trackId,
        label: `Whisper AI Subtitles (${rawSentences.length} lines)`,
        language: 'en',
        cues: rawSentences.map((text: string, idx: number) => ({
          id: `cue_${trackId}_${idx}`,
          start: idx * step,
          end: Math.min((idx + 1) * step, totalDuration),
          text,
        })),
      };

      useVideoPlayerStore.setState((state) => ({
        subtitleTracks: [...state.subtitleTracks, newTrack],
        activeSubtitleTrackId: trackId,
      }));

      toast.success('✨ Subtitles auto-generated & enabled via Whisper AI!');
    } catch (err: any) {
      toast.error(`Whisper AI subtitle generation failed: ${err?.message || err}`);
    } finally {
      setIsGeneratingAiSubtitles(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await loadSubtitleFile(file);
      toast.success(`Loaded subtitles: ${file.name}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-zinc-950/95 p-6 shadow-2xl backdrop-blur-2xl text-white max-h-[90vh] overflow-y-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400">
              <Captions className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Subtitle Studio</h3>
              <p className="text-xs text-white/50">Load, sync and customize subtitle tracks</p>
            </div>
          </div>
          <button
            onClick={() => setActivePanel('none')}
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Track Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-white/80">Available Tracks</span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={isGeneratingAiSubtitles}
                onClick={handleAutoGenerateSubtitles}
                className="h-7 text-[11px] gap-1.5 border-purple-500/30 text-purple-300 hover:bg-purple-500/10 rounded-lg bg-purple-500/5 cursor-pointer disabled:opacity-50"
                title="Generate subtitles automatically from video audio using Whisper AI"
              >
                <Sparkles className={`w-3 h-3 text-purple-400 ${isGeneratingAiSubtitles ? 'animate-spin' : ''}`} />
                <span>{isGeneratingAiSubtitles ? 'Whisper Working...' : '✨ Auto AI Subtitles'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-7 text-[11px] gap-1.5 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/10 rounded-lg cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Load SRT / VTT / ASS</span>
              </Button>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              accept=".srt,.vtt,.ass,.ssa,text/vtt,text/plain"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto p-1 rounded-xl bg-white/5 border border-white/5">
            {/* Off Option */}
            <button
              onClick={() => setActiveSubtitleTrack(null)}
              className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all ${
                activeSubtitleTrackId === null
                  ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30'
                  : 'text-white/70 hover:bg-white/5'
              }`}
            >
              <span>Subtitles Disabled (Off)</span>
              {activeSubtitleTrackId === null && <Check className="w-4 h-4 text-cyan-400" />}
            </button>

            {/* Custom Loaded Tracks */}
            {subtitleTracks.map((track) => (
              <button
                key={track.id}
                onClick={() => setActiveSubtitleTrack(track.id)}
                className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all ${
                  activeSubtitleTrackId === track.id
                    ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30'
                    : 'text-white/70 hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <Captions className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">{track.label}</span>
                  <span className="text-[10px] text-white/40">({track.cues.length} cues)</span>
                </div>
                {activeSubtitleTrackId === track.id && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
              </button>
            ))}
          </div>

          {/* Feature 39: AI Subtitle Translation */}
          {activeSubtitleTrackId && subtitleTracks.length > 0 && (
            <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-500/30 space-y-2.5 mt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-purple-200 flex items-center gap-1.5">
                  <Languages className="w-4 h-4 text-purple-400" /> AI Subtitle Translation (Feature 39)
                </span>
                <span className="text-[10px] text-purple-300/70 font-mono">Master Extreme</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  disabled={isTranslating}
                  className="bg-neutral-900 border border-neutral-700 text-white text-xs rounded-lg px-2.5 py-1.5 flex-1 outline-none cursor-pointer"
                >
                  {['Spanish', 'French', 'German', 'Japanese', 'Chinese', 'Sinhala', 'Hindi', 'Italian', 'Russian', 'Portuguese', 'Korean', 'Arabic'].map((l) => (
                    <option key={l} value={l}>
                      Translate to {l}
                    </option>
                  ))}
                </select>
                <Button
                  variant="gradient"
                  size="sm"
                  disabled={isTranslating}
                  onClick={handleTranslateSubtitles}
                  className="h-8 text-xs font-semibold px-3 rounded-lg shadow-sm shrink-0"
                >
                  {isTranslating ? `Translating (${translateProgress}%)...` : 'Translate'}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* 2. Subtitle Sync Offset */}
        <div className="space-y-2 p-3.5 rounded-xl bg-white/5 border border-white/5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/80">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>Time Synchronization Offset</span>
            </div>
            <span className="text-xs font-mono font-bold text-cyan-300">
              {subtitleOffset > 0 ? `+${subtitleOffset.toFixed(1)}s` : `${subtitleOffset.toFixed(1)}s`}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSubtitleOffset(Number((subtitleOffset - 0.5).toFixed(1)))}
              className="px-2 py-1 text-xs font-mono rounded bg-white/10 hover:bg-white/20"
            >
              -0.5s
            </button>
            <input
              type="range"
              min={-10}
              max={10}
              step={0.1}
              value={subtitleOffset}
              onChange={(e) => setSubtitleOffset(parseFloat(e.target.value))}
              className="flex-1 accent-cyan-400 cursor-pointer h-1.5"
            />
            <button
              onClick={() => setSubtitleOffset(Number((subtitleOffset + 0.5).toFixed(1)))}
              className="px-2 py-1 text-xs font-mono rounded bg-white/10 hover:bg-white/20"
            >
              +0.5s
            </button>
            <button
              onClick={() => setSubtitleOffset(0)}
              className="px-2 py-1 text-[10px] font-bold rounded bg-white/5 hover:bg-white/15 text-white/60"
            >
              Reset
            </button>
          </div>
        </div>

        {/* 3. Subtitle Styling Studio */}
        <div className="space-y-3 p-3.5 rounded-xl bg-white/5 border border-white/5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white/80">
            <Palette className="w-3.5 h-3.5 text-cyan-400" />
            <span>Appearance & Position</span>
          </div>

          {/* Font Size */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>Font Size</span>
              <span className="font-mono text-cyan-300">{subtitleStyles.fontSize}px</span>
            </div>
            <input
              type="range"
              min={14}
              max={36}
              step={1}
              value={subtitleStyles.fontSize}
              onChange={(e) => updateSubtitleStyles({ fontSize: parseInt(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer h-1.5"
            />
          </div>

          {/* Background Opacity */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>Background Opacity</span>
              <span className="font-mono text-cyan-300">{Math.round(subtitleStyles.backgroundOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={subtitleStyles.backgroundOpacity}
              onChange={(e) => updateSubtitleStyles({ backgroundOpacity: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer h-1.5"
            />
          </div>

          {/* Colors */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-white/60">Text Color:</span>
              <input
                type="color"
                value={subtitleStyles.color}
                onChange={(e) => updateSubtitleStyles({ color: e.target.value })}
                className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-white/60">Background:</span>
              <input
                type="color"
                value={subtitleStyles.backgroundColor}
                onChange={(e) => updateSubtitleStyles({ backgroundColor: e.target.value })}
                className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer"
              />
            </div>
          </div>

          {/* Position Selector */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] text-white/60">Vertical Position</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['bottom', 'middle', 'top'] as const).map((pos) => (
                <button
                  key={pos}
                  onClick={() => updateSubtitleStyles({ position: pos })}
                  className={`py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                    subtitleStyles.position === pos
                      ? 'bg-cyan-500 text-black font-bold'
                      : 'bg-white/10 text-white/70 hover:bg-white/15'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Preview Box */}
        <div className="p-3 rounded-xl bg-black/70 border border-white/10 text-center flex items-center justify-center min-h-[60px]">
          <span
            style={{
              fontSize: `${subtitleStyles.fontSize}px`,
              color: subtitleStyles.color,
              backgroundColor: `rgba(0,0,0,${subtitleStyles.backgroundOpacity})`,
              padding: '4px 10px',
              borderRadius: '6px',
            }}
          >
            MASTER CLOUD Subtitle Preview
          </span>
        </div>
      </div>
    </div>
  );
}
