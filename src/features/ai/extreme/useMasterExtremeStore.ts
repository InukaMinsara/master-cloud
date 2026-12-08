/**
 * src/features/ai/extreme/useMasterExtremeStore.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — ALL-PROVIDER MULTI-MODEL ORCHESTRATION STORE
 * Features 5 intelligent execution modes: Auto, Best, Multi-Model, Expert, Manual.
 * Unifies 10 connected providers and maintains isolated persistent history.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { create } from 'zustand';
import { AiConversation, AiMessage } from '../types/aiTypes';
import { assistantHistoryService, createInitialAssistantConversation } from '../services/assistantHistoryService';

export type ExtremeMode = 'auto' | 'best' | 'multi' | 'expert' | 'manual';
export type ExpertCategory = 'coding' | 'reasoning' | 'analysis' | 'writing' | 'speed';

export interface ExtremeMultiModelResult {
  modelId: string;
  modelName: string;
  provider: string;
  content: string;
  latencyMs: number;
  status: number;
  success: boolean;
}

interface MasterExtremeState {
  // Modes & Models
  currentMode: ExtremeMode;
  expertCategory: ExpertCategory;
  allModels: any[];
  selectedManualModelId: string;
  selectedMultiModels: string[];
  isLoadingModels: boolean;

  // Orchestration & Multi-Model Execution
  isOrchestrating: boolean;
  lastRoutingExplanation: string | null;
  multiModelResults: ExtremeMultiModelResult[];
  synthesizedResult: string | null;
  isSynthesizing: boolean;

  // Conversations & History
  conversations: AiConversation[];
  activeConversationId: string;
  searchQuery: string;

  // Streaming State
  isStreaming: boolean;
  lastError: string | null;

  // Actions
  fetchExtremeModels: () => Promise<void>;
  setMode: (mode: ExtremeMode) => void;
  setExpertCategory: (cat: ExpertCategory) => void;
  setSelectedManualModelId: (mId: string) => void;
  setSelectedMultiModels: (mIds: string[]) => void;
  setSearchQuery: (q: string) => void;

  // Conversation Actions
  getActiveConversation: () => AiConversation | undefined;
  newConversation: () => void;
  selectConversation: (id: string) => void;
  renameConversation: (id: string, newTitle: string) => void;
  deleteConversation: (id: string) => void;
  clearAllConversations: () => void;

  // Execution
  sendExtremeMessage: (content: string) => Promise<void>;
  synthesizeMultiResults: () => Promise<void>;
  stopGeneration: () => void;
  regenerateLastMessage: () => Promise<void>;
}

let activeAbortController: AbortController | null = null;

export const useMasterExtremeStore = create<MasterExtremeState>((set, get) => ({
  currentMode: 'auto',
  expertCategory: 'reasoning',
  allModels: [],
  selectedManualModelId: 'openai/gpt-oss-120b',
  selectedMultiModels: ['openai/gpt-oss-120b', 'gemini-3.5-flash', 'mistralai/mistral-large-2512'],
  isLoadingModels: false,

  isOrchestrating: false,
  lastRoutingExplanation: null,
  multiModelResults: [],
  synthesizedResult: null,
  isSynthesizing: false,

  conversations: assistantHistoryService.loadLocalConversations('extreme'),
  activeConversationId: assistantHistoryService.loadLocalConversations('extreme')[0]?.id || '',
  searchQuery: '',

  isStreaming: false,
  lastError: null,

  fetchExtremeModels: async () => {
    set({ isLoadingModels: true });
    try {
      const res = await fetch('/api/ai/extreme/models');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.models) && data.models.length > 0) {
          set({ allModels: data.models });
        }
      }
    } catch (e) {
      console.warn('[MasterExtremeStore] Failed to fetch models:', e);
    } finally {
      set({ isLoadingModels: false });
    }
  },

  setMode: (mode) => set({ currentMode: mode }),
  setExpertCategory: (cat) => set({ expertCategory: cat }),
  setSelectedManualModelId: (mId) => set({ selectedManualModelId: mId }),
  setSelectedMultiModels: (mIds) => set({ selectedMultiModels: mIds }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  getActiveConversation: () => {
    const { conversations, activeConversationId } = get();
    return conversations.find((c) => c.id === activeConversationId) || conversations[0];
  },

  newConversation: () => {
    const newConv = createInitialAssistantConversation('extreme');
    const updated = [newConv, ...get().conversations];
    set({
      conversations: updated,
      activeConversationId: newConv.id,
      multiModelResults: [],
      synthesizedResult: null,
      lastRoutingExplanation: null,
      lastError: null,
    });
    assistantHistoryService.saveConversations('extreme', updated);
  },

  selectConversation: (id) => {
    set({
      activeConversationId: id,
      multiModelResults: [],
      synthesizedResult: null,
      lastError: null,
    });
  },

  renameConversation: (id, newTitle) => {
    const updated = get().conversations.map((c) =>
      c.id === id ? { ...c, title: newTitle.trim() || c.title, updatedAt: Date.now() } : c
    );
    set({ conversations: updated });
    assistantHistoryService.saveConversations('extreme', updated);
  },

  deleteConversation: (id) => {
    const filtered = get().conversations.filter((c) => c.id !== id);
    const finalConvs = filtered.length > 0 ? filtered : [createInitialAssistantConversation('extreme')];
    set({
      conversations: finalConvs,
      activeConversationId: finalConvs[0].id,
      multiModelResults: [],
      synthesizedResult: null,
    });
    assistantHistoryService.saveConversations('extreme', finalConvs);
    assistantHistoryService.deleteConversation('extreme', id);
  },

  clearAllConversations: () => {
    const fresh = [createInitialAssistantConversation('extreme')];
    set({
      conversations: fresh,
      activeConversationId: fresh[0].id,
      multiModelResults: [],
      synthesizedResult: null,
    });
    assistantHistoryService.saveConversations('extreme', fresh);
    assistantHistoryService.deleteConversation('extreme');
  },

  sendExtremeMessage: async (content: string) => {
    if (!content.trim() || get().isStreaming || get().isOrchestrating) return;

    const trimmed = content.trim();
    const { currentMode, expertCategory, selectedManualModelId, selectedMultiModels } = get();

    let currentConv = get().getActiveConversation();
    if (!currentConv) {
      currentConv = createInitialAssistantConversation('extreme');
      set({ conversations: [currentConv], activeConversationId: currentConv.id });
    }

    const userMessage: AiMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };

    // If Multi-Model Mode, execute orchestration endpoint
    if (currentMode === 'multi') {
      set({
        isOrchestrating: true,
        multiModelResults: [],
        synthesizedResult: null,
        lastError: null,
      });

      const updatedConv: AiConversation = {
        ...currentConv,
        title: currentConv.messages.length === 0 ? trimmed.slice(0, 32) : currentConv.title,
        updatedAt: Date.now(),
        messages: [...currentConv.messages, userMessage],
      };
      const allConvs = get().conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c));
      set({ conversations: allConvs });
      assistantHistoryService.saveConversations('extreme', allConvs);

      try {
        const res = await fetch('/api/ai/extreme/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'multi',
            models: selectedMultiModels,
            messages: [...currentConv.messages, userMessage].map((m) => ({ role: m.role, content: m.content })),
            synthesize: false,
          }),
        });

        if (!res.ok) throw new Error(`Multi-Model execution error (HTTP ${res.status})`);
        const data = await res.json();
        if (Array.isArray(data?.results)) {
          set({ multiModelResults: data.results });
        }
      } catch (e: any) {
        set({ lastError: e?.message || 'Failed to complete multi-model run' });
      } finally {
        set({ isOrchestrating: false });
      }
      return;
    }

    // Auto, Best, Expert, or Manual Mode Execution
    set({ isOrchestrating: true, lastError: null });

    const assistantPlaceholder: AiMessage = {
      id: `msg_a_${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      modelUsed: selectedManualModelId,
      providerUsed: 'groq',
    };

    const updatedConv: AiConversation = {
      ...currentConv,
      title: currentConv.messages.length === 0 ? trimmed.slice(0, 32) : currentConv.title,
      updatedAt: Date.now(),
      messages: [...currentConv.messages, userMessage, assistantPlaceholder],
    };

    const allConvs = get().conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c));
    set({ conversations: allConvs });
    assistantHistoryService.saveConversations('extreme', allConvs);

    try {
      const res = await fetch('/api/ai/extreme/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: currentMode,
          model: selectedManualModelId,
          taskCategory: expertCategory,
          messages: [...currentConv.messages, userMessage].map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error || `Orchestration failed (HTTP ${res.status})`);
      }

      const data = await res.json();
      const content = data.content || 'Execution completed.';
      set({ lastRoutingExplanation: data.routingExplanation });

      const finalConvs = get().conversations.map((c) => {
        if (c.id === updatedConv.id) {
          const msgs = c.messages.map((m) =>
            m.id === assistantPlaceholder.id
              ? {
                  ...m,
                  content,
                  model: data.chosenModelName || data.chosenModel,
                  latencyMs: data.latencyMs,
                }
              : m
          );
          return { ...c, messages: msgs, updatedAt: Date.now() };
        }
        return c;
      });

      set({ conversations: finalConvs });
      assistantHistoryService.saveConversations('extreme', finalConvs);
    } catch (err: any) {
      set({ lastError: err?.message || 'Orchestration request failed' });
      const errConvs = get().conversations.map((c) => {
        if (c.id === updatedConv.id) {
          const msgs = c.messages.map((m) =>
            m.id === assistantPlaceholder.id
              ? { ...m, content: `⚠️ **Orchestration Error**: ${err?.message || 'Execution failed'}` }
              : m
          );
          return { ...c, messages: msgs };
        }
        return c;
      });
      set({ conversations: errConvs });
      assistantHistoryService.saveConversations('extreme', errConvs);
    } finally {
      set({ isOrchestrating: false });
    }
  },

  synthesizeMultiResults: async () => {
    const { multiModelResults } = get();
    const valid = multiModelResults.filter((r) => r.success && r.content);
    if (valid.length === 0 || get().isSynthesizing) return;

    set({ isSynthesizing: true });
    try {
      const conv = get().getActiveConversation();
      const userPrompt = conv?.messages.filter((m) => m.role === 'user').slice(-1)[0]?.content || '';

      const synPrompt = `You are Master Extreme Synthesis Engine. The user asked:\n"${userPrompt}"\n\nBelow are responses from distinct AI models:\n\n${valid
        .map((r) => `### Model: ${r.modelName} (${r.provider})\n${r.content}\n`)
        .join('\n---\n')}\n\nTask:\n1. Compare and contrast the different responses (points of consensus vs unique perspectives).\n2. Deliver the final synthesized, most comprehensive, accurate, and high-value answer.`;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: [{ role: 'user', content: synPrompt }],
          stream: false,
          max_tokens: 3000,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        set({ synthesizedResult: data?.choices?.[0]?.message?.content || '' });
      }
    } catch (e: any) {
      console.warn('[MasterExtreme] Synthesis error:', e);
    } finally {
      set({ isSynthesizing: false });
    }
  },

  stopGeneration: () => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    set({ isStreaming: false, isOrchestrating: false });
  },

  regenerateLastMessage: async () => {
    const conv = get().getActiveConversation();
    if (!conv || conv.messages.length === 0) return;

    const lastUserMsg = [...conv.messages].reverse().find((m) => m.role === 'user');
    if (!lastUserMsg) return;

    const pruned = conv.messages.filter((m, idx) => !(idx === conv.messages.length - 1 && m.role === 'assistant'));
    const updatedConv = { ...conv, messages: pruned };
    const allConvs = get().conversations.map((c) => (c.id === conv.id ? updatedConv : c));
    set({ conversations: allConvs });

    await get().sendExtremeMessage(lastUserMsg.content);
  },
}));
