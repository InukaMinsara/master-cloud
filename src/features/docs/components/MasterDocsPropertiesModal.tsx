import React from 'react';
import { FileText, Clock, AlignLeft, Layers, Calendar, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';

export const MasterDocsPropertiesModal: React.FC = () => {
  const { isPropertiesOpen, setIsPropertiesOpen, tabs, activeTabId } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);

  if (!isPropertiesOpen || !currentTab) return null;

  const stats = EditorEngine.calculateStats(currentTab.content);
  const { metadata } = currentTab;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-6 text-foreground space-y-6">
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">Document Properties</h3>
              <p className="text-xs text-muted-foreground">{currentTab.title}</p>
            </div>
          </div>
          <button
            onClick={() => setIsPropertiesOpen(false)}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-secondary/50 border border-border/40">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <AlignLeft className="h-3.5 w-3.5 text-blue-500" /> Words
            </span>
            <p className="text-xl font-bold mt-1 text-foreground">{stats.words.toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-xl bg-secondary/50 border border-border/40">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-indigo-500" /> Characters
            </span>
            <p className="text-xl font-bold mt-1 text-foreground">{stats.characters.toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-xl bg-secondary/50 border border-border/40">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-emerald-500" /> Reading Time
            </span>
            <p className="text-xl font-bold mt-1 text-foreground">~{stats.readingTimeMinutes} min</p>
          </div>
          <div className="p-3 rounded-xl bg-secondary/50 border border-border/40">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-amber-500" /> Pages (est.)
            </span>
            <p className="text-xl font-bold mt-1 text-foreground">{stats.pagesEstimated}</p>
          </div>
        </div>

        {/* Detailed Metadata List */}
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between py-1.5 border-b border-border/40">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" /> Author
            </span>
            <span className="font-semibold text-foreground">{metadata.author || 'Master Cloud User'}</span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-border/40">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" /> Created
            </span>
            <span className="font-medium text-foreground">
              {new Date(metadata.createdAt).toLocaleDateString()}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-border/40">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Last Modified
            </span>
            <span className="font-medium text-foreground">
              {new Date(metadata.updatedAt).toLocaleTimeString()}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-border/40">
            <span className="text-muted-foreground">Page Size & Orientation</span>
            <span className="font-medium text-foreground">
              {metadata.pageSize} &bull; {metadata.orientation}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5">
            <span className="text-muted-foreground">Margins</span>
            <span className="font-medium text-foreground capitalize">
              {metadata.margins.name} ({metadata.margins.top}mm)
            </span>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <Button
            variant="secondary"
            onClick={() => setIsPropertiesOpen(false)}
            className="w-full sm:w-auto"
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
