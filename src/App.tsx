import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Layouts
import { PublicWebsiteLayout } from '@/layouts/PublicWebsiteLayout';
import { AppLayout } from '@/layouts/AppLayout';

// Public Website Pages
import { HomePage } from '@/pages/public/HomePage';
import { CloudExperiencePage } from '@/pages/public/CloudExperiencePage';
import { LocalDriveExperiencePage } from '@/pages/public/LocalDriveExperiencePage';
import { DownloadPage } from '@/pages/public/DownloadPage';
import { PublicSecurityPage } from '@/pages/public/PublicSecurityPage';
import { FeaturesCatalogPage } from '@/pages/public/FeaturesCatalogPage';
import { ContactPage } from '@/pages/public/ContactPage';

// Authenticated Cloud App Pages
import { DashboardPage } from '@/pages/DashboardPage';
import { DrivePage } from '@/pages/DrivePage';
import { AIPage } from '@/pages/AIPage';
import { SharedPage } from '@/pages/SharedPage';
import { RecentPage } from '@/pages/RecentPage';
import { StarredPage } from '@/pages/StarredPage';
import { MediaPage } from '@/pages/MediaPage';
import { VideoPlayerPage } from '@/pages/VideoPlayerPage';
import { TrashPage } from '@/pages/TrashPage';
import { StoragePage } from '@/pages/StoragePage';
import { DevicePage } from '@/pages/DevicePage';
import { ActivityPage } from '@/pages/ActivityPage';
import { AdminPage } from '@/pages/AdminPage';
import { SettingsPage } from '@/pages/SettingsPage';

import { OfflineCenterPage } from '@/pages/OfflineCenterPage';
import { SecurityCenterPage } from '@/pages/SecurityCenterPage';
import { DiagnosticsPage } from '@/pages/DiagnosticsPage';
import { MasterRamPage } from '@/pages/MasterRamPage';
import { ComputeHubPage } from '@/pages/ComputeHubPage';
import { CanvasPage } from '@/pages/CanvasPage';
import { MasterDocsPage } from '@/pages/MasterDocsPage';
import { MasterSlidesPage } from '@/pages/MasterSlidesPage';
import { MasterSheetsPage } from '@/pages/MasterSheetsPage';
import { MasterFormsPage } from '@/pages/MasterFormsPage';
import { MasterDrawPage } from '@/pages/MasterDrawPage';
import { MasterSitesPage } from '@/pages/MasterSitesPage';
import { MasterVidsPage } from '@/pages/MasterVidsPage';
import { MasterPicsPage } from '@/pages/MasterPicsPage';
import { MasterMapsPage } from '@/pages/MasterMapsPage';
import { MasterWhiteboardPage } from '@/pages/MasterWhiteboardPage';
import { MasterNotesPage } from '@/pages/MasterNotesPage';
import { MasterTasksPage } from '@/pages/MasterTasksPage';
import { MasterCalendarPage } from '@/pages/MasterCalendarPage';
import { MasterPdfPage } from '@/pages/MasterPdfPage';
import { Master3dPage } from '@/pages/Master3dPage';
import { MasterAudioPage } from '@/pages/MasterAudioPage';
import { MasterPlayPage } from '@/pages/MasterPlayPage';


// Standalone Shared & Auth Pages
import { PublicSharePage } from '@/pages/PublicSharePage';
import { FileRequestPage } from '@/pages/FileRequestPage';
import { LoginPage } from '@/pages/LoginPage';
import { useAuthStore } from '@/stores/authStore';

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  if (user?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center space-y-3">
        <div className="px-3 py-1 rounded-full text-xs font-bold bg-destructive/10 text-destructive border border-destructive/30">
          HTTP 403 — ZERO TRUST ACCESS DENIED
        </div>
        <h2 className="text-xl font-bold text-foreground">Administrator Role Required</h2>
        <p className="text-xs text-muted-foreground max-w-md">
          This route is isolated by Master Identity Shield. Administrator privileges must be verified on the server and cannot be asserted by email prefix.
        </p>
        <a href="/drive" className="text-xs font-semibold text-primary hover:underline">
          Return to My Drive
        </a>
      </div>
    );
  }
  return <>{children}</>;
}
import { RegisterPage } from '@/pages/RegisterPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { MobileCompanionPage } from '@/pages/MobileCompanionPage';
import { useUIStore } from '@/stores/uiStore';
import { NativeMobileService } from '@/services/nativeMobile';

