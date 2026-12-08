import React, { useState, useRef } from 'react';
import {
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Download,
  Play,
  X,
  FileVideo,
  FileAudio,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useVideoPlayerStore } from '@/stores/videoPlayerStore';
import {
  MediaConverterService,
  ConversionPreset,
  ConversionResult,
} from '@/services/mediaConverterService';
import { formatBytes } from '@/lib/utils';
import { toast } from 'sonner';

interface MediaConverterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MediaConverterModal({ isOpen, onClose }: MediaConverterModalProps) {
  const videoFile = useVideoPlayerStore((s) => s.videoFile);
  const fileName = useVideoPlayerStore((s) => s.fileName);
  const isAudioOnly = useVideoPlayerStore((s) => s.isAudioOnly);
  const loadVideo = useVideoPlayerStore((s) => s.loadVideo);

  const [selectedPreset, setSelectedPreset] = useState<ConversionPreset>(
    isAudioOnly ? 'wav-lossless' : 'webm-vp9',
  );
  const [targetRes, setTargetRes] = useState<'original' | '1080p' | '720p' | '480p'>('original');

  const [isConverting, setIsConverting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressStatus, setProgressStatus] = useState('');
  const [convertedResult, setConvertedResult] = useState<ConversionResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  if (!isOpen) return null;

