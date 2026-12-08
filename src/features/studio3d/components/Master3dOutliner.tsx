import React, { useMemo, useState } from 'react';
import {
  Box,
  Camera,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Folder,
  Lightbulb,
  Lock,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useMaster3dStore } from '../stores/useMaster3dStore';
import { SceneNode } from '../types';

export const Master3dOutliner: React.FC = () => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const nodes = useMaster3dStore((s) => s.nodes);
  const selectedId = useMaster3dStore((s) => s.selectedId);
  const selectNode = useMaster3dStore((s) => s.selectNode);
  const updateNode = useMaster3dStore((s) => s.updateNode);
  const duplicateSelected = useMaster3dStore((s) => s.duplicateSelected);
  const deleteSelected = useMaster3dStore((s) => s.deleteSelected);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? nodes.filter((n) => n.name.toLowerCase().includes(q)) : nodes;
    const map = new Map<string, SceneNode[]>();
    for (const node of filtered) {
      const col = node.collection || 'Scene Collection';
      if (!map.has(col)) map.set(col, []);
      map.get(col)!.push(node);
    }
    return Array.from(map.entries());
  }, [nodes, query]);

  const getIcon = (node: SceneNode) => {
    switch (node.kind) {
      case 'light':
        return <Lightbulb className="h-3.5 w-3.5 text-amber-300 shrink-0" />;
      case 'camera':
        return <Camera className="h-3.5 w-3.5 text-sky-400 shrink-0" />;
      case 'empty':
        return <Crosshair className="h-3.5 w-3.5 text-slate-400 shrink-0" />;
      default:
        return <Box className="h-3.5 w-3.5 text-[#f97316] shrink-0" />;
    }
  };

  const commitRename = (id: string) => {
    const cleaned = draftName.trim();
    if (cleaned) updateNode(id, { name: cleaned }, true);
    setEditingId(null);
  };

  return (
    <aside className="flex w-48 xl:w-56 shrink-0 flex-col border-r border-[#121418] bg-[#202229] text-xs text-slate-200 select-none">
      <div className="flex items-center justify-between border-b border-[#16181d] px-3 py-2">
        <span className="font-semibold text-[11px] uppercase tracking-wider text-slate-300">
          Outliner
        </span>
        <span className="rounded bg-[#2b2f3a] px-1.5 py-0.5 text-[10px] text-slate-400">
          {nodes.length}
        </span>
      </div>

      {/* Filter Bar */}
      <div className="p-2 border-b border-[#16181d]">
        <div className="flex items-center gap-1.5 rounded bg-[#16181d] px-2 py-1 border border-[#2d313c]">
          <Search className="h-3 w-3 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter objects..."
            className="w-full bg-transparent text-[11px] text-slate-200 placeholder-slate-500 outline-none"
          />
        </div>
      </div>

      {/* Collections Tree */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-2">
        {grouped.map(([collection, items]) => (
          <div key={collection}>
            <div className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-slate-400">
              <Folder className="h-3.5 w-3.5 text-amber-400/80" />
              <span className="truncate">{collection}</span>
            </div>
            <div className="mt-0.5 space-y-0.5 pl-2">
              {items.map((node) => {
                const isSelected = node.id === selectedId;
                return (
                  <div
                    key={node.id}
                    onClick={() => selectNode(node.id)}
                    onDoubleClick={() => {
                      setEditingId(node.id);
                      setDraftName(node.name);
                    }}
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#f97316]/20 text-white border border-[#f97316]/50'
                        : 'hover:bg-[#2a2d37] text-slate-300 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {getIcon(node)}
                      {editingId === node.id ? (
                        <input
                          autoFocus
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onBlur={() => commitRename(node.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(node.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="w-full rounded bg-[#14161b] px-1 text-[11px] text-white outline-none border border-[#f97316]"
                        />
                      ) : (
                        <span className={`truncate text-[11px] ${!node.visible ? 'opacity-40 line-through' : ''}`}>
                          {node.name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 opacity-80">
                      <button
                        title={node.visible ? 'Hide' : 'Show'}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateNode(node.id, { visible: !node.visible });
                        }}
                        className="rounded p-0.5 hover:bg-[#383d4a]"
                      >
                        {node.visible ? (
                          <Eye className="h-3 w-3 text-slate-300" />
                        ) : (
                          <EyeOff className="h-3 w-3 text-slate-500" />
                        )}
                      </button>
                      <button
                        title={node.locked ? 'Unlock' : 'Lock'}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateNode(node.id, { locked: !node.locked });
                        }}
                        className="rounded p-0.5 hover:bg-[#383d4a]"
                      >
                        {node.locked ? (
                          <Lock className="h-3 w-3 text-amber-400" />
                        ) : (
                          <Unlock className="h-3 w-3 text-slate-500 opacity-0 group-hover:opacity-100" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {grouped.length === 0 && (
          <p className="px-2 py-4 text-center text-[11px] text-slate-500">
            No objects match filter.
          </p>
        )}
      </div>

      {/* Bottom Selected Quick Actions */}
      <div className="flex items-center justify-between border-t border-[#16181d] bg-[#1a1c22] px-2.5 py-2">
        <button
          disabled={!selectedId}
          onClick={duplicateSelected}
          title="Duplicate Selected (Shift+D)"
          className="flex items-center gap-1 rounded bg-[#2a2e38] px-2 py-1 text-[11px] hover:bg-[#363b48] disabled:opacity-40 transition"
        >
          <Copy className="h-3 w-3" /> Duplicate
        </button>
        <button
          disabled={!selectedId}
          onClick={deleteSelected}
          title="Delete Selected (X)"
          className="flex items-center gap-1 rounded bg-rose-950/50 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-900/70 disabled:opacity-40 transition"
        >
          <Trash2 className="h-3 w-3" /> Delete
        </button>
      </div>
    </aside>
  );
};
