import React from 'react';
import {
  ListTree,
  Sliders,
  Search,
  MessageSquare,
  BarChart2,
  ShieldAlert,
  Eye,
  Maximize2,
  Minimize2,
  FileText,
} from 'lucide-react';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';

export const MasterDocsTaskPaneStrip: React.FC = () => {
  const {
    showNavigationPane,
    toggleNavigationPane,
    showCommentsSidebar,
    toggleCommentsSidebar,
    setIsPropertiesOpen,
    setFindReplace,
    setIsWordCountOpen,
    setIsWatermarkOpen,
    paperTheme,
    setPaperTheme,
  } = useMasterDocsStore();

  const isEyeComfort = paperTheme === 'eye-protection';

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <aside
      className="w-10 border-l border-border/70 bg-card/90 backdrop-blur-md flex flex-col items-center py-2 pb-9 gap-1.5 select-none shrink-0 z-20 shadow-xs"
      title="WPS Quick Tool Pane"
    >
      {/* Navigation Outline / Headings */}
      <button
        type="button"
        onClick={toggleNavigationPane}
        className={`h-7 w-7 rounded-md flex items-center justify-center transition-all cursor-pointer ${
          showNavigationPane
            ? 'bg-blue-600 text-white shadow-2xs font-bold'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
        }`}
        title="Navigation Outline & Headings (Ctrl+Shift+N)"
      >
        <ListTree className="h-4 w-4" />
      </button>

      {/* Document Properties & Margins */}
      <button
        type="button"
        onClick={() => setIsPropertiesOpen(true)}
        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-all cursor-pointer"
        title="Document Properties & Page Setup"
      >
        <Sliders className="h-4 w-4" />
      </button>

      {/* Find and Replace */}
      <button
        type="button"
        onClick={() => setFindReplace({ isOpen: true })}
        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-all cursor-pointer"
        title="Find and Replace (Ctrl+F)"
      >
        <Search className="h-4 w-4" />
      </button>

      {/* Comments & Track Changes */}
      <button
        type="button"
        onClick={toggleCommentsSidebar}
        className={`h-7 w-7 rounded-md flex items-center justify-center transition-all cursor-pointer ${
          showCommentsSidebar
            ? 'bg-blue-600 text-white shadow-2xs font-bold'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
        }`}
        title="Comments & Review Sidebar"
      >
        <MessageSquare className="h-4 w-4" />
      </button>

      {/* Word Count Statistics */}
      <button
        type="button"
        onClick={() => setIsWordCountOpen(true)}
        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-all cursor-pointer"
        title="Word Count & Statistics"
      >
        <BarChart2 className="h-4 w-4" />
      </button>

      {/* Watermark & Security */}
      <button
        type="button"
        onClick={() => setIsWatermarkOpen(true)}
        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-all cursor-pointer"
        title="Watermark & Background"
      >
        <ShieldAlert className="h-4 w-4" />
      </button>

      <div className="w-5 h-px bg-border/60 my-1" />

      {/* WPS Eye Comfort Mode */}
      <button
        type="button"
        onClick={() => setPaperTheme(isEyeComfort ? 'light' : 'eye-protection')}
        className={`h-7 w-7 rounded-md flex items-center justify-center transition-all cursor-pointer ${
          isEyeComfort
            ? 'bg-emerald-600 text-white shadow-2xs'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
        }`}
        title="Eye Protection Mode (Soft Green Paper)"
      >
        <Eye className="h-4 w-4" />
      </button>

      {/* Fullscreen / Presentation */}
      <button
        type="button"
        onClick={toggleFullscreen}
        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-all cursor-pointer"
        title="Toggle Fullscreen (F11)"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </aside>
  );
};
