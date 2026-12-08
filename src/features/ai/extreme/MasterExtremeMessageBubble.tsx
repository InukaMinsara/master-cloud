/**
 * src/features/ai/extreme/MasterExtremeMessageBubble.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — Chat Message Bubble with Provider & Routing Telemetry
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  User,
  Cpu,
  Copy,
  Check,
  RotateCw,
  Clock,
} from 'lucide-react';
import { AiMessage } from '../types/aiTypes';
import { useMasterExtremeStore } from './useMasterExtremeStore';
import { MasterAi2Markdown } from '../components/MasterAi2Markdown';

interface MessageBubbleProps {
  message: AiMessage;
  isLast: boolean;
}

export const MasterExtremeMessageBubble: React.FC<MessageBubbleProps> = ({ message, isLast }) => {
  const { regenerateLastMessage, isStreaming, currentMode } = useMasterExtremeStore();
  const [copied, setCopied] = useState(false);

  const isUser = message.role === 'user';

  const copyText = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`group flex w-full gap-3 py-3 px-4 transition-colors ${
        isUser ? 'bg-transparent' : 'bg-purple-950/10 border-y border-purple-500/10'
      }`}
    >
      {/* Avatar */}
      <div className="flex-shrink-0">
        {isUser ? (
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300 shadow">
            <User className="h-4 w-4" />
          </div>
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30">
            <Cpu className="h-4 w-4 text-purple-200" />
          </div>
        )}
      </div>

      {/* Message Content */}
      <div className="flex-1 space-y-1.5 overflow-hidden">
        {/* Header Badge */}
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">
              {isUser ? 'You' : 'Master Extreme'}
            </span>
            {!isUser && message.modelUsed && (
              <span className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-300">
                {message.modelUsed.split('/').pop()}
              </span>
            )}
            {!isUser && message.metrics?.latencyMs && (
              <span className="flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                <Clock className="h-2.5 w-2.5" />
                {message.metrics.latencyMs}ms
              </span>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={copyText}
              className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-white transition-colors"
              title="Copy"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            </button>
            {!isUser && isLast && !isStreaming && (
              <button
                onClick={regenerateLastMessage}
                className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-white transition-colors"
                title="Regenerate"
              >
                <RotateCw className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Text body */}
        <div className="max-w-none text-zinc-200 leading-relaxed break-words font-sans">
          <MasterAi2Markdown content={message.content} />
        </div>
      </div>
    </div>
  );
};
