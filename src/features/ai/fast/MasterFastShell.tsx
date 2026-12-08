/**
 * src/features/ai/fast/MasterFastShell.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — MAIN PLATFORM SHELL
 * Integrates sidebar, header, chat area, and composer for MASTER FAST.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useEffect } from 'react';
import { MasterFastSidebar } from './MasterFastSidebar';
import { MasterFastHeader } from './MasterFastHeader';
import { MasterFastChatArea } from './MasterFastChatArea';
import { MasterFastComposer } from './MasterFastComposer';
import { useMasterFastStore } from './useMasterFastStore';

export function MasterFastShell() {
  const { fetchModels, newConversation } = useMasterFastStore();

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  // Keyboard shortcut: Ctrl+N for new fast chat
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

  return (
    <div className="flex h-full w-full overflow-hidden bg-background">
      {/* Fast Sidebar */}
      <MasterFastSidebar />

      {/* Main Conversation Column */}
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden relative">
        <MasterFastHeader />
        <MasterFastChatArea />
        <MasterFastComposer />
      </div>
    </div>
  );
}
