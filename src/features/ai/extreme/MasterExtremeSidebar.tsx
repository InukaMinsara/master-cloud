/**
 * src/features/ai/extreme/MasterExtremeSidebar.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — Sidebar with Session Management & 10-Provider Network Matrix
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  MessageSquare,
  Search,
  Trash2,
  Edit2,
  Check,
  X,
  Radio,
  Server,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useMasterExtremeStore } from './useMasterExtremeStore';

export const MasterExtremeSidebar: React.FC = () => {
  const {
    conversations,
    activeConversationId,
    selectConversation,
    renameConversation,
    deleteConversation,
    clearAllConversations,
    searchQuery,
    setSearchQuery,
    allModels,
  } = useMasterExtremeStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const filteredConversations = conversations.filter((c) =>
    (c.title || 'Untitled Session').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const startRename = (id: string, currentTitle: string) => {
    setEditingId(id);
    setEditTitle(currentTitle);
  };

  const saveRename = (id: string) => {
    if (editTitle.trim()) {
      renameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  // Group models by provider for network matrix
  const providerStats = allModels.reduce((acc: Record<string, number>, m) => {
    const p = m.provider || 'unknown';
    acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});

  const providersList = [
    { name: 'Groq', key: 'groq', color: 'text-orange-400' },
    { name: 'Gemini', key: 'gemini', color: 'text-blue-400' },
    { name: 'NVIDIA NIM', key: 'nvidia', color: 'text-emerald-400' },
    { name: 'Claude / Abhibots', key: 'abhibots', color: 'text-amber-400' },
    { name: 'xKiro (Cohere/Mistral)', key: 'xkiro', color: 'text-cyan-400' },
    { name: 'OpenRouter', key: 'openrouter', color: 'text-indigo-400' },
    { name: 'UnoRouter', key: 'unorouter', color: 'text-purple-400' },
    { name: 'Pollinations AI', key: 'pollinations', color: 'text-pink-400' },
    { name: 'ExperientialLabs', key: 'experiential', color: 'text-teal-400' },
    { name: 'APmix Router', key: 'apmix', color: 'text-violet-400' },
  ];

  return (
    <aside className="flex h-full w-72 flex-col border-r border-purple-500/20 bg-zinc-950/95 backdrop-blur-xl">
      {/* Search Header */}
      <div className="p-3 border-b border-white/5">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            placeholder="Search extreme sessions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-zinc-900 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-purple-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-purple-400/80">
          <span>Orchestration History</span>
          {conversations.length > 1 && (
            <button
              onClick={clearAllConversations}
              className="text-[10px] text-zinc-500 hover:text-red-400 transition-colors"
              title="Clear all sessions"
            >
              Clear
            </button>
          )}
        </div>

        {filteredConversations.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-600">
            No sessions match search.
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                onClick={() => !isEditing && selectConversation(conv.id)}
                className={`group relative flex items-center justify-between rounded-lg px-2.5 py-2 text-xs cursor-pointer transition-all ${
                  isActive
                    ? 'bg-purple-950/40 border border-purple-500/40 text-purple-100 shadow-sm'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                }`}
              >
                {isEditing ? (
                  <div className="flex w-full items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveRename(conv.id)}
                      className="w-full rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                      autoFocus
                    />
                    <button
                      onClick={() => saveRename(conv.id)}
                      className="text-emerald-400 hover:text-emerald-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-zinc-400 hover:text-zinc-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 truncate pr-2">
                      <MessageSquare className={`h-3.5 w-3.5 flex-shrink-0 ${isActive ? 'text-purple-400' : 'text-zinc-600'}`} />
                      <span className="truncate font-medium">{conv.title || 'Untitled Session'}</span>
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          startRename(conv.id, conv.title || 'Untitled Session');
                        }}
                        className="p-1 text-zinc-500 hover:text-purple-400 transition-colors"
                        title="Rename"
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                      {conversations.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteConversation(conv.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-red-400 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 10-Provider Connection Matrix Card */}
      <div className="p-3 border-t border-purple-500/20 bg-zinc-900/40">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
            <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
            <span>10-Provider Grid</span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500">
            {allModels.length} models live
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          {providersList.map((p) => {
            const count = providerStats[p.key] || 0;
            return (
              <div
                key={p.key}
                className="flex items-center justify-between rounded bg-zinc-950/60 px-2 py-1 border border-white/5"
              >
                <span className={`truncate font-medium ${p.color}`}>{p.name}</span>
                <span className="font-mono text-[10px] text-zinc-400 ml-1">
                  {count > 0 ? `${count}` : '•'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
