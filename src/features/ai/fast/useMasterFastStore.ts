/**
 * src/features/ai/fast/useMasterFastStore.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — GROQ LPU HIGH-VELOCITY AI STORE
 * Optimized for ultra-low latency, real-time generation speed (tok/s),
 * dynamic Groq model discovery, and isolated persistent chat history.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { create } from 'zustand';
import { AiConversation, AiMessage } from '../types/aiTypes';
import { assistantHistoryService, createInitialAssistantConversation } from '../services/assistantHistoryService';

export interface FastModel {
  id: string;
  name: string;
  speedTokensPerSec: number;
  latencyAvgMs: number;
  contextLength: number;
  contextBadge: string;
  speedTier: 'hyper-speed' | 'balanced-speed' | 'deep-reasoning';
  isFastDefault: boolean;
  description: string;
  capabilities: string[];
}

interface MasterFastState {
  // Models & Selection
  models: FastModel[];
  selectedModelId: string;
  isAutoSpeedEnabled: boolean;
  isLoadingModels: boolean;
  rateLimits: { tpmLimit: number; rpmLimit: number; retryWindowSec: number } | null;

  // Conversations & History
  conversations: AiConversation[];
  activeConversationId: string;
  searchQuery: string;

  // Real-Time Speed & Streaming Telemetry
  isStreaming: boolean;
  firstTokenLatencyMs: number | null;
  totalLatencyMs: number | null;
  currentTokensPerSec: number;
  tokensGenerated: number;
  lastError: string | null;

  // Actions
  fetchModels: () => Promise<void>;
  setSelectedModelId: (modelId: string) => void;
  setAutoSpeedEnabled: (enabled: boolean) => void;
  setSearchQuery: (query: string) => void;

  // Conversation Actions
  getActiveConversation: () => AiConversation | undefined;
  newConversation: () => void;
  selectConversation: (id: string) => void;
  renameConversation: (id: string, newTitle: string) => void;
  deleteConversation: (id: string) => void;
  clearAllConversations: () => void;

  // Message Actions
  sendMessage: (content: string) => Promise<void>;
  stopGeneration: () => void;
  regenerateLastMessage: () => Promise<void>;
}

let activeAbortController: AbortController | null = null;

export const useMasterFastStore = create<MasterFastState>((set, get) => ({
  models: [
    {
      id: 'openai/gpt-oss-20b',
      name: 'GPT-OSS 20B Fast',
      speedTokensPerSec: 1150,
      latencyAvgMs: 160,
      contextLength: 131072,
      contextBadge: '131k context',
      speedTier: 'hyper-speed',
      isFastDefault: true,
      description: 'Ultra-low latency instant generation engine (~1,150 tok/s)',
      capabilities: ['instant_chat', 'streaming', 'low_latency'],
    },
    {
      id: 'qwen/qwen3.8-27b',
      name: 'Qwen 3.8 27B Fast',
      speedTokensPerSec: 620,
      latencyAvgMs: 210,
      contextLength: 131072,
      contextBadge: '131k context',
      speedTier: 'balanced-speed',
      isFastDefault: false,
      description: 'High-speed reasoning and conversational intelligence (~620 tok/s)',
      capabilities: ['instant_chat', 'streaming', 'code'],
    },
    {
      id: 'allam-2-7b',
      name: 'Allam 2 7B Instant',
      speedTokensPerSec: 700,
      latencyAvgMs: 180,
      contextLength: 4096,
      contextBadge: '4k context',
      speedTier: 'hyper-speed',
      isFastDefault: false,
      description: 'Lightweight bilingual instant response model (~700 tok/s)',
      capabilities: ['instant_chat', 'streaming'],
    },
    {
      id: 'openai/gpt-oss-120b',
      name: 'GPT-OSS 120B Flagship',
      speedTokensPerSec: 340,
      latencyAvgMs: 410,
      contextLength: 131072,
      contextBadge: '131k context',
      speedTier: 'deep-reasoning',
      isFastDefault: false,
      description: 'Heavyweight reasoning and analytical synthesis (~340 tok/s)',
      capabilities: ['deep_reasoning', 'coding'],
    },
  ],
  selectedModelId: 'openai/gpt-oss-20b',
  isAutoSpeedEnabled: false,
  isLoadingModels: false,
  rateLimits: { tpmLimit: 8000, rpmLimit: 30, retryWindowSec: 2.5 },

  conversations: assistantHistoryService.loadLocalConversations('fast'),
  activeConversationId: assistantHistoryService.loadLocalConversations('fast')[0]?.id || '',
  searchQuery: '',

  isStreaming: false,
  firstTokenLatencyMs: null,
  totalLatencyMs: null,
  currentTokensPerSec: 0,
  tokensGenerated: 0,
  lastError: null,

  fetchModels: async () => {
    set({ isLoadingModels: true });
    try {
      const res = await fetch('/api/ai/fast/models');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.models) && data.models.length > 0) {
          set({
            models: data.models,
            rateLimits: data.rateLimits || get().rateLimits,
          });
        }
      }
    } catch (e) {
      console.warn('[MasterFastStore] Failed to fetch models:', e);
    } finally {
      set({ isLoadingModels: false });
    }
  },

  setSelectedModelId: (modelId) => {
    set({ selectedModelId: modelId, isAutoSpeedEnabled: false });
  },

  setAutoSpeedEnabled: (enabled) => {
    set({ isAutoSpeedEnabled: enabled });
    if (enabled) {
      set({ selectedModelId: 'openai/gpt-oss-20b' });
    }
  },

  setSearchQuery: (query) => set({ searchQuery: query }),

  getActiveConversation: () => {
    const { conversations, activeConversationId } = get();
    return conversations.find((c) => c.id === activeConversationId) || conversations[0];
  },

  newConversation: () => {
    const newConv = createInitialAssistantConversation('fast');
    const updated = [newConv, ...get().conversations];
    set({
      conversations: updated,
      activeConversationId: newConv.id,
      lastError: null,
      firstTokenLatencyMs: null,
      totalLatencyMs: null,
      currentTokensPerSec: 0,
      tokensGenerated: 0,
    });
    assistantHistoryService.saveConversations('fast', updated);
  },

  selectConversation: (id) => {
    set({
      activeConversationId: id,
      lastError: null,
      firstTokenLatencyMs: null,
      totalLatencyMs: null,
    });
  },

  renameConversation: (id, newTitle) => {
    const updated = get().conversations.map((c) =>
      c.id === id ? { ...c, title: newTitle.trim() || c.title, updatedAt: Date.now() } : c
    );
    set({ conversations: updated });
    assistantHistoryService.saveConversations('fast', updated);
  },

  deleteConversation: (id) => {
    const filtered = get().conversations.filter((c) => c.id !== id);
    const finalConvs = filtered.length > 0 ? filtered : [createInitialAssistantConversation('fast')];
    set({
      conversations: finalConvs,
      activeConversationId: finalConvs[0].id,
    });
    assistantHistoryService.saveConversations('fast', finalConvs);
    assistantHistoryService.deleteConversation('fast', id);
  },

  clearAllConversations: () => {
    const fresh = [createInitialAssistantConversation('fast')];
    set({
      conversations: fresh,
      activeConversationId: fresh[0].id,
    });
    assistantHistoryService.saveConversations('fast', fresh);
    assistantHistoryService.deleteConversation('fast');
  },

  sendMessage: async (content: string) => {
    if (!content.trim() || get().isStreaming) return;

    const trimmed = content.trim();
    let currentConv = get().getActiveConversation();
    if (!currentConv) {
      currentConv = createInitialAssistantConversation('fast');
      set({ conversations: [currentConv], activeConversationId: currentConv.id });
    }

    // Determine model (Auto-speed: pick 20B for quick queries, 120B for complex reasoning)
    let effectiveModel = get().selectedModelId;
    if (get().isAutoSpeedEnabled) {
      const isComplex = trimmed.length > 300 || /analyze|derivation|proof|compare|architect/i.test(trimmed);
      effectiveModel = isComplex ? 'openai/gpt-oss-120b' : 'openai/gpt-oss-20b';
    }

    const userMessage: AiMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };

    const assistantPlaceholder: AiMessage = {
      id: `msg_a_${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      modelUsed: effectiveModel,
      providerUsed: 'groq',
    };

    const updatedMessages = [...currentConv.messages, userMessage, assistantPlaceholder];
    const isFirstTurn = currentConv.messages.length === 0;
    const conversationTitle = isFirstTurn ? trimmed.slice(0, 32) + (trimmed.length > 32 ? '...' : '') : currentConv.title;

    const updatedConv: AiConversation = {
      ...currentConv,
      title: conversationTitle,
      updatedAt: Date.now(),
      messages: updatedMessages,
    };

    const allConvs = get().conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c));
    set({
      conversations: allConvs,
      isStreaming: true,
      lastError: null,
      firstTokenLatencyMs: null,
      totalLatencyMs: null,
      currentTokensPerSec: 0,
      tokensGenerated: 0,
    });
    assistantHistoryService.saveConversations('fast', allConvs);

    // Prepare API messages history
    const apiMessages = [
      {
        role: 'system',
        content: 'You are MASTER FAST, an ultra-low latency AI powered by Groq LPU hardware acceleration. Provide direct, highly concise, intelligent, and rapid assistance with zero filler.',
      },
      ...currentConv.messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: trimmed },
    ];

    const startTime = performance.now();
    let firstTokenTime: number | null = null;
    let accumulatedText = '';
    let tokensCount = 0;

    activeAbortController = new AbortController();

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: activeAbortController.signal,
        body: JSON.stringify({
          model: effectiveModel,
          provider: 'groq',
          messages: apiMessages,
          stream: true,
          temperature: 0.6,
          max_tokens: 2048,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `Inference error (HTTP ${res.status})`);
      }

      if (!res.body) {
        throw new Error('Response stream body is empty');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || activeAbortController.signal.aborted) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine.startsWith('data:')) continue;
          const payload = trimmedLine.replace(/^data:\s*/, '').trim();
          if (!payload || payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            const chunk = parsed?.choices?.[0]?.delta?.content || '';
            if (chunk) {
              if (firstTokenTime === null) {
                firstTokenTime = performance.now();
                set({ firstTokenLatencyMs: Math.round(firstTokenTime - startTime) });
              }

              accumulatedText += chunk;
              tokensCount += Math.max(1, Math.ceil(chunk.length / 3.6));

              const elapsedSec = (performance.now() - (firstTokenTime || startTime)) / 1000;
              const currentTps = elapsedSec > 0.05 ? Math.round(tokensCount / elapsedSec) : 0;

              set({
                currentTokensPerSec: currentTps,
                tokensGenerated: tokensCount,
              });

              // Progressive UI update
              const convs = get().conversations.map((c) => {
                if (c.id === updatedConv.id) {
                  const msgs = c.messages.map((m) =>
                    m.id === assistantPlaceholder.id ? { ...m, content: accumulatedText } : m
                  );
                  return { ...c, messages: msgs };
                }
                return c;
              });
              set({ conversations: convs });
            }
          } catch {}
        }
      }

      const totalTimeMs = Math.round(performance.now() - startTime);
      set({ totalLatencyMs: totalTimeMs, isStreaming: false });

      // Finalize message with telemetry
      const finalConvs = get().conversations.map((c) => {
        if (c.id === updatedConv.id) {
          const msgs = c.messages.map((m) =>
            m.id === assistantPlaceholder.id
              ? {
                  ...m,
                  content: accumulatedText || 'Response completed.',
                  latencyMs: totalTimeMs,
                  tokensGenerated: tokensCount,
                }
              : m
          );
          return { ...c, messages: msgs, updatedAt: Date.now() };
        }
        return c;
      });
      set({ conversations: finalConvs });
      assistantHistoryService.saveConversations('fast', finalConvs);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('[MasterFast] User aborted request');
      } else {
        const errorMsg = err?.message || 'Failed to generate response';
        set({ lastError: errorMsg });

        const errorConvs = get().conversations.map((c) => {
          if (c.id === updatedConv.id) {
            const msgs = c.messages.map((m) =>
              m.id === assistantPlaceholder.id
                ? {
                    ...m,
                    content: accumulatedText
                      ? `${accumulatedText}\n\n⚠️ *[Generation interrupted: ${errorMsg}]*`
                      : `⚠️ **Generation Error**: ${errorMsg}`,
                  }
                : m
            );
            return { ...c, messages: msgs };
          }
          return c;
        });
        set({ conversations: errorConvs });
        assistantHistoryService.saveConversations('fast', errorConvs);
      }
    } finally {
      set({ isStreaming: false });
      activeAbortController = null;
    }
  },

  stopGeneration: () => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    set({ isStreaming: false });
  },

  regenerateLastMessage: async () => {
    const conv = get().getActiveConversation();
    if (!conv || conv.messages.length === 0) return;

    const lastUserMsg = [...conv.messages].reverse().find((m) => m.role === 'user');
    if (!lastUserMsg) return;

    // Prune last assistant message
    const pruned = conv.messages.filter((m, idx) => !(idx === conv.messages.length - 1 && m.role === 'assistant'));
    const updatedConv = { ...conv, messages: pruned };
    const allConvs = get().conversations.map((c) => (c.id === conv.id ? updatedConv : c));
    set({ conversations: allConvs });

    await get().sendMessage(lastUserMsg.content);
  },
}));
