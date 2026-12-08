/**
 * src/features/ai/extreme/MasterExtremeMultiModelView.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — Multi-Model Comparison & Unified Synthesis View
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  Layers,
  Sparkles,
  Copy,
  Check,
  Clock,
  CheckCircle2,
  AlertCircle,
  Wand2,
  RefreshCw,
} from 'lucide-react';
import { useMasterExtremeStore } from './useMasterExtremeStore';
import { MasterAi2Markdown } from '../components/MasterAi2Markdown';

export const MasterExtremeMultiModelView: React.FC = () => {
  const {
    multiModelResults,
    synthesizedResult,
    isSynthesizing,
    synthesizeMultiResults,
  } = useMasterExtremeStore();

  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedSynthesis, setCopiedSynthesis] = useState(false);

  const copyToClipboard = (text: string, index?: number) => {
    navigator.clipboard.writeText(text);
    if (typeof index === 'number') {
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } else {
      setCopiedSynthesis(true);
      setTimeout(() => setCopiedSynthesis(false), 2000);
    }
  };

  if (multiModelResults.length === 0) return null;

  return (
    <div className="space-y-4 my-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/30 bg-purple-950/20 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-purple-400" />
          <h3 className="text-xs font-semibold text-purple-200">
            Multi-Model Orchestration Results ({multiModelResults.length} Models)
          </h3>
        </div>

        <button
          onClick={synthesizeMultiResults}
          disabled={isSynthesizing}
          className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 via-indigo-600 to-emerald-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-purple-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
        >
          {isSynthesizing ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Synthesizing Master Solution...</span>
            </>
          ) : (
            <>
              <Wand2 className="h-3.5 w-3.5" />
              <span>Synthesize Best Solution</span>
            </>
          )}
        </button>
      </div>

      {/* Synthesized Result Card (if generated) */}
      {synthesizedResult && (
        <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/30 via-zinc-950 to-zinc-950 p-4 shadow-xl shadow-emerald-950/30">
          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2 mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Consolidated Synthesis
              </h4>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                Master Consensus
              </span>
            </div>
            <button
              onClick={() => copyToClipboard(synthesizedResult)}
              className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-emerald-300 transition-colors"
            >
              {copiedSynthesis ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Synthesis</span>
                </>
              )}
            </button>
          </div>

          <div className="max-w-none text-zinc-200">
            <MasterAi2Markdown content={synthesizedResult} />
          </div>
        </div>
      )}

      {/* Grid of Individual Model Outputs */}
      <div className={`grid gap-3 ${multiModelResults.length === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
        {multiModelResults.map((res, idx) => (
          <div
            key={res.modelId + idx}
            className="flex flex-col rounded-xl border border-white/10 bg-zinc-900/60 p-3 shadow-md backdrop-blur-md"
          >
            {/* Model Card Header */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-2">
              <div className="truncate pr-2">
                <p className="truncate text-xs font-bold text-white">{res.modelName || res.modelId}</p>
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="font-semibold uppercase text-purple-400">{res.provider}</span>
                  <span className="text-zinc-600">•</span>
                  <span className="flex items-center gap-0.5 text-zinc-400 font-mono">
                    <Clock className="h-2.5 w-2.5" />
                    {res.latencyMs}ms
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {res.success ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                )}
                <button
                  onClick={() => copyToClipboard(res.content, idx)}
                  className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-white transition-colors"
                  title="Copy response"
                >
                  {copiedIndex === idx ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto max-h-96 text-xs text-zinc-300 leading-relaxed font-sans">
              <MasterAi2Markdown content={res.content} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
