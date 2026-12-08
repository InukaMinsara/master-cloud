/**
 * src/features/ai/components/CodingTeamView.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — CODING TEAM MULTI-MODEL COMPARISON VIEW
 * Displays multi-model responses from Claude, Gemini, and GPT side-by-side or in
 * interactive tabs with latency telemetry, code copying, and solution synthesis.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import { Code2, Check, Copy, Sparkles, Clock, ArrowRightLeft, Cpu } from 'lucide-react';
import { MasterAi2Markdown } from './MasterAi2Markdown';
import { ModelFamilyLogo } from './ModelFamilyLogo';
import { toast } from 'sonner';

interface TeamResponseItem {
  modelId: string;
  modelName: string;
  content: string;
  latencyMs?: number;
  error?: string;
}

interface CodingTeamViewProps {
  teamResponses: TeamResponseItem[];
  synthesizedContent?: string;
  onSynthesize?: () => void;
  isSynthesizing?: boolean;
}

export function CodingTeamView({
  teamResponses,
  synthesizedContent,
  onSynthesize,
  isSynthesizing = false,
}: CodingTeamViewProps) {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [isSideBySide, setIsSideBySide] = useState<boolean>(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const activeResponse = teamResponses[activeTab] || teamResponses[0];

  const handleCopy = (content: string, idx: number) => {
    navigator.clipboard.writeText(content);
    setCopiedIdx(idx);
    toast.success('Code copied to clipboard!');
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  if (!teamResponses || teamResponses.length === 0) return null;

  return (
    <div className="space-y-3 my-2 w-full">
      {/* Header Bar */}
      <div className="flex items-center justify-between pb-2 border-b border-cyan-500/20">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30">
            <Code2 className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>Coding Team Results</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                {teamResponses.length} Models Evaluated
              </span>
            </div>
            <div className="text-[10px] text-zinc-400">
              Parallel execution across Claude, Gemini, and GPT coding engines
            </div>
          </div>
        </div>

        {/* View Controls: Tabs / Side-by-Side */}
        <div className="flex items-center gap-1.5">
          {teamResponses.length > 1 && (
            <button
              type="button"
              onClick={() => setIsSideBySide(!isSideBySide)}
              className={`px-2 py-1 rounded-lg text-[11px] font-mono border transition-colors flex items-center gap-1 cursor-pointer ${
                isSideBySide
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-white/[0.04] text-zinc-400 hover:text-white border-white/[0.08]'
              }`}
              title="Toggle side-by-side comparison"
            >
              <ArrowRightLeft className="w-3 h-3" />
              <span className="hidden sm:inline">{isSideBySide ? 'Tabbed View' : 'Side-by-Side'}</span>
            </button>
          )}

          {onSynthesize && !synthesizedContent && (
            <button
              type="button"
              onClick={onSynthesize}
              disabled={isSynthesizing}
              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-[11px] font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className={`w-3 h-3 ${isSynthesizing ? 'animate-spin' : ''}`} />
              <span>{isSynthesizing ? 'Synthesizing...' : 'Synthesize Best'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Side-by-Side Comparison Mode */}
      {isSideBySide ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {teamResponses.map((item, idx) => (
            <div
              key={item.modelId || idx}
              className="rounded-xl bg-zinc-900/80 border border-white/[0.08] p-3 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.06]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ModelFamilyLogo modelId={item.modelId} size={14} />
                    <span className="font-bold text-xs text-white truncate">{item.modelName}</span>
                  </div>
                  {item.latencyMs ? (
                    <span className="text-[10px] font-mono text-zinc-400 flex items-center gap-1 shrink-0">
                      <Clock className="w-2.5 h-2.5 text-zinc-500" />
                      {item.latencyMs}ms
                    </span>
                  ) : null}
                </div>
                <div className="text-xs overflow-y-auto max-h-80">
                  <MasterAi2Markdown content={item.content} />
                </div>
              </div>
              <div className="mt-2 pt-2 border-t border-white/[0.06] flex justify-end">
                <button
                  type="button"
                  onClick={() => handleCopy(item.content, idx)}
                  className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 flex items-center gap-1 cursor-pointer"
                >
                  {copiedIdx === idx ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                  <span>{copiedIdx === idx ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Tabbed View */
        <div className="space-y-2">
          {/* Tabs Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {teamResponses.map((item, idx) => (
              <button
                key={item.modelId || idx}
                type="button"
                onClick={() => setActiveTab(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === idx
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 font-bold shadow-sm'
                    : 'bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-white/[0.06]'
                }`}
              >
                <ModelFamilyLogo modelId={item.modelId} size={14} />
                <span>{item.modelName}</span>
                {item.latencyMs ? (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-white/[0.05] text-zinc-400">
                    {item.latencyMs}ms
                  </span>
                ) : null}
              </button>
            ))}

            {synthesizedContent && (
              <button
                type="button"
                onClick={() => setActiveTab(teamResponses.length)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === teamResponses.length
                    ? 'bg-purple-500/20 text-purple-200 border border-purple-500/40 font-bold shadow-sm'
                    : 'bg-white/[0.03] text-purple-400 hover:bg-purple-500/10 border border-purple-500/20'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>Synthesized Solution</span>
              </button>
            )}
          </div>

          {/* Active Tab Content */}
          <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-white/[0.08] relative">
            {activeTab === teamResponses.length && synthesizedContent ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-purple-500/20">
                  <div className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                    <span>Master Coder Unified Synthesis</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(synthesizedContent, 999)}
                    className="px-2 py-1 rounded-lg text-xs font-mono bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedIdx === 999 ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy Solution</span>
                  </button>
                </div>
                <MasterAi2Markdown content={synthesizedContent} />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-300 font-medium">
                    <span>Generated by {activeResponse.modelName}</span>
                    <span className="text-zinc-500 font-mono text-[10px]">({activeResponse.modelId})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeResponse.content, activeTab)}
                    className="px-2 py-1 rounded-lg text-xs font-mono bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedIdx === activeTab ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy Code</span>
                  </button>
                </div>
                <MasterAi2Markdown content={activeResponse.content} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
