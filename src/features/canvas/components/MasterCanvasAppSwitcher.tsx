import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  FileSpreadsheet,
  Presentation,
  Palette,
  Globe,
  Film,
  Camera,
  Compass,
  PenTool,
  BookOpen,
  ListTodo,
  Calendar,
  FilePenLine,
  Box,
  AudioLines,
  CheckSquare,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { CanvasAppMeta } from '../types';

export const CANVAS_SUITE_APPS: CanvasAppMeta[] = [
  {
    id: 'docs',
    name: 'Master Docs',
    shortName: 'Docs',
    tagline: 'Professional Document Processor',
    description: 'High-feature Word-style rich editor with DOCX compatibility, tables, formatting & print PDF.',
    iconName: 'FileText',
    accentColor: '#2563eb',
    bgGradient: 'from-blue-600/20 to-indigo-600/20',
    route: '/canvas/docs',
    extensions: ['docx', 'mdoc', 'doc', 'md', 'txt'],
    isAvailable: true,
    statusBadge: 'Powerhouse',
  },
  {
    id: 'sheets',
    name: 'Master Sheets',
    shortName: 'Sheets',
    tagline: 'Intelligent Cloud Spreadsheets',
    description: 'Dynamic grid calculations, multi-formula engine, pivot summaries, live charts, and XLSX export.',
    iconName: 'FileSpreadsheet',
    accentColor: '#107c41',
    bgGradient: 'from-emerald-600/20 to-teal-600/20',
    route: '/canvas/sheets',
    extensions: ['xlsx', 'csv', 'msheet'],
    isAvailable: true,
    statusBadge: 'Powerhouse',
  },
  {
    id: 'slides',
    name: 'Master Slides',
    shortName: 'Slides',
    tagline: 'Interactive Pitch & Presentation Decks',
    description: 'Vector-sharp slide transitions, rich media presentation canvases, PPTX export, and presenter mode.',
    iconName: 'Presentation',
    accentColor: '#d24726',
    bgGradient: 'from-amber-600/20 to-orange-600/20',
    route: '/canvas/slides',
    extensions: ['pptx', 'mslide'],
    isAvailable: true,
    statusBadge: 'Powerhouse',
  },
  {
    id: 'forms',
    name: 'Master Forms',
    shortName: 'Forms',
    tagline: 'Surveys, Quizzes & Live Analytics',
    description: 'Interactive multi-field questionnaires, conditional branching, QR sharing, and Sheets export.',
    iconName: 'CheckSquare',
    accentColor: '#7c3aed',
    bgGradient: 'from-violet-600/20 to-purple-600/20',
    route: '/canvas/forms',
    extensions: ['mform'],
    isAvailable: true,
    statusBadge: 'Powerhouse',
  },
  {
    id: 'draw',
    name: 'Master Draw',
    shortName: 'Draw',
    tagline: 'Infinite Vector & Diagramming Canvas',
    description: 'Flowcharts, mind maps, architectural blueprints, and interactive vector diagrams.',
    iconName: 'Palette',
    accentColor: '#ec4899',
    bgGradient: 'from-pink-500/20 to-rose-500/20',
    route: '/canvas/draw',
    extensions: ['mdraw', 'svg'],
    isAvailable: true,
    statusBadge: 'Studio',
  },
  {
    id: 'sites',
    name: 'Master Sites',
    shortName: 'Sites',
    tagline: 'Responsive Web & Portal Builder',
    description: 'Multi-page visual site studio with live Forms/Draw embeds and HTML/ZIP export.',
    iconName: 'Globe',
    accentColor: '#0891b2',
    bgGradient: 'from-cyan-500/20 to-sky-500/20',
    route: '/canvas/sites',
    extensions: ['msite', 'html'],
    isAvailable: true,
    statusBadge: 'Studio',
  },
  {
    id: 'vids',
    name: 'Master Vids',
    shortName: 'Vids',
    tagline: 'CapCut Video Editing Studio',
    description: 'Multi-track timeline, filters, transitions, auto-captions & HD WebM export.',
    iconName: 'Film',
    accentColor: '#06b6d4',
    bgGradient: 'from-cyan-400/20 to-blue-600/20',
    route: '/canvas/vids',
    extensions: ['mvid', 'mp4', 'webm'],
    isAvailable: true,
    statusBadge: 'CapCut Pro',
  },
  {
    id: 'pics',
    name: 'Master Pics',
    shortName: 'Pics',
    tagline: 'Photoshop • Lightroom • Imagen AI',
    description: 'Layered Photoshop studio, Lightroom RAW LUTs, Illustrator vectors & unlimited Imagen AI.',
    iconName: 'Camera',
    accentColor: '#6366f1',
    bgGradient: 'from-indigo-500/20 to-cyan-400/20',
    route: '/canvas/pics',
    extensions: ['mpic', 'png', 'jpg', 'webp'],
    isAvailable: true,
    statusBadge: 'Imagen AI Pro',
  },
  {
    id: 'maps',
    name: 'Master Maps',
    shortName: 'Maps',
    tagline: '3D Globe • Nav • DEM Physics',
    description: 'Extreme 3D Earth, 2014–2026 satellite time machine, Panoramax street view, A-R-P surveyor & live radars.',
    iconName: 'Compass',
    accentColor: '#10b981',
    bgGradient: 'from-emerald-500/20 to-teal-500/20',
    route: '/canvas/maps',
    extensions: ['mmap', 'geojson', 'kml', 'gpx'],
    isAvailable: true,
    statusBadge: 'Extreme 3D',
  },
  {
    id: 'whiteboard',
    name: 'Master Whiteboard',
    shortName: 'Whiteboard',
    tagline: 'FigJam • Chalkboard • Live Sync',
    description: 'Clean infinite collaborative whiteboard, Smart Ink-to-Shape, sticky votes, live polls, ruler & AI mindmaps.',
    iconName: 'PenTool',
    accentColor: '#f59e0b',
    bgGradient: 'from-amber-500/20 to-orange-500/20',
    route: '/canvas/whiteboard',
    extensions: ['mboard'],
    isAvailable: true,
    statusBadge: 'Collaborative',
  },
  {
    id: 'notes',
    name: 'Master Notes',
    shortName: 'Notes',
    tagline: 'Notion Notebooks • WikiLinks • Checklists',
    description: 'Clean Markdown notebooks, interactive checklists, #tags, daily journals & AI study summaries.',
    iconName: 'BookOpen',
    accentColor: '#4f46e5',
    bgGradient: 'from-indigo-500/20 to-violet-500/20',
    route: '/canvas/notes',
    extensions: ['mnote', 'md'],
    isAvailable: true,
    statusBadge: 'Notion Style',
  },
  {
    id: 'tasks',
    name: 'Master Tasks',
    shortName: 'Tasks',
    tagline: 'Quick-Add • Kanban • Pomodoro Focus',
    description: 'Todoist-style natural quick-add, recurring routines, subtasks, Kanban board & Pomodoro focus timer.',
    iconName: 'ListTodo',
    accentColor: '#14b8a6',
    bgGradient: 'from-teal-500/20 to-emerald-500/20',
    route: '/canvas/tasks',
    extensions: ['mtask'],
    isAvailable: true,
    statusBadge: 'Action Hub',
  },
  {
    id: 'calendar',
    name: 'Master Calendar',
    shortName: 'Calendar',
    tagline: 'Month/Week Planner • ICS • AI Schedule',
    description: 'Clean planner with natural event scheduling, color categories, holidays & .ics import/export.',
    iconName: 'Calendar',
    accentColor: '#e11d48',
    bgGradient: 'from-rose-500/20 to-pink-500/20',
    route: '/canvas/calendar',
    extensions: ['mcal', 'ics'],
    isAvailable: true,
    statusBadge: 'Smart Sync',
  },
  {
    id: 'pdf',
    name: 'Master PDF',
    shortName: 'PDF',
    tagline: 'Edit Text • Sign • Merge • Split • AI',
    description: 'Complete PDF editor to modify PDF text, whiteout/redact, highlight, e-sign, organize/merge/split pages & export.',
    iconName: 'FilePenLine',
    accentColor: '#dc2626',
    bgGradient: 'from-red-500/20 to-rose-500/20',
    route: '/canvas/pdf',
    extensions: ['pdf', 'mpdf'],
    isAvailable: true,
    statusBadge: 'Acrobat Pro',
  },
  {
    id: '3d',
    name: 'Master 3D',
    shortName: '3D',
    tagline: 'Model • Sculpt • PBR • Render',
    description: 'Blender-grade 3D creation studio with Edit/Sculpt modes, Modifiers, Principled BSDF shaders, keyframes, F12 PNG & GLB/OBJ/STL export.',
    iconName: 'Box',
    accentColor: '#f97316',
    bgGradient: 'from-orange-500/20 to-amber-500/20',
    route: '/canvas/3d',
    extensions: ['m3d', 'glb', 'gltf', 'obj', 'stl'],
    isAvailable: true,
    statusBadge: 'Blender Pro',
  },
  {
    id: 'audio',
    name: 'Master Audio',
    shortName: 'Audio',
    tagline: 'Stems • Chords • Key • Metronome',
    description: 'Moises-grade AI studio: split Vocals, Drums, Bass & Guitar stems, auto-detect chords & BPM, shift pitch/speed & export WAV.',
    iconName: 'AudioLines',
    accentColor: '#06b6d4',
    bgGradient: 'from-cyan-500/20 to-violet-500/20',
    route: '/canvas/audio',
    extensions: ['maudio', 'mp3', 'wav', 'flac', 'm4a', 'ogg'],
    isAvailable: true,
    statusBadge: 'Moises AI',
  },
];

