/**
 * src/features/ai/fast/MasterFastComposer.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — COMPOSER & SPEED INPUT COMPONENT
 * Features instant submission, stop generation button, and rapid-fire prompt pills.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState, useRef, useEffect } from 'react';
import { Send, Square, Zap, Sparkles } from 'lucide-react';
import { useMasterFastStore } from './useMasterFastStore';
import { Button } from '@/components/ui/button';

const SPEED_PROMPT_PILLS = [
  '⚡ Explain in 3 bullet points',
  '📄 Format as clean JSON',
  '💡 30-second executive summary',
  '🔧 Convert this code to TypeScript',
];

export function MasterFastComposer() {
  const { sendMessage, isStreaming, stopGeneration } = useMasterFastStore();
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [input]);

  const handleSend = () => {
    if (!input.trim() || isStreaming) return;
    sendMessage(input);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="p-4 border-t border-border/80 bg-background/95 backdrop-blur-md max-w-4xl mx-auto w-full">
      {/* Quick Speed Prompt Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-1 scrollbar-none">
        {SPEED_PROMPT_PILLS.map((pill, i) => (
          <button
            key={i}
            onClick={() => {
              setInput(pill.replace(/^[⚡📄💡🔧]\s*/, ''));
              textareaRef.current?.focus();
            }}
            className="text-[11px] whitespace-nowrap px-2.5 py-1 rounded-full border border-orange-500/20 bg-orange-500/5 hover:bg-orange-500/10 text-orange-600 dark:text-orange-400 font-medium transition-colors"
          >
            {pill}
          </button>
        ))}
      </div>

      {/* Input Box */}
      <div className="relative flex items-end gap-2 bg-card/80 border border-orange-500/30 focus-within:border-orange-500 rounded-2xl p-2 transition-all shadow-sm">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask MASTER FAST anything (Enter to send instantly)..."
          rows={1}
          disabled={isStreaming}
          className="w-full bg-transparent border-0 px-2.5 py-1.5 text-sm resize-none focus:outline-none placeholder:text-muted-foreground disabled:opacity-50 max-h-44 text-foreground"
        />

        {/* Action Button: Send or Stop */}
        {isStreaming ? (
          <Button
            onClick={stopGeneration}
            size="sm"
            variant="destructive"
            className="h-9 w-9 p-0 rounded-xl shrink-0 shadow-md animate-pulse"
            title="Stop generation"
          >
            <Square className="w-4 h-4 fill-current" />
          </Button>
        ) : (
          <Button
            onClick={handleSend}
            disabled={!input.trim()}
            size="sm"
            className="h-9 w-9 p-0 rounded-xl bg-orange-500 hover:bg-orange-600 text-white shrink-0 shadow-md shadow-orange-500/20 disabled:opacity-40"
            title="Send instantly"
          >
            <Send className="w-4 h-4" />
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1.5 px-2 select-none">
        <span className="flex items-center gap-1 text-orange-500">
          <Zap className="w-3 h-3 fill-orange-500" />
          <span>Groq LPU Acceleration Active</span>
        </span>
        <span>Shift + Enter for new line</span>
      </div>
    </div>
  );
}
