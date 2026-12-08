/**
 * src/features/ai/coder/MasterCoderChatArea.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — CHAT AREA & CODING WELCOME EXPERIENCE
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useRef, useEffect } from 'react';
import { Code2, Users2, Sparkles, Terminal, Cpu, FileCode } from 'lucide-react';
import { useMasterCoderStore } from './useMasterCoderStore';
import { MasterCoderMessageBubble } from './MasterCoderMessageBubble';
import { MasterCoderTeamView } from './MasterCoderTeamView';

export function MasterCoderChatArea() {
  const {
    getActiveConversation,
    regenerateLastMessage,
    isStreaming,
    lastError,
    sendCodingMessage,
    isTeamMode,
    currentTeamResults,
    models,
    selectedModelId,
  } = useMasterCoderStore();

  const scrollBottomRef = useRef<HTMLDivElement>(null);
  const activeConv = getActiveConversation();
  const messages = activeConv?.messages || [];
  const currentModel = models.find((m) => m.id === selectedModelId) || models[0];

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming, currentTeamResults]);

  // If in Team Mode and we have team results, display the team comparison view
  if (isTeamMode && currentTeamResults.length > 0) {
    return <MasterCoderTeamView />;
  }

  if (messages.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-xl shadow-cyan-500/25 mb-4">
          <Code2 className="w-8 h-8" />
        </div>

        <h2 className="text-2xl font-black tracking-tight text-foreground mb-1">
          MASTER CODER
        </h2>
        <p className="text-sm text-muted-foreground max-w-lg mb-6 leading-relaxed">
          Tri-Family programming intelligence unifying Anthropic Claude, Google Gemini, and OpenAI GPT.
          Fullstack development, deep debugging, architecture design, and Coding Team multi-model comparison.
        </p>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl w-full mb-8">
          <div className="p-3.5 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 text-left">
            <Users2 className="w-4 h-4 text-cyan-500 mb-1.5" />
            <div className="font-bold text-xs text-foreground">Coding Team Mode</div>
            <div className="text-[11px] text-muted-foreground">Compare solutions across Claude, Gemini & GPT</div>
          </div>
          <div className="p-3.5 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 text-left">
            <Cpu className="w-4 h-4 text-cyan-500 mb-1.5" />
            <div className="font-bold text-xs text-foreground">Massive Context</div>
            <div className="text-[11px] text-muted-foreground">Up to 2M tokens for entire codebases</div>
          </div>
          <div className="p-3.5 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 text-left">
            <FileCode className="w-4 h-4 text-cyan-500 mb-1.5" />
            <div className="font-bold text-xs text-foreground">Active Engine</div>
            <div className="text-[11px] text-cyan-500 truncate font-semibold">{currentModel?.name}</div>
          </div>
        </div>

        {/* Coding Starters */}
        <div className="flex flex-col gap-2 max-w-lg w-full text-left">
          <span className="text-[11px] font-bold text-muted-foreground tracking-wider uppercase px-1">
            Coding Prompts
          </span>
          {[
            'Implement an LRU Cache in TypeScript with O(1) get and put operations.',
            'Design a PostgreSQL database schema for an enterprise cloud storage platform.',
            'Write a React custom hook for managing resilient WebSocket connections with backoff.',
          ].map((prompt, i) => (
            <button
              key={i}
              onClick={() => sendCodingMessage(prompt)}
              className="text-xs p-3 rounded-xl border border-border/80 hover:border-cyan-500/40 bg-card/60 hover:bg-cyan-500/5 text-foreground transition-all flex items-center justify-between group text-left font-mono"
            >
              <span className="truncate pr-2">{prompt}</span>
              <Terminal className="w-3.5 h-3.5 text-cyan-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto py-4 space-y-1">
      {messages.map((msg, idx) => (
        <MasterCoderMessageBubble
          key={msg.id || idx}
          message={msg}
          isLast={idx === messages.length - 1}
          onRegenerate={regenerateLastMessage}
        />
      ))}

      {isStreaming && (
        <div className="flex items-center gap-2 px-6 py-2 text-xs text-cyan-500 font-mono animate-pulse">
          <Code2 className="w-3.5 h-3.5 animate-spin" />
          <span>Generating clean code implementation...</span>
        </div>
      )}

      {lastError && (
        <div className="max-w-4xl mx-auto px-4 py-2">
          <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
            ⚠️ {lastError}
          </div>
        </div>
      )}

      <div ref={scrollBottomRef} />
    </div>
  );
}