export const MasterCanvasAppSwitcher: React.FC = () => {
  const navigate = useNavigate();

  const getIcon = (name: string) => {
    switch (name) {
      case 'FileText':
        return <FileText className="h-5 w-5 text-blue-500" />;
      case 'FileSpreadsheet':
        return <FileSpreadsheet className="h-5 w-5 text-emerald-500" />;
      case 'Presentation':
        return <Presentation className="h-5 w-5 text-amber-500" />;
      case 'CheckSquare':
        return <CheckSquare className="h-5 w-5 text-[#7c3aed]" />;
      case 'Palette':
        return <Palette className="h-5 w-5 text-[#ec4899]" />;
      case 'Globe':
        return <Globe className="h-5 w-5 text-[#0891b2]" />;
      case 'Film':
        return <Film className="h-5 w-5 text-[#06b6d4]" />;
      case 'Camera':
        return <Camera className="h-5 w-5 text-[#6366f1]" />;
      case 'Compass':
        return <Compass className="h-5 w-5 text-[#10b981]" />;
      case 'PenTool':
        return <PenTool className="h-5 w-5 text-[#f59e0b]" />;
      case 'ListTodo':
        return <ListTodo className="h-5 w-5 text-[#14b8a6]" />;
      case 'Calendar':
        return <Calendar className="h-5 w-5 text-[#e11d48]" />;
      case 'FilePenLine':
        return <FilePenLine className="h-5 w-5 text-[#dc2626]" />;
      case 'Box':
        return <Box className="h-5 w-5 text-[#f97316]" />;
      case 'AudioLines':
        return <AudioLines className="h-5 w-5 text-[#06b6d4]" />;
      default:
        return <BookOpen className="h-5 w-5 text-indigo-500" />;
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" /> Master Productivity Applications
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 gap-3">
        {CANVAS_SUITE_APPS.map((app) => (
          <div
            key={app.id}
            onClick={() => navigate(app.route)}
            className="group relative p-4 rounded-2xl bg-card border border-border/70 hover:border-primary/50 hover:shadow-lg transition-all duration-200 cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className={`p-2.5 rounded-xl bg-gradient-to-br ${app.bgGradient}`}>
                  {getIcon(app.iconName)}
                </div>
                {app.statusBadge && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary text-foreground">
                    {app.statusBadge}
                  </span>
                )}
              </div>
              <h3 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                {app.name}
              </h3>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                {app.description}
              </p>
            </div>

            <div className="pt-4 flex items-center text-xs font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity">
              <span>Launch</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1 transition-transform group-hover:translate-x-1" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
