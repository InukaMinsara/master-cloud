/**
 * src/features/ai/extreme/brain/ExtremeMemoryManager.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — USER-CONTROLLED PERSISTENT MEMORY MANAGER
 * Stores explicitly permitted user preferences, project tags, and custom rules.
 * Strictly partitioned by user ID with view, edit, delete, and disable controls.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface UserMemoryItem {
  id: string;
  key: string;
  value: string;
  category: 'preference' | 'workflow' | 'custom_rule';
  createdAt: number;
  updatedAt: number;
}

export class ExtremeMemoryManager {
  private static STORAGE_PREFIX = 'master_extreme_memory_';
  private static isMemoryEnabled: boolean = true;

  public static setMemoryEnabled(enabled: boolean) {
    this.isMemoryEnabled = enabled;
  }

  public static isEnabled(): boolean {
    return this.isMemoryEnabled;
  }

  private static getStorageKey(userEmail?: string): string {
    const safeUser = (userEmail || 'default_user').replace(/[^a-zA-Z0-9_]/g, '_');
    return `${this.STORAGE_PREFIX}${safeUser}`;
  }

  public static getMemories(userEmail?: string): UserMemoryItem[] {
    if (typeof window === 'undefined' || !this.isMemoryEnabled) return [];
    try {
      const raw = localStorage.getItem(this.getStorageKey(userEmail));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public static saveMemory(
    key: string,
    value: string,
    category: UserMemoryItem['category'] = 'preference',
    userEmail?: string
  ): UserMemoryItem {
    const list = this.getMemories(userEmail);
    const existingIndex = list.findIndex((m) => m.key.toLowerCase() === key.toLowerCase());

    const item: UserMemoryItem = {
      id: existingIndex >= 0 ? list[existingIndex].id : `mem_${Date.now()}`,
      key: key.trim(),
      value: value.trim(),
      category,
      createdAt: existingIndex >= 0 ? list[existingIndex].createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    if (existingIndex >= 0) {
      list[existingIndex] = item;
    } else {
      list.push(item);
    }

    try {
      localStorage.setItem(this.getStorageKey(userEmail), JSON.stringify(list));
    } catch {}

    return item;
  }

  public static deleteMemory(id: string, userEmail?: string): boolean {
    const list = this.getMemories(userEmail);
    const filtered = list.filter((m) => m.id !== id);
    try {
      localStorage.setItem(this.getStorageKey(userEmail), JSON.stringify(filtered));
      return true;
    } catch {
      return false;
    }
  }

  public static clearAllMemory(userEmail?: string): void {
    try {
      localStorage.removeItem(this.getStorageKey(userEmail));
    } catch {}
  }

  /**
   * Builds memory snippet for injection into AI system prompt when enabled.
   */
  public static getMemoryPromptSnippet(userEmail?: string): string {
    if (!this.isMemoryEnabled) return '';
    const memories = this.getMemories(userEmail);
    if (memories.length === 0) return '';

    const lines = ['[Active User Preferences & Persistent Rules]:'];
    for (const m of memories) {
      lines.push(`- ${m.key}: ${m.value}`);
    }
    return lines.join('\n');
  }
}
