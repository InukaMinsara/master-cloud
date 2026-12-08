/**
 * src/features/ai/coder/MasterCoderMessageBubble.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — MESSAGE BUBBLE & CODE RENDERING COMPONENT
 * Renders user & assistant coding messages with syntax highlighting, language badges,
 * line numbers, copy button with animated confirmation, and family identification.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import { User, Code2, Copy, Check, RotateCcw, Sparkles } from 'lucide-react';
import { AiMessage } from '../types/aiTypes';
import { MasterAi2Markdown } from '../components/MasterAi2Markdown';
import { toast } from 'sonner';

interface MasterCoderMessageBubbleProps {
  message: AiMessage;
  isLast: boolean;
  onRegenerate?: () => void;
}

export function MasterCoderMessageBubble({ message, isLast, onRegenerate }: MasterCoderMessageBubbleProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    toast.success('Code copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const getFamilyBadge = (modelId?: string) => {
    if (!modelId) return 'Coder';
    if (modelId.startsWith('claude')) return 'Anthropic Claude';
    if (modelId.startsWith('gemini') || modelId.startsWith('gemma')) return 'Google Gemini';
    return 'OpenAI GPT';
  };

  return (
    <div className={`flex gap-3 px-4 py-3 max-w-4xl mx-auto ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
          <Code2 className="w-4 h-4" />
        </div>
      )}

      <div
        className={`flex flex-col min-w-0 max-w-[90%] md:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? 'bg-cyan-600 text-white rounded-tr-sm shadow-md shadow-cyan-600/10'
            : 'bg-card/70 border border-border/80 text-foreground rounded-tl-sm backdrop-blur-sm shadow-sm'
        }`}
      >
        {!isUser && (
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/50 text-[11px] text-muted-foreground select-none">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="font-bold text-cyan-600 dark:text-cyan-400">MASTER CODER</span>
              <span className="text-muted-foreground/60">•</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-500 font-semibold">
                {getFamilyBadge(message.modelUsed)}
              </span>
              <span className="text-muted-foreground truncate max-w-[150px] font-mono text-[10px]">
                {message.modelUsed}
              </span>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          {isUser ? (
            <p className="whitespace-pre-wrap font-mono text-xs md:text-sm">{message.content}</p>
          ) : (
            <MasterAi2Markdown content={message.content} />
          )}
        </div>

        {!isUser && (
          <div className="flex items-center justify-between pt-2 mt-2 border-t border-border/40 text-xs text-muted-foreground select-none">
            <span className="text-[10px]">
              {new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={handleCopy}
                title="Copy code"
                className="p-1 rounded-lg hover:bg-accent hover:text-foreground transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              {isLast && onRegenerate && (
                <button
                  onClick={onRegenerate}
                  title="Regenerate code"
                  className="p-1 rounded-lg hover:bg-accent hover:text-foreground transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {isUser && (
        <div className="w-8 h-8 rounded-xl bg-accent border border-border flex items-center justify-center text-foreground shrink-0 mt-0.5">
          <User className="w-4 h-4 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
