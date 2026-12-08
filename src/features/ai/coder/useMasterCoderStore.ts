/**
 * src/features/ai/coder/useMasterCoderStore.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — CLAUDE + GEMINI + GPT CODING STORE
 * Features deep code generation, debugging, review, architecture design,
 * multi-file project attachments, and autonomous Coding Team mode.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { create } from 'zustand';
import { AiConversation, AiMessage, AiAttachment } from '../types/aiTypes';
import { assistantHistoryService, createInitialAssistantConversation } from '../services/assistantHistoryService';

export type CodingMode = 'generate' | 'debug' | 'explain' | 'review' | 'refactor' | 'architecture';

export interface CoderModel {
  id: string;
  name: string;
  family: 'claude' | 'gemini' | 'openai';
  familyBadge: string;
  codingScore: number;
  contextLength: number;
  contextBadge: string;
  specialization: string;
  description: string;
  capabilities: string[];
  isDefault?: boolean;
}

export interface TeamResultItem {
  modelId: string;
  modelName: string;
  family: 'claude' | 'gemini' | 'openai';
  content: string;
  latencyMs: number;
  status: number;
  success: boolean;
}

interface MasterCoderState {
  // Models & Family
  models: CoderModel[];
  selectedModelId: string;
  familyFilter: 'all' | 'claude' | 'gemini' | 'openai';
  isLoadingModels: boolean;
  activeCodingMode: CodingMode;

  // Coding Team Mode
  isTeamMode: boolean;
  selectedTeamModels: string[];
  isTeamExecuting: boolean;
  currentTeamResults: TeamResultItem[];
  currentSynthesizedResult: string | null;
  isSynthesizing: boolean;

  // System Instructions & Project Context
  systemInstructions: string;
  attachedFiles: Array<{ name: string; content: string; language: string }>;

  // Conversations & History
  conversations: AiConversation[];
  activeConversationId: string;
  searchQuery: string;

  // Streaming State
  isStreaming: boolean;
  lastError: string | null;

  // Actions
  fetchModels: () => Promise<void>;
  setSelectedModelId: (modelId: string) => void;
  setFamilyFilter: (filter: 'all' | 'claude' | 'gemini' | 'openai') => void;
  setActiveCodingMode: (mode: CodingMode) => void;
  setSystemInstructions: (instructions: string) => void;
  toggleTeamMode: () => void;
  setTeamModels: (models: string[]) => void;
  addAttachedFile: (file: { name: string; content: string; language: string }) => void;
  removeAttachedFile: (name: string) => void;
  clearAttachedFiles: () => void;
  setSearchQuery: (q: string) => void;

  // Conversation Actions
  getActiveConversation: () => AiConversation | undefined;
  newConversation: () => void;
  selectConversation: (id: string) => void;
  renameConversation: (id: string, newTitle: string) => void;
  deleteConversation: (id: string) => void;
  clearAllConversations: () => void;

  // Execution
  sendCodingMessage: (prompt: string) => Promise<void>;
  executeCodingTeam: (prompt: string) => Promise<void>;
  synthesizeTeamResults: () => Promise<void>;
  stopGeneration: () => void;
  regenerateLastMessage: () => Promise<void>;
}

let activeAbortController: AbortController | null = null;

export const useMasterCoderStore = create<MasterCoderState>((set, get) => ({
  models: [
    {
      id: 'claude-sonnet-5',
      name: 'Claude Sonnet 5',
      family: 'claude',
      familyBadge: 'Anthropic Claude',
      codingScore: 98,
      contextLength: 200000,
      contextBadge: '200k context',
      specialization: 'Full-Stack Architecture & Clean Code',
      description: 'Industry-standard excellence in software architecture, TypeScript, and clean abstractions',
      capabilities: ['code_generation', 'debugging', 'architecture', 'refactor', 'review'],
      isDefault: true,
    },
    {
      id: 'gemini-3.5-flash',
      name: 'Gemini 3.5 Flash',
      family: 'gemini',
      familyBadge: 'Google Gemini',
      codingScore: 97,
      contextLength: 1048576,
      contextBadge: '1M context',
      specialization: 'Massive Repository & Multi-File Analysis',
      description: '1M-token context window capable of ingesting entire codebases in a single prompt',
      capabilities: ['multi_file_analysis', 'code_generation', 'fullstack', 'refactor'],
      isDefault: false,
    },
    {
      id: 'openai/gpt-oss-120b',
      name: 'GPT-OSS 120B Flagship',
      family: 'openai',
      familyBadge: 'OpenAI GPT',
      codingScore: 97,
      contextLength: 131072,
      contextBadge: '131k context',
      specialization: 'Autonomous Code Synthesis & Refactoring',
      description: 'High-velocity 120B parameter MoE flagship for production coding and tests',
      capabilities: ['code_generation', 'refactoring', 'unit_tests', 'debugging'],
      isDefault: false,
    },
    {
      id: 'claude-opus-5-5',
      name: 'Claude Opus 5.5',
      family: 'claude',
      familyBadge: 'Anthropic Claude',
      codingScore: 99,
      contextLength: 200000,
      contextBadge: '200k context',
      specialization: 'Complex Algorithms & Systems Engineering',
      description: 'Deepest algorithmic reasoning, kernel programming, and concurrency debugging',
      capabilities: ['complex_algorithms', 'debugging', 'architecture', 'security_audit'],
      isDefault: false,
    },
    {
      id: 'gemini-pro-latest',
      name: 'Gemini Pro Flagship',
      family: 'gemini',
      familyBadge: 'Google Gemini',
      codingScore: 97,
      contextLength: 2097152,
      contextBadge: '2M context',
      specialization: 'Enterprise Architecture & 2M Context',
      description: '2M-token ultra-long context for deep framework tracing and documentation synthesis',
      capabilities: ['architecture', 'multi_file', 'debugging', 'deep_analysis'],
      isDefault: false,
    },
    {
      id: 'openai/gpt-5.3-codex',
      name: 'GPT-5.3 Codex',
      family: 'openai',
      familyBadge: 'OpenAI GPT',
      codingScore: 98,
      contextLength: 400000,
      contextBadge: '400k context',
      specialization: 'Specialized Program Synthesis',
      description: 'Precision coding engine tailored for complex frontend and backend logic',
      capabilities: ['code_generation', 'complex_logic', 'code_review'],
      isDefault: false,
    },
  ],
  selectedModelId: 'claude-sonnet-5',
  familyFilter: 'all',
  isLoadingModels: false,
  activeCodingMode: 'generate',

  isTeamMode: false,
  selectedTeamModels: ['claude-sonnet-5', 'gemini-3.5-flash', 'openai/gpt-oss-120b'],
  isTeamExecuting: false,
  currentTeamResults: [],
  currentSynthesizedResult: null,
  isSynthesizing: false,

  systemInstructions: 'Provide production-grade, strictly typed code with error handling, clear variable names, and concise explanations.',
  attachedFiles: [],

  conversations: assistantHistoryService.loadLocalConversations('coder'),
  activeConversationId: assistantHistoryService.loadLocalConversations('coder')[0]?.id || '',
  searchQuery: '',

  isStreaming: false,
  lastError: null,

  fetchModels: async () => {
    set({ isLoadingModels: true });
    try {
      const res = await fetch('/api/ai/coder/models');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.models) && data.models.length > 0) {
          set({ models: data.models });
        }
      }
    } catch (e) {
      console.warn('[MasterCoderStore] Failed to fetch models:', e);
    } finally {
      set({ isLoadingModels: false });
    }
  },

  setSelectedModelId: (modelId) => set({ selectedModelId: modelId }),
  setFamilyFilter: (filter) => set({ familyFilter: filter }),
  setActiveCodingMode: (mode) => set({ activeCodingMode: mode }),
  setSystemInstructions: (instructions) => set({ systemInstructions: instructions }),
  toggleTeamMode: () => set((s) => ({ isTeamMode: !s.isTeamMode })),
  setTeamModels: (models) => set({ selectedTeamModels: models }),

  addAttachedFile: (file) =>
    set((s) => ({
      attachedFiles: [...s.attachedFiles.filter((f) => f.name !== file.name), file],
    })),
  removeAttachedFile: (name) =>
    set((s) => ({
      attachedFiles: s.attachedFiles.filter((f) => f.name !== name),
    })),
  clearAttachedFiles: () => set({ attachedFiles: [] }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  getActiveConversation: () => {
    const { conversations, activeConversationId } = get();
    return conversations.find((c) => c.id === activeConversationId) || conversations[0];
  },

  newConversation: () => {
    const newConv = createInitialAssistantConversation('coder');
    const updated = [newConv, ...get().conversations];
    set({
      conversations: updated,
      activeConversationId: newConv.id,
      currentTeamResults: [],
      currentSynthesizedResult: null,
      lastError: null,
    });
    assistantHistoryService.saveConversations('coder', updated);
  },

  selectConversation: (id) => {
    set({
      activeConversationId: id,
      currentTeamResults: [],
      currentSynthesizedResult: null,
      lastError: null,
    });
  },

  renameConversation: (id, newTitle) => {
    const updated = get().conversations.map((c) =>
      c.id === id ? { ...c, title: newTitle.trim() || c.title, updatedAt: Date.now() } : c
    );
    set({ conversations: updated });
    assistantHistoryService.saveConversations('coder', updated);
  },

  deleteConversation: (id) => {
    const filtered = get().conversations.filter((c) => c.id !== id);
    const finalConvs = filtered.length > 0 ? filtered : [createInitialAssistantConversation('coder')];
    set({
      conversations: finalConvs,
      activeConversationId: finalConvs[0].id,
      currentTeamResults: [],
      currentSynthesizedResult: null,
    });
    assistantHistoryService.saveConversations('coder', finalConvs);
    assistantHistoryService.deleteConversation('coder', id);
  },

  clearAllConversations: () => {
    const fresh = [createInitialAssistantConversation('coder')];
    set({
      conversations: fresh,
      activeConversationId: fresh[0].id,
      currentTeamResults: [],
      currentSynthesizedResult: null,
    });
    assistantHistoryService.saveConversations('coder', fresh);
    assistantHistoryService.deleteConversation('coder');
  },

  sendCodingMessage: async (prompt: string) => {
    if (!prompt.trim() || get().isStreaming) return;

    // Route to Coding Team if team mode is enabled
    if (get().isTeamMode) {
      return get().executeCodingTeam(prompt);
    }

    const { selectedModelId, activeCodingMode, systemInstructions, attachedFiles } = get();
    let currentConv = get().getActiveConversation();
    if (!currentConv) {
      currentConv = createInitialAssistantConversation('coder');
      set({ conversations: [currentConv], activeConversationId: currentConv.id });
    }

    // Build context with attached code files
    let fullUserContent = prompt.trim();
    if (attachedFiles.length > 0) {
      const fileContext = attachedFiles
        .map((f) => `### File: ${f.name} (${f.language})\n\`\`\`${f.language}\n${f.content}\n\`\`\``)
        .join('\n\n');
      fullUserContent = `${fileContext}\n\n### User Request:\n${fullUserContent}`;
    }

    const modePrefixes: Record<CodingMode, string> = {
      generate: 'Generate production-ready code with tests:',
      debug: 'Debug this code/error and provide root cause + exact fix:',
      explain: 'Explain how this code works step by step with architectural details:',
      review: 'Perform a comprehensive code review focusing on security, performance, and clean code:',
      refactor: 'Refactor this code for optimal readability, performance, and modern patterns:',
      architecture: 'Design a scalable software architecture, schemas, and API contracts:',
    };

    const userMessage: AiMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: prompt.trim(),
      timestamp: Date.now(),
    };

    const assistantPlaceholder: AiMessage = {
      id: `msg_a_${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      modelUsed: selectedModelId,
      providerUsed: (selectedModelId.startsWith('gemini') ? 'gemini' : selectedModelId.startsWith('claude') ? 'abhibots' : 'groq') as any,
    };

    const updatedMessages = [...currentConv.messages, userMessage, assistantPlaceholder];
    const isFirstTurn = currentConv.messages.length === 0;
    const conversationTitle = isFirstTurn ? prompt.trim().slice(0, 32) + (prompt.length > 32 ? '...' : '') : currentConv.title;

    const updatedConv: AiConversation = {
      ...currentConv,
      title: conversationTitle,
      updatedAt: Date.now(),
      messages: updatedMessages,
    };

    const allConvs = get().conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c));
    set({ conversations: allConvs, isStreaming: true, lastError: null });
    assistantHistoryService.saveConversations('coder', allConvs);

    const apiMessages = [
      {
        role: 'system',
        content: `You are MASTER CODER, an elite programming intelligence. Mode: ${activeCodingMode.toUpperCase()}.\nInstructions: ${systemInstructions}\n${modePrefixes[activeCodingMode]}`,
      },
      ...currentConv.messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: fullUserContent },
    ];

    activeAbortController = new AbortController();
    let accumulatedText = '';

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: activeAbortController.signal,
        body: JSON.stringify({
          model: selectedModelId,
          messages: apiMessages,
          stream: true,
          temperature: 0.2, // low temperature for precise code
          max_tokens: 3500,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `Coding request failed (HTTP ${res.status})`);
      }

      if (!res.body) throw new Error('Response stream body empty');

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
              accumulatedText += chunk;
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

      const finalConvs = get().conversations.map((c) => {
        if (c.id === updatedConv.id) {
          const msgs = c.messages.map((m) =>
            m.id === assistantPlaceholder.id
              ? { ...m, content: accumulatedText || 'Code generation completed.' }
              : m
          );
          return { ...c, messages: msgs, updatedAt: Date.now() };
        }
        return c;
      });
      set({ conversations: finalConvs });
      assistantHistoryService.saveConversations('coder', finalConvs);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        const errorMsg = err?.message || 'Failed to complete coding task';
        set({ lastError: errorMsg });
      }
    } finally {
      set({ isStreaming: false });
      activeAbortController = null;
    }
  },

  executeCodingTeam: async (prompt: string) => {
    const { selectedTeamModels, systemInstructions, attachedFiles } = get();
    if (!prompt.trim() || get().isTeamExecuting) return;

    let fullUserContent = prompt.trim();
    if (attachedFiles.length > 0) {
      const fileContext = attachedFiles
        .map((f) => `### File: ${f.name} (${f.language})\n\`\`\`${f.language}\n${f.content}\n\`\`\``)
        .join('\n\n');
      fullUserContent = `${fileContext}\n\n### User Coding Problem:\n${fullUserContent}`;
    }

    set({
      isTeamExecuting: true,
      currentTeamResults: [],
      currentSynthesizedResult: null,
      lastError: null,
    });

    try {
      const res = await fetch('/api/ai/coder/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          models: selectedTeamModels,
          messages: [
            {
              role: 'system',
              content: `You are a member of the elite Master Coder AI Team. Instructions: ${systemInstructions}. Provide complete, robust code solutions.`,
            },
            { role: 'user', content: fullUserContent },
          ],
          synthesize: false,
        }),
      });

      if (!res.ok) {
        throw new Error(`Coding Team request failed (HTTP ${res.status})`);
      }

      const data = await res.json();
      if (Array.isArray(data?.results)) {
        set({ currentTeamResults: data.results });
      }
    } catch (err: any) {
      set({ lastError: err?.message || 'Coding Team execution encountered an error' });
    } finally {
      set({ isTeamExecuting: false });
    }
  },

  synthesizeTeamResults: async () => {
    const { currentTeamResults } = get();
    const valid = currentTeamResults.filter((r) => r.success && r.content);
    if (valid.length === 0 || get().isSynthesizing) return;

    set({ isSynthesizing: true });
    try {
      const comparisonPrompt = `Compare and synthesize the following proposed solutions from our Coding Team:\n\n${valid
        .map((r) => `### ${r.modelName} (${r.family}):\n${r.content}`)
        .join('\n\n---\n\n')}\n\nTask:\n1. Provide a succinct trade-offs breakdown of each model's implementation.\n2. Synthesize the single best, definitive production-grade implementation merging the best aspects of all models.`;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gemini-3.5-flash',
          messages: [{ role: 'user', content: comparisonPrompt }],
          stream: false,
          max_tokens: 3000,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const synthesizedText = data?.choices?.[0]?.message?.content || '';
        set({ currentSynthesizedResult: synthesizedText });
      }
    } catch (e: any) {
      console.warn('[MasterCoder] Synthesis failed:', e);
    } finally {
      set({ isSynthesizing: false });
    }
  },

  stopGeneration: () => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    set({ isStreaming: false, isTeamExecuting: false });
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

    await get().sendCodingMessage(lastUserMsg.content);
  },
}));
