import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  FileSpreadsheet,
  Presentation,
  CheckSquare,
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
  Star,
  MoreVertical,
  Download,
  Trash2,
  ExternalLink,
  Edit2,
  Share2,
} from 'lucide-react';
import { CanvasDocumentItem } from '../types';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';
import { formatBytes } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';

interface Props {
  document: CanvasDocumentItem;
  onStarToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onDownload: (doc: CanvasDocumentItem) => void;
}

export const MasterCanvasDocumentCard: React.FC<Props> = ({
  document,
  onStarToggle,
  onDelete,
  onDownload,
}) => {
  const navigate = useNavigate();

  const isSlides = ['pptx', 'ppt', 'mslide'].includes(document.extension.toLowerCase()) || document.sourceApp === 'slides';
  const isSheets = ['xlsx', 'xls', 'csv', 'msheet'].includes(document.extension.toLowerCase()) || document.sourceApp === 'sheets';
  const isForms = document.extension.toLowerCase() === 'mform' || document.sourceApp === 'forms';
  const isDraw = ['mdraw', 'svg'].includes(document.extension.toLowerCase()) || document.sourceApp === 'draw';
  const isSites = document.extension.toLowerCase() === 'msite' || document.sourceApp === 'sites';
  const isVids = document.extension.toLowerCase() === 'mvid' || document.sourceApp === 'vids';
  const isPics = document.extension.toLowerCase() === 'mpic' || document.sourceApp === 'pics';
  const isMaps = document.extension.toLowerCase() === 'mmap' || document.sourceApp === 'maps';
  const isWhiteboard = document.extension.toLowerCase() === 'mboard' || document.sourceApp === 'whiteboard';
  const isNotes = document.extension.toLowerCase() === 'mnote' || document.sourceApp === 'notes';
  const isTasks = document.extension.toLowerCase() === 'mtask' || document.sourceApp === 'tasks';
  const isCalendar = ['mcal', 'ics'].includes(document.extension.toLowerCase()) || document.sourceApp === 'calendar';
  const isPdf = ['pdf', 'mpdf'].includes(document.extension.toLowerCase()) || document.sourceApp === 'pdf';
  const is3d = ['m3d', 'glb', 'gltf', 'obj', 'stl'].includes(document.extension.toLowerCase()) || document.sourceApp === '3d';
  const isAudio = ['maudio', 'mp3', 'wav', 'flac', 'm4a', 'ogg'].includes(document.extension.toLowerCase()) || document.sourceApp === 'audio';

  const handleOpen = () => {
    navigate(
      isAudio
        ? `/canvas/audio?fileId=${document.id}`
        : is3d
        ? `/canvas/3d?fileId=${document.id}`
        : isPdf
        ? `/canvas/pdf?fileId=${document.id}`
        : isCalendar
        ? `/canvas/calendar?fileId=${document.id}`
        : isTasks
        ? `/canvas/tasks?fileId=${document.id}`
        : isNotes
        ? `/canvas/notes?fileId=${document.id}`
        : isWhiteboard
        ? `/canvas/whiteboard?fileId=${document.id}`
        : isMaps
        ? `/canvas/maps?fileId=${document.id}`
        : isPics
        ? `/canvas/pics?fileId=${document.id}`
        : isVids
        ? `/canvas/vids?fileId=${document.id}`
        : isSites
        ? `/canvas/sites?fileId=${document.id}`
        : isDraw
        ? `/canvas/draw?fileId=${document.id}`
        : isForms
        ? `/canvas/forms?fileId=${document.id}`
        : isSheets
        ? `/canvas/sheets?fileId=${document.id}`
        : isSlides
        ? `/canvas/slides?fileId=${document.id}`
        : `/canvas/docs?fileId=${document.id}`
    );
  };

  const getFormatBadge = (ext: string) => {
    switch (ext.toLowerCase()) {
      case 'docx':
      case 'doc':
        return { label: 'DOCX', bg: 'bg-blue-500/10 text-blue-500 border-blue-500/20' };
      case 'mdoc':
        return { label: 'MDOC', bg: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20' };
      case 'pptx':
      case 'ppt':
        return { label: 'PPTX', bg: 'bg-orange-500/10 text-[#d24726] border-orange-500/20' };
      case 'mslide':
        return { label: 'SLIDE', bg: 'bg-amber-500/10 text-amber-600 border-amber-500/20' };
      case 'md':
        return { label: 'MD', bg: 'bg-amber-500/10 text-amber-500 border-amber-500/20' };
      case 'xlsx':
      case 'xls':
        return { label: 'XLSX', bg: 'bg-emerald-500/10 text-[#107c41] border-emerald-500/20' };
      case 'csv':
        return { label: 'CSV', bg: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' };
      case 'msheet':
        return { label: 'SHEET', bg: 'bg-teal-500/10 text-teal-600 border-teal-500/20' };
      case 'mform':
        return { label: 'FORM', bg: 'bg-violet-500/10 text-[#7c3aed] border-violet-500/20' };
      case 'mdraw':
        return { label: 'DRAW', bg: 'bg-pink-500/10 text-[#ec4899] border-pink-500/20' };
      case 'svg':
        return { label: 'SVG', bg: 'bg-pink-500/10 text-[#ec4899] border-pink-500/20' };
      case 'msite':
        return { label: 'SITE', bg: 'bg-cyan-500/10 text-[#0891b2] border-cyan-500/20' };
      case 'mvid':
        return { label: 'VIDS', bg: 'bg-cyan-500/15 text-[#06b6d4] border-cyan-400/30' };
      case 'mpic':
        return { label: 'PICS', bg: 'bg-indigo-500/15 text-[#6366f1] border-indigo-400/30' };
      case 'mmap':
        return { label: 'MAPS', bg: 'bg-emerald-500/15 text-[#10b981] border-emerald-400/30' };
      case 'mboard':
        return { label: 'BOARD', bg: 'bg-amber-500/15 text-[#f59e0b] border-amber-400/30' };
      case 'mnote':
        return { label: 'NOTES', bg: 'bg-indigo-500/15 text-[#4f46e5] border-indigo-400/30' };
      case 'mtask':
        return { label: 'TASKS', bg: 'bg-teal-500/15 text-[#14b8a6] border-teal-400/30' };
      case 'mcal':
      case 'ics':
        return { label: 'CAL', bg: 'bg-rose-500/15 text-[#e11d48] border-rose-400/30' };
      case 'pdf':
      case 'mpdf':
        return { label: 'PDF', bg: 'bg-red-500/15 text-[#dc2626] border-red-400/30' };
      case 'm3d':
      case 'glb':
      case 'gltf':
      case 'obj':
      case 'stl':
        return { label: ext.toUpperCase(), bg: 'bg-orange-500/15 text-[#f97316] border-orange-400/30' };
      case 'maudio':
      case 'mp3':
      case 'wav':
      case 'flac':
      case 'm4a':
      case 'ogg':
        return { label: ext.toUpperCase(), bg: 'bg-cyan-500/15 text-[#06b6d4] border-cyan-400/30' };
      default:
        return { label: ext.toUpperCase(), bg: 'bg-secondary text-muted-foreground border-border' };
    }
  };

  const badge = getFormatBadge(document.extension);
  const updatedRelative = formatDistanceToNow(new Date(document.updatedAt), { addSuffix: true });

  return (
    <div
      onClick={handleOpen}
      className="group relative flex flex-col justify-between rounded-2xl border border-border/70 bg-card p-4 hover:border-primary/50 hover:shadow-lg transition-all duration-200 cursor-pointer overflow-hidden"
    >
      <div>
        {/* Header: Format Badge & Actions */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div
              className={`p-2 rounded-xl ${
                isAudio
                  ? 'bg-cyan-500/15 text-[#06b6d4]'
                  : is3d
                  ? 'bg-orange-500/15 text-[#f97316]'
                  : isPdf
                  ? 'bg-red-500/15 text-[#dc2626]'
                  : isCalendar
                  ? 'bg-rose-500/15 text-[#e11d48]'
                  : isTasks
                  ? 'bg-teal-500/15 text-[#14b8a6]'
                  : isNotes
                  ? 'bg-indigo-500/15 text-[#4f46e5]'
                  : isWhiteboard
                  ? 'bg-amber-500/15 text-[#f59e0b]'
                  : isMaps
                  ? 'bg-emerald-500/15 text-[#10b981]'
                  : isPics
                  ? 'bg-indigo-500/15 text-[#6366f1]'
                  : isVids
                  ? 'bg-cyan-500/15 text-[#06b6d4]'
                  : isSites
                  ? 'bg-cyan-500/10 text-[#0891b2]'
                  : isDraw
                  ? 'bg-pink-500/10 text-[#ec4899]'
                  : isForms
                  ? 'bg-violet-500/10 text-[#7c3aed]'
                  : isSheets
                  ? 'bg-emerald-500/10 text-[#107c41]'
                  : isSlides
                  ? 'bg-orange-500/10 text-[#d24726]'
                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
              }`}
            >
              {isAudio ? (
                <AudioLines className="h-5 w-5" />
              ) : is3d ? (
                <Box className="h-5 w-5" />
              ) : isPdf ? (
                <FilePenLine className="h-5 w-5" />
              ) : isCalendar ? (
                <Calendar className="h-5 w-5" />
              ) : isTasks ? (
                <ListTodo className="h-5 w-5" />
              ) : isNotes ? (
                <BookOpen className="h-5 w-5" />
              ) : isWhiteboard ? (
                <PenTool className="h-5 w-5" />
              ) : isMaps ? (
                <Compass className="h-5 w-5" />
              ) : isPics ? (
                <Camera className="h-5 w-5" />
              ) : isVids ? (
                <Film className="h-5 w-5" />
              ) : isSites ? (
                <Globe className="h-5 w-5" />
              ) : isDraw ? (
                <Palette className="h-5 w-5" />
              ) : isForms ? (
                <CheckSquare className="h-5 w-5" />
              ) : isSheets ? (
                <FileSpreadsheet className="h-5 w-5" />
              ) : isSlides ? (
                <Presentation className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.bg}`}>
              {badge.label}
            </span>
          </div>

          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => onStarToggle(document.id)}
              className={`p-1.5 rounded-lg transition-colors ${
                document.isStarred
                  ? 'text-amber-500 fill-amber-500 hover:text-amber-600'
                  : 'text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground'
              }`}
              title={document.isStarred ? 'Unstar' : 'Star'}
            >
              <Star className={`h-4 w-4 ${document.isStarred ? 'fill-amber-500' : ''}`} />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger>
                <button className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <MoreVertical className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="right" className="w-44">
                <DropdownMenuItem onClick={handleOpen}>
                  <ExternalLink className="h-4 w-4 mr-2 text-primary" />
                  <span>{isAudio ? 'Open in Master Audio' : is3d ? 'Open in Master 3D' : isPdf ? 'Edit in Master PDF' : isCalendar ? 'Open in Master Calendar' : isTasks ? 'Open in Master Tasks' : isNotes ? 'Open in Master Notes' : isWhiteboard ? 'Open in Master Whiteboard' : isMaps ? 'Open in Master Maps' : isPics ? 'Open in Master Pics' : isVids ? 'Open in Master Vids' : isSites ? 'Open in Master Sites' : isDraw ? 'Open in Master Draw' : isForms ? 'Open in Master Forms' : isSheets ? 'Open in Master Sheets' : isSlides ? 'Open in Master Slides' : 'Open in Master Docs'}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onDownload(document)}>
                  <Download className="h-4 w-4 mr-2 text-emerald-500" />
                  <span>Download</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onDelete(document.id)}
                  className="text-rose-500 focus:text-rose-600"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  <span>Move to Trash</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Title */}
        <h3 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors line-clamp-1 mb-1">
          {document.title}
        </h3>

        {/* Content Snippet / Description */}
        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
          {document.previewSnippet || 'Master Cloud rich document. Click to open and edit.'}
        </p>
      </div>

      {/* Footer: Date & Size */}
      <div className="pt-4 border-t border-border/40 mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Updated {updatedRelative}</span>
        <span className="font-mono">{formatBytes(document.sizeBytes)}</span>
      </div>
    </div>
  );
};
