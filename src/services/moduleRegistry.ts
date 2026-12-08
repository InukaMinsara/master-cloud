import { LucideIcon, AudioLines, Box, FileText, FileSpreadsheet, Presentation, CheckSquare, Palette, PenTool, Globe, BookOpen, ListTodo, Calendar, FilePenLine, Image as ImageIcon, Video, Compass, Bot, Sparkles, FileCode } from 'lucide-react';

export type CanvasAppType = 'docs' | 'sheets' | 'slides' | 'forms' | 'draw' | 'whiteboard' | 'sites' | 'notes' | 'tasks' | 'calendar' | 'pdf' | '3d' | 'audio' | 'pics' | 'vids' | 'maps' | 'word' | 'excel' | 'powerpoint' | 'onenote';

export interface MasterModuleDefinition {
  id: CanvasAppType;
  name: string;
  tagline: string;
  description: string;
  icon: any;
  color: string;
  route: string;
  fileExtensions: string[];
  mimeTypes: string[];
  capabilities: string[];
  contextActions: {
    id: string;
    label: string;
    icon?: any;
    action: string;
  }[];
  defaultFileName: string;
}

export class MasterModuleRegistry {
  private static modules: Map<CanvasAppType, MasterModuleDefinition> = new Map();

  static register(module: MasterModuleDefinition) {
    this.modules.set(module.id, module);
  }

  static get(id: CanvasAppType): MasterModuleDefinition | undefined {
    return this.modules.get(id);
  }

  static getAll(): MasterModuleDefinition[] {
    return Array.from(this.modules.values());
  }

  static getByExtension(ext: string): MasterModuleDefinition | undefined {
    const cleanExt = ext.toLowerCase().replace(/^\./, '');
    for (const mod of this.modules.values()) {
      if (mod.fileExtensions.includes(cleanExt)) {
        return mod;
      }
    }
    return undefined;
  }

  static getByMimeType(mime: string): MasterModuleDefinition | undefined {
    const cleanMime = mime.toLowerCase();
    for (const mod of this.modules.values()) {
      if (mod.mimeTypes.includes(cleanMime)) {
        return mod;
      }
    }
    return undefined;
  }
}

// Register all core Master Applications
MasterModuleRegistry.register({
  id: 'docs',
  name: 'Master Docs',
  tagline: 'Document Processor & Markdown Workspace',
  description: 'Rich text processing with markdown formatting, headings, tables, links, comments, autosave, and export.',
  icon: FileText,
  color: '#3b82f6',
  route: '/canvas/docs',
  fileExtensions: ['mdoc', 'md', 'txt'],
  mimeTypes: ['application/x-master-doc', 'text/markdown', 'text/plain'],
  capabilities: ['rich-text', 'markdown', 'tables', 'comments', 'version-history', 'export-pdf', 'export-md'],
  contextActions: [
    { id: 'open-docs', label: 'Open in Master Docs', action: 'open' },
    { id: 'summarize-docs', label: 'Summarize with Master AI', action: 'ai-summarize' },
    { id: 'export-docs', label: 'Export Document', action: 'export' },
  ],
  defaultFileName: 'Untitled Document.mdoc',
});

MasterModuleRegistry.register({
  id: 'word',
  name: 'Master Word',
  tagline: 'Professional Word Processing Suite',
  description: 'Full-featured document processor supporting page layouts, headers, footers, styles, and .docx compatibility.',
  icon: FileText,
  color: '#2563eb',
  route: '/canvas/word',
  fileExtensions: ['docx', 'doc', 'mword'],
  mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'],
  capabilities: ['page-layout', 'headers-footers', 'styles', 'tables', 'docx-import-export'],
  contextActions: [
    { id: 'open-word', label: 'Open in Master Word', action: 'open' },
    { id: 'summarize-word', label: 'Summarize with Master AI', action: 'ai-summarize' },
  ],
  defaultFileName: 'Document.docx',
});

