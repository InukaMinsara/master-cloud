/**
 * src/features/ai/fast/MasterFastMessageBubble.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — MESSAGE BUBBLE WITH LATENCY & SPEED BADGE
 * Displays user & assistant messages, markdown, syntax highlighted code,
 * copy action, and real-time generation metrics (latency & tok/s).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import { User, Zap, Copy, Check, RotateCcw, Clock, Gauge } from 'lucide-react';
import { AiMessage } from '../types/aiTypes';
import { MasterAi2Markdown } from '../components/MasterAi2Markdown';
import { toast } from 'sonner';

interface MasterFastMessageBubbleProps {
  message: AiMessage;
  isLast: boolean;
  onRegenerate?: () => void;
}

export function MasterFastMessageBubble({ message, isLast, onRegenerate }: MasterFastMessageBubbleProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex gap-3 px-4 py-3 max-w-4xl mx-auto ${isUser ? 'justify-end' : 'justify-start'}`}>
      {/* AI Avatar */}
      {!isUser && (
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
          <Zap className="w-4 h-4 fill-white" />
        </div>
      )}

      {/* Bubble Container */}
      <div
        className={`flex flex-col min-w-0 max-w-[85%] md:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? 'bg-orange-500 text-white rounded-tr-sm shadow-md shadow-orange-500/10'
            : 'bg-card/70 border border-border/80 text-foreground rounded-tl-sm backdrop-blur-sm shadow-sm'
        }`}
      >
        {/* Model & Speed Telemetry Header (AI only) */}
        {!isUser && (
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/50 text-[11px] text-muted-foreground select-none">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="font-bold text-orange-600 dark:text-orange-400">MASTER FAST</span>
              <span className="text-muted-foreground/60">•</span>
              <span className="font-mono text-[10px] truncate max-w-[140px]">
                {message.modelUsed || 'Groq LPU'}
              </span>
            </div>

            {/* Performance telemetry badge */}
            <div className="flex items-center gap-2 font-mono text-[10px] text-orange-500 bg-orange-500/10 px-2 py-0.5 rounded-full">
              <Gauge className="w-3 h-3" />
              <span>
                {message.metrics?.tokensPerSec
                  ? `${Math.round(message.metrics.tokensPerSec)} tok/s`
                  : 'Fast Response'}
              </span>
              {message.metrics?.latencyMs && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span>{message.metrics.latencyMs}ms</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Message Content */}
        <div className="overflow-x-auto">
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <MasterAi2Markdown content={message.content} />
          )}
        </div>

        {/* Action Controls for AI message */}
        {!isUser && (
          <div className="flex items-center justify-between pt-2 mt-2 border-t border-border/40 text-xs text-muted-foreground select-none">
            <span className="text-[10px]">
              {new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={handleCopy}
                title="Copy response"
                className="p-1 rounded-lg hover:bg-accent hover:text-foreground transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              {isLast && onRegenerate && (
                <button
                  onClick={onRegenerate}
                  title="Regenerate with speed engine"
                  className="p-1 rounded-lg hover:bg-accent hover:text-foreground transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* User Avatar */}
      {isUser && (
        <div className="w-8 h-8 rounded-xl bg-accent border border-border flex items-center justify-center text-foreground shrink-0 mt-0.5">
          <User className="w-4 h-4 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
