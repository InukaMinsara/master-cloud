/**
 * src/features/ai/extreme/MasterExtremeShell.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — Root Application Shell
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useEffect } from 'react';
import { useMasterExtremeStore } from './useMasterExtremeStore';
import { MasterExtremeHeader } from './MasterExtremeHeader';
import { MasterExtremeSidebar } from './MasterExtremeSidebar';
import { MasterExtremeChatArea } from './MasterExtremeChatArea';
import { MasterExtremeComposer } from './MasterExtremeComposer';

export const MasterExtremeShell: React.FC = () => {
  const { fetchExtremeModels } = useMasterExtremeStore();

  useEffect(() => {
    fetchExtremeModels();
  }, [fetchExtremeModels]);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-zinc-950 font-sans text-zinc-100 antialiased">
      {/* Sessions & Providers Sidebar */}
      <MasterExtremeSidebar />

      {/* Main Conversation & Orchestration Area */}
      <div className="flex flex-1 flex-col overflow-hidden bg-gradient-to-b from-zinc-950 via-zinc-950/90 to-zinc-950">
        <MasterExtremeHeader />
        <MasterExtremeChatArea />
        <MasterExtremeComposer />
      </div>
    </div>
  );
};