MasterModuleRegistry.register({
  id: 'sheets',
  name: 'Master Sheets',
  tagline: 'High-Performance Grid & Formula Spreadsheet',
  description: 'Virtual grid computation engine supporting arithmetic, =SUM, =AVERAGE, sorting, filtering, cell styling, and CSV/XLSX.',
  icon: FileSpreadsheet,
  color: '#10b981',
  route: '/canvas/sheets',
  fileExtensions: ['msheet', 'csv'],
  mimeTypes: ['application/x-master-sheet', 'text/csv'],
  capabilities: ['formulas', 'grid-virtualization', 'sorting', 'filtering', 'freeze-panes', 'multi-sheet', 'csv-import-export'],
  contextActions: [
    { id: 'open-sheets', label: 'Open in Master Sheets', action: 'open' },
    { id: 'analyze-sheets', label: 'Analyze with Master AI', action: 'ai-analyze' },
  ],
  defaultFileName: 'Untitled Spreadsheet.msheet',
});

MasterModuleRegistry.register({
  id: 'excel',
  name: 'Master Excel',
  tagline: 'Advanced Excel Analytics & Workbook Suite',
  description: 'Enterprise spreadsheet workspace using the core grid calculation engine with full .xlsx compatibility.',
  icon: FileSpreadsheet,
  color: '#059669',
  route: '/canvas/excel',
  fileExtensions: ['xlsx', 'xls', 'mexcel'],
  mimeTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'],
  capabilities: ['advanced-formulas', 'workbooks', 'data-tables', 'xlsx-import-export'],
  contextActions: [
    { id: 'open-excel', label: 'Open in Master Excel', action: 'open' },
    { id: 'analyze-excel', label: 'Formula Assistant with Master AI', action: 'ai-analyze' },
  ],
  defaultFileName: 'Workbook.xlsx',
});

