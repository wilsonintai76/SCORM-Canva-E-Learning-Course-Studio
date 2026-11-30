/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TopNavBar } from './components/navigation/TopNavBar';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { CanvasAdapter } from './components/canvas/CanvasAdapter';
import { InspectorPanel } from './components/inspector/InspectorPanel';
import { PageTabs } from './components/navigation/PageTabs';
import { ScormPreviewModal } from './components/player/ScormPreviewModal';
import { LmsDebuggerDrawer } from './components/lms/LmsDebuggerDrawer';
import { AiPalette } from './components/ai/AiPalette';
import { ScormExportModal } from './components/export/ScormExportModal';
import { ShortcutsModal } from './components/navigation/ShortcutsModal';
import { AccessibilityModal } from './components/accessibility/AccessibilityModal';
import { VersionHistoryDrawer } from './components/versioning/VersionHistoryDrawer';
import { GridSettingsModal } from './components/modals/GridSettingsModal';
import { MediaManagerModal } from './components/modals/MediaManagerModal';
import { BranchingFlowModal } from './components/modals/BranchingFlowModal';
import { PdfHandoutModal } from './components/modals/PdfHandoutModal';
import { PdfImportModal } from './components/modals/PdfImportModal';
import { QuizFromSlideModal } from './components/modals/QuizFromSlideModal';
import { SyllabusBuilderModal } from './components/modals/SyllabusBuilderModal';
import { NarrationModal } from './components/modals/NarrationModal';
import { ScormImportModal } from './components/modals/ScormImportModal';
import { GlobalCommandBar } from './components/navigation/GlobalCommandBar';
import { DesktopMenuBridge } from './components/desktop/DesktopMenuBridge';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <div className="w-screen h-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Top Application Bar */}
      <TopNavBar />

      {/* Main Workspace: Left Sidebar + Center Visual Canvas + Right Inspector */}
      <div className="flex-1 flex overflow-hidden relative">
        <LeftSidebar />
        <CanvasAdapter />
        <InspectorPanel />
      </div>

      {/* Bottom Filmstrip Page Navigator */}
      <PageTabs />

      {/* Global Modals & Drawers */}
      <DesktopMenuBridge />
      <GlobalCommandBar />
      <ScormPreviewModal />
      <LmsDebuggerDrawer />
      <AiPalette />
      <ScormExportModal />
      <ShortcutsModal />
      <AccessibilityModal />
      <VersionHistoryDrawer />
      <GridSettingsModal />
      <MediaManagerModal />
      <BranchingFlowModal />
      <PdfHandoutModal />
      <PdfImportModal />
      <QuizFromSlideModal />
      <SyllabusBuilderModal />
      <NarrationModal />
      <ScormImportModal />
      </div>
    </ErrorBoundary>
  );
}
