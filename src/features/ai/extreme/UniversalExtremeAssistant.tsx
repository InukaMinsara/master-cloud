/**
 * src/features/ai/extreme/UniversalExtremeAssistant.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — UNIVERSAL MASTER EXTREME ASSISTANT
 * Globally accessible AI orchestrator mounted in AppLayout.
 * Context-aware across Drive, Docs, Sheets, Media, Video Player, and Settings.
 * Features Level 2/3 Action Previews, Interactive Confirmations, Workflow Progress,
 * Context Sharing controls, and persistent user memory.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Cpu,
  X,
  Minus,
  Sparkles,
  Send,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Check,
  AlertTriangle,
  Play,
  Clock,
  ArrowRight,
  Eye,
  EyeOff,
  History,
  RotateCcw,
  Square,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useFileStore } from '@/stores/fileStore';
import { usePreviewStore } from '@/stores/previewStore';
import { useVideoPlayerStore } from '@/stores/videoPlayerStore';
import { MasterExtremeBrain } from './brain/MasterExtremeBrain';
import { ExtremeContextManager, AppLocationContext } from './brain/ExtremeContextManager';
import { ExtremeMemoryManager } from './brain/ExtremeMemoryManager';
import { ExtremeActivityLogger, AiActivityRecord } from './brain/ExtremeActivityLogger';
import { ActionPreview } from './brain/ExtremePermissionManager';
import { WorkflowPlan } from './brain/ExtremeWorkflowEngine';
import { MasterAi2Markdown } from '../components/MasterAi2Markdown';
import { toast } from 'sonner';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelUsed?: string;
  latencyMs?: number;
  preview?: ActionPreview;
  timestamp: number;
}

export const UniversalExtremeAssistant: React.FC = () => {
  const location = useLocation();
  const isDocs =
    location.pathname.includes('/canvas/docs') ||
    location.pathname.includes('/canvas/slides') ||
    location.pathname.includes('/canvas/sheets') ||
    location.pathname.includes('/canvas/forms') ||
    location.pathname.includes('/canvas/draw') ||
    location.pathname.includes('/canvas/sites') ||
    location.pathname.includes('/canvas/vids') ||
    location.pathname.includes('/canvas/pics') ||
    location.pathname.includes('/canvas/maps') ||
    location.pathname.includes('/canvas/whiteboard') ||
    location.pathname.includes('/whiteboard') ||
    location.pathname.includes('/canvas/notes') ||
    location.pathname.includes('/notes') ||
    location.pathname.includes('/canvas/tasks') ||
    location.pathname.includes('/tasks') ||
    location.pathname.includes('/canvas/calendar') ||
    location.pathname.includes('/calendar') ||
    location.pathname.includes('/canvas/pdf') ||
    location.pathname.includes('/pdf') ||
    location.pathname.includes('/play') ||
    location.pathname.includes('/canvas/play');
  const { user } = useAuthStore();
  const { selectedItemIds, files, currentFolderId } = useFileStore();
  const { activeFile } = usePreviewStore();
  const { fileName, currentTime, duration } = useVideoPlayerStore();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activePlan, setActivePlan] = useState<WorkflowPlan | null>(null);
  const [pendingAction, setPendingAction] = useState<ActionPreview | null>(null);
  const [isContextEnabled, setIsContextEnabled] = useState(true);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AiActivityRecord[]>([]);

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const brainRef = useRef<MasterExtremeBrain | null>(null);

  // Initialize brain singleton with workflow update callback
  if (!brainRef.current) {
    brainRef.current = new MasterExtremeBrain((plan) => {
      setActivePlan({ ...plan });
    });
  }

  // Derive active location context
  const selectedFile = activeFile || (selectedItemIds.length > 0 ? files.find((f) => f.id === selectedItemIds[0]) : null);
  const appContext: AppLocationContext = {
    pathname: location.pathname,
    moduleName: ExtremeContextManager.resolveModuleName(location.pathname),
    activeFolderId: currentFolderId,
    selectedFile: selectedFile ? { id: selectedFile.id, name: selectedFile.name, size: selectedFile.size_bytes, mimeType: selectedFile.mime_type } : null,
    playbackState: fileName ? {
      videoFileId: selectedFile?.id || undefined,
      videoName: fileName,
      currentTimeSeconds: currentTime,
      durationSeconds: duration,
    } : null,
    userEmail: user?.email,
  };

  const contextualSuggestions = ExtremeContextManager.getContextualSuggestions(appContext.moduleName);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, pendingAction, activePlan, isProcessing]);

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query || isProcessing) return;

    setInput('');
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsProcessing(true);

    try {
      const res = await brainRef.current!.processQuery(query, appContext, user?.email);

      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: res.text,
        modelUsed: res.modelUsed,
        latencyMs: res.latencyMs,
        preview: res.pendingAction,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, aiMsg]);
      if (res.pendingAction) {
        setPendingAction(res.pendingAction);
      }
      if (res.plan) {
        setActivePlan(res.plan);
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        role: 'assistant',
        content: `⚠️ **Operation Error**: ${err?.message || 'Failed to process request.'}`,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmAction = async (action: ActionPreview) => {
    try {
      toast.info(`Executing confirmed action: ${action.summary}...`);
      await brainRef.current!.confirmPendingAction(action, user?.email);
      setPendingAction(null);
      toast.success(`Action completed successfully!`);

      // Resume workflow if active
      if (activePlan && activePlan.status === 'waiting_confirmation') {
        const resumed = await brainRef.current!.getWorkflowEngine().resumeAfterApproval(user?.email);
        if (resumed) setActivePlan({ ...resumed });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `conf_${Date.now()}`,
          role: 'assistant',
          content: `✅ **Action Confirmed & Executed**: ${action.summary}`,
          timestamp: Date.now(),
        },
      ]);
    } catch (err: any) {
      toast.error(`Execution failed: ${err?.message || 'Error'}`);
    }
  };

  const handleRejectAction = (action: ActionPreview) => {
    brainRef.current!.rejectPendingAction(action, user?.email);
    setPendingAction(null);
    toast.info('Action cancelled by user.');
    setMessages((prev) => [
      ...prev,
      {
        id: `rej_${Date.now()}`,
        role: 'assistant',
        content: `❌ **Action Cancelled**: You rejected ${action.summary}. No changes were made.`,
        timestamp: Date.now(),
      },
    ]);
  };

  const toggleContextSharing = () => {
    const next = !isContextEnabled;
    setIsContextEnabled(next);
    ExtremeContextManager.setContextSharing(next);
    toast.info(`Context sharing ${next ? 'Enabled' : 'Disabled'}.`);
  };

  const openAuditTrail = () => {
    setAuditLogs(ExtremeActivityLogger.getLogs(user?.email, 30));
    setShowAuditModal(true);
  };

  return (
    <>
      {/* ── 1. FLOATING LAUNCHER PILL (Bottom-Right) ── */}
      {!isOpen && (
        <button
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          className={`fixed ${isDocs ? 'bottom-11 right-6' : 'bottom-20 md:bottom-6 right-6'} z-40 flex items-center gap-2.5 rounded-full border border-purple-500/40 bg-zinc-950/90 px-4 py-2.5 shadow-2xl shadow-purple-950/60 backdrop-blur-xl hover:border-purple-500 hover:scale-105 transition-all group`}
          title="Open MASTER EXTREME Universal Assistant"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-purple-600 via-indigo-600 to-emerald-400 p-0.5 shadow">
            <div className="flex h-full w-full items-center justify-center rounded-full bg-zinc-950">
              <Cpu className="h-3.5 w-3.5 text-purple-400 group-hover:rotate-12 transition-transform" />
            </div>
          </div>
          <div className="text-left hidden sm:block">
            <p className="text-xs font-bold tracking-tight text-white flex items-center gap-1.5">
              <span>MASTER EXTREME</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </p>
            <p className="text-[10px] text-zinc-400 capitalize">
              {appContext.moduleName} Intelligence
            </p>
          </div>
        </button>
      )}

      {/* ── 2. DOCKABLE FLOATING AI DRAWER ── */}
      {isOpen && (
        <div
          className={`fixed ${isDocs ? 'bottom-9 right-14' : 'bottom-20 md:bottom-6 right-4 sm:right-6'} z-50 flex flex-col rounded-2xl border border-purple-500/30 bg-zinc-950/95 shadow-2xl shadow-purple-950/80 backdrop-blur-2xl transition-all duration-300 ${
            isMinimized
              ? 'h-14 w-80 sm:w-96 overflow-hidden'
              : 'h-[580px] max-h-[85vh] w-[92vw] sm:w-[440px] md:w-[480px]'
          }`}
        >
          {/* Header Bar */}
          <div className="flex-none flex items-center justify-between border-b border-purple-500/20 bg-gradient-to-r from-purple-950/40 via-zinc-950 to-zinc-950 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 p-0.5 shadow">
                <Cpu className="h-4 w-4 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-white">MASTER EXTREME</h3>
                  <span className="rounded bg-purple-500/20 px-1 py-0.2 text-[9px] font-semibold text-purple-300 uppercase">
                    Brain
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400 font-medium truncate max-w-[180px]">
                  📍 {appContext.moduleName.toUpperCase()}
                  {appContext.selectedFile ? ` • ${appContext.selectedFile.name}` : ''}
                </p>
              </div>
            </div>

            {/* Header Controls */}
            <div className="flex items-center gap-1 text-zinc-400">
              <button
                onClick={toggleContextSharing}
                className={`p-1.5 rounded-lg hover:bg-white/5 transition-colors ${isContextEnabled ? 'text-purple-400' : 'text-zinc-600'}`}
                title={isContextEnabled ? 'Context Sharing Active' : 'Context Sharing Paused'}
              >
                {isContextEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={openAuditTrail}
                className="p-1.5 rounded-lg hover:bg-white/5 hover:text-white transition-colors"
                title="View AI Audit Trail"
              >
                <History className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 rounded-lg hover:bg-white/5 hover:text-white transition-colors"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/5 hover:text-white transition-colors"
                title="Close"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Message Stream Area */}
              <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 font-sans">
                {messages.length === 0 ? (
                  <div className="space-y-4 py-6 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">Universal Assistant Active</h4>
                      <p className="text-xs text-zinc-400 max-w-xs mx-auto mt-1">
                        I am connected to your Cloud Drive, documents, media, and settings. How can I help you in {appContext.moduleName}?
                      </p>
                    </div>

                    {/* Contextual Suggestions */}
                    <div className="space-y-1.5 text-left pt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-purple-400/80 px-1">
                        Suggested in {appContext.moduleName.toUpperCase()}
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {contextualSuggestions.map((prompt, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleSend(prompt)}
                            className="flex items-center justify-between rounded-xl border border-white/5 bg-zinc-900/60 p-2.5 text-left text-xs text-zinc-300 hover:border-purple-500/30 hover:bg-purple-950/20 hover:text-white transition-all group"
                          >
                            <span className="line-clamp-1 pr-2">{prompt}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-zinc-600 group-hover:text-purple-400 flex-shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col gap-1 text-xs ${
                        m.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 max-w-[90%] leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-purple-600 text-white rounded-br-sm shadow'
                            : 'bg-zinc-900/90 border border-white/10 text-zinc-200 rounded-bl-sm shadow'
                        }`}
                      >
                        {m.role === 'user' ? (
                          <p className="whitespace-pre-wrap">{m.content}</p>
                        ) : (
                          <MasterAi2Markdown content={m.content} />
                        )}
                      </div>

                      {m.role === 'assistant' && (
                        <div className="flex items-center gap-1.5 text-[9px] text-zinc-500 px-1 font-mono">
                          {m.modelUsed && <span>{m.modelUsed.split('/').pop()}</span>}
                          {m.latencyMs && <span>• {m.latencyMs}ms</span>}
                        </div>
                      )}
                    </div>
                  ))
                )}

                {/* ── Level 2/3 ACTION PREVIEW & CONFIRMATION CARD ── */}
                {pendingAction && (
                  <div className={`rounded-xl border p-3.5 shadow-xl transition-all ${
                    pendingAction.level === 3
                      ? 'border-red-500/50 bg-red-950/20 text-red-200'
                      : 'border-amber-500/50 bg-amber-950/20 text-amber-200'
                  }`}>
                    <div className="flex items-center gap-2 mb-2 font-bold text-xs">
                      {pendingAction.level === 3 ? (
                        <ShieldAlert className="h-4 w-4 text-red-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                      )}
                      <span>Action Confirmation Required ({pendingAction.level === 3 ? 'Destructive' : 'Reversible'})</span>
                    </div>

                    <p className="text-xs font-semibold text-white mb-1.5">
                      {pendingAction.summary}
                    </p>

                    {pendingAction.affectedItems.length > 0 && (
                      <div className="mb-3 space-y-1 rounded-lg bg-black/40 p-2 text-[11px] font-mono">
                        {pendingAction.affectedItems.map((item, i) => (
                          <div key={i} className="flex justify-between text-zinc-300">
                            <span className="font-bold truncate">{item.name}</span>
                            <span className="text-zinc-500">{item.details}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleConfirmAction(pendingAction)}
                        className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold text-white shadow transition-all ${
                          pendingAction.level === 3
                            ? 'bg-red-600 hover:bg-red-500'
                            : 'bg-emerald-600 hover:bg-emerald-500'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Confirm & Execute</span>
                      </button>
                      <button
                        onClick={() => handleRejectAction(pendingAction)}
                        className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* ── MULTI-STEP WORKFLOW PROGRESS BAR ── */}
                {activePlan && activePlan.status === 'in_progress' && (
                  <div className="rounded-xl border border-purple-500/30 bg-purple-950/20 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-purple-200">
                      <span>Workflow: {activePlan.steps.length} Steps</span>
                      <button
                        onClick={() => brainRef.current!.getWorkflowEngine().cancelWorkflow()}
                        className="text-[10px] text-red-400 hover:underline"
                      >
                        Cancel Workflow
                      </button>
                    </div>

                    <div className="space-y-1">
                      {activePlan.steps.map((step) => (
                        <div key={step.id} className="flex items-center gap-2 text-xs">
                          <span className={`h-2 w-2 rounded-full ${
                            step.status === 'completed'
                              ? 'bg-emerald-400'
                              : step.status === 'running'
                              ? 'bg-purple-400 animate-pulse'
                              : step.status === 'waiting_confirmation'
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-zinc-700'
                          }`} />
                          <span className={`truncate ${step.status === 'completed' ? 'text-zinc-400 line-through' : 'text-zinc-200'}`}>
                            {step.stepNumber}. {step.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isProcessing && (
                  <div className="flex items-center gap-2 py-2 text-xs text-purple-400 animate-pulse">
                    <Cpu className="h-4 w-4 animate-spin" />
                    <span>MASTER EXTREME coordinating tools & model...</span>
                  </div>
                )}
              </div>

              {/* Composer Input Form */}
              <div className="flex-none p-3 border-t border-purple-500/20 bg-zinc-950">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="flex items-center gap-2 rounded-xl border border-purple-500/30 bg-zinc-900/90 px-3 py-1.5 focus-within:border-purple-500 transition-all"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={`Ask or command in ${appContext.moduleName}...`}
                    className="flex-1 bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
                    disabled={isProcessing}
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || isProcessing}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-600 text-white hover:bg-purple-500 transition-all disabled:opacity-30"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── 3. AI AUDIT TRAIL MODAL ── */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-purple-500/30 bg-zinc-950 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <History className="h-4 w-4 text-purple-400" />
                <span>AI Activity & Audit Trail</span>
              </div>
              <button
                onClick={() => setShowAuditModal(false)}
                className="text-zinc-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2">
              {auditLogs.length === 0 ? (
                <p className="text-center py-6 text-xs text-zinc-500">No activity logged yet.</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="rounded-xl border border-white/5 bg-zinc-900/50 p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{log.toolName}</span>
                      <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.2 rounded ${
                        log.status === 'confirmed' || log.status === 'executed'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}>
                        {log.status}
                      </span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">{log.summary}</p>
                    <p className="font-mono text-[9px] text-zinc-600">
                      {new Date(log.timestamp).toLocaleTimeString()} • Level {log.level}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-white/5">
              <button
                onClick={() => setShowAuditModal(false)}
                className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
