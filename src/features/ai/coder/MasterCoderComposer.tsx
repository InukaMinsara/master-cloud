/**
 * src/features/ai/coder/MasterCoderComposer.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — COMPOSER & FILE ATTACHMENT COMPONENT
 * Supports multi-file code attachments, quick coding prompts, and Coding Team dispatch.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState, useRef, useEffect } from 'react';
import { Send, Square, Code2, Paperclip, Users2, X, FileCode } from 'lucide-react';
import { useMasterCoderStore } from './useMasterCoderStore';
import { Button } from '@/components/ui/button';

const CODING_PROMPT_PILLS = [
  '🐛 Debug this error stack trace',
  '🧪 Write comprehensive unit tests',
  '⚡ Refactor for optimal performance',
  '📐 Design TypeScript interfaces & API contract',
];

export function MasterCoderComposer() {
  const {
    sendCodingMessage,
    isStreaming,
    isTeamExecuting,
    isTeamMode,
    stopGeneration,
    activeCodingMode,
    attachedFiles,
    addAttachedFile,
    removeAttachedFile,
  } = useMasterCoderStore();

  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 220)}px`;
    }
  }, [input]);

  const handleSend = () => {
    if (!input.trim() || isStreaming || isTeamExecuting) return;
    sendCodingMessage(input);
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const reader = new FileReader();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'text';
      reader.onload = (event) => {
        const text = event.target?.result as string;
        if (text) {
          addAttachedFile({
            name: file.name,
            content: text,
            language: ext,
          });
        }
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const isBusy = isStreaming || isTeamExecuting;

  return (
    <div className="p-4 border-t border-border/80 bg-background/95 backdrop-blur-md max-w-4xl mx-auto w-full">
      {/* Attached Files Strip */}
      {attachedFiles.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-2">
          {attachedFiles.map((file) => (
            <div
              key={file.name}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-xs text-foreground font-mono"
            >
              <FileCode className="w-3.5 h-3.5 text-cyan-500" />
              <span className="truncate max-w-[140px]">{file.name}</span>
              <button
                onClick={() => removeAttachedFile(file.name)}
                className="text-muted-foreground hover:text-red-500 ml-1"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Quick Prompt Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-1 scrollbar-none">
        {CODING_PROMPT_PILLS.map((pill, i) => (
          <button
            key={i}
            onClick={() => {
              setInput(pill.replace(/^[🐛🧪⚡📐]\s*/, ''));
              textareaRef.current?.focus();
            }}
            className="text-[11px] whitespace-nowrap px-2.5 py-1 rounded-full border border-cyan-500/20 bg-cyan-500/5 hover:bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-medium transition-colors"
          >
            {pill}
          </button>
        ))}
      </div>

      {/* Input Field */}
      <div className="relative flex items-end gap-2 bg-card/80 border border-cyan-500/30 focus-within:border-cyan-500 rounded-2xl p-2 transition-all shadow-sm">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileChange}
          className="hidden"
          accept=".js,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.cs,.go,.rs,.php,.html,.css,.json,.sql,.sh,.md,.txt"
        />

        <button
          onClick={() => fileInputRef.current?.click()}
          title="Attach code file (.ts, .py, .sql, etc.)"
          className="p-2 rounded-xl text-muted-foreground hover:text-cyan-500 hover:bg-cyan-500/10 transition-colors shrink-0 mb-0.5"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isTeamMode
              ? 'Send coding task to Coding Team (Claude + Gemini + GPT)...'
              : `Ask MASTER CODER [${activeCodingMode.toUpperCase()}]... (Enter to send)`
          }
          rows={1}
          disabled={isBusy}
          className="w-full bg-transparent border-0 px-2 py-1.5 text-sm resize-none focus:outline-none placeholder:text-muted-foreground disabled:opacity-50 max-h-48 text-foreground font-mono"
        />

        {isBusy ? (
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
            className={`h-9 w-9 p-0 rounded-xl text-white shrink-0 shadow-md disabled:opacity-40 ${
              isTeamMode
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 shadow-cyan-500/20'
                : 'bg-cyan-600 hover:bg-cyan-700 shadow-cyan-500/20'
            }`}
            title={isTeamMode ? 'Dispatch to Coding Team' : 'Send message'}
          >
            {isTeamMode ? <Users2 className="w-4 h-4" /> : <Send className="w-4 h-4" />}
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1.5 px-2 select-none">
        <span className="flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
          <Code2 className="w-3 h-3" />
          <span>{isTeamMode ? 'Coding Team Mode Active' : `Mode: ${activeCodingMode.toUpperCase()}`}</span>
        </span>
        <span>Shift + Enter for new line</span>
      </div>
    </div>
  );
}