MasterModuleRegistry.register({
  id: 'slides',
  name: 'Master Slides',
  tagline: 'Modern Pitch Deck & Slide Studio',
  description: 'Interactive presentation deck builder with customizable layouts, rich elements, speaker notes, and presentation mode.',
  icon: Presentation,
  color: '#f59e0b',
  route: '/canvas/slides',
  fileExtensions: ['mslide', 'pptx', 'ppt'],
  mimeTypes: ['application/x-master-slide', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  capabilities: ['slide-deck', 'layouts', 'speaker-notes', 'presentation-mode', 'themes'],
  contextActions: [
    { id: 'open-slides', label: 'Open in Master Slides', action: 'open' },
    { id: 'present-slides', label: 'Start Presentation', action: 'present' },
  ],
  defaultFileName: 'Untitled Presentation.mslide',
});

MasterModuleRegistry.register({
  id: 'forms',
  name: 'Master Forms',
  tagline: 'Interactive Questionnaire & Survey Builder',
  description: 'Responsive multi-field form creation with live responder mode, real-time analytics, and automatic cloud response storage.',
  icon: CheckSquare,
  color: '#8b5cf6',
  route: '/canvas/forms',
  fileExtensions: ['mform'],
  mimeTypes: ['application/x-master-form'],
  capabilities: ['questionnaire', 'responder-view', 'analytics', 'response-export', 'multiple-field-types'],
  contextActions: [
    { id: 'open-forms', label: 'Open in Master Forms', action: 'open' },
    { id: 'view-responses', label: 'View Form Responses', action: 'responses' },
  ],
  defaultFileName: 'Untitled Form.mform',
});

MasterModuleRegistry.register({
  id: 'draw',
  name: 'Master Draw',
  tagline: 'Vector Whiteboard & Diagram Studio',
  description: 'Vector diagramming and sketching with shapes, arrows, connectors, text, sticky notes, layers, grid, and SVG export.',
  icon: Palette,
  color: '#ec4899',
  route: '/canvas/draw',
  fileExtensions: ['mdraw', 'svg'],
  mimeTypes: ['application/x-master-draw', 'image/svg+xml'],
  capabilities: ['vector-shapes', 'freehand', 'connectors', 'sticky-notes', 'svg-export', 'layers'],
  contextActions: [
    { id: 'open-draw', label: 'Open in Master Draw', action: 'open' },
    { id: 'export-svg', label: 'Export as SVG', action: 'export-svg' },
  ],
  defaultFileName: 'Untitled Diagram.mdraw',
});

MasterModuleRegistry.register({
  id: 'sites',
  name: 'Master Sites',
  tagline: 'Responsive Web & Portal Studio',
  description: 'Visual website builder with multi-page navigation, live Form/Draw embeds, mobile viewport switcher, and static HTML/ZIP export.',
  icon: Globe,
  color: '#0891b2',
  route: '/canvas/sites',
  fileExtensions: ['msite', 'html'],
  mimeTypes: ['application/x-master-site', 'text/html'],
  capabilities: ['web-sections', 'responsive-viewports', 'multi-page', 'static-zip-export', 'suite-embeds'],
  contextActions: [
    { id: 'open-sites', label: 'Open in Master Sites', action: 'open' },
    { id: 'export-html', label: 'Export Static Site (.zip/.html)', action: 'export-html' },
  ],
  defaultFileName: 'Untitled Site.msite',
});

MasterModuleRegistry.register({
  id: 'notes',
  name: 'Master Notes',
  tagline: 'OneNote-Style Hierarchical Notebook',
  description: 'Notebook > Section > Page hierarchy with interactive to-do checklists, tags, pinned notes, and cloud synchronization.',
  icon: BookOpen,
  color: '#6366f1',
  route: '/canvas/notes',
  fileExtensions: ['mnote'],
  mimeTypes: ['application/x-master-note'],
  capabilities: ['notebooks', 'sections', 'pages', 'checklists', 'tags', 'pinning'],
  contextActions: [
    { id: 'open-notes', label: 'Open in Master Notes', action: 'open' },
  ],
  defaultFileName: 'Master Notebook.mnote',
});

MasterModuleRegistry.register({
  id: 'onenote',
  name: 'Master OneNote',
  tagline: 'Dedicated Notebook Workspace',
  description: 'Rich multi-section notebook organizer with drawing blocks, rich media attachments, and structured thought outlines.',
  icon: BookOpen,
  color: '#7c3aed',
  route: '/canvas/onenote',
  fileExtensions: ['monenote', 'one'],
  mimeTypes: ['application/x-master-onenote'],
  capabilities: ['notebooks', 'sections', 'pages', 'media-blocks', 'checklists'],
  contextActions: [
    { id: 'open-onenote', label: 'Open in Master OneNote', action: 'open' },
  ],
  defaultFileName: 'Notebook.monenote',
});

MasterModuleRegistry.register({
  id: 'pics',
  name: 'Master Pics Studio',
  tagline: 'Photoshop, Lightroom, Illustrator & All-Imagen AI Studio',
  description: 'Layered Photoshop/Photopea editor, Adobe Lightroom RAW develop & LUTs, Illustrator vector engine, Google Photos AI, and Microsoft Designer studio powered by unlimited Imagen AI.',
  icon: ImageIcon,
  color: '#6366f1',
  route: '/canvas/pics',
  fileExtensions: ['mpic', 'png', 'jpg', 'jpeg', 'webp'],
  mimeTypes: ['application/x-master-pics', 'image/png', 'image/jpeg', 'image/webp'],
  capabilities: ['photoshop-layers', 'lightroom-raw', 'illustrator-vector', 'all-imagen-ai', 'designer-wizard', 'save-to-cloud'],
  contextActions: [
    { id: 'open-pics', label: 'Edit in Master Pics', action: 'open' },
    { id: 'generate-variation', label: 'AI Magic Edit in Master Pics', action: 'variation' },
  ],
  defaultFileName: 'Untitled Design.mpic',
});

MasterModuleRegistry.register({
  id: 'vids',
  name: 'Master Vids Studio',
  tagline: 'CapCut-Style Video Editor & Compositor',
  description: 'Multi-track magnetic video editor with Canvas compositor, transitions, color LUTs, auto-captions, and WebM export.',
  icon: Video,
  color: '#06b6d4',
  route: '/canvas/vids',
  fileExtensions: ['mvid', 'mp4', 'webm', 'mov'],
  mimeTypes: ['application/x-master-vids', 'video/mp4', 'video/webm', 'video/quicktime'],
  capabilities: ['multi-track-timeline', 'split-trim', 'color-grading', 'auto-captions', 'webm-export'],
  contextActions: [
    { id: 'open-vids', label: 'Open in Master Vids', action: 'open' },
    { id: 'storyboard', label: 'Edit Video in Master Vids', action: 'storyboard' },
  ],
  defaultFileName: 'Untitled Edit.mvid',
});

MasterModuleRegistry.register({
  id: 'maps',
  name: 'Master Maps Extreme',
  tagline: '3D Globe, DEM Physics, Navigation & Planetary Radar',
  description: 'Next-gen 3D Earth & navigation studio with 2014–2026 satellite time machine, Panoramax street view, A-R-P land surveyor, live flights/ISS/rain radar, and AI trip copilot.',
  icon: Compass,
  color: '#10b981',
  route: '/canvas/maps',
  fileExtensions: ['mmap', 'geojson', 'kml', 'gpx'],
  mimeTypes: ['application/x-master-map', 'application/geo+json', 'application/vnd.google-earth.kml+xml', 'application/gpx+xml'],
  capabilities: ['3d-globe', 'dem-physics', 'wayback-timelapse', 'turn-navigation', 'arp-surveyor', 'live-telemetry', 'offline-vault'],
  contextActions: [
    { id: 'open-maps', label: 'Open in Master Maps', action: 'open' },
    { id: 'plot-exif', label: 'Locate EXIF Photo on Master Maps', action: 'exif' },
  ],
  defaultFileName: 'Untitled Map.mmap',
});

MasterModuleRegistry.register({
  id: 'whiteboard',
  name: 'Master Whiteboard',
  tagline: 'FigJam Infinite Canvas, Smart Ink & Classroom Chalkboard',
  description: 'Ultra-clean collaborative whiteboard with infinite canvas, Smart Ink-to-Shape, sticky votes, live team polls, classroom ruler & AI mindmaps.',
  icon: PenTool,
  color: '#f59e0b',
  route: '/canvas/whiteboard',
  fileExtensions: ['mboard'],
  mimeTypes: ['application/vnd.mastercloud.whiteboard+json'],
  capabilities: ['infinite-canvas', 'ink-to-shape', 'sticky-notes', 'polls', 'live-sync', 'ai-mindmap'],
  contextActions: [
    { id: 'open-whiteboard', label: 'Open in Master Whiteboard', action: 'open' },
  ],
  defaultFileName: 'Untitled Whiteboard.mboard',
});

MasterModuleRegistry.register({
  id: 'tasks',
  name: 'Master Tasks',
  tagline: 'Smart To-Do, Kanban & Pomodoro Focus Studio',
  description: 'Todoist & Linear-inspired action manager with natural language Quick-Add, recurring tasks, subtasks, Kanban board & focus timer.',
  icon: ListTodo,
  color: '#14b8a6',
  route: '/canvas/tasks',
  fileExtensions: ['mtask'],
  mimeTypes: ['application/x-master-task'],
  capabilities: ['natural-add', 'kanban-board', 'pomodoro-focus', 'recurring-tasks', 'ai-breakdown', 'calendar-sync'],
  contextActions: [
    { id: 'open-tasks', label: 'Open in Master Tasks', action: 'open' },
  ],
  defaultFileName: 'Master Tasks.mtask',
});

MasterModuleRegistry.register({
  id: 'calendar',
  name: 'Master Calendar',
  tagline: 'Month/Week Planner, Natural Scheduling & ICS Sync',
  description: 'Clean Google Calendar & Fantastical planner with Month/Week/Day/Agenda views, holidays, AI Day Planner & .ics sync.',
  icon: Calendar,
  color: '#e11d48',
  route: '/canvas/calendar',
  fileExtensions: ['mcal', 'ics'],
  mimeTypes: ['application/x-master-calendar', 'text/calendar'],
  capabilities: ['month-week-day', 'natural-schedule', 'ics-import-export', 'task-due-sync', 'ai-day-plan'],
  contextActions: [
    { id: 'open-calendar', label: 'Open in Master Calendar', action: 'open' },
  ],
  defaultFileName: 'Master Calendar.mcal',
});

MasterModuleRegistry.register({
  id: 'pdf',
  name: 'Master PDF',
  tagline: 'Full PDF Editor, Text Replace, Sign, Merge, Split & AI',
  description: 'Adobe Acrobat & Smallpdf-grade PDF editor: edit existing PDF text, whiteout/redact, highlight, ink draw, e-sign, merge/split, watermark & save real .pdf.',
  icon: FilePenLine,
  color: '#dc2626',
  route: '/canvas/pdf',
  fileExtensions: ['pdf', 'mpdf'],
  mimeTypes: ['application/pdf', 'application/x-master-pdf'],
  capabilities: ['edit-pdf-text', 'whiteout-redact', 'e-sign', 'merge-split', 'organize-pages', 'watermark', 'ai-pdf'],
  contextActions: [
    { id: 'open-pdf', label: 'Edit in Master PDF', action: 'open' },
  ],
  defaultFileName: 'Document.pdf',
});

MasterModuleRegistry.register({
  id: '3d',
  name: 'Master 3D Studio',
  tagline: 'Blender-Grade Modeling, Sculpting, PBR Shading & Animation',
  description: 'Full 3D creation suite: WebGL PBR viewport, Edit & Sculpt modes, Subdivision/Mirror/Array modifiers, Principled BSDF materials, keyframes, F12 render & GLB/OBJ/STL export.',
  icon: Box,
  color: '#f97316',
  route: '/canvas/3d',
  fileExtensions: ['m3d', 'glb', 'gltf', 'obj', 'stl'],
  mimeTypes: ['application/x-master-3d', 'model/gltf-binary', 'model/gltf+json', 'model/stl'],
  capabilities: ['3d-modeling', 'sculpt-mode', 'pbr-shading', 'modifiers', 'keyframe-animation', 'f12-render', 'glb-obj-stl-io'],
  contextActions: [
    { id: 'open-3d', label: 'Open in Master 3D', action: 'open' },
  ],
  defaultFileName: 'Scene.m3d',
});

MasterModuleRegistry.register({
  id: 'audio',
  name: 'Master Audio Studio',
  tagline: 'AI Stem Separation, Chords, Smart Metronome & Pitch Shifter',
  description: 'Moises-grade AI musician studio: isolate Vocals, Drums, Bass & Keys/Guitar stems, detect Chords & BPM beat grid, shift key semitones & practice loops.',
  icon: AudioLines,
  color: '#06b6d4',
  route: '/canvas/audio',
  fileExtensions: ['maudio', 'mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac'],
  mimeTypes: ['application/x-master-audio', 'audio/mpeg', 'audio/wav', 'audio/flac', 'audio/ogg', 'audio/mp4'],
  capabilities: ['ai-stem-separation', 'chord-detection', 'bpm-beat-grid', 'pitch-transpose', 'speed-changer', 'smart-metronome', 'ab-loop', 'chromatic-tuner'],
  contextActions: [
    { id: 'open-audio', label: 'Open in Master Audio', action: 'open' },
  ],
  defaultFileName: 'Mix.maudio',
});
