import React from 'react';
import { X, FileText, Check, Clock, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';

export const MasterDocsWordCountModal: React.FC = () => {
  const { isWordCountOpen, setIsWordCountOpen, tabs, activeTabId } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);

  if (!isWordCountOpen || !currentTab) return null;

  const stats = EditorEngine.calculateStats(currentTab.content);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs animate-in fade-in-50 duration-150">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card shadow-2xl overflow-hidden select-none">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60 bg-secondary/30">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-md bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <FileText className="h-3.5 w-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground">Word Count Statistics</h3>
          </div>
          <button
            onClick={() => setIsWordCountOpen(false)}
            className="p-1 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Table */}
        <div className="p-5 space-y-2.5 text-xs">
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground">Pages (estimated)</span>
            <span className="font-semibold text-foreground">{stats.pagesEstimated}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground font-medium">Words</span>
            <span className="font-bold text-blue-600 dark:text-blue-400">{stats.words.toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground">Characters (no spaces)</span>
            <span className="font-semibold text-foreground">{stats.charactersNoSpaces.toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground">Characters (with spaces)</span>
            <span className="font-semibold text-foreground">{stats.characters.toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground">Paragraphs</span>
            <span className="font-semibold text-foreground">{stats.paragraphs}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground">Lines</span>
            <span className="font-semibold text-foreground">{stats.lines}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-border/40">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3 w-3 text-muted-foreground" /> Reading Time
            </span>
            <span className="font-semibold text-foreground">~{stats.readingTimeMinutes} min</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Volume2 className="h-3 w-3 text-muted-foreground" /> Speaking Time
            </span>
            <span className="font-semibold text-foreground">~{stats.speakingTimeMinutes} min</span>
          </div>

          <div className="pt-2 text-[11px] text-muted-foreground/80 italic flex items-center gap-1.5">
            <Check className="h-3 w-3 text-emerald-500 shrink-0" />
            Includes textboxes, footnotes, and headers
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-secondary/30 border-t border-border/60 flex justify-end">
          <Button
            size="sm"
            onClick={() => setIsWordCountOpen(false)}
            className="h-8 text-xs px-4 bg-[#185abd] text-white hover:bg-[#124b9f]"
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
