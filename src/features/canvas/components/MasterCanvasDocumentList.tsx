import React, { useState } from 'react';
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
  Grid,
  List as ListIcon,
  Clock,
  Star,
  Layers,
  Plus,
  ArrowUpDown,
  MoreVertical,
  Download,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CanvasDocumentItem, CanvasDocumentFilter, CanvasViewLayout } from '../types';
import { MasterCanvasDocumentCard } from './MasterCanvasDocumentCard';
import { formatBytes } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown';

interface Props {
  documents: CanvasDocumentItem[];
  searchQuery: string;
  onStarToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onDownload: (doc: CanvasDocumentItem) => void;
  onNewDoc: () => void;
}

export const MasterCanvasDocumentList: React.FC<Props> = ({
  documents,
  searchQuery,
  onStarToggle,
  onDelete,
  onDownload,
  onNewDoc,
}) => {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState<CanvasDocumentFilter>('all');
  const [viewLayout, setViewLayout] = useState<CanvasViewLayout>('grid');

  // Filter documents by tab & search query
  const filteredDocuments = documents.filter((doc) => {
    // Search query match
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = doc.title.toLowerCase().includes(q);
      const matchSnippet = doc.previewSnippet?.toLowerCase().includes(q);
      if (!matchTitle && !matchSnippet) return false;
    }

    // Filter tab
    if (activeFilter === 'starred') return doc.isStarred;
    if (activeFilter === 'recent') {
      const daysOld = (Date.now() - new Date(doc.updatedAt).getTime()) / (1000 * 3600 * 24);
      return daysOld <= 7;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* List Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/40 pb-3">
        {/* Filter Tabs */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all ${
              activeFilter === 'all'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            All Documents ({documents.length})
          </button>
          <button
            onClick={() => setActiveFilter('recent')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
              activeFilter === 'recent'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> Recent
          </button>
          <button
            onClick={() => setActiveFilter('starred')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
              activeFilter === 'starred'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <Star className="h-3.5 w-3.5" /> Starred
          </button>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-1 bg-secondary/40 border border-border/60 rounded-xl p-0.5 self-end sm:self-auto">
          <Button
            variant={viewLayout === 'grid' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewLayout('grid')}
            className="h-7 w-7 p-0"
            title="Grid view"
          >
            <Grid className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant={viewLayout === 'list' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewLayout('list')}
            className="h-7 w-7 p-0"
            title="List view"
          >
            <ListIcon className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Empty State */}
      {filteredDocuments.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl border border-dashed border-border/80 bg-card/40 my-6">
          <div className="h-12 w-12 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-3">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="font-bold text-base text-foreground">No documents found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
            {searchQuery
              ? `No documents matching "${searchQuery}". Try a different keyword.`
              : 'You have not created any documents in this category yet.'}
          </p>
          <Button
            variant="default"
            size="sm"
            onClick={onNewDoc}
            className="text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create New Document</span>
          </Button>
        </div>
      ) : viewLayout === 'grid' ? (
        /* Grid View */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredDocuments.map((doc) => (
            <MasterCanvasDocumentCard
              key={doc.id}
              document={doc}
              onStarToggle={onStarToggle}
              onDelete={onDelete}
              onDownload={onDownload}
            />
          ))}
        </div>
      ) : (
        /* List View */
        <div className="rounded-2xl border border-border/80 bg-card overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border/60 bg-secondary/30 text-muted-foreground">
                <th className="py-2.5 px-4 font-semibold">Document Name</th>
                <th className="py-2.5 px-4 font-semibold hidden md:table-cell">Format</th>
                <th className="py-2.5 px-4 font-semibold hidden sm:table-cell">Last Modified</th>
                <th className="py-2.5 px-4 font-semibold hidden sm:table-cell">Size</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {filteredDocuments.map((doc) => (
                <tr
                  key={doc.id}
                  onClick={() =>
                    navigate(
                      doc.sourceApp === 'pdf'
                        ? `/canvas/pdf?fileId=${doc.id}`
                        : doc.sourceApp === 'calendar'
                        ? `/canvas/calendar?fileId=${doc.id}`
                        : doc.sourceApp === 'tasks'
                        ? `/canvas/tasks?fileId=${doc.id}`
                        : doc.sourceApp === 'notes'
                        ? `/canvas/notes?fileId=${doc.id}`
                        : doc.sourceApp === 'whiteboard'
                        ? `/canvas/whiteboard?fileId=${doc.id}`
                        : doc.sourceApp === 'maps'
                        ? `/canvas/maps?fileId=${doc.id}`
                        : doc.sourceApp === 'pics'
                        ? `/canvas/pics?fileId=${doc.id}`
                        : doc.sourceApp === 'vids'
                        ? `/canvas/vids?fileId=${doc.id}`
                        : doc.sourceApp === 'sites'
                        ? `/canvas/sites?fileId=${doc.id}`
                        : doc.sourceApp === 'draw'
                        ? `/canvas/draw?fileId=${doc.id}`
                        : doc.sourceApp === 'forms'
                        ? `/canvas/forms?fileId=${doc.id}`
                        : doc.sourceApp === 'sheets'
                        ? `/canvas/sheets?fileId=${doc.id}`
                        : doc.sourceApp === 'slides'
                        ? `/canvas/slides?fileId=${doc.id}`
                        : `/canvas/docs?fileId=${doc.id}`
                    )
                  }
                  className="hover:bg-secondary/40 cursor-pointer transition-colors group"
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      {doc.sourceApp === 'pdf' ? (
                        <FilePenLine className="h-4 w-4 text-red-600 shrink-0" />
                      ) : doc.sourceApp === 'calendar' ? (
                        <Calendar className="h-4 w-4 text-rose-500 shrink-0" />
                      ) : doc.sourceApp === 'tasks' ? (
                        <ListTodo className="h-4 w-4 text-teal-500 shrink-0" />
                      ) : doc.sourceApp === 'notes' ? (
                        <BookOpen className="h-4 w-4 text-indigo-500 shrink-0" />
                      ) : doc.sourceApp === 'whiteboard' ? (
                        <PenTool className="h-4 w-4 text-amber-500 shrink-0" />
                      ) : doc.sourceApp === 'maps' ? (
                        <Compass className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : doc.sourceApp === 'pics' ? (
                        <Camera className="h-4 w-4 text-indigo-500 shrink-0" />
                      ) : doc.sourceApp === 'vids' ? (
                        <Film className="h-4 w-4 text-cyan-500 shrink-0" />
                      ) : doc.sourceApp === 'sites' ? (
                        <Globe className="h-4 w-4 text-cyan-600 shrink-0" />
                      ) : doc.sourceApp === 'draw' ? (
                        <Palette className="h-4 w-4 text-pink-500 shrink-0" />
                      ) : doc.sourceApp === 'forms' ? (
                        <CheckSquare className="h-4 w-4 text-violet-500 shrink-0" />
                      ) : doc.sourceApp === 'sheets' ? (
                        <FileSpreadsheet className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : doc.sourceApp === 'slides' ? (
                        <Presentation className="h-4 w-4 text-orange-500 shrink-0" />
                      ) : (
                        <FileText className="h-4 w-4 text-blue-500 shrink-0" />
                      )}
                      <span className="font-semibold text-foreground group-hover:text-primary transition-colors truncate max-w-xs">
                        {doc.title}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 hidden md:table-cell">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-secondary text-muted-foreground border border-border">
                      {doc.extension.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-muted-foreground hidden sm:table-cell">
                    {formatDistanceToNow(new Date(doc.updatedAt), { addSuffix: true })}
                  </td>
                  <td className="py-3 px-4 text-muted-foreground font-mono hidden sm:table-cell">
                    {formatBytes(doc.sizeBytes)}
                  </td>
                  <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => onStarToggle(doc.id)}
                        className={`p-1.5 rounded-lg ${
                          doc.isStarred ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${doc.isStarred ? 'fill-amber-500' : ''}`} />
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger>
                          <button className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="right" className="w-40">
                          <DropdownMenuItem
                            onClick={() =>
                              navigate(
                                doc.sourceApp === 'pdf'
                                  ? `/canvas/pdf?fileId=${doc.id}`
                                  : doc.sourceApp === 'calendar'
                                  ? `/canvas/calendar?fileId=${doc.id}`
                                  : doc.sourceApp === 'tasks'
                                  ? `/canvas/tasks?fileId=${doc.id}`
                                  : doc.sourceApp === 'notes'
                                  ? `/canvas/notes?fileId=${doc.id}`
                                  : doc.sourceApp === 'whiteboard'
                                  ? `/canvas/whiteboard?fileId=${doc.id}`
                                  : doc.sourceApp === 'maps'
                                  ? `/canvas/maps?fileId=${doc.id}`
                                  : doc.sourceApp === 'pics'
                                  ? `/canvas/pics?fileId=${doc.id}`
                                  : doc.sourceApp === 'vids'
                                  ? `/canvas/vids?fileId=${doc.id}`
                                  : doc.sourceApp === 'sites'
                                  ? `/canvas/sites?fileId=${doc.id}`
                                  : doc.sourceApp === 'draw'
                                  ? `/canvas/draw?fileId=${doc.id}`
                                  : doc.sourceApp === 'forms'
                                  ? `/canvas/forms?fileId=${doc.id}`
                                  : doc.sourceApp === 'sheets'
                                  ? `/canvas/sheets?fileId=${doc.id}`
                                  : doc.sourceApp === 'slides'
                                  ? `/canvas/slides?fileId=${doc.id}`
                                  : `/canvas/docs?fileId=${doc.id}`
                              )
                            }
                          >
                            <ExternalLink className="h-3.5 w-3.5 mr-2" />
                            <span>Open</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onDownload(doc)}>
                            <Download className="h-3.5 w-3.5 mr-2" />
                            <span>Download</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onDelete(doc.id)} className="text-rose-500">
                            <Trash2 className="h-3.5 w-3.5 mr-2" />
                            <span>Delete</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
