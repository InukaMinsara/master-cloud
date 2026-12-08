/**
 * src/features/ai/extreme/MasterExtremeChatArea.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — Conversation Stream & Multi-Model Orchestration Arena
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useRef, useEffect } from 'react';
import {
  Cpu,
  Sparkles,
  Layers,
  Award,
  Sliders,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useMasterExtremeStore } from './useMasterExtremeStore';
import { MasterExtremeMessageBubble } from './MasterExtremeMessageBubble';
import { MasterExtremeMultiModelView } from './MasterExtremeMultiModelView';

export const MasterExtremeChatArea: React.FC = () => {
  const {
    getActiveConversation,
    sendExtremeMessage,
    isStreaming,
    multiModelResults,
    allModels,
    currentMode,
    setMode,
  } = useMasterExtremeStore();

  const activeConv = getActiveConversation();
  const messages = activeConv?.messages || [];
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming, multiModelResults]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center">
        <div className="max-w-2xl w-full text-center space-y-6">
          {/* Welcome Icon */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-emerald-400 p-0.5 shadow-2xl shadow-purple-500/30">
            <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-zinc-950">
              <Cpu className="h-8 w-8 text-purple-400" />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              MASTER EXTREME
            </h2>
            <p className="text-sm text-zinc-400 max-w-lg mx-auto">
              Unified intelligence across 10 connected providers. Auto-routing, multi-model parallel execution, and consensus synthesis.
            </p>
          </div>

          {/* Mode Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            <button
              onClick={() => setMode('auto')}
              className={`rounded-xl border p-3 transition-all ${
                currentMode === 'auto'
                  ? 'border-purple-500/50 bg-purple-950/30 shadow-lg shadow-purple-950/50'
                  : 'border-white/10 bg-zinc-900/60 hover:bg-zinc-900'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Sparkles className="h-4 w-4 text-purple-400" />
                <span className="text-xs font-bold text-white">Auto Mode</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-normal">
                Analyzes query complexity & routes to optimal provider automatically.
              </p>
            </button>

            <button
              onClick={() => setMode('multi')}
              className={`rounded-xl border p-3 transition-all ${
                currentMode === 'multi'
                  ? 'border-indigo-500/50 bg-indigo-950/30 shadow-lg shadow-indigo-950/50'
                  : 'border-white/10 bg-zinc-900/60 hover:bg-zinc-900'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Layers className="h-4 w-4 text-indigo-400" />
                <span className="text-xs font-bold text-white">Multi-Model</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-normal">
                Dispatches your prompt concurrently to multiple providers & synthesizes.
              </p>
            </button>

            <button
              onClick={() => setMode('expert')}
              className={`rounded-xl border p-3 transition-all ${
                currentMode === 'expert'
                  ? 'border-emerald-500/50 bg-emerald-950/30 shadow-lg shadow-emerald-950/50'
                  : 'border-white/10 bg-zinc-900/60 hover:bg-zinc-900'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Award className="h-4 w-4 text-emerald-400" />
                <span className="text-xs font-bold text-white">Expert Mode</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-normal">
                Targeted deep intelligence for Reasoning, Coding, Analysis, and Writing.
              </p>
            </button>
          </div>

          {/* Quick Starter Prompts */}
          <div className="space-y-2 text-left pt-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 px-1">
              Example Orchestration Commands
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                'Compare multi-tenant database partitioning strategies for 10M active users.',
                'Explain how transformer attention scales with sequence length and hardware bounds.',
                'Critique zero-knowledge rollups vs optimistic rollups in decentralized networks.',
                'Synthesize an architectural blueprint for a real-time reactive streaming engine.',
              ].map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => sendExtremeMessage(prompt)}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-zinc-900/40 p-3 text-left text-xs text-zinc-300 hover:border-purple-500/30 hover:bg-purple-950/20 hover:text-white transition-all group"
                >
                  <span className="line-clamp-2 pr-2">{prompt}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-600 group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl py-4 space-y-1">
        {messages.map((msg, index) => (
          <MasterExtremeMessageBubble
            key={msg.id}
            message={msg}
            isLast={index === messages.length - 1}
          />
        ))}

        {/* Multi-Model Comparison Arena if active */}
        {multiModelResults.length > 0 && <MasterExtremeMultiModelView />}

        {/* Streaming Loading Indicator */}
        {isStreaming && (
          <div className="flex items-center gap-3 px-6 py-4 bg-purple-950/10 border-y border-purple-500/10 animate-pulse">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600 text-white">
              <Cpu className="h-4 w-4 animate-spin" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-purple-300">
                Orchestrating response across connected models...
              </p>
              <p className="text-[10px] text-zinc-500">
                Validating multi-provider latency and verifying synthesis
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
