import React, { useEffect, useState } from 'react';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Copy,
  Info,
  Layers,
  Music,
  Video,
  Cpu,
  HardDrive,
  Clock,
  Sparkles,
  X,
} from 'lucide-react';
import { useVideoPlayerStore } from '@/stores/videoPlayerStore';
import { MediaFormatDetector, DetectedMediaFormat } from '@/services/mediaFormatDetector';
import { formatBytes } from '@/lib/utils';
import { toast } from 'sonner';

interface MediaInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenConverter?: () => void;
}

export function MediaInspectorModal({ isOpen, onClose, onOpenConverter }: MediaInspectorModalProps) {
  const videoFile = useVideoPlayerStore((s) => s.videoFile);
  const videoSrc = useVideoPlayerStore((s) => s.videoSrc);
  const fileName = useVideoPlayerStore((s) => s.fileName);
  const duration = useVideoPlayerStore((s) => s.duration);
  const resolution = useVideoPlayerStore((s) => s.resolution);

  const [isLoading, setIsLoading] = useState(false);
  const [formatData, setFormatData] = useState<DetectedMediaFormat | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    if (videoFile) {
      setIsLoading(true);
      MediaFormatDetector.inspectFile(videoFile)
        .then((data) => {
          if (resolution && !data.resolution) {
            data.resolution = resolution;
          }
          if (duration && !data.duration) {
            data.duration = duration;
          }
          setFormatData(data);
        })
        .catch((err) => {
          console.error('Inspector error:', err);
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else if (videoSrc) {
      // Stream URL or blob URL without raw file
      const ext = (fileName || videoSrc).split('.').pop()?.toLowerCase() || '';
      const isHls = videoSrc.includes('.m3u8') || ext === 'm3u8';
      const isDash = videoSrc.includes('.mpd') || ext === 'mpd';
      setFormatData({
        container: isHls ? 'HLS Stream (M3U8)' : isDash ? 'MPEG-DASH (.mpd)' : 'Network Media Stream',
        category: 'stream',
        mimeType: isHls ? 'application/x-mpegURL' : isDash ? 'application/dash+xml' : 'video/mp4',
        isNativeSupported: true,
        canPlayConfidence: 'probably',
        resolution: resolution || undefined,
        duration: duration || undefined,
        fileSizeBytes: 0,
        metadata: {
          title: fileName || 'Online Stream',
        },
        technicalNotes: ['Stream handled via adaptive playback engine.'],
      });
    }
  }, [isOpen, videoFile, videoSrc, fileName, duration, resolution]);

  if (!isOpen) return null;

  const handleCopyJson = () => {
    if (!formatData) return;
    navigator.clipboard.writeText(JSON.stringify(formatData, null, 2));
    toast.success('Media specification copied as JSON!');
  };

  const handleExportJson = () => {
    if (!formatData) return;
    const blob = new Blob([JSON.stringify(formatData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'media'}_specifications.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Media diagnostic report downloaded');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/20">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white text-base">Media Information Inspector</h3>
              <p className="text-xs text-neutral-400">Deep container, codec & browser compatibility report</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-neutral-400">
              <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
              <span>Analyzing binary signatures and codecs...</span>
            </div>
          ) : formatData ? (
            <>
              {/* Status Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3.5 ${
                  formatData.isNativeSupported
                    ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                }`}
              >
                {formatData.isNativeSupported ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-white flex items-center gap-2">
                    {formatData.isNativeSupported
                      ? 'Fully Supported by Browser Native Engine'
                      : 'Requires Conversion or Advanced Fallback'}
                    <span className="text-xs px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-300 font-mono">
                      {formatData.canPlayConfidence || 'unsupported'}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-300 mt-1">
                    {formatData.recommendedAction ||
                      'Format verified. Playback is active with native hardware acceleration.'}
                  </p>
                </div>
                {!formatData.isNativeSupported && onOpenConverter && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenConverter();
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-black rounded-lg transition-colors shrink-0"
                  >
                    Convert File
                  </button>
                )}
              </div>

              {/* Album Art & Title Header if Audio */}
              {formatData.metadata.artworkUrl && (
                <div className="flex items-center gap-4 p-4 rounded-xl bg-neutral-950/50 border border-neutral-800">
                  <img
                    src={formatData.metadata.artworkUrl}
                    alt="Album Cover"
                    className="w-20 h-20 rounded-lg object-cover shadow-md border border-neutral-700/50"
                  />
                  <div>
                    <h4 className="font-medium text-white text-base">
                      {formatData.metadata.title || fileName}
                    </h4>
                    <p className="text-neutral-400 text-xs mt-0.5">
                      {formatData.metadata.artist || 'Unknown Artist'}
                      {formatData.metadata.album ? ` • ${formatData.metadata.album}` : ''}
                    </p>
                    {formatData.metadata.year && (
                      <span className="text-[11px] text-neutral-500 mt-1 inline-block">
                        Released: {formatData.metadata.year}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Specifications Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-neutral-950/40 border border-neutral-800">
                  <span className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" /> Container Format
                  </span>
                  <p className="font-semibold text-white mt-1 truncate" title={formatData.container}>
                    {formatData.container}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950/40 border border-neutral-800">
                  <span className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-purple-400" /> Video Codec
                  </span>
                  <p className="font-semibold text-white mt-1 truncate">
                    {formatData.videoCodec || (formatData.category === 'audio' ? 'N/A (Audio Only)' : 'Unknown')}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950/40 border border-neutral-800">
                  <span className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-pink-400" /> Audio Codec
                  </span>
                  <p className="font-semibold text-white mt-1 truncate">
                    {formatData.audioCodec || 'Auto-detected'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950/40 border border-neutral-800">
                  <span className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-amber-400" /> Resolution
                  </span>
                  <p className="font-semibold text-white mt-1">
                    {formatData.resolution
                      ? `${formatData.resolution.width} × ${formatData.resolution.height}`
                      : 'N/A (Audio)'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950/40 border border-neutral-800">
                  <span className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" /> Duration
                  </span>
                  <p className="font-semibold text-white mt-1">
                    {formatData.duration
                      ? `${Math.floor(formatData.duration / 60)}m ${Math.floor(formatData.duration % 60)}s`
                      : 'Unknown'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950/40 border border-neutral-800">
                  <span className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-blue-400" /> File Size
                  </span>
                  <p className="font-semibold text-white mt-1">
                    {formatData.fileSizeBytes > 0 ? formatBytes(formatData.fileSizeBytes) : 'Network Stream'}
                  </p>
                </div>
              </div>

              {/* Technical Notes / Compatibility Logs */}
              {formatData.technicalNotes && formatData.technicalNotes.length > 0 && (
                <div className="p-4 rounded-xl bg-neutral-950/60 border border-neutral-800 space-y-2">
                  <h4 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-cyan-400" /> Technical Diagnostics
                  </h4>
                  <ul className="text-xs text-neutral-300 space-y-1 list-disc list-inside">
                    {formatData.technicalNotes.map((note, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="py-8 text-center text-neutral-500">No media selected.</div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-neutral-800 bg-neutral-950/60">
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyJson}
              disabled={!formatData}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" /> Copy JSON
            </button>
            <button
              onClick={handleExportJson}
              disabled={!formatData}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Report
            </button>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
