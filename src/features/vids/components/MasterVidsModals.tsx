import React, { useRef, useState } from 'react';
import {
  X,
  Download,
  Film,
  Search,
  Keyboard,
  CircleDot,
  Square,
  Plus,
  Scissors,
  Wand2,
  FolderOpen,
  ArrowLeft,
  Info,
  FilePlus2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterVidsStore } from '../stores/useMasterVidsStore';
import { sharedVidsMediaCache } from './MasterVidsPreviewMonitor';
import { exportProjectWebm, getProjectTotalDuration } from '../vidsEngine';
import { genVidId, VIDS_TEMPLATES } from '../vidsTemplates';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterVidsModals: React.FC = () => {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const {
    tabs,
    activeTabId,
    isBackstageOpen,
    closeBackstage,
    backstageSection,
    openBackstage,
    isExportModalOpen,
    setIsExportModalOpen,
    isRecorderOpen,
    setIsRecorderOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    openNewProject,
    openImportedProject,
    registerAssetAndAddClip,
    splitClipAtPlayhead,
    generateAutoCaptions,
    setAspectRatio,
    setFps,
    saveProject,
  } = useMasterVidsStore();

  const [isRendering, setIsRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [uploadToDrive, setUploadToDrive] = useState(true);
  const [cmdQuery, setCmdQuery] = useState('');
  const [isRecordingNow, setIsRecordingNow] = useState(false);

  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  if (!currentTab) return null;

  const totalDur = getProjectTotalDuration(currentTab.clips);

  const handleRenderExport = async () => {
    setIsRendering(true);
    setRenderPct(0);
    try {
      const webmBlob = await exportProjectWebm(currentTab, sharedVidsMediaCache, setRenderPct);
      const fileName = `${currentTab.title.trim() || 'Master_Edit'}.webm`;
      const url = URL.createObjectURL(webmBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      if (uploadToDrive) {
        await api.uploadFile(new File([webmBlob], fileName, { type: 'video/webm' }), null);
      }

      toast.success(`Exported "${fileName}" (${(webmBlob.size / 1024).toFixed(0)} KB)`);
      setIsExportModalOpen(false);
    } catch (err: any) {
      toast.error(`Export failed: ${err.message}`);
    } finally {
      setIsRendering(false);
    }
  };

  const startCapture = async (mode: 'screen' | 'camera') => {
    try {
      const stream =
        mode === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      recorderChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) recorderChunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(recorderChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        registerAssetAndAddClip({
          id: genVidId('rec'),
          name: `${mode === 'screen' ? 'Screen Capture' : 'Webcam Clip'} (${new Date().toLocaleTimeString()})`,
          kind: 'video',
          durationSec: 5,
          srcUrl: url,
        });
        stream.getTracks().forEach((tr) => tr.stop());
        toast.success('Recording added directly onto your Timeline!');
        setIsRecordingNow(false);
        setIsRecorderOpen(false);
      };
      recorderRef.current = mr;
      mr.start(250);
      setIsRecordingNow(true);
    } catch (err: any) {
      toast.error(`Capture permission canceled or unavailable: ${err.message}`);
    }
  };

  const stopCapture = () => {
    recorderRef.current?.stop();
  };

  const paletteActions = [
    { label: 'Export Rendered Video (.webm)', group: 'Export', run: () => setIsExportModalOpen(true) },
    { label: 'Split Clip at Playhead (Ctrl+B)', group: 'Edit', run: () => splitClipAtPlayhead() },
    { label: 'Auto-Generate Captions', group: 'Captions', run: () => generateAutoCaptions() },
    { label: 'Record Screen or Webcam Clip', group: 'Capture', run: () => setIsRecorderOpen(true) },
    { label: 'Aspect Ratio: 16:9 YouTube Widescreen', group: 'Canvas', run: () => setAspectRatio('16:9') },
    { label: 'Aspect Ratio: 9:16 TikTok / Reels', group: 'Canvas', run: () => setAspectRatio('9:16') },
    { label: 'Aspect Ratio: 1:1 Square', group: 'Canvas', run: () => setAspectRatio('1:1') },
    ...VIDS_TEMPLATES.map((t) => ({
      label: `Template: ${t.name}`,
      group: 'Template',
      run: () => openNewProject(t.id),
    })),
  ].filter((a) => !cmdQuery.trim() || a.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  return (
    <>
      {/* 1. Export Video Modal (CapCut Export) */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden text-foreground">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-secondary/30">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Film className="h-4 w-4 text-[#06b6d4]" />
                <span>Export "{currentTab.title}"</span>
              </div>
              <button
                type="button"
                disabled={isRendering}
                onClick={() => setIsExportModalOpen(false)}
                className="p-1 rounded hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-border bg-background/60">
                  <div className="text-[10px] text-muted-foreground">Aspect / Format</div>
                  <div className="font-bold mt-0.5">{currentTab.aspectRatio} · WebM HD</div>
                </div>
                <div className="p-3 rounded-xl border border-border bg-background/60">
                  <div className="text-[10px] text-muted-foreground">Total Timeline</div>
                  <div className="font-bold mt-0.5">{totalDur.toFixed(1)}s · {currentTab.fps}fps</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="font-semibold text-muted-foreground">Frame Rate</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([24, 30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFps(f)}
                      className={`py-1.5 rounded-lg border font-mono cursor-pointer ${
                        currentTab.fps === f ? 'border-[#06b6d4] bg-[#06b6d4]/15 font-bold text-[#06b6d4]' : 'border-border'
                      }`}
                    >
                      {f} fps
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between cursor-pointer py-1">
                <span>Also save exported video to Master Cloud Drive</span>
                <input
                  type="checkbox"
                  checked={uploadToDrive}
                  onChange={(e) => setUploadToDrive(e.target.checked)}
                  className="accent-cyan-500"
                />
              </label>

              {isRendering && (
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>Compositing & encoding frames...</span>
                    <span className="text-[#06b6d4] font-bold">{renderPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#06b6d4] to-[#0891b2] transition-all"
                      style={{ width: `${renderPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="outline" size="sm" disabled={isRendering} onClick={() => setIsExportModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={isRendering}
                  onClick={handleRenderExport}
                  className="bg-gradient-to-r from-[#06b6d4] to-[#0891b2] text-slate-950 font-extrabold gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isRendering ? `Rendering ${renderPct}%` : 'Export Video (.webm)'}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Screen / Webcam Recorder Modal */}
      {isRecorderOpen && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl overflow-hidden text-foreground">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CircleDot className="h-4 w-4 text-rose-500" />
                <span>Direct Capture Studio</span>
              </div>
              <button type="button" onClick={() => !isRecordingNow && setIsRecorderOpen(false)} className="p-1 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {isRecordingNow ? (
                <div className="text-center space-y-4 py-4">
                  <div className="h-12 w-12 rounded-full bg-rose-500/20 text-rose-500 mx-auto flex items-center justify-center animate-pulse">
                    <CircleDot className="h-6 w-6" />
                  </div>
                  <div className="font-bold text-sm">Recording live clip...</div>
                  <Button onClick={stopCapture} className="bg-rose-600 hover:bg-rose-700 text-white gap-2">
                    <Square className="h-4 w-4 fill-current" /> Stop & Insert into Timeline
                  </Button>
                </div>
              ) : (
                <>
                  <p className="text-muted-foreground">
                    Capture your screen or webcam directly into the CapCut timeline for instant trimming, captions, and overlays.
                  </p>
                  <Button onClick={() => startCapture('screen')} className="w-full bg-[#06b6d4] text-slate-950 font-bold">
                    Capture Desktop Window / Tab
                  </Button>
                  <Button variant="outline" onClick={() => startCapture('camera')} className="w-full">
                    Record Webcam + Microphone
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Backstage Overlay */}
      {isBackstageOpen && (
        <div className="fixed inset-0 z-[90] flex bg-background text-foreground animate-in fade-in duration-150">
          <div className="w-60 bg-gradient-to-b from-[#090d16] via-[#0f172a] to-[#083344] text-white flex flex-col justify-between p-4 shrink-0 border-r border-border">
            <div className="space-y-6">
              <button
                type="button"
                onClick={closeBackstage}
                className="flex items-center gap-2 text-white/90 hover:text-white font-semibold text-sm cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
                <span>Back to Timeline</span>
              </button>
              <div className="flex items-center gap-2.5 px-2">
                <div className="h-9 w-9 rounded-xl bg-[#06b6d4] text-slate-950 flex items-center justify-center font-black">
                  <Film className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-sm">Master Vids</div>
                  <div className="text-[10px] text-white/70">CapCut NLE Studio</div>
                </div>
              </div>
              <nav className="space-y-1 text-xs">
                {[
                  { id: 'info' as const, label: 'Project Info', icon: Info },
                  { id: 'new' as const, label: 'Starter Templates', icon: FilePlus2 },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = backstageSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openBackstage(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer ${
                        active ? 'bg-[#06b6d4] text-slate-950 font-bold' : 'hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <Button
              size="sm"
              onClick={() => {
                saveProject();
                closeBackstage();
                toast.success('Project synced');
              }}
              className="bg-[#06b6d4] text-slate-950 font-bold"
            >
              Save .mvid Project
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-8 bg-card">
            {backstageSection === 'info' ? (
              <div className="max-w-2xl space-y-4">
                <h2 className="text-2xl font-bold">{currentTab.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {currentTab.clips.length} timeline clip(s) · {currentTab.aspectRatio} · {currentTab.fps}fps
                </p>
              </div>
            ) : (
              <div className="max-w-4xl space-y-5">
                <h2 className="text-2xl font-bold">Video Templates</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {VIDS_TEMPLATES.map((tpl) => (
                    <div
                      key={tpl.id}
                      onClick={() => openNewProject(tpl.id)}
                      className="rounded-2xl border border-border p-4 bg-background hover:border-[#06b6d4] cursor-pointer space-y-2"
                    >
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-slate-950" style={{ backgroundColor: tpl.accent }}>
                        {tpl.aspectRatio}
                      </span>
                      <div className="font-bold text-sm">{tpl.name}</div>
                      <p className="text-xs text-muted-foreground">{tpl.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Command Palette */}
      {isCommandPaletteOpen && (
        <div
          onClick={() => setIsCommandPaletteOpen(false)}
          className="fixed inset-0 z-[85] bg-black/60 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type an NLE edit command, aspect ratio, or template..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {paletteActions.map((act, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setIsCommandPaletteOpen(false);
                    setCmdQuery('');
                    act.run();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-secondary text-xs text-left cursor-pointer"
                >
                  <span className="font-medium">{act.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">{act.group}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Shortcuts Modal */}
      {isShortcutsOpen && (
        <div
          onClick={() => setIsShortcutsOpen(false)}
          className="fixed inset-0 z-[85] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Keyboard className="h-4 w-4 text-[#06b6d4]" />
                <span>CapCut NLE Shortcuts</span>
              </div>
              <button type="button" onClick={() => setIsShortcutsOpen(false)} className="p-1 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              {[
                ['Space / K', 'Play / Pause Timeline'],
                ['Ctrl+B', 'Split Clip at Playhead'],
                ['Left / Right', 'Step ±1 Frame'],
                ['Delete', 'Remove Selected Clip'],
                ['Ctrl+D', 'Duplicate Selected Clip'],
                ['Ctrl+Z / Y', 'Undo / Redo Edit'],
                ['Ctrl+S', 'Save .mvid Project'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-secondary font-mono text-[10px]">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
