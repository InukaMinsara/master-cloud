/**
 * src/features/ai/fast/MasterFastSidebar.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — CONVERSATION HISTORY & ENGINE TELEMETRY SIDEBAR
 * Isolated history storage for MASTER FAST chats with rename, delete,
 * search filter, and Groq LPU rate-limit status.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  MessageSquare,
  Search,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Zap,
  Activity,
  Cpu,
} from 'lucide-react';
import { useMasterFastStore } from './useMasterFastStore';
import { Button } from '@/components/ui/button';

export function MasterFastSidebar() {
  const {
    conversations,
    activeConversationId,
    selectConversation,
    newConversation,
    renameConversation,
    deleteConversation,
    clearAllConversations,
    searchQuery,
    setSearchQuery,
    rateLimits,
  } = useMasterFastStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const filteredConversations = conversations.filter(
    (c) =>
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.messages.some((m) => m.content.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const startRename = (id: string, currentTitle: string) => {
    setEditingId(id);
    setEditTitle(currentTitle);
  };

  const submitRename = (id: string) => {
    if (editTitle.trim()) {
      renameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <aside className="w-64 border-r border-border/80 bg-card/40 backdrop-blur-md flex flex-col h-full shrink-0 select-none hidden md:flex">
      {/* Top Action: New Chat & Search */}
      <div className="p-3 border-b border-border/80 flex flex-col gap-2">
        <Button
          onClick={newConversation}
          variant="outline"
          className="w-full justify-start gap-2 h-9 rounded-xl border-orange-500/30 hover:border-orange-500/60 text-xs font-semibold hover:bg-orange-500/10 text-foreground"
        >
          <Plus className="w-4 h-4 text-orange-500" />
          <span>Start Fast Chat</span>
        </Button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search fast history..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-accent/40 border border-border/70 focus:outline-none focus:ring-1 focus:ring-orange-500"
          />
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase flex items-center justify-between">
          <span>Fast Sessions ({filteredConversations.length})</span>
          {conversations.length > 1 && (
            <button
              onClick={clearAllConversations}
              title="Clear all Fast history"
              className="hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        {filteredConversations.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            No conversations found.
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                onClick={() => selectConversation(conv.id)}
                className={`group flex items-center justify-between px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-all ${
                  isActive
                    ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 font-semibold'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Zap className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-orange-500' : 'text-muted-foreground'}`} />
                  {isEditing ? (
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitRename(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      className="bg-background border border-orange-500/40 rounded px-1.5 py-0.5 text-xs w-full text-foreground focus:outline-none"
                    />
                  ) : (
                    <span className="truncate">{conv.title}</span>
                  )}
                </div>

                {/* Edit & Delete Controls */}
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-1">
                  {isEditing ? (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          submitRename(conv.id);
                        }}
                        className="p-1 hover:text-emerald-500"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(null);
                        }}
                        className="p-1 hover:text-muted-foreground"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          startRename(conv.id, conv.title);
                        }}
                        title="Rename"
                        className="p-1 hover:text-foreground"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteConversation(conv.id);
                        }}
                        title="Delete"
                        className="p-1 hover:text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Groq LPU Hardware Telemetry Card */}
      <div className="p-3 border-t border-border/80 bg-background/50 text-[11px] space-y-2">
        <div className="flex items-center justify-between text-muted-foreground font-semibold">
          <div className="flex items-center gap-1.5 text-orange-500">
            <Cpu className="w-3.5 h-3.5" />
            <span>Groq LPU Engine</span>
          </div>
          <span className="text-[10px] text-emerald-500 font-mono">ONLINE</span>
        </div>

        <div className="bg-accent/40 rounded-xl p-2.5 space-y-1.5 text-muted-foreground text-[10px]">
          <div className="flex justify-between">
            <span>Hardware Peak:</span>
            <span className="font-mono font-bold text-foreground">1,150 tok/s</span>
          </div>
          <div className="flex justify-between">
            <span>TPM Limit:</span>
            <span className="font-mono text-foreground">{rateLimits?.tpmLimit.toLocaleString()} tokens</span>
          </div>
          <div className="flex justify-between">
            <span>RPM Limit:</span>
            <span className="font-mono text-foreground">{rateLimits?.rpmLimit} req/min</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
