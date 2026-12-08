import React, { useState } from 'react';
import {
  FileText,
  List,
  Layers,
  Search,
  X,
  ChevronRight,
  Hash,
} from 'lucide-react';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';

export const MasterDocsNavigationSidebar: React.FC = () => {
  const { showNavigationPane, toggleNavigationPane, tabs, activeTabId } = useMasterDocsStore();
  const [activeTab, setActiveTab] = useState<'headings' | 'pages'>('headings');

  const currentTab = tabs.find((t) => t.id === activeTabId);

  if (!showNavigationPane || !currentTab) return null;

  // Extract headings from HTML
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = currentTab.content;
  const headingElements = Array.from(tempDiv.querySelectorAll('h1, h2, h3, h4'));

  const headings = headingElements.map((el, i) => ({
    id: `heading-${i}`,
    tag: el.tagName.toLowerCase(),
    text: el.textContent?.trim() || `Heading ${i + 1}`,
  }));

  const handleHeadingClick = (text: string) => {
    // Find matching heading in the actual editor container and scroll to it
    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]');
    if (editor) {
      const target = Array.from(editor.querySelectorAll('h1, h2, h3, h4')).find(
        (h) => h.textContent?.trim() === text
      );
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  return (
    <aside className="w-64 border-r border-border bg-card/90 backdrop-blur-md flex flex-col h-full select-none shrink-0 animate-in slide-in-from-left-4 duration-150 z-20">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border/60">
        <span className="text-xs font-bold text-foreground flex items-center gap-2">
          <List className="h-4 w-4 text-blue-500" /> Navigation
        </span>
        <button
          onClick={toggleNavigationPane}
          className="p-1 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          title="Close Navigation Pane"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex border-b border-border/40 bg-secondary/30 text-xs">
        <button
          onClick={() => setActiveTab('headings')}
          className={`flex-1 py-1.5 font-medium border-b-2 transition-colors ${
            activeTab === 'headings'
              ? 'border-primary text-foreground font-semibold bg-card'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Headings ({headings.length})
        </button>
        <button
          onClick={() => setActiveTab('pages')}
          className={`flex-1 py-1.5 font-medium border-b-2 transition-colors ${
            activeTab === 'pages'
              ? 'border-primary text-foreground font-semibold bg-card'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Pages
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {activeTab === 'headings' ? (
          headings.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              <p>No headings in this document.</p>
              <p className="text-[11px] mt-1">Use Heading 1, 2, or 3 from the Home ribbon to build your outline.</p>
            </div>
          ) : (
            headings.map((h, i) => (
              <button
                key={i}
                onClick={() => handleHeadingClick(h.text)}
                style={{
                  paddingLeft: h.tag === 'h1' ? '8px' : h.tag === 'h2' ? '18px' : h.tag === 'h3' ? '28px' : '36px',
                }}
                className="w-full text-left py-1.5 px-2 rounded-lg text-xs hover:bg-secondary/70 transition-colors flex items-center gap-1.5 group truncate"
              >
                <Hash className={`h-3 w-3 shrink-0 ${h.tag === 'h1' ? 'text-blue-500' : 'text-muted-foreground'}`} />
                <span className={`truncate ${h.tag === 'h1' ? 'font-semibold text-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>
                  {h.text}
                </span>
              </button>
            ))
          )
        ) : (
          <div className="p-2 space-y-3">
            {Array.from(
              { length: Math.max(1, EditorEngine.calculateStats(currentTab.content).pagesEstimated) },
              (_, i) => i + 1
            ).map((pageNum) => (
              <div
                key={pageNum}
                onClick={() => {
                  const canvasEl = document.querySelector('.master-docs-page-canvas');
                  if (canvasEl) {
                    canvasEl.scrollTo({
                      top: (pageNum - 1) * 900,
                      behavior: 'smooth',
                    });
                  }
                }}
                className="p-3 rounded-xl border border-border/80 bg-secondary/30 hover:border-primary/50 cursor-pointer transition-colors text-center group"
              >
                <div className="aspect-[3/4] w-20 mx-auto bg-card rounded-md border border-border/60 shadow-xs flex flex-col items-center justify-center text-[10px] text-muted-foreground group-hover:border-primary/60 transition-colors">
                  <FileText className="h-4 w-4 mb-1 text-primary opacity-60" />
                  <span>Page {pageNum}</span>
                </div>
                <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-foreground block mt-2">
                  Page {pageNum}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
