/**
 * src/features/ai/fast/MasterFastChatArea.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — CHAT AREA & SPEED WELCOME EXPERIENCE
 * High-velocity message stream with auto-scroll and speed performance metrics.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useRef, useEffect } from 'react';
import { Zap, Gauge, Flame, Sparkles } from 'lucide-react';
import { useMasterFastStore } from './useMasterFastStore';
import { MasterFastMessageBubble } from './MasterFastMessageBubble';

export function MasterFastChatArea() {
  const {
    getActiveConversation,
    regenerateLastMessage,
    isStreaming,
    lastError,
    sendMessage,
    models,
    selectedModelId,
  } = useMasterFastStore();

  const scrollBottomRef = useRef<HTMLDivElement>(null);
  const activeConv = getActiveConversation();
  const messages = activeConv?.messages || [];
  const currentModel = models.find((m) => m.id === selectedModelId) || models[0];

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white shadow-xl shadow-orange-500/25 mb-4 animate-bounce">
          <Zap className="w-8 h-8 fill-white" />
        </div>

        <h2 className="text-2xl font-black tracking-tight text-foreground mb-1">
          MASTER FAST
        </h2>
        <p className="text-sm text-muted-foreground max-w-md mb-6 leading-relaxed">
          Groq LPU hardware-accelerated intelligence designed for sub-second generation
          and instant conversational execution.
        </p>

        {/* Speed Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl w-full mb-8">
          <div className="p-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 text-left">
            <Gauge className="w-4 h-4 text-orange-500 mb-1.5" />
            <div className="font-bold text-xs text-foreground">~1,150 tok/s</div>
            <div className="text-[11px] text-muted-foreground">World-record throughput</div>
          </div>
          <div className="p-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 text-left">
            <Flame className="w-4 h-4 text-orange-500 mb-1.5" />
            <div className="font-bold text-xs text-foreground">~160ms TTFT</div>
            <div className="text-[11px] text-muted-foreground">Instantaneous first token</div>
          </div>
          <div className="p-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 text-left">
            <Sparkles className="w-4 h-4 text-orange-500 mb-1.5" />
            <div className="font-bold text-xs text-foreground">Active Model</div>
            <div className="text-[11px] text-orange-500 truncate font-semibold">{currentModel?.name}</div>
          </div>
        </div>

        {/* Starter Prompts */}
        <div className="flex flex-col gap-2 max-w-md w-full text-left">
          <span className="text-[11px] font-bold text-muted-foreground tracking-wider uppercase px-1">
            Instant Starters
          </span>
          {[
            'Explain how Groq LPUs achieve 1,000+ tokens/sec in simple terms.',
            'Write a Python script to find duplicate files in a directory.',
            'Give me 5 punchy marketing taglines for an enterprise cloud drive.',
          ].map((prompt, i) => (
            <button
              key={i}
              onClick={() => sendMessage(prompt)}
              className="text-xs p-3 rounded-xl border border-border/80 hover:border-orange-500/40 bg-card/60 hover:bg-orange-500/5 text-foreground transition-all flex items-center justify-between group text-left"
            >
              <span>{prompt}</span>
              <Zap className="w-3.5 h-3.5 text-orange-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto py-4 space-y-1">
      {messages.map((msg, idx) => (
        <MasterFastMessageBubble
          key={msg.id || idx}
          message={msg}
          isLast={idx === messages.length - 1}
          onRegenerate={regenerateLastMessage}
        />
      ))}

      {isStreaming && (
        <div className="flex items-center gap-2 px-6 py-2 text-xs text-orange-500 font-mono animate-pulse">
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>Generating at high velocity...</span>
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
