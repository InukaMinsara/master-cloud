import React, { useState } from 'react';
import {
  Plus,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Map as MapIcon,
  Sparkles,
  Copy,
  MonitorPlay,
} from 'lucide-react';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';

export const MasterDrawBottomBar: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedIds,
    zoom,
    setZoom,
    zoomToFit,
    showMinimap,
    toggleMinimap,
    switchPage,
    addPage,
    duplicatePage,
    renamePage,
    deletePage,
    updatePageSettings,
    setIsPresentationOpen,
  } = useMasterDrawStore();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = activeTab?.pages.find((p) => p.id === activeTab.activePageId) || activeTab?.pages[0];
  if (!activeTab || !activePage) return null;

  const selectedFirst =
    selectedIds.length === 1 ? activePage.elements.find((e) => e.id === selectedIds[0]) : null;

  const commitRename = () => {
    if (renamingId && renameText.trim()) {
      renamePage(renamingId, renameText.trim());
    }
    setRenamingId(null);
  };

  return (
    <footer className="h-8 border-t border-border bg-card/95 backdrop-blur-sm px-2 flex items-center justify-between gap-2 text-[11px] select-none shrink-0 z-20">
      {/* Left: Multi-Page Workbook Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[46%]">
        {activeTab.pages.map((page) => {
          const active = page.id === activePage.id;
          return (
            <div
              key={page.id}
              onClick={() => switchPage(page.id)}
              onDoubleClick={() => {
                setRenamingId(page.id);
                setRenameText(page.name);
              }}
              className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-t-md border-t-2 transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-background text-foreground font-semibold border-t-[#ec4899] shadow-xs'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground border-t-transparent'
              }`}
              title="Double-click to rename page"
            >
              {renamingId === page.id ? (
                <input
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className="w-24 bg-background border border-primary rounded px-1 text-[11px] focus:outline-none"
                />
              ) : (
                <span className="max-w-28 truncate">{page.name}</span>
              )}
              {active && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    duplicatePage(page.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Duplicate Page"
                >
                  <Copy className="h-2.5 w-2.5" />
                </button>
              )}
              {activeTab.pages.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deletePage(page.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-rose-500/20 text-muted-foreground hover:text-rose-500 cursor-pointer"
                  title="Delete Page"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => addPage()}
          className="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          title="Add Diagram Page"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Middle: Telemetry + Sketch Quick Toggle */}
      <div className="hidden md:flex items-center gap-3 text-muted-foreground">
        <span>{activePage.elements.length} elements</span>
        {selectedFirst && (
          <span className="font-mono text-[10px]">
            X:{Math.round(selectedFirst.x)} Y:{Math.round(selectedFirst.y)} · {Math.round(selectedFirst.width)}×
            {Math.round(selectedFirst.height)}
          </span>
        )}
        <button
          type="button"
          onClick={() =>
            updatePageSettings({
              renderStyle: activePage.renderStyle === 'crisp' ? 'sketch' : 'crisp',
            })
          }
          className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold transition-colors cursor-pointer ${
            activePage.renderStyle === 'sketch'
              ? 'bg-pink-500/15 text-pink-600 dark:text-pink-400 border-pink-500/30'
              : 'bg-secondary/60 text-foreground border-border'
          }`}
          title="Switch between Crisp Vector (Draw.io) and Hand-Drawn Sketch (Excalidraw)"
        >
          <Sparkles className="h-3 w-3" />
          <span>{activePage.renderStyle === 'sketch' ? 'Excalidraw Sketch' : 'Crisp Vector'}</span>
        </button>
      </div>

      {/* Right: Minimap, Present & Zoom */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setIsPresentationOpen(true)}
          className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
          title="Fullscreen Presentation View"
        >
          <MonitorPlay className="h-3.5 w-3.5 text-[#ec4899]" />
          <span className="hidden sm:inline">Present</span>
        </button>
        <button
          type="button"
          onClick={toggleMinimap}
          className={`p-1 rounded hover:bg-secondary cursor-pointer ${
            showMinimap ? 'text-primary bg-primary/10' : 'text-muted-foreground'
          }`}
          title="Toggle Minimap"
        >
          <MapIcon className="h-3.5 w-3.5" />
        </button>
        <div className="h-3.5 w-px bg-border mx-0.5" />
        <button
          type="button"
          onClick={() => setZoom(Math.max(0.25, zoom - 0.1))}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="w-11 text-center font-mono font-semibold text-foreground hover:bg-secondary rounded py-0.5 cursor-pointer"
          title="Reset to 100%"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom(Math.min(3, zoom + 0.1))}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => zoomToFit(window.innerWidth - 480, window.innerHeight - 170)}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
          title="Fit Diagram to Screen"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </footer>
  );
};
