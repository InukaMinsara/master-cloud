import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  FileText,
  Plus,
  Upload,
  Search,
  HardDrive,
  Sparkles,
  Layers,
  ArrowRight,
  FolderOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNewDoc: () => void;
  onImportClick: () => void;
}

export const MasterCanvasHeader: React.FC<Props> = ({
  searchQuery,
  onSearchChange,
  onNewDoc,
  onImportClick,
}) => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-4 border-b border-border/60 pb-6">
      {/* Top Bar with Brand & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-foreground">
                Master Canvas
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/20">
                PRO SUITE
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enterprise productivity workspace &bull; Create, collaborate, and store seamlessly
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={onImportClick}
            className="h-10 text-xs gap-1.5 border-border/80 hover:bg-secondary"
          >
            <Upload className="h-4 w-4 text-primary" />
            <span>Import File</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={onNewDoc}
            className="h-10 text-xs gap-2 font-semibold bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white shadow-md shadow-indigo-500/20 px-4"
          >
            <Plus className="h-4 w-4" />
            <span>New Document</span>
          </Button>
        </div>
      </div>

      {/* Real-time Document Search Input */}
      <div className="relative w-full max-w-xl">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search documents by title, author, or keywords..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-10 h-10 text-sm bg-card border-border/80 rounded-xl focus:ring-2 focus:ring-blue-500/20"
        />
        {searchQuery && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};
