/**
 * src/features/ai/coder/MasterCoderTeamView.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — CODING TEAM MULTI-MODEL COMPARISON & SYNTHESIS VIEW
 * Displays multi-column side-by-side code solutions from Claude, Gemini, and GPT,
 * with autonomous synthesis comparing trade-offs and delivering a master patch.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  Users2,
  Sparkles,
  Copy,
  Check,
  Code2,
  Clock,
  Layers,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import { useMasterCoderStore } from './useMasterCoderStore';
import { MasterAi2Markdown } from '../components/MasterAi2Markdown';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export function MasterCoderTeamView() {
  const {
    currentTeamResults,
    currentSynthesizedResult,
    isTeamExecuting,
    isSynthesizing,
    synthesizeTeamResults,
  } = useMasterCoderStore();

  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedSynthesis, setCopiedSynthesis] = useState(false);

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    toast.success('Solution copied to clipboard');
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleCopySynthesis = () => {
    if (!currentSynthesizedResult) return;
    navigator.clipboard.writeText(currentSynthesizedResult);
    setCopiedSynthesis(true);
    toast.success('Synthesized master solution copied');
    setTimeout(() => setCopiedSynthesis(false), 2000);
  };

  if (isTeamExecuting) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center select-none">
        <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-500 mb-4 animate-spin">
          <Users2 className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-foreground mb-1">Coding Team In Session...</h3>
        <p className="text-xs text-muted-foreground max-w-sm">
          Simultaneously dispatching your problem to Claude, Gemini, and GPT.
          Collecting independent architectural implementations...
        </p>
      </div>
    );
  }

  if (currentTeamResults.length === 0) {
    return null;
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 max-w-6xl mx-auto w-full">
      {/* Top Bar: Team Overview & Synthesize Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-cyan-500 text-white flex items-center justify-center shadow-sm">
            <Users2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-foreground">
              Coding Team Results ({currentTeamResults.length} Models)
            </div>
            <div className="text-[11px] text-muted-foreground">
              Independent proposals from Claude, Gemini, and OpenAI
            </div>
          </div>
        </div>

        {/* Synthesize Button */}
        <Button
          onClick={synthesizeTeamResults}
          disabled={isSynthesizing || currentTeamResults.length < 2}
          size="sm"
          className="gap-2 h-9 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white text-xs font-semibold shadow-md shadow-cyan-500/20"
        >
          <Sparkles className={`w-3.5 h-3.5 ${isSynthesizing ? 'animate-spin' : ''}`} />
          <span>{isSynthesizing ? 'Synthesizing...' : 'Synthesize Definitive Solution'}</span>
        </Button>
      </div>

      {/* Synthesized Master Solution Card (if triggered) */}
      {currentSynthesizedResult && (
        <div className="rounded-2xl border border-cyan-500/40 bg-gradient-to-b from-cyan-500/10 to-transparent p-4 shadow-lg backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-cyan-500/20">
            <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400 font-extrabold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>MASTER SYNTHESIZED SOLUTION</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-600 dark:text-cyan-300">
                Merged Best-of-Breed
              </span>
            </div>

            <Button
              onClick={handleCopySynthesis}
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs rounded-xl border-cyan-500/30 hover:bg-cyan-500/10"
            >
              {copiedSynthesis ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSynthesis ? 'Copied' : 'Copy Synthesis'}</span>
            </Button>
          </div>

          <div className="overflow-x-auto text-sm leading-relaxed text-foreground">
            <MasterAi2Markdown content={currentSynthesizedResult} />
          </div>
        </div>
      )}

      {/* Side-by-Side Model Columns Grid */}
      <div
        className={`grid gap-4 ${
          currentTeamResults.length === 1
            ? 'grid-cols-1'
            : currentTeamResults.length === 2
            ? 'grid-cols-1 lg:grid-cols-2'
            : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {currentTeamResults.map((result, idx) => (
          <div
            key={result.modelId || idx}
            className="flex flex-col rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm overflow-hidden shadow-sm"
          >
            {/* Column Header */}
            <div className="p-3 border-b border-border/60 bg-muted/30 flex items-center justify-between select-none">
              <div className="flex flex-col min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs truncate text-foreground">{result.modelName}</span>
                  <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-cyan-500/10 text-cyan-500">
                    {result.family}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                  <Clock className="w-2.5 h-2.5" />
                  <span>{result.latencyMs}ms response</span>
                </div>
              </div>

              <button
                onClick={() => handleCopy(result.content, idx)}
                title="Copy solution"
                className="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                {copiedIndex === idx ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Column Content */}
            <div className="p-3.5 flex-1 overflow-x-auto text-xs leading-relaxed max-h-[600px] overflow-y-auto">
              <MasterAi2Markdown content={result.content} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
