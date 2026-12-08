/**
 * src/features/ai/coder/MasterCoderShell.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — MAIN PLATFORM SHELL
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useEffect } from 'react';
import { MasterCoderSidebar } from './MasterCoderSidebar';
import { MasterCoderHeader } from './MasterCoderHeader';
import { MasterCoderChatArea } from './MasterCoderChatArea';
import { MasterCoderComposer } from './MasterCoderComposer';
import { useMasterCoderStore } from './useMasterCoderStore';

export function MasterCoderShell() {
  const { fetchModels, newConversation } = useMasterCoderStore();

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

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
      <MasterCoderSidebar />
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden relative">
        <MasterCoderHeader />
        <MasterCoderChatArea />
        <MasterCoderComposer />
      </div>
    </div>
  );
}
