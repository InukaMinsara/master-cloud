export type SyncOpType = 'CREATE' | 'DELETE' | 'RENAME' | 'MOVE' | 'COPY' | 'MODIFY';
export type SyncOpStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CONFLICT';
export type ConflictPolicy = 'server_wins' | 'client_wins' | 'fork_both' | 'manual';

export interface SyncEngineStats {
  isSyncing: boolean;
  isPaused: boolean;
  queuedCount: number;
  processingCount: number;
  completedCount: number;
  failedCount: number;
  conflictCount: number;
  speedBps: number;
  lastSyncedAt: string;
}

export class SyncEngine {
  static getStats(): SyncEngineStats {
    return {
      isSyncing: false,
      isPaused: false,
      queuedCount: 0,
      processingCount: 0,
      completedCount: 0,
      failedCount: 0,
      conflictCount: 0,
      speedBps: 0,
      lastSyncedAt: new Date().toISOString(),
    };
  }
}
