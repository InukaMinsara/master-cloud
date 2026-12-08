import React, { useState } from 'react';
import { X, ArrowRight, Bookmark, Hash } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { toast } from 'sonner';

export const MasterDocsGoToModal: React.FC = () => {
  const { isGoToPageOpen, setIsGoToPageOpen, tabs, activeTabId, zoomLevel, setCurrentPage } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [targetPage, setTargetPage] = useState('1');

  if (!isGoToPageOpen || !currentTab) return null;

  const handleGoTo = () => {
    const pageNum = parseInt(targetPage, 10);
    if (isNaN(pageNum) || pageNum < 1) {
      toast.error('Please enter a valid page number');
      return;
    }

    const canvas = document.querySelector('.master-docs-page-canvas') as HTMLElement | null;
    if (canvas) {
      const scaledPagePx = 297 * 3.7795 * (zoomLevel / 100);
      const scrollPos = Math.max(0, (pageNum - 1) * scaledPagePx);
      canvas.scrollTo({ top: scrollPos, behavior: 'smooth' });
      setCurrentPage(pageNum);
      toast.success(`Jumped to Page ${pageNum}`);
      setIsGoToPageOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs animate-in fade-in-50 duration-150 select-none">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60 bg-secondary/30">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-md bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Hash className="h-3.5 w-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground">Find and Go To</h3>
          </div>
          <button
            onClick={() => setIsGoToPageOpen(false)}
            className="p-1 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="font-semibold block mb-1 text-muted-foreground">
              Enter page number:
            </label>
            <Input
              type="number"
              min={1}
              value={targetPage}
              onChange={(e) => setTargetPage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleGoTo()}
              placeholder="e.g. 1"
              autoFocus
              className="h-8 text-xs font-mono"
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Type a page number to navigate directly through document pages.
          </p>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-secondary/30 border-t border-border/60 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsGoToPageOpen(false)}
            className="h-8 text-xs"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleGoTo}
            className="h-8 text-xs px-4 bg-[#185abd] text-white hover:bg-[#124b9f] gap-1.5"
          >
            Go To <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
