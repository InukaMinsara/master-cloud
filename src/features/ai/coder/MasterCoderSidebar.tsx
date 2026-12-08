/**
 * src/features/ai/coder/MasterCoderSidebar.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — SESSIONS & PROJECT CONTEXT SIDEBAR
 * Manages coding session history, attached code files, and tri-family provider health.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  Code2,
  Search,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  FileCode,
  Shield,
  Layers,
  Terminal,
} from 'lucide-react';
import { useMasterCoderStore } from './useMasterCoderStore';
import { Button } from '@/components/ui/button';

export function MasterCoderSidebar() {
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
    attachedFiles,
    removeAttachedFile,
  } = useMasterCoderStore();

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
      {/* Top Action */}
      <div className="p-3 border-b border-border/80 flex flex-col gap-2">
        <Button
          onClick={newConversation}
          variant="outline"
          className="w-full justify-start gap-2 h-9 rounded-xl border-cyan-500/30 hover:border-cyan-500/60 text-xs font-semibold hover:bg-cyan-500/10 text-foreground"
        >
          <Plus className="w-4 h-4 text-cyan-500" />
          <span>New Coding Session</span>
        </Button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search code sessions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-accent/40 border border-border/70 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
        </div>
      </div>

      {/* Project Attached Files (if any) */}
      {attachedFiles.length > 0 && (
        <div className="p-2 border-b border-border/60 bg-accent/20">
          <span className="text-[10px] font-bold text-muted-foreground tracking-wider uppercase px-2 mb-1 block">
            Project Files ({attachedFiles.length})
          </span>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {attachedFiles.map((file) => (
              <div
                key={file.name}
                className="flex items-center justify-between px-2 py-1 rounded-lg bg-background/60 border border-border text-[11px]"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <FileCode className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </div>
                <button
                  onClick={() => removeAttachedFile(file.name)}
                  className="text-muted-foreground hover:text-red-500 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase flex items-center justify-between">
          <span>Coding Sessions ({filteredConversations.length})</span>
          {conversations.length > 1 && (
            <button
              onClick={clearAllConversations}
              title="Clear all coding history"
              className="hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        {filteredConversations.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            No coding sessions found.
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
                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-semibold'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Code2 className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-cyan-500' : 'text-muted-foreground'}`} />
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
                      className="bg-background border border-cyan-500/40 rounded px-1.5 py-0.5 text-xs w-full text-foreground focus:outline-none"
                    />
                  ) : (
                    <span className="truncate">{conv.title}</span>
                  )}
                </div>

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

      {/* Tri-Family Provider Ecosystem Card */}
      <div className="p-3 border-t border-border/80 bg-background/50 text-[11px] space-y-2">
        <div className="flex items-center justify-between text-muted-foreground font-semibold">
          <div className="flex items-center gap-1.5 text-cyan-500">
            <Terminal className="w-3.5 h-3.5" />
            <span>Tri-Family Engines</span>
          </div>
          <span className="text-[10px] text-emerald-500 font-mono">CONNECTED</span>
        </div>

        <div className="bg-accent/40 rounded-xl p-2 space-y-1.5 text-[10px] text-muted-foreground">
          <div className="flex justify-between items-center">
            <span>Anthropic Claude:</span>
            <span className="text-emerald-500 font-bold">200k Context</span>
          </div>
          <div className="flex justify-between items-center">
            <span>Google Gemini:</span>
            <span className="text-emerald-500 font-bold">Up to 2M Context</span>
          </div>
          <div className="flex justify-between items-center">
            <span>OpenAI GPT:</span>
            <span className="text-emerald-500 font-bold">400k Context</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