  const handleStartConversion = async () => {
    if (!videoFile) {
      toast.error('No local file available to convert.');
      return;
    }

    setIsConverting(true);
    setProgressPercent(0);
    setProgressStatus('Initializing converter engine...');
    setErrorMessage(null);
    setConvertedResult(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let result: ConversionResult;

      if (isAudioOnly || selectedPreset === 'wav-lossless' || selectedPreset === 'webm-audio') {
        result = await MediaConverterService.convertAudio(videoFile, {
          preset: selectedPreset,
          onProgress: (p) => {
            setProgressPercent(p.percent);
            setProgressStatus(p.status);
          },
          signal: controller.signal,
        });
      } else {
        result = await MediaConverterService.convertVideo(videoFile, {
          preset: selectedPreset,
          targetResolution: targetRes,
          onProgress: (p) => {
            setProgressPercent(p.percent);
            setProgressStatus(p.status);
          },
          signal: controller.signal,
        });
      }

      setConvertedResult(result);
      toast.success('Conversion completed successfully!');
    } catch (err: any) {
      if (err.name === 'AbortError') {
        toast.info('Conversion was cancelled.');
      } else {
        console.error('Conversion error:', err);
        setErrorMessage(err.message || 'Conversion failed. Please try another preset.');
        toast.error('Conversion failed.');
      }
    } finally {
      setIsConverting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancel = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handlePlayConverted = () => {
    if (!convertedResult) return;
    const convertedFile = new File([convertedResult.blob], convertedResult.filename, {
      type: convertedResult.blob.type,
    });
    loadVideo(convertedFile);
    toast.success(`Playing converted file: ${convertedResult.filename}`);
    onClose();
  };

  const handleDownload = () => {
    if (!convertedResult) return;
    const a = document.createElement('a');
    a.href = convertedResult.url;
    a.download = convertedResult.filename;
    a.click();
    toast.success('Converted file download started');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-500/10 text-purple-400 rounded-xl border border-purple-500/20">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white text-base">Local Media Transcoder</h3>
              <p className="text-xs text-neutral-400">
                Safe offline conversion fallback — preserves original file
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isConverting}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          {/* File details info badge */}
          <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              {isAudioOnly ? (
                <FileAudio className="w-5 h-5 text-pink-400 shrink-0" />
              ) : (
                <FileVideo className="w-5 h-5 text-cyan-400 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-medium text-white text-xs truncate">{fileName || 'Active Media'}</p>
                <p className="text-[11px] text-neutral-400">
                  {videoFile ? formatBytes(videoFile.size) : 'Ready for conversion'}
                </p>
              </div>
            </div>
            <span className="flex items-center gap-1 text-[11px] text-emerald-400 bg-emerald-950/40 border border-emerald-500/20 px-2 py-0.5 rounded-full shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" /> 100% Local & Safe
            </span>
          </div>

          {!convertedResult && !isConverting && (
            <>
              {/* Preset Selection */}
              <div>
                <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-2.5 block">
                  Select Transcoding Preset
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPreset('webm-vp9')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedPreset === 'webm-vp9'
                        ? 'bg-purple-950/30 border-purple-500 text-white shadow-sm'
                        : 'bg-neutral-950/40 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                    }`}
                  >
                    <div className="font-medium text-xs text-white flex items-center justify-between">
                      WebM (VP9 / Opus)
                      <span className="text-[10px] text-purple-400 bg-purple-900/40 px-1.5 py-0.5 rounded">
                        High Speed
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Universal modern browser compatibility with crisp visual fidelity.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedPreset('mp4-h264')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedPreset === 'mp4-h264'
                        ? 'bg-purple-950/30 border-purple-500 text-white shadow-sm'
                        : 'bg-neutral-950/40 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                    }`}
                  >
                    <div className="font-medium text-xs text-white flex items-center justify-between">
                      MP4 (H.264 / AAC)
                      <span className="text-[10px] text-cyan-400 bg-cyan-900/40 px-1.5 py-0.5 rounded">
                        Universal
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Maximum device compatibility across TV, mobile, and desktop.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedPreset('wav-lossless')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedPreset === 'wav-lossless'
                        ? 'bg-purple-950/30 border-purple-500 text-white shadow-sm'
                        : 'bg-neutral-950/40 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                    }`}
                  >
                    <div className="font-medium text-xs text-white flex items-center justify-between">
                      WAV (16-bit Lossless PCM)
                      <span className="text-[10px] text-emerald-400 bg-emerald-900/40 px-1.5 py-0.5 rounded">
                        Studio Audio
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Uncompressed studio quality audio extracted with exact fidelity.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedPreset('webm-audio')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedPreset === 'webm-audio'
                        ? 'bg-purple-950/30 border-purple-500 text-white shadow-sm'
                        : 'bg-neutral-950/40 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                    }`}
                  >
                    <div className="font-medium text-xs text-white flex items-center justify-between">
                      WebM Audio (Opus)
                      <span className="text-[10px] text-pink-400 bg-pink-900/40 px-1.5 py-0.5 rounded">
                        Compact
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Lightweight high-efficiency Opus voice and music encoding.
                    </p>
                  </button>
                </div>
              </div>

              {/* Target Resolution (for video) */}
              {selectedPreset !== 'wav-lossless' && selectedPreset !== 'webm-audio' && (
                <div>
                  <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-2 block">
                    Target Video Resolution
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['original', '1080p', '720p', '480p'] as const).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setTargetRes(res)}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-colors ${
                          targetRes === res
                            ? 'bg-purple-600 border-purple-500 text-white'
                            : 'bg-neutral-950/40 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                        }`}
                      >
                        {res.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Converting Progress State */}
          {isConverting && (
            <div className="py-6 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-300 font-medium">{progressStatus}</span>
                <span className="text-purple-400 font-mono font-semibold">{progressPercent}%</span>
              </div>
              <div className="w-full h-3 bg-neutral-800 rounded-full overflow-hidden p-0.5 border border-neutral-700">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-neutral-400 text-center">
                Processing locally in background via hardware accelerated streams. Original file remains untouched.
              </p>
            </div>
          )}

          {/* Converted Success Result */}
          {convertedResult && (
            <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-emerald-200 space-y-3">
              <div className="flex items-center gap-2.5 font-medium text-white text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                Conversion Complete!
              </div>
              <p className="text-xs text-neutral-300">
                Created standalone output <strong className="text-white">{convertedResult.filename}</strong> (
                {formatBytes(convertedResult.sizeBytes)}).
              </p>
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={handlePlayConverted}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs rounded-lg transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Play Now
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Download Converted File
                </button>
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/30 text-red-200 flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Transcoding Error</p>
                <p className="mt-0.5 text-red-300">{errorMessage}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-neutral-800 bg-neutral-950/60">
          <button
            onClick={onClose}
            disabled={isConverting}
            className="px-4 py-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          {isConverting ? (
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors"
            >
              Abort Conversion
            </button>
          ) : !convertedResult ? (
            <button
              onClick={handleStartConversion}
              className="flex items-center gap-2 px-5 py-2 text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-lg shadow-lg shadow-purple-900/30 transition-all"
            >
              <Zap className="w-4 h-4" /> Start Conversion
            </button>
          ) : (
            <button
              onClick={() => {
                setConvertedResult(null);
                setProgressPercent(0);
              }}
              className="px-4 py-1.5 text-xs font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors"
            >
              Convert Another Format
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
