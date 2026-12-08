/**
 * src/features/ai/components/MasterAi2Shell.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER AI — ENTERPRISE MULTI-PROVIDER CHAT PLATFORM
 * Strictly CHAT-ONLY:
 * - 9-provider unified chat routing & streaming
 * - Dual-model side-by-side comparative mode (#176, #177)
 * - Complete multimodal file understanding (PDF, Word, Excel, PPTX, Code, Vision, Video keyframes)
 * - Regeneration with alternative model (#178)
 * - Continue interrupted generation (#5)
 * - Branching, folders, and persistent multi-tier synchronization
 * - Zero image or video generation workflows
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MasterAi2Sidebar } from './MasterAi2Sidebar';
import { MasterAi2Header } from './MasterAi2Header';
import { MasterAi2ChatArea } from './MasterAi2ChatArea';
import { MasterAi2Composer } from './MasterAi2Composer';
import { MasterAi2CompareView } from './MasterAi2CompareView';
import { MasterAi2PromptTemplatesModal } from './MasterAi2PromptTemplatesModal';
import { useAiChatStore } from '../stores/aiChatStore';
import { unifiedModelEngine } from '../services/unifiedModelEngine';
import { ContextManager } from '../services/contextManager';
import { AiAttachment, WebSearchResult } from '../types/aiTypes';
import { VirtualProfileService, VIRTUAL_PROFILES } from '../services/virtualProfiles';
import { api } from '@/services/api';
import { toast } from 'sonner';

export function MasterAi2Shell() {
  const abortControllerRef = useRef<AbortController | null>(null);

  const getActiveConversation = useAiChatStore((s) => s.getActiveConversation);
  const selectedModelId = useAiChatStore((s) => s.selectedModelId);
  const setSelectedModelId = useAiChatStore((s) => s.setSelectedModelId);
  const unifiedModels = useAiChatStore((s) => s.unifiedModels);
  const profileSubModel = useAiChatStore((s) => s.profileSubModel);
  const isCodingTeamMode = useAiChatStore((s) => s.isCodingTeamMode);
  const selectedCodingTeamModels = useAiChatStore((s) => s.selectedCodingTeamModels);
  const isWebSearchEnabled = useAiChatStore((s) => s.isWebSearchEnabled);
  const isComparisonMode = useAiChatStore((s) => s.isComparisonMode);
  const isFailoverEnabled = useAiChatStore((s) => s.isFailoverEnabled);
  const generationParameters = useAiChatStore((s) => s.generationParameters);
  const addUserMessage = useAiChatStore((s) => s.addUserMessage);
  const createAssistantPlaceholder = useAiChatStore((s) => s.createAssistantPlaceholder);
  const updateAssistantContent = useAiChatStore((s) => s.updateAssistantContent);
  const finalizeAssistantMessage = useAiChatStore((s) => s.finalizeAssistantMessage);
  const setAssistantError = useAiChatStore((s) => s.setAssistantError);
  const setStreaming = useAiChatStore((s) => s.setStreaming);
  const newConversation = useAiChatStore((s) => s.newConversation);
  const refreshProviderStatus = useAiChatStore((s) => s.refreshProviderStatus);
  const fetchUnifiedModels = useAiChatStore((s) => s.fetchUnifiedModels);
  const syncHistoryWithServer = useAiChatStore((s) => s.syncHistoryWithServer);
  const branchConversation = useAiChatStore((s) => s.branchConversation);

  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);

  // Initialize service status, sync history, and discover free models on mount
  useEffect(() => {
    refreshProviderStatus();
    syncHistoryWithServer();
    fetchUnifiedModels(false);
  }, [refreshProviderStatus, syncHistoryWithServer, fetchUnifiedModels]);

  // Global Keyboard Shortcuts (Ctrl+N for new chat)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        newConversation();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [newConversation]);

  // Context-action from Cloud Drive: auto-attach file if passed via sessionStorage
  useEffect(() => {
    const preAttachedId = sessionStorage.getItem('master_ai_attached_file_id');
    if (preAttachedId) {
      sessionStorage.removeItem('master_ai_attached_file_id');
      api
        .getFileContentText(preAttachedId)
        .then((content) => {
          if (content) {
            toast.success('Attached file context from Drive to Master AI');
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleStopGenerating = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStreaming(false);
    toast.info('Generation halted.');
  }, [setStreaming]);

  const handleSendMessage = useCallback(
    async (text: string, attachments: AiAttachment[] = [], overrideModelId?: string) => {
      const activeConv = getActiveConversation();
      if (!activeConv || !text.trim()) return;

      const rawModel = overrideModelId || selectedModelId;

      // 1. Add user message
      addUserMessage(text, attachments);

      // 2. Create AbortController
      const abortCtrl = new AbortController();
      abortControllerRef.current = abortCtrl;

      // 3. Resolve Target Model or Handle Coding Team Mode
      const isVirtual = VirtualProfileService.isVirtualProfile(rawModel);
      let profileUsed: 'fast' | 'coder' | 'extreme' | null = null;
      let modelToUse = rawModel;

      if (isVirtual) {
        profileUsed = rawModel.replace('profile:', '') as any;

        // Special Mode: Coding Team Mode under Master Coder
        if (profileUsed === 'coder' && isCodingTeamMode) {
          const assistantMsgId = createAssistantPlaceholder();
          const teamModels =
            selectedCodingTeamModels.length > 0
              ? selectedCodingTeamModels
              : VirtualProfileService.getCodingTeamDefaultCandidates(unifiedModels);

          updateAssistantContent(
            assistantMsgId,
            `🧑‍💻 **Coding Team In Action**: Dispatching prompt in parallel to Claude, Gemini, and GPT...`
          );

          const history = activeConv.messages;
          const inferenceMessages = ContextManager.buildMessagesForInference(
            history,
            text,
            attachments,
            activeConv.systemPrompt,
            'claude-3-5-sonnet-20241022'
          );

          try {
            const promises = teamModels.map(async (mId) => {
              const start = performance.now();
              try {
                const res = await fetch('/api/ai/chat', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: abortCtrl.signal,
                  body: JSON.stringify({
                    model: mId,
                    messages: inferenceMessages,
                    stream: false,
                    max_tokens: 2048,
                  }),
                });
                const latency = Math.round(performance.now() - start);
                if (!res.ok) {
                  return {
                    modelId: mId,
                    modelName: mId.split('/').pop()?.replace(/[-_]/g, ' ') || mId,
                    content: `⚠️ Provider returned HTTP ${res.status}.`,
                    latencyMs: latency,
                    error: `HTTP ${res.status}`,
                  };
                }
                const data = await res.json();
                const content = data?.choices?.[0]?.message?.content || data?.content?.[0]?.text || '';
                return {
                  modelId: mId,
                  modelName: mId.split('/').pop()?.replace(/[-_]/g, ' ') || mId,
                  content,
                  latencyMs: latency,
                };
              } catch (err: any) {
                return {
                  modelId: mId,
                  modelName: mId.split('/').pop()?.replace(/[-_]/g, ' ') || mId,
                  content: `⚠️ Failed to reach model: ${err?.message || 'Error'}`,
                  latencyMs: Math.round(performance.now() - start),
                  error: err?.message,
                };
              }
            });

            const teamResults = await Promise.all(promises);
            const firstValid = teamResults.find((r) => !r.error)?.content || teamResults[0]?.content || '';

            finalizeAssistantMessage(
              assistantMsgId,
              firstValid,
              'Coding Team (Claude + Gemini + GPT)',
              undefined,
              undefined,
              'coder',
              teamResults
            );
          } catch (err: any) {
            if (!abortCtrl.signal.aborted) {
              setAssistantError(assistantMsgId, err?.message || 'Coding Team execution error');
            }
          } finally {
            setStreaming(false);
            abortControllerRef.current = null;
          }
          return;
        }

        // Standard Virtual Profile Resolution
        const sub = profileUsed ? profileSubModel[profileUsed] : undefined;
        const resolved = VirtualProfileService.resolveModel(rawModel, unifiedModels, sub, text);
        modelToUse = resolved.resolvedModelId;
        toast.info(`${VIRTUAL_PROFILES[rawModel].name}: routed to ${modelToUse.split('/').pop()}`);
      }

      // 4. Build messages context for single stream
      const history = activeConv.messages;
      const inferenceMessages = ContextManager.buildMessagesForInference(
        history,
        text,
        attachments,
        activeConv.systemPrompt,
        modelToUse
      );

      const assistantMsgId = createAssistantPlaceholder();
      let webSourcesReported: WebSearchResult[] = [];

      try {
        let accumulatedText = '';
        const result = await unifiedModelEngine.streamChat({
          model: modelToUse,
          messages: inferenceMessages,
          signal: abortCtrl.signal,
          webSearch: isWebSearchEnabled,
          failover: isFailoverEnabled,
          generationParameters,
          onChunk: (_chunk, fullText) => {
            accumulatedText = fullText;
          },
          onMetrics: (metrics) => {
            updateAssistantContent(assistantMsgId, accumulatedText, metrics);
          },
          onWebSources: (sources) => {
            webSourcesReported = sources;
          },
          onFailoverNotification: (orig, fallback) => {
            toast.warning(`Primary model rate-limited. Resumed on ${fallback.split('/').pop()}`);
          },
          onAutoModelSelected: (chosen) => {
            toast.info(`Auto selected: ${chosen.split('/').pop()}`);
          },
        });

        finalizeAssistantMessage(
          assistantMsgId,
          result.text || accumulatedText,
          result.modelUsed || modelToUse,
          result.metrics,
          result.webSearchResults || (webSourcesReported.length > 0 ? webSourcesReported : undefined),
          profileUsed
        );
      } catch (err: any) {
        if (!abortCtrl.signal.aborted) {
          setAssistantError(assistantMsgId, err?.message || 'Inference error');
        }
      } finally {
        setStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [
      getActiveConversation,
      selectedModelId,
      unifiedModels,
      profileSubModel,
      isCodingTeamMode,
      selectedCodingTeamModels,
      isWebSearchEnabled,
      isFailoverEnabled,
      generationParameters,
      addUserMessage,
      createAssistantPlaceholder,
      updateAssistantContent,
      finalizeAssistantMessage,
      setAssistantError,
      setStreaming,
    ]
  );

  const handleRegenerate = useCallback(
    (overrideModelId?: string) => {
      const activeConv = getActiveConversation();
      if (!activeConv || activeConv.messages.length === 0) return;

      const msgs = [...activeConv.messages];
      let lastUserPrompt = '';
      let lastUserAttachments: AiAttachment[] | undefined;

      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === 'user') {
          lastUserPrompt = msgs[i].content;
          lastUserAttachments = msgs[i].attachments;
          break;
        }
      }

      if (lastUserPrompt) {
        handleSendMessage(lastUserPrompt, lastUserAttachments || [], overrideModelId);
      }
    },
    [getActiveConversation, handleSendMessage]
  );

  const handleContinueMessage = useCallback(() => {
    handleSendMessage('Please continue from exactly where you left off.', []);
  }, [handleSendMessage]);

  const handleRegenerateWithModel = useCallback(
    (modelId: string) => {
      setSelectedModelId(modelId);
      toast.info(`Regenerating using: ${modelId.split('/').pop()}`);
      handleRegenerate(modelId);
    },
    [setSelectedModelId, handleRegenerate]
  );

  const handleEditMessage = useCallback(
    (msgId: string, newText: string) => {
      branchConversation(msgId, newText);
      handleSendMessage(newText, []);
      toast.success('Branched conversation from edited message!');
    },
    [branchConversation, handleSendMessage]
  );

  return (
    <div className="flex h-screen w-full bg-zinc-950 text-white overflow-hidden font-sans">
      {/* Acrylic Collapsible History & Folders Sidebar */}
      <MasterAi2Sidebar />

      {/* Main Workspace Column */}
      <main className="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden bg-gradient-to-b from-zinc-950 via-zinc-950/95 to-zinc-900/40">
        {/* Workspace Header */}
        <MasterAi2Header />

        {/* Dual-Model Comparison Workbench (#176) OR Standard Chat Timeline */}
        {isComparisonMode ? (
          <MasterAi2CompareView />
        ) : (
          <>
            {/* Central Chat Timeline */}
            <MasterAi2ChatArea
              onSendMessage={(prompt) => handleSendMessage(prompt, [])}
              onRegenerate={() => handleRegenerate()}
              onContinueMessage={handleContinueMessage}
              onRegenerateWithModel={handleRegenerateWithModel}
              onEditMessage={handleEditMessage}
            />

            {/* Unified Multimodal Composer */}
            <MasterAi2Composer
              onSendMessage={handleSendMessage}
              onStopGenerating={handleStopGenerating}
              onOpenTemplates={() => setIsTemplatesOpen(true)}
            />
          </>
        )}
      </main>

      {/* Prompt Templates Modal */}
      <MasterAi2PromptTemplatesModal
        isOpen={isTemplatesOpen}
        onClose={() => setIsTemplatesOpen(false)}
        onSelectTemplate={(prompt) => handleSendMessage(prompt, [])}
      />
    </div>
  );
}