export function App() {
  const { theme } = useUIStore();
  const { init } = useAuthStore();

  // Initialize auth session and native mobile handlers on load
  React.useEffect(() => {
    init();
    NativeMobileService.init();
  }, [init]);

  // Initialize theme on root document
  React.useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <Routes>
      {/* ─── NATIVE MOBILE COMPANION APP ROOT ─── */}
      {NativeMobileService.isNative() && (
        <Route path="/" element={<MobileCompanionPage />} />
      )}

      {/* ─── 1. PUBLIC MARKETING WEBSITE ROUTES ─── */}
      <Route element={<PublicWebsiteLayout />}>
        {!NativeMobileService.isNative() && (
          <Route path="/" element={<HomePage />} />
        )}
        <Route path="/home" element={<HomePage />} />
        <Route path="/cloud" element={<CloudExperiencePage />} />
        <Route path="/local-drive" element={<LocalDriveExperiencePage />} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="/security" element={<PublicSecurityPage />} />
        <Route path="/features" element={<FeaturesCatalogPage />} />
        <Route path="/contact" element={<ContactPage />} />
      </Route>

      {/* ─── 2. STANDALONE COMPANION & AUTH ROUTES ─── */}
      <Route path="/companion" element={<MobileCompanionPage />} />
      <Route path="/drive-app" element={<MobileCompanionPage />} />
      <Route path="/share/:token" element={<PublicSharePage />} />
      <Route path="/request/:token" element={<FileRequestPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<RegisterPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* ─── 3. AUTHENTICATED CLOUD APP WORKSPACE ROUTES ─── */}
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/app" element={<DashboardPage />} />
        <Route path="/drive" element={<DrivePage />} />
        <Route path="/canvas" element={<Navigate to="/drive" replace />} />
        <Route path="/canvas/docs" element={<MasterDocsPage />} />
        <Route path="/canvas/docs/:docId" element={<MasterDocsPage />} />
        <Route path="/canvas/word" element={<Navigate to="/canvas/docs" replace />} />
        <Route path="/docs" element={<Navigate to="/canvas/docs" replace />} />
        <Route path="/canvas/slides" element={<MasterSlidesPage />} />
        <Route path="/canvas/slides/:deckId" element={<MasterSlidesPage />} />
        <Route path="/canvas/ppt" element={<Navigate to="/canvas/slides" replace />} />
        <Route path="/slides" element={<Navigate to="/canvas/slides" replace />} />
        <Route path="/canvas/sheets" element={<MasterSheetsPage />} />
        <Route path="/canvas/sheets/:sheetId" element={<MasterSheetsPage />} />
        <Route path="/canvas/excel" element={<Navigate to="/canvas/sheets" replace />} />
        <Route path="/sheets" element={<Navigate to="/canvas/sheets" replace />} />
        <Route path="/canvas/forms" element={<MasterFormsPage />} />
        <Route path="/canvas/forms/:formId" element={<MasterFormsPage />} />
        <Route path="/canvas/form" element={<Navigate to="/canvas/forms" replace />} />
        <Route path="/forms" element={<Navigate to="/canvas/forms" replace />} />
        <Route path="/canvas/draw" element={<MasterDrawPage />} />
        <Route path="/canvas/draw/:drawId" element={<MasterDrawPage />} />
        <Route path="/draw" element={<Navigate to="/canvas/draw" replace />} />
        <Route path="/canvas/whiteboard" element={<MasterWhiteboardPage />} />
        <Route path="/canvas/whiteboard/:boardId" element={<MasterWhiteboardPage />} />
        <Route path="/whiteboard" element={<MasterWhiteboardPage />} />
        <Route path="/board" element={<Navigate to="/canvas/whiteboard" replace />} />
        <Route path="/canvas/notes" element={<MasterNotesPage />} />
        <Route path="/canvas/notes/:noteId" element={<MasterNotesPage />} />
        <Route path="/notes" element={<MasterNotesPage />} />
        <Route path="/canvas/tasks" element={<MasterTasksPage />} />
        <Route path="/canvas/tasks/:taskId" element={<MasterTasksPage />} />
        <Route path="/tasks" element={<MasterTasksPage />} />
        <Route path="/todo" element={<Navigate to="/canvas/tasks" replace />} />
        <Route path="/canvas/calendar" element={<MasterCalendarPage />} />
        <Route path="/canvas/calendar/:calId" element={<MasterCalendarPage />} />
        <Route path="/calendar" element={<MasterCalendarPage />} />
        <Route path="/canvas/pdf" element={<MasterPdfPage />} />
        <Route path="/canvas/pdf/:pdfId" element={<MasterPdfPage />} />
        <Route path="/pdf" element={<MasterPdfPage />} />
        <Route path="/canvas/3d" element={<Master3dPage />} />
        <Route path="/canvas/3d/:projectId" element={<Master3dPage />} />
        <Route path="/3d" element={<Master3dPage />} />
        <Route path="/blender" element={<Navigate to="/canvas/3d" replace />} />
        <Route path="/canvas/audio" element={<MasterAudioPage />} />
        <Route path="/canvas/audio/:trackId" element={<MasterAudioPage />} />
        <Route path="/audio" element={<MasterAudioPage />} />
        <Route path="/moises" element={<Navigate to="/canvas/audio" replace />} />
        <Route path="/canvas/sites" element={<MasterSitesPage />} />
        <Route path="/canvas/sites/:siteId" element={<MasterSitesPage />} />
        <Route path="/sites" element={<Navigate to="/canvas/sites" replace />} />
        <Route path="/site" element={<Navigate to="/canvas/sites" replace />} />
        <Route path="/canvas/vids" element={<MasterVidsPage />} />
        <Route path="/canvas/vids/:vidId" element={<MasterVidsPage />} />
        <Route path="/vids" element={<Navigate to="/canvas/vids" replace />} />
        <Route path="/capcut" element={<Navigate to="/canvas/vids" replace />} />
        <Route path="/canvas/pics" element={<MasterPicsPage />} />
        <Route path="/canvas/pics/:picId" element={<MasterPicsPage />} />
        <Route path="/pics" element={<Navigate to="/canvas/pics" replace />} />
        <Route path="/photoshop" element={<Navigate to="/canvas/pics" replace />} />
        <Route path="/canvas/maps" element={<MasterMapsPage />} />
        <Route path="/canvas/maps/:mapId" element={<MasterMapsPage />} />
        <Route path="/maps" element={<Navigate to="/canvas/maps" replace />} />
        <Route path="/earth" element={<Navigate to="/canvas/maps" replace />} />
        <Route path="/ai" element={<AIPage />} />
        <Route path="/ai-space" element={<AIPage />} />
        <Route path="/ai/hub" element={<Navigate to="/ai" replace />} />
        <Route path="/ai/fast" element={<Navigate to="/ai" replace />} />
        <Route path="/ai/coder" element={<Navigate to="/ai" replace />} />
        <Route path="/ai/extreme" element={<Navigate to="/ai" replace />} />
        <Route path="/shared" element={<SharedPage />} />
        <Route path="/recent" element={<RecentPage />} />
        <Route path="/starred" element={<StarredPage />} />
        <Route path="/media" element={<MediaPage />} />
        <Route path="/player" element={<VideoPlayerPage />} />
        <Route path="/video-player" element={<VideoPlayerPage />} />
        <Route path="/play" element={<MasterPlayPage />} />
        <Route path="/canvas/play" element={<MasterPlayPage />} />
        <Route path="/music" element={<Navigate to="/play" replace />} />
        <Route path="/trash" element={<TrashPage />} />
        <Route path="/storage" element={<StoragePage />} />
        <Route path="/sync" element={<Navigate to="/drive" replace />} />
        <Route path="/offline" element={<OfflineCenterPage />} />
        <Route path="/security-center" element={<SecurityCenterPage />} />
        <Route path="/diagnostics" element={<DiagnosticsPage />} />
        <Route path="/devices" element={<DevicePage />} />
        <Route path="/activity" element={<ActivityPage />} />



        <Route path="/compute" element={<Navigate to="/storage" replace />} />
        <Route path="/quantum-vgpu" element={<Navigate to="/storage" replace />} />
        <Route path="/ram" element={<Navigate to="/master-ram" replace />} />
        <Route path="/master-ram" element={<MasterRamPage />} />
        <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      {/* ─── 4. FALLBACK ─── */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
