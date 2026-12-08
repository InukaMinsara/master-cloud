import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '@/components/common/Sidebar';
import { AppHeader } from '@/components/common/AppHeader';
import { FileDetailsSidebar } from '@/components/common/FileDetailsSidebar';
import { CommandPalette } from '@/components/common/CommandPalette';
import { UploadCenter } from '@/components/upload/UploadCenter';
import { DownloadCenter } from '@/components/download/DownloadCenter';
import { FileActionBar } from '@/components/files/FileActionBar';
import { FilePreviewModal } from '@/components/preview/FilePreviewModal';
import { ShareDialog } from '@/components/sharing/ShareDialog';
import { FileRequestDialog } from '@/components/sharing/FileRequestDialog';
import { VersionHistoryDialog } from '@/components/versions/VersionHistoryDialog';
import { SmartCleanupDialog } from '@/components/cleanup/SmartCleanupDialog';
import { NewFolderModal } from '@/components/files/NewFolderModal';
import { UniversalExtremeAssistant } from '@/features/ai/extreme/UniversalExtremeAssistant';
import { Toaster } from 'sonner';
import { useFileStore } from '@/stores/fileStore';
import { ContextMenu } from '@/components/context-menu/ContextMenu';
import { MobileBottomNav } from '@/components/common/MobileBottomNav';
import { useAuthStore } from '@/stores/authStore';
import { Navigate, useLocation } from 'react-router-dom';

export function AppLayout() {
  const { activeDetailsItem } = useFileStore();
  const { user, isLoading, isAuthenticated } = useAuthStore();
  const location = useLocation();

  // Protect internal drive & dashboard routes from unauthenticated guests
  if (!isLoading && (!user || !isAuthenticated)) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  const isDocsEditor =
    location.pathname.startsWith('/canvas/docs') ||
    location.pathname.startsWith('/canvas/slides') ||
    location.pathname.startsWith('/canvas/sheets') ||
    location.pathname.startsWith('/canvas/forms') ||
    location.pathname.startsWith('/canvas/draw') ||
    location.pathname.startsWith('/canvas/sites') ||
    location.pathname.startsWith('/canvas/vids') ||
    location.pathname.startsWith('/canvas/pics') ||
    location.pathname.startsWith('/canvas/maps') ||
    location.pathname.startsWith('/canvas/whiteboard') ||
    location.pathname.startsWith('/whiteboard') ||
    location.pathname.startsWith('/canvas/notes') ||
    location.pathname.startsWith('/notes') ||
    location.pathname.startsWith('/canvas/tasks') ||
    location.pathname.startsWith('/tasks') ||
    location.pathname.startsWith('/canvas/calendar') ||
    location.pathname.startsWith('/calendar') ||
    location.pathname.startsWith('/canvas/pdf') ||
    location.pathname.startsWith('/pdf') ||
    location.pathname === '/play' ||
    location.pathname.startsWith('/play/') ||
    location.pathname.startsWith('/canvas/play');

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground antialiased">
      {/* Left Navigation Sidebar (Desktop) */}
      {!isDocsEditor && <Sidebar />}

      {/* Main Column */}
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden">
        {!isDocsEditor && <AppHeader />}
        
        <main className="flex flex-1 h-full min-h-0 overflow-hidden relative pb-16 md:pb-0">
          <div className="flex flex-col flex-1 h-full min-h-0 min-w-0 overflow-hidden">
            <Outlet />
          </div>

          {/* Right-hand details sidebar workspace */}
          {!isDocsEditor && activeDetailsItem && <FileDetailsSidebar />}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Phone) */}
      {!isDocsEditor && <MobileBottomNav />}

      {/* Global Interactive Elements & Modals */}
      <ContextMenu />
      <CommandPalette />
      <UploadCenter />
      <DownloadCenter />
      <FileActionBar />
      <FilePreviewModal />
      <ShareDialog />
      <FileRequestDialog />
      <VersionHistoryDialog />
      <SmartCleanupDialog />
      <NewFolderModal />

      {/* MASTER EXTREME Universal AI Orchestrator */}
      <UniversalExtremeAssistant />

      {/* Toast notifications */}
      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}

