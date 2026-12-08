/**
 * src/features/ai/extreme/brain/ExtremeActivityLogger.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — AI ACTIVITY & AUDIT LOGGER
 * Tracks all tool invocations, confirmations, and execution outcomes.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface AiActivityRecord {
  id: string;
  timestamp: number;
  toolId: string;
  toolName: string;
  module: string;
  level: number;
  status: 'executed' | 'confirmed' | 'cancelled' | 'failed';
  summary: string;
  details?: Record<string, any>;
  userEmail?: string;
}

export class ExtremeActivityLogger {
  private static STORAGE_PREFIX = 'master_extreme_audit_';

  private static getStorageKey(userEmail?: string): string {
    const safeUser = (userEmail || 'default_user').replace(/[^a-zA-Z0-9_]/g, '_');
    return `${this.STORAGE_PREFIX}${safeUser}`;
  }

  public static getLogs(userEmail?: string, limit: number = 50): AiActivityRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(this.getStorageKey(userEmail));
      const list: AiActivityRecord[] = raw ? JSON.parse(raw) : [];
      return list.slice(0, limit);
    } catch {
      return [];
    }
  }

  public static log(
    record: Omit<AiActivityRecord, 'id' | 'timestamp'>,
    userEmail?: string
  ): AiActivityRecord {
    const fullRecord: AiActivityRecord = {
      ...record,
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      userEmail: userEmail || 'anonymous',
    };

    const existing = this.getLogs(userEmail, 100);
    existing.unshift(fullRecord);

    try {
      localStorage.setItem(this.getStorageKey(userEmail), JSON.stringify(existing.slice(0, 100)));
    } catch {}

    return fullRecord;
  }

  public static clearLogs(userEmail?: string): void {
    try {
      localStorage.removeItem(this.getStorageKey(userEmail));
    } catch {}
  }
}
