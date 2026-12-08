import React, { useState } from 'react';
import {
  Search,
  Square,
  Circle,
  Diamond,
  Database,
  Cloud,
  Hexagon,
  StickyNote,
  Type,
  ArrowUpRight,
  Pencil,
  BoxSelect,
  User,
  ChevronDown,
  ChevronRight,
  Sparkles,
  PanelLeftClose,
} from 'lucide-react';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import { DrawElement } from '../types';

interface StencilItem {
  type: DrawElement['type'];
  label: string;
  keywords: string;
  preview: React.ReactNode;
}

interface StencilCategory {
  id: string;
  title: string;
  items: StencilItem[];
}

const MiniSvg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg viewBox="0 0 36 26" className="w-8 h-6 stroke-current fill-transparent" strokeWidth="1.8">
    {children}
  </svg>
);

const CATEGORIES: StencilCategory[] = [
  {
    id: 'flowchart',
    title: 'Flowchart',
    items: [
      {
        type: 'rect',
        label: 'Process',
        keywords: 'process box rectangle step',
        preview: (
          <MiniSvg>
            <rect x="3" y="4" width="30" height="18" className="fill-pink-500/10" />
          </MiniSvg>
        ),
      },
      {
        type: 'rounded-rect',
        label: 'Service / Card',
        keywords: 'rounded card module api',
        preview: (
          <MiniSvg>
            <rect x="3" y="4" width="30" height="18" rx="5" className="fill-pink-500/10" />
          </MiniSvg>
        ),
      },
      {
        type: 'diamond',
        label: 'Decision',
        keywords: 'decision if condition branch diamond',
        preview: (
          <MiniSvg>
            <polygon points="18,2 34,13 18,24 2,13" className="fill-amber-500/15" />
          </MiniSvg>
        ),
      },
      {
        type: 'ellipse',
        label: 'Start / End',
        keywords: 'circle oval terminator start end',
        preview: (
          <MiniSvg>
            <ellipse cx="18" cy="13" rx="14" ry="9" className="fill-emerald-500/15" />
          </MiniSvg>
        ),
      },
      {
        type: 'parallelogram',
        label: 'Input / Output',
        keywords: 'io data parallelogram input output',
        preview: (
          <MiniSvg>
            <polygon points="8,4 33,4 28,22 3,22" className="fill-blue-500/10" />
          </MiniSvg>
        ),
      },
      {
        type: 'hexagon',
        label: 'Gateway / Prep',
        keywords: 'hexagon gateway preparation loop',
        preview: (
          <MiniSvg>
            <polygon points="9,4 27,4 34,13 27,22 9,22 2,13" className="fill-purple-500/15" />
          </MiniSvg>
        ),
      },
    ],
  },
  {
    id: 'cloud',
    title: 'Cloud & Architecture',
    items: [
      {
        type: 'cylinder',
        label: 'Database',
        keywords: 'db database sql postgres redis storage cylinder',
        preview: (
          <MiniSvg>
            <path d="M6,7 A12,3.5 0 1,1 30,7 L30,20 A12,3.5 0 1,1 6,20 Z" className="fill-emerald-500/15" />
            <path d="M6,7 A12,3.5 0 0,0 30,7" />
          </MiniSvg>
        ),
      },
      {
        type: 'cloud',
        label: 'Cloud Network',
        keywords: 'cloud internet aws gcp cdn waf',
        preview: (
          <MiniSvg>
            <path
              d="M10,21 C5,21 3,17 5,13 C5,9 9,6 13,7 C16,3 22,3 26,6 C30,6 33,10 32,14 C34,17 32,21 27,21 Z"
              className="fill-pink-500/10"
            />
          </MiniSvg>
        ),
      },
      {
        type: 'actor',
        label: 'User Actor',
        keywords: 'actor user person client uml',
        preview: <User className="h-5 w-5" />,
      },
      {
        type: 'frame',
        label: 'VPC / Frame',
        keywords: 'frame container group zone vpc subnet',
        preview: <BoxSelect className="h-5 w-5 stroke-dashed" />,
      },
    ],
  },
  {
    id: 'annotations',
    title: 'Notes & Tools',
    items: [
      {
        type: 'sticky',
        label: 'Sticky Note',
        keywords: 'sticky note brainstorm postit',
        preview: <StickyNote className="h-5 w-5 text-amber-500" />,
      },
      {
        type: 'text',
        label: 'Text Label',
        keywords: 'text heading label title',
        preview: <Type className="h-5 w-5" />,
      },
    ],
  },
];

