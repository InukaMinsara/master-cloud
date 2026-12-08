import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Compass,
  Save,
  Download,
  Clock,
  Radio,
  Sparkles,
  FileSpreadsheet,
  HardDriveDownload,
  Video,
  Check,
  Volume2,
  VolumeX,
  Navigation,
  Ruler,
  Sun,
  Moon,
  MoreHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterMapsStore } from '../stores/useMasterMapsStore';
import { MAPS_QUICK_PRESETS } from '../mapsTemplates';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';

interface Props {
  onRecordFlyover: () => void;
}

export const MasterMapsNavbar: React.FC<Props> = ({ onRecordFlyover }) => {
  const navigate = useNavigate();
  const {
    uiTheme,
    setUiTheme,
    project,
    isDirty,
    isSaving,
    setTitle,
    applyQuickPreset,
    saveToCloudDrive,
    setExportModalOpen,
    setBulkDataModalOpen,
    setOfflineModalOpen,
    toggleTimeMachine,
    timeMachineOpen,
    setRadioOpen,
    isRadioOpen,
    playingStation,
    setPlayingStation,
    loadRadioByCountry,
    setLeftTab,
    setToolMode,
    isRecordingFlyover,
    voiceMuted,
    setVoiceMuted,
  } = useMasterMapsStore();

  const [editingTitle, setEditingTitle] = useState(false);
  const isLight = uiTheme === 'glass-light';

  return (
    <header
      className={`h-12 shrink-0 flex items-center justify-between px-3 border-b backdrop-blur-md z-30 transition-colors ${
        isLight
          ? 'bg-white/95 text-slate-800 border-slate-200/90'
          : 'bg-slate-950/95 text-slate-100 border-slate-800/90'
      }`}
    >
      {/* Left: Back, Brand, Title & Presets */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={() => navigate('/canvas')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-medium transition ${
            isLight
              ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
          }`}
          title="Back to Master Canvas"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Suite</span>
        </button>

        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
            <Compass className="h-4 w-4 text-white" />
          </div>
          <span className="text-xs sm:text-sm font-bold tracking-tight hidden md:inline">
            Master Maps
          </span>
        </div>

        <div className={`h-4 w-px mx-1 hidden sm:block ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`} />

        {editingTitle ? (
          <input
            autoFocus
            value={project.title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(e) => e.key === 'Enter' && setEditingTitle(false)}
            className={`rounded-lg px-2 py-0.5 text-xs font-medium outline-none w-40 sm:w-52 border ${
              isLight ? 'bg-white border-emerald-500 text-slate-900' : 'bg-slate-900 border-emerald-500 text-white'
            }`}
          />
        ) : (
          <button
            onClick={() => setEditingTitle(true)}
            className={`text-xs font-semibold px-2 py-1 rounded-lg truncate max-w-[140px] sm:max-w-[200px] ${
              isLight ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-slate-900 text-slate-200'
            }`}
            title="Click to rename map"
          >
            {project.title}
            {isDirty ? ' •' : ''}
          </button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger>
            <button
              className={`hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition ${
                isLight
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-emerald-300'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>Explore Places</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="left"
            className={`w-72 ${isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-100'}`}
          >
            {MAPS_QUICK_PRESETS.map((preset) => (
              <DropdownMenuItem
                key={preset.id}
                onClick={() => applyQuickPreset(preset)}
                className="flex flex-col items-start gap-0.5 py-2 cursor-pointer"
              >
                <span className="text-xs font-bold">{preset.title}</span>
                <span className="text-[10px] opacity-70">{preset.subtitle}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right: Streamlined Primary Actions + Overflow Pro Menu */}
      <div className="flex items-center gap-1.5">
        {playingStation && (
          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-600 dark:text-emerald-300 font-medium">
            <Radio className="h-3 w-3 animate-pulse" />
            <span className="max-w-[110px] truncate">{playingStation.name}</span>
            <button onClick={() => setPlayingStation(null)} className="text-rose-500 hover:text-rose-600 ml-1">
              ✕
            </button>
          </div>
        )}

        <button
          onClick={() => setLeftTab('route')}
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition ${
            isLight
              ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
              : 'bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30'
          }`}
        >
          <Navigation className="h-3.5 w-3.5" />
          <span>Directions</span>
        </button>

        <button
          onClick={() => {
            setLeftTab('survey');
            setToolMode('survey-area');
          }}
          className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition ${
            isLight
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
          }`}
        >
          <Ruler className="h-3.5 w-3.5 text-emerald-600" />
          <span>Measure Land</span>
        </button>

        <button
          onClick={() => setLeftTab('ai')}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-semibold shadow-sm hover:opacity-95"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">AI Trip</span>
        </button>

        <Button
          size="sm"
          onClick={saveToCloudDrive}
          disabled={isSaving}
          className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl gap-1"
        >
          {isSaving ? <Sparkles className="h-3.5 w-3.5 animate-spin" /> : isDirty ? <Save className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{isSaving ? 'Saving' : 'Save'}</span>
        </Button>

        {/* Theme Switch */}
        <button
          onClick={() => setUiTheme(isLight ? 'dark-cockpit' : 'glass-light')}
          className={`p-1.5 rounded-xl border transition ${
            isLight
              ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-amber-300'
          }`}
          title={isLight ? 'Switch to Dark Cockpit UI' : 'Switch to Clean Light Maps UI'}
        >
          {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>

        {/* Clean Pro Tools Overflow Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger>
            <button
              className={`p-1.5 rounded-xl border transition ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-200'
              }`}
              title="More Pro Tools (Time Machine, 3D Video, Offline, Export)"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="right"
            className={`w-60 ${isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-100'}`}
          >
            <DropdownMenuItem onClick={toggleTimeMachine} className="gap-2 cursor-pointer">
              <Clock className="h-4 w-4 text-amber-500" />
              <span>{timeMachineOpen ? 'Close Time Machine' : 'Satellite Time Machine (2014–2026)'}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setRadioOpen(!isRadioOpen);
                if (!isRadioOpen) loadRadioByCountry('LK');
              }}
              className="gap-2 cursor-pointer"
            >
              <Radio className="h-4 w-4 text-emerald-500" />
              <span>World Live FM Radio</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setBulkDataModalOpen(true)} className="gap-2 cursor-pointer">
              <FileSpreadsheet className="h-4 w-4 text-blue-500" />
              <span>Plot CSV / Photos on Map</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => !isRecordingFlyover && onRecordFlyover()}
              className={`gap-2 cursor-pointer ${isRecordingFlyover ? 'opacity-50' : ''}`}
            >
              <Video className="h-4 w-4 text-cyan-500" />
              <span>{isRecordingFlyover ? 'Recording Flyover...' : 'Record 3D Flyover → Vids'}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setOfflineModalOpen(true)} className="gap-2 cursor-pointer">
              <HardDriveDownload className="h-4 w-4 text-violet-500" />
              <span>Offline Map Vault</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setVoiceMuted(!voiceMuted)} className="gap-2 cursor-pointer">
              {voiceMuted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-emerald-500" />}
              <span>{voiceMuted ? 'Unmute Voice Guidance' : 'Mute Voice Guidance'}</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setExportModalOpen(true)} className="gap-2 cursor-pointer">
              <Download className="h-4 w-4 text-indigo-500" />
              <span>Export (.mmap, KML, GPX, Docs)</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};
