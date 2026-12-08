/**
 * src/features/ai/services/assistantHistoryService.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — ISOLATED PERSISTENT CHAT HISTORY SYSTEM
 * Provides dedicated, isolated conversation history per assistant:
 * - 'fast'    -> MASTER FAST (Groq LPU)
 * - 'coder'   -> MASTER CODER (Claude + Gemini + GPT)
 * - 'extreme' -> MASTER EXTREME (All-Provider Orchestration)
 * - 'master'  -> MASTER AI (Enterprise Multimodal)
 *
 * Persists in dual-tier storage:
 * 1. Synchronous localStorage: `master_cloud_history_${assistant}_${userKey}`
 * 2. Asynchronous Server Disk: `/api/ai/history?assistant=${assistant}&userId=${userKey}`
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { AiConversation, AiMessage } from '../types/aiTypes';
import { useAuthStore } from '@/stores/authStore';

export type AssistantType = 'fast' | 'coder' | 'extreme' | 'master';

export function createInitialAssistantConversation(assistant: AssistantType): AiConversation {
  const titles: Record<AssistantType, string> = {
    fast: 'Fast Chat',
    coder: 'Coding Session',
    extreme: 'Extreme Chat',
    master: 'New Conversation',
  };

  return {
    id: `conv_${assistant}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    title: titles[assistant] || 'New Chat',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
}

class AssistantHistoryService {
  private syncTimeouts: Record<string, any> = {};

  /**
   * Resolves current user key for storage partitioning
   */
  public getUserKey(): string {
    try {
      const authUser = useAuthStore.getState().user;
      if (authUser?.id || authUser?.email) {
        const id = (authUser.email || authUser.id).toLowerCase();
        return id.replace(/[^a-zA-Z0-9_-]/g, '_');
      }
    } catch {}
    return 'guest_user';
  }

  /**
   * LocalStorage key isolated by assistant and userKey
   */
  public getStorageKey(assistant: AssistantType, userKey: string): string {
    return `master_cloud_history_${assistant}_${userKey}`;
  }

  /**
   * Loads conversations from localStorage immediately (synchronous)
   */
  public loadLocalConversations(assistant: AssistantType): AiConversation[] {
    const userKey = this.getUserKey();
    const key = this.getStorageKey(assistant, userKey);
    try {
      const data = localStorage.getItem(key);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn(`[AssistantHistory] Failed to read local history for ${assistant}:`, e);
    }
    return [createInitialAssistantConversation(assistant)];
  }

  /**
   * Saves conversations to localStorage and debounces server sync
   */
  public saveConversations(assistant: AssistantType, conversations: AiConversation[]): void {
    const userKey = this.getUserKey();
    const key = this.getStorageKey(assistant, userKey);
    try {
      localStorage.setItem(key, JSON.stringify(conversations));
    } catch (e) {
      console.warn(`[AssistantHistory] LocalStorage save error for ${assistant}:`, e);
    }

    // Debounce server disk synchronization
    const timerKey = `${assistant}_${userKey}`;
    if (this.syncTimeouts[timerKey]) {
      clearTimeout(this.syncTimeouts[timerKey]);
    }

    this.syncTimeouts[timerKey] = setTimeout(() => {
      this.syncToServer(assistant, userKey, conversations);
    }, 1500);
  }

  /**
   * Syncs conversations to server-side persistent database
   */
  public async syncToServer(assistant: AssistantType, userKey: string, conversations: AiConversation[]): Promise<void> {
    try {
      await fetch('/api/ai/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assistant,
          userId: userKey,
          conversations,
        }),
      });
    } catch (err) {
      console.warn(`[AssistantHistory] Background server sync failed for ${assistant}:`, err);
    }
  }

  /**
   * Fetches latest conversations from server disk database
   */
  public async fetchServerConversations(assistant: AssistantType): Promise<AiConversation[] | null> {
    const userKey = this.getUserKey();
    try {
      const res = await fetch(`/api/ai/history?assistant=${assistant}&userId=${encodeURIComponent(userKey)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.conversations) && data.conversations.length > 0) {
          // Update local cache
          localStorage.setItem(this.getStorageKey(assistant, userKey), JSON.stringify(data.conversations));
          return data.conversations;
        }
      }
    } catch (err) {
      console.warn(`[AssistantHistory] Server history fetch error for ${assistant}:`, err);
    }
    return null;
  }

  /**
   * Deletes a conversation or clears all
   */
  public async deleteConversation(assistant: AssistantType, convId?: string): Promise<void> {
    const userKey = this.getUserKey();
    try {
      const target = convId ? `&conversationId=${encodeURIComponent(convId)}` : '&conversationId=all';
      await fetch(`/api/ai/history?assistant=${assistant}&userId=${encodeURIComponent(userKey)}${target}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(5000),
      });
    } catch {}
  }
}

export const assistantHistoryService = new AssistantHistoryService();
