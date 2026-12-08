/**
 * src/features/ai/extreme/MasterExtremeComposer.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — High-Bandwidth Multi-Provider Composer
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Square,
  Sparkles,
  Cpu,
  Layers,
  Award,
  Sliders,
} from 'lucide-react';
import { useMasterExtremeStore } from './useMasterExtremeStore';

const PROMPT_SUGGESTIONS = [
  'Compare architectural trade-offs between microservices and modular monoliths.',
  'Analyze quantum error correction thresholds in superconducting qubits.',
  'Explain raft consensus state machine replication with mathematical rigor.',
  'Design an event-driven high-throughput distributed message pipeline.',
];

export const MasterExtremeComposer: React.FC = () => {
  const {
    sendExtremeMessage,
    isStreaming,
    stopGeneration,
    currentMode,
  } = useMasterExtremeStore();

  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isStreaming) return;
    const textToSend = input.trim();
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    sendExtremeMessage(textToSend);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [input]);

  const modeBadge = {
    auto: { label: 'Auto Routing', icon: Sparkles, color: 'text-purple-400 border-purple-500/30 bg-purple-500/10' },
    best: { label: 'Best Model', icon: Award, color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
    multi: { label: 'Multi-Model Run', icon: Layers, color: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10' },
    expert: { label: 'Expert Mode', icon: Cpu, color: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10' },
    manual: { label: 'Manual Control', icon: Sliders, color: 'text-amber-400 border-amber-500/30 bg-amber-500/10' },
  }[currentMode];

  const ModeIcon = modeBadge.icon;

  return (
    <div className="flex-none p-4 border-t border-purple-500/20 bg-zinc-950/80 backdrop-blur-xl">
      <div className="mx-auto max-w-4xl space-y-2">
        {/* Quick Suggestion Pills */}
        <div className="hidden sm:flex flex-wrap items-center gap-1.5 pb-1">
          {PROMPT_SUGGESTIONS.map((prompt, i) => (
            <button
              key={i}
              onClick={() => {
                setInput(prompt);
                textareaRef.current?.focus();
              }}
              className="rounded-full border border-purple-500/20 bg-purple-950/20 px-2.5 py-1 text-[11px] text-zinc-400 hover:border-purple-500/40 hover:bg-purple-900/30 hover:text-purple-200 transition-all truncate max-w-xs"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="relative flex items-end gap-2 rounded-2xl border border-purple-500/30 bg-zinc-900/90 p-2 shadow-2xl shadow-purple-950/50 backdrop-blur-xl focus-within:border-purple-500 focus-within:ring-1 focus-within:ring-purple-500 transition-all"
        >
          {/* Active Mode Pill inside composer */}
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider mb-0.5 flex-shrink-0 select-none ${modeBadge.color}">
            <ModeIcon className="h-3 w-3" />
            <span>{modeBadge.label}</span>
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Command MASTER EXTREME across all 10 AI providers..."
            className="flex-1 max-h-44 resize-none bg-transparent px-2 py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none leading-relaxed"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={stopGeneration}
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-red-600/80 hover:bg-red-600 text-white shadow-lg transition-all"
              title="Stop Generation"
            >
              <Square className="h-4 w-4 fill-white" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-emerald-500 text-white shadow-lg shadow-purple-600/30 transition-all hover:scale-105 disabled:opacity-30 disabled:hover:scale-100"
              title="Send Command"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>

        <div className="flex items-center justify-between px-2 text-[10px] text-zinc-500">
          <span>Enterprise-grade multi-model orchestration • Shift + Enter for new line</span>
          <span>Zero fake models • Direct provider execution</span>
        </div>
      </div>
    </div>
  );
};