export const MasterDrawShapesSidebar: React.FC = () => {
  const {
    showShapesSidebar,
    toggleShapesSidebar,
    createShapeAt,
    setActiveTool,
    activeTool,
    setIsQuickFlowModalOpen,
    panX,
    panY,
    zoom,
  } = useMasterDrawStore();

  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  if (!showShapesSidebar) return null;

  const q = query.trim().toLowerCase();

  const handleInsertCentered = (type: DrawElement['type']) => {
    const worldX = Math.round((460 - panX) / zoom);
    const worldY = Math.round((260 - panY) / zoom);
    createShapeAt(type, worldX, worldY);
    setActiveTool('select');
  };

  return (
    <aside className="w-60 border-r border-border bg-card/95 backdrop-blur-sm flex flex-col shrink-0 select-none z-20">
      {/* Header + Search */}
      <div className="p-2.5 border-b border-border/60 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Shapes & Stencils
          </span>
          <button
            type="button"
            onClick={toggleShapesSidebar}
            className="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            title="Hide Stencils Panel"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shapes (e.g. db, cloud)..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      {/* Quick Action Tools */}
      <div className="px-2.5 py-2 border-b border-border/60 grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setActiveTool('connector')}
          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
            activeTool === 'connector'
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-secondary/40 hover:bg-secondary border-transparent text-foreground'
          }`}
          title="Smart Anchor Connector (C)"
        >
          <ArrowUpRight className="h-3.5 w-3.5 mb-0.5" />
          <span>Connect</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('freehand')}
          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
            activeTool === 'freehand'
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-secondary/40 hover:bg-secondary border-transparent text-foreground'
          }`}
          title="Freehand Ink Pen (P)"
        >
          <Pencil className="h-3.5 w-3.5 mb-0.5" />
          <span>Sketch</span>
        </button>
        <button
          type="button"
          onClick={() => setIsQuickFlowModalOpen(true)}
          className="flex flex-col items-center justify-center py-1.5 px-1 rounded-lg text-[10px] font-medium bg-pink-500/10 hover:bg-pink-500/20 text-pink-600 dark:text-pink-400 border border-pink-500/25 transition-colors cursor-pointer"
          title="Generate Diagram from Text Syntax"
        >
          <Sparkles className="h-3.5 w-3.5 mb-0.5" />
          <span>Flow Text</span>
        </button>
      </div>

      {/* Categories List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {CATEGORIES.map((cat) => {
          const items = cat.items.filter(
            (i) => !q || i.label.toLowerCase().includes(q) || i.keywords.includes(q)
          );
          if (items.length === 0) return null;
          const isClosed = collapsed[cat.id] && !q;

          return (
            <div key={cat.id} className="space-y-1">
              <button
                type="button"
                onClick={() => setCollapsed((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))}
                className="w-full flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span>{cat.title}</span>
                {isClosed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              {!isClosed && (
                <div className="grid grid-cols-2 gap-1.5">
                  {items.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-master-draw-shape', item.type);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => handleInsertCentered(item.type)}
                      className="flex flex-col items-center justify-center gap-1 p-2 rounded-xl border border-border/60 bg-background/80 hover:border-primary/60 hover:bg-primary/5 text-foreground transition-all cursor-grab active:cursor-grabbing group"
                      title={`Click or drag ${item.label} onto canvas`}
                    >
                      <div className="text-foreground/80 group-hover:text-primary transition-colors">
                        {item.preview}
                      </div>
                      <span className="text-[10px] font-medium truncate w-full text-center">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Tip */}
      <div className="px-3 py-2 border-t border-border/60 text-[10px] text-muted-foreground bg-secondary/20">
        Tip: Drag shapes onto canvas or press <kbd className="px-1 py-0.5 rounded bg-secondary font-mono">C</kbd> to connect ports.
      </div>
    </aside>
  );
};
