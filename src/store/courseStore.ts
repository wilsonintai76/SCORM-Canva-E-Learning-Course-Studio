import { useState, useEffect } from 'react';
import {
  CourseManifest,
  Page,
  CanvasNode,
  NodeType,
  CanvasComment,
  CourseVariable,
  VersionSnapshot,
  AssetItem,
  GlobalTheme,
  BranchingConnection,
  AudioNarration,
  QuizNode,
  SavedCustomAsset,
  CanvasGuide,
  GroupedObject,
} from '../types/schema';
import { CYBERSECURITY_COURSE } from '../data/templates';
import { SlideLayout } from '../data/slideLayouts';
import { DEFAULT_COURSE_VARIABLES } from '../utils/variableInterpolator';
import { DEFAULT_ASSETS } from '../data/assetsData';
import { EMBED_SANDBOX_PRESETS } from '../scorm/embed';
import {
  DEFAULT_RESOURCE_ASSETS,
  applyBrandTokensToResourceNodes,
} from '../data/resourceLibraryData';
import {
  adoptInlineMedia,
  adoptInlineNodes,
  addMediaBlob,
  collectMediaUrls,
  dehydrateManifest,
  dehydrateNodes,
  deleteStoredMedia,
  hydrateManifest,
  hydrateNodes,
  inlineManifestMedia,
  listStoredMediaIds,
  readMedia,
  refForUrl,
} from '../media/mediaStore';
import { findOrphanedMediaIds } from '../media/mediaCleanup';
import { buildBackupZip, readBackupZip, type BackupProject } from '../services/courseBackup';
import {
  deleteProject as deleteStoredProject,
  listProjects,
  loadProject,
  makeProjectId,
  renameProject as renameStoredProject,
  saveProject,
  sortProjects,
  type ProjectSummary,
} from '../services/projectLibrary';
import { copyTitle } from '../services/projectMeta';
import { globalCommandManager, Command, CourseSnapshotCommand } from './commandManager';

export const DEFAULT_MY_ASSETS: SavedCustomAsset[] = DEFAULT_RESOURCE_ASSETS;

export interface CourseStoreState {
  course: CourseManifest;
  activePageIndex: number;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  deepSelectedNodeId: string | null;
  deepSelectedGroupId: string | null;
  isSnapToGridEnabled: boolean;
  isSmartGuidesEnabled: boolean;
  gridSize: number;
  gridColor: string;
  zoom: number; // 0.5 to 2.0
  pan: { x: number; y: number };
  showRulers: boolean;
  showGuides: boolean;
  isPreviewOpen: boolean;
  isDebuggerOpen: boolean;
  isAiPaletteOpen: boolean;
  aiPaletteTab: 'course' | 'quiz' | 'settings';
  syllabusDraft: { text: string; title: string };
  isExportModalOpen: boolean;
  isShortcutsModalOpen: boolean;
  isVersionHistoryOpen: boolean;
  isAccessibilityModalOpen: boolean;
  isCollaborateModalOpen: boolean;
  isGridSettingsModalOpen: boolean;
  isMediaManagerOpen: boolean;
  isBranchingFlowOpen: boolean;
  isPdfModalOpen: boolean;
  isPdfImportOpen: boolean;
  isQuizFromSlideOpen: boolean;
  quizFromSlidePageIndex: number;
  isSyllabusBuilderOpen: boolean;
  isNarrationOpen: boolean;
  isScormImportOpen: boolean;
  isCommandBarOpen: boolean;
  activeInspectorTab: InspectorTab;
  activeSidebarTab: SidebarTab;
  lastSavedTime: number | null;
  isSaving: boolean;
  activeCommentMode: boolean;
  showComments: boolean;
  showVariablePreview: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  lastUndoDescription?: string | null;
  lastRedoDescription?: string | null;
  versionHistory: VersionSnapshot[];
  projects: ProjectSummary[];
  currentProjectId: string | null;
  isProjectBusy: boolean;
  assets: AssetItem[];
  myAssets: SavedCustomAsset[];
}

export type InspectorTab =
  | 'element'
  | 'layers'
  | 'animations'
  | 'quiz_logic'
  | 'slide'
  | 'variables'
  | 'tokens'
  | 'course';

export type SidebarTab =
  | 'templates'
  | 'layouts'
  | 'components'
  | 'resources'
  | 'my_assets'
  | 'elements'
  | 'layers'
  | 'assets'
  | 'typography'
  | 'quiz'
  | 'theme'
  | 'courses';

// Global subscribers for lightweight store across React components
type Listener = () => void;

export class CourseStore {
  private course: CourseManifest = JSON.parse(JSON.stringify(CYBERSECURITY_COURSE));
  private activePageIndex = 0;
  private selectedNodeId: string | null = null;
  private selectedNodeIds: string[] = [];
  private deepSelectedNodeId: string | null = null;
  private deepSelectedGroupId: string | null = null;
  private isSnapToGridEnabled = true;
  private isSmartGuidesEnabled = true;
  private gridSize = 10;
  private gridColor = '#334155';
  private zoom = 1.0;
  private pan = { x: 0, y: 0 };
  private showRulers = true;
  private showGuides = true;
  private isPreviewOpen = false;
  private isDebuggerOpen = false;
  private isAiPaletteOpen = false;
  private aiPaletteTab: 'course' | 'quiz' | 'settings' = 'course';
  private syllabusDraft: { text: string; title: string } = { text: '', title: '' };
  private isExportModalOpen = false;
  private isShortcutsModalOpen = false;
  private isVersionHistoryOpen = false;
  private isAccessibilityModalOpen = false;
  private isCollaborateModalOpen = false;
  private isGridSettingsModalOpen = false;
  private isMediaManagerOpen = false;
  private isBranchingFlowOpen = false;
  private isPdfModalOpen = false;
  private isPdfImportOpen = false;
  private pendingPdfImportFile: File | null = null;
  private isQuizFromSlideOpen = false;
  private quizFromSlidePageIndex = 0;
  private isSyllabusBuilderOpen = false;
  private isNarrationOpen = false;
  private isScormImportOpen = false;
  private isCommandBarOpen = false;
  private activeInspectorTab: InspectorTab = 'element';
  private activeSidebarTab: SidebarTab = 'templates';
  private lastSavedTime: number | null = Date.now();
  private isSaving = false;
  private savingTimer: ReturnType<typeof setTimeout> | null = null;
  private activeCommentMode = false;
  private showComments = true;
  private showVariablePreview = true;
  private versionHistory: VersionSnapshot[] = [];
  private projects: ProjectSummary[] = [];
  private currentProjectId: string | null = null;
  private currentProjectCreatedAt: string | null = null;
  private isProjectBusy = false;
  private projectSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private isFlushingProject = false;
  private assets: AssetItem[] = [...DEFAULT_ASSETS];
  private myAssets: SavedCustomAsset[] = [...DEFAULT_MY_ASSETS];

  private pendingSnapshotCommand: CourseSnapshotCommand | null = null;
  private listeners: Set<Listener> = new Set();
  private mediaRestored = false;

  constructor() {
    globalCommandManager.subscribe(() => {
      this.notify(false);
    });

    if (!this.course.variables || this.course.variables.length === 0) {
      this.course.variables = JSON.parse(JSON.stringify(DEFAULT_COURSE_VARIABLES));
    }
    if (!this.course.comments) {
      this.course.comments = [
        {
          id: 'comment_sample_1',
          pageId: this.course.pages[0]?.id || 'p1',
          x: 680,
          y: 110,
          author: 'Lead Instructional Designer',
          text: 'Great hero banner layout! Verified WCAG contrast compliance for the title.',
          createdAt: new Date().toISOString(),
          color: 'yellow',
          isResolved: false,
        },
      ];
    }
    if (!this.course.theme) {
      this.course.theme = {
        primaryColor: '#2563eb',
        secondaryColor: '#4f46e5',
        accentColor: '#06b6d4',
        backgroundColor: '#0f172a',
        surfaceColor: '#1e293b',
        textColor: '#f8fafc',
        fontFamily: 'Inter, sans-serif',
        headingFontFamily: 'Inter, sans-serif',
        bodyFontFamily: 'Inter, sans-serif',
        typography: {
          headingSize: 32,
          subheadingSize: 22,
          bodySize: 16,
          lineHeight: 1.4,
        },
        spacing: {
          slideMargin: 40,
          elementGap: 16,
          cardPadding: 16,
          borderRadius: 12,
        },
      };
    }
    try {
      const savedCourse = localStorage.getItem('scorm_canva_course_state');
      if (savedCourse) {
        const parsed = JSON.parse(savedCourse);
        if (parsed && parsed.id && parsed.pages) {
          this.course = parsed;
        }
      }
      const savedTheme = localStorage.getItem('scorm_canva_global_theme');
      if (savedTheme) {
        const themeObj = JSON.parse(savedTheme);
        if (themeObj) {
          this.course.theme = themeObj;
        }
      }
      const saved = localStorage.getItem('scorm_canva_versions');
      if (saved) {
        this.versionHistory = JSON.parse(saved);
      }
      const savedMyAssets = localStorage.getItem('scorm_canva_my_assets');
      if (savedMyAssets) {
        const parsedAssets = JSON.parse(savedMyAssets);
        if (Array.isArray(parsedAssets) && parsedAssets.length > 0) {
          const existingIds = new Set(parsedAssets.map((a: SavedCustomAsset) => a.id));
          const missingBuiltIns = DEFAULT_RESOURCE_ASSETS.filter((b) => !existingIds.has(b.id));
          this.myAssets = [...parsedAssets, ...missingBuiltIns];
        }
      }
      const savedSession = localStorage.getItem('scorm_canva_editor_session');
      if (savedSession) {
        const sessionObj = JSON.parse(savedSession);
        if (sessionObj && typeof sessionObj.activePageIndex === 'number') {
          this.activePageIndex = Math.max(
            0,
            Math.min(this.course.pages.length - 1, sessionObj.activePageIndex)
          );
        }
        const activePage = this.course.pages[this.activePageIndex];
        if (activePage && Array.isArray(sessionObj?.selectedNodeIds)) {
          const validNodeIds = new Set(activePage.nodes.map((n) => n.id));
          this.selectedNodeIds = sessionObj.selectedNodeIds.filter((id: unknown): id is string =>
            typeof id === 'string' && validNodeIds.has(id)
          );
          if (typeof sessionObj.selectedNodeId === 'string' && validNodeIds.has(sessionObj.selectedNodeId)) {
            this.selectedNodeId = sessionObj.selectedNodeId;
          } else {
            this.selectedNodeId = this.selectedNodeIds[0] || null;
          }
        }
      }
    } catch {
      // ignore
    }

    void this.restoreMedia();
    void this.refreshProjects();
  }

  // ---- Project library -------------------------------------------------

  private summariseProject(
    course: CourseManifest,
    id: string,
    createdAt: string,
    updatedAt: string
  ): ProjectSummary {
    return {
      id,
      title: course.title || 'Untitled course',
      createdAt,
      updatedAt,
      slideCount: course.pages.length,
      bytes: JSON.stringify(dehydrateManifest(course)).length,
    };
  }

  public async refreshProjects(): Promise<void> {
    try {
      this.projects = await listProjects();
    } catch {
      this.projects = [];
    }
    this.listeners.forEach((listener) => listener());
  }

  /** Writes the open course into the library, creating an entry the first time. */
  public async saveCurrentProject(asNewCopy = false): Promise<void> {
    if (this.isProjectBusy) return;
    this.isProjectBusy = true;
    this.listeners.forEach((listener) => listener());
    try {
      // "Save as new" on an already-saved course behaves like "make a copy": the open course
      // becomes the copy, so the header and the library never show two identical names.
      if (asNewCopy && this.currentProjectId) {
        this.course = { ...this.course, title: copyTitle(this.course.title) };
      }
      const id = asNewCopy ? makeProjectId() : this.currentProjectId ?? makeProjectId();
      const createdAt = asNewCopy ? undefined : this.currentProjectCreatedAt ?? undefined;
      const saved = await saveProject(this.course, { id, createdAt });
      this.currentProjectId = saved.id;
      this.currentProjectCreatedAt = saved.createdAt;
      this.projects = sortProjects([
        ...this.projects.filter((entry) => entry.id !== saved.id),
        this.summariseProject(this.course, saved.id, saved.createdAt, saved.updatedAt),
      ]);
    } catch {
      // Saving is best effort; the course stays open and editable.
    } finally {
      this.isProjectBusy = false;
      this.listeners.forEach((listener) => listener());
    }
  }

  public async openProjectById(id: string): Promise<boolean> {
    const project = await loadProject(id);
    if (!project) return false;
    this.startNewCourse(project.course, `Before opening · ${this.course.title}`);
    this.currentProjectId = project.id;
    this.currentProjectCreatedAt = project.createdAt;
    this.isProjectBusy = false;
    this.listeners.forEach((listener) => listener());
    return true;
  }

  public async deleteProjectById(id: string): Promise<void> {
    await deleteStoredProject(id);
    this.projects = this.projects.filter((entry) => entry.id !== id);
    if (this.currentProjectId === id) {
      this.currentProjectId = null;
      this.currentProjectCreatedAt = null;
    }
    this.listeners.forEach((listener) => listener());
  }

  public async renameProjectById(id: string, title: string): Promise<void> {
    const clean = title.trim();
    if (!clean) return;
    if (this.currentProjectId === id) {
      this.course = { ...this.course, title: clean };
      await this.saveCurrentProject();
      return;
    }
    await renameStoredProject(id, clean);
    await this.refreshProjects();
  }

  public async duplicateProjectById(id: string): Promise<string | null> {
    const project = await loadProject(id);
    if (!project) return null;
    const copy: CourseManifest = { ...project.course, title: copyTitle(project.course.title) };
    const saved = await saveProject(copy);
    this.projects = sortProjects([
      ...this.projects,
      this.summariseProject(copy, saved.id, saved.createdAt, saved.updatedAt),
    ]);
    this.listeners.forEach((listener) => listener());
    return saved.id;
  }

  /** Detaches the open course from the library without touching the stored file. */
  public setCurrentProjectId(id: string | null): void {
    this.currentProjectId = id;
    if (!id) this.currentProjectCreatedAt = null;
    this.listeners.forEach((listener) => listener());
  }

  /**
   * Deletes stored media that nothing references any more — not the open course, not any saved
   * project, not any version snapshot. Aborts rather than guessing if a project cannot be read.
   */  public async cleanupUnusedMedia(): Promise<{ removed: number; freedBytes: number }> {
    const used = new Set<string>();
    const addCourse = (course: CourseManifest) => {
      for (const url of collectMediaUrls(dehydrateManifest(course))) {
        used.add(url);
        const ref = refForUrl(url);
        if (ref) used.add(ref);
      }
    };

    addCourse(this.course);
    for (const snapshot of this.versionHistory) addCourse(snapshot.course);

    for (const project of this.projects) {
      const loaded = await loadProject(project.id);
      if (!loaded) throw new Error(`Could not read "${project.title}". Nothing was deleted.`);
      addCourse(loaded.course);
    }

    const storedIds = await listStoredMediaIds();
    const orphans = findOrphanedMediaIds(storedIds, used);

    let removed = 0;
    let freedBytes = 0;
    for (const id of orphans) {
      const stored = await readMedia(`media://${id}`);
      await deleteStoredMedia(id);
      removed += 1;
      freedBytes += stored?.bytes.byteLength ?? 0;
    }

    this.notify(false);
    return { removed, freedBytes };
  }

  /** Zips every saved project plus the media they use, for off-machine safekeeping. */
  public async backupAllProjects(): Promise<Blob> {
    const loaded: BackupProject[] = [];
    for (const project of this.projects) {
      const stored = await loadProject(project.id);
      if (!stored) throw new Error(`Could not read "${project.title}". Nothing was backed up.`);
      loaded.push({ id: stored.id, title: stored.title, course: stored.course });
    }
    if (loaded.length === 0) throw new Error('There are no saved courses to back up yet.');
    return buildBackupZip(loaded, (ref) => readMedia(ref));
  }

  /**
   * Restores a backup next to whatever is open. Projects are added as new entries and media is
   * re-adopted, so nothing already on this machine is overwritten.
   */
  public async restoreBackup(file: Blob): Promise<{ restored: number; media: number; warnings: string[] }> {
    const contents = await readBackupZip(file);

    for (const media of contents.media) {
      await addMediaBlob(new Blob([new Uint8Array(media.bytes)], { type: media.mime }));
    }

    for (const project of contents.projects) {
      await saveProject({ ...project.course, title: project.title });
    }

    await this.refreshProjects();
    return {
      restored: contents.projects.length,
      media: contents.media.length,
      warnings: contents.warnings,
    };
  }

  private scheduleProjectAutosave(): void {
    if (!this.currentProjectId || this.isFlushingProject) return;
    if (this.projectSaveTimer) clearTimeout(this.projectSaveTimer);
    this.projectSaveTimer = setTimeout(() => {
      this.projectSaveTimer = null;
      void this.flushCurrentProject();
    }, 1800);
  }

  private async flushCurrentProject(): Promise<void> {
    if (!this.currentProjectId || this.isFlushingProject) return;
    this.isFlushingProject = true;
    try {
      await this.saveCurrentProject();
    } finally {
      this.isFlushingProject = false;
    }
  }

  private persistSession(): void {
    try {
      localStorage.setItem(
        'scorm_canva_editor_session',
        JSON.stringify({
          activePageIndex: this.activePageIndex,
          selectedNodeId: this.selectedNodeId,
          selectedNodeIds: this.selectedNodeIds,
        })
      );
    } catch {
      // ignore
    }
  }

  private persistVersions(): void {
    try {
      const compact = this.versionHistory.map((snapshot) => ({
        ...snapshot,
        course: dehydrateManifest(snapshot.course),
      }));
      localStorage.setItem('scorm_canva_versions', JSON.stringify(compact));
    } catch {
      // ignore
    }
  }

  private persistMyAssets(): void {
    try {
      const compact = this.myAssets.map((asset) => ({
        ...asset,
        nodes: dehydrateNodes(asset.nodes),
      }));
      localStorage.setItem('scorm_canva_my_assets', JSON.stringify(compact));
    } catch {
      // ignore
    }
  }

  /**
   * Media bytes live in the media store; the persisted JSON only holds `media://` refs.
   * On startup we resolve those refs back into object URLs and migrate legacy data URLs.
   */
  private async restoreMedia(): Promise<void> {
    if (this.mediaRestored) return;
    this.mediaRestored = true;

    const snapshot = this.course;
    const hydratedCourse = await hydrateManifest(snapshot);
    // A user edit during hydration must win over the hydrated snapshot.
    this.course = this.course === snapshot ? hydratedCourse : await hydrateManifest(this.course);
    this.myAssets = await Promise.all(
      this.myAssets.map(async (asset) => ({ ...asset, nodes: await hydrateNodes(asset.nodes) }))
    );
    this.listeners.forEach((listener) => listener());

    try {
      await adoptInlineMedia(this.course);
      for (const asset of this.myAssets) {
        // Built-in library assets stay inline; only user uploads belong in the store.
        if (asset.isBuiltIn) continue;
        await adoptInlineNodes(asset.nodes);
      }
      // Persisting once after migration shrinks the stored payload from megabytes to kilobytes.
      this.notify(false);
    } catch (error) {
      console.warn('Media migration skipped', error);
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public commitUndo(description?: string): void {
    if (this.pendingSnapshotCommand) {
      this.pendingSnapshotCommand.setAfter(this.course, description);
      this.pendingSnapshotCommand = null;
    }
  }

  public setIsCommandBarOpen(open: boolean): void {
    this.isCommandBarOpen = open;
    this.listeners.forEach((l) => l());
  }

  public setActiveInspectorTab(tab: InspectorTab): void {
    this.activeInspectorTab = tab;
    this.listeners.forEach((l) => l());
  }

  public setActiveSidebarTab(tab: SidebarTab): void {
    this.activeSidebarTab = tab;
    this.listeners.forEach((l) => l());
  }

  private notify(shouldCommit = true): void {
    if (shouldCommit) {
      this.commitUndo();
    }
    this.scheduleProjectAutosave();
    this.isSaving = true;
    this.lastSavedTime = Date.now();
    try {
      localStorage.setItem('scorm_canva_course_state', JSON.stringify(dehydrateManifest(this.course)));
      if (this.course.theme) {
        localStorage.setItem('scorm_canva_global_theme', JSON.stringify(this.course.theme));
      }
      this.persistSession();
    } catch {
      // ignore
    }
    if (this.savingTimer) clearTimeout(this.savingTimer);
    this.savingTimer = setTimeout(() => {
      this.isSaving = false;
      this.listeners.forEach((l) => l());
    }, 450);

    this.listeners.forEach((l) => l());
  }

  public pushUndo(desc?: string): void {
    if (this.pendingSnapshotCommand) {
      this.pendingSnapshotCommand.setAfter(this.course);
    }
    const before = JSON.parse(JSON.stringify(this.course));
    const description = desc || 'Canvas change';
    const cmd = new CourseSnapshotCommand(
      (manifest) => {
        this.course = manifest;
        if (this.activePageIndex >= this.course.pages.length) {
          this.activePageIndex = Math.max(0, this.course.pages.length - 1);
        }
      },
      () => this.notify(false),
      before,
      JSON.parse(JSON.stringify(this.course)),
      description
    );
    this.pendingSnapshotCommand = cmd;
    globalCommandManager.execute(cmd, false);
    this.notify(false);
  }

  public executeCommand(command: Command): void {
    this.commitUndo();
    globalCommandManager.execute(command);
    this.notify(false);
  }

  public getState(): CourseStoreState {
    return {
      course: this.course,
      activePageIndex: this.activePageIndex,
      selectedNodeId: this.selectedNodeIds[0] || null,
      selectedNodeIds: this.selectedNodeIds,
      deepSelectedNodeId: this.deepSelectedNodeId,
      deepSelectedGroupId: this.deepSelectedGroupId,
      isSnapToGridEnabled: this.isSnapToGridEnabled,
      isSmartGuidesEnabled: this.isSmartGuidesEnabled,
      gridSize: this.gridSize,
      gridColor: this.gridColor,
      zoom: this.zoom,
      pan: this.pan,
      showRulers: this.showRulers,
      showGuides: this.showGuides,
      isPreviewOpen: this.isPreviewOpen,
      isDebuggerOpen: this.isDebuggerOpen,
      isAiPaletteOpen: this.isAiPaletteOpen,
      aiPaletteTab: this.aiPaletteTab,
      syllabusDraft: this.syllabusDraft,
      isExportModalOpen: this.isExportModalOpen,
      isShortcutsModalOpen: this.isShortcutsModalOpen,
      isVersionHistoryOpen: this.isVersionHistoryOpen,
      isAccessibilityModalOpen: this.isAccessibilityModalOpen,
      isCollaborateModalOpen: this.isCollaborateModalOpen,
      isGridSettingsModalOpen: this.isGridSettingsModalOpen,
      isMediaManagerOpen: this.isMediaManagerOpen,
      isBranchingFlowOpen: this.isBranchingFlowOpen,
      isPdfModalOpen: this.isPdfModalOpen,
      isPdfImportOpen: this.isPdfImportOpen,
      isQuizFromSlideOpen: this.isQuizFromSlideOpen,
      quizFromSlidePageIndex: this.quizFromSlidePageIndex,
      isSyllabusBuilderOpen: this.isSyllabusBuilderOpen,
      isNarrationOpen: this.isNarrationOpen,
      isScormImportOpen: this.isScormImportOpen,
      isCommandBarOpen: this.isCommandBarOpen,
      activeInspectorTab: this.activeInspectorTab,
      activeSidebarTab: this.activeSidebarTab,
      lastSavedTime: this.lastSavedTime,
      isSaving: this.isSaving,
      activeCommentMode: this.activeCommentMode,
      showComments: this.showComments,
      showVariablePreview: this.showVariablePreview,
      canUndo: globalCommandManager.canUndo(),
      canRedo: globalCommandManager.canRedo(),
      undoCount: globalCommandManager.getUndoCount(),
      redoCount: globalCommandManager.getRedoCount(),
      lastUndoDescription: globalCommandManager.getLastUndoDescription(),
      lastRedoDescription: globalCommandManager.getLastRedoDescription(),
      versionHistory: this.versionHistory,
      projects: this.projects,
      currentProjectId: this.currentProjectId,
      isProjectBusy: this.isProjectBusy,
      assets: this.assets,
      myAssets: this.myAssets,
    };
  }

  public setPan(pan: { x: number; y: number }): void {
    this.pan = pan;
    this.notify();
  }

  public resetView(): void {
    this.zoom = 1.0;
    this.pan = { x: 0, y: 0 };
    this.notify();
  }

  public setIsExportModalOpen(open: boolean): void {
    this.isExportModalOpen = open;
    this.notify();
  }

  public setIsShortcutsModalOpen(open: boolean): void {
    this.isShortcutsModalOpen = open;
    this.notify();
  }

  public setIsVersionHistoryOpen(open: boolean): void {
    this.isVersionHistoryOpen = open;
    this.notify();
  }

  public setIsAccessibilityModalOpen(open: boolean): void {
    this.isAccessibilityModalOpen = open;
    this.notify();
  }

  public setIsCollaborateModalOpen(open: boolean): void {
    this.isCollaborateModalOpen = open;
    this.notify();
  }

  public setIsGridSettingsModalOpen(open: boolean): void {
    this.isGridSettingsModalOpen = open;
    this.notify();
  }

  public setIsMediaManagerOpen(open: boolean): void {
    this.isMediaManagerOpen = open;
    this.notify();
  }

  public setIsBranchingFlowOpen(open: boolean): void {
    this.isBranchingFlowOpen = open;
    this.notify();
  }

  public setIsPdfModalOpen(open: boolean): void {
    this.isPdfModalOpen = open;
    this.notify();
  }

  /** Opens the PDF-to-slides importer, optionally pre-loading a dropped file. */
  public openPdfImporter(file?: File): void {
    this.pendingPdfImportFile = file ?? null;
    this.isPdfImportOpen = true;
    this.notify(false);
  }

  public setIsPdfImportOpen(open: boolean): void {
    if (!open) this.pendingPdfImportFile = null;
    this.isPdfImportOpen = open;
    this.notify(false);
  }

  public consumePendingPdfImportFile(): File | null {
    const file = this.pendingPdfImportFile;
    this.pendingPdfImportFile = null;
    return file;
  }

  /** Opens the quiz dialog for a slide, defaulting to the active one. */
  public openQuizFromSlide(pageIndex?: number): void {
    const target =
      pageIndex !== undefined && pageIndex >= 0 && pageIndex < this.course.pages.length
        ? pageIndex
        : this.activePageIndex;
    this.quizFromSlidePageIndex = target;
    this.isQuizFromSlideOpen = true;
    this.notify(false);
  }

  public setIsQuizFromSlideOpen(open: boolean): void {
    this.isQuizFromSlideOpen = open;
    this.notify(false);
  }

  public openSyllabusBuilder(): void {
    this.isSyllabusBuilderOpen = true;
    this.notify(false);
  }

  public setIsSyllabusBuilderOpen(open: boolean): void {
    this.isSyllabusBuilderOpen = open;
    this.notify(false);
  }

  public setShowRulers(show: boolean): void {
    this.showRulers = show;
    this.notify();
  }

  public setShowGuides(show: boolean): void {
    this.showGuides = show;
    this.notify();
  }

  public setSmartGuidesEnabled(enabled: boolean): void {
    this.isSmartGuidesEnabled = enabled;
    this.notify();
  }

  public addGuide(
    orientation: 'horizontal' | 'vertical',
    position: number,
    pageIndex?: number
  ): CanvasGuide {
    const pageIdx = pageIndex !== undefined ? pageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page) return { id: '', orientation, position };
    if (!page.guides) page.guides = [];

    this.pushUndo(`Add ${orientation} guide at ${Math.round(position)}px`);
    const newGuide: CanvasGuide = {
      id: 'guide_' + Math.random().toString(36).substring(2, 9),
      orientation,
      position: Math.round(position),
      color: '#38bdf8',
    };
    page.guides.push(newGuide);
    this.notify();
    return newGuide;
  }

  public updateGuide(id: string, position: number, pageIndex?: number): void {
    const pageIdx = pageIndex !== undefined ? pageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page?.guides) return;
    const guide = page.guides.find((g) => g.id === id);
    if (!guide || guide.isLocked) return;

    guide.position = Math.round(position);
    this.notify();
  }

  public deleteGuide(id: string, pageIndex?: number): void {
    const pageIdx = pageIndex !== undefined ? pageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page?.guides) return;

    this.pushUndo('Delete guide');
    page.guides = page.guides.filter((g) => g.id !== id);
    this.notify();
  }

  public clearAllGuides(pageIndex?: number): void {
    const pageIdx = pageIndex !== undefined ? pageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page?.guides || page.guides.length === 0) return;

    this.pushUndo('Clear all guides');
    page.guides = [];
    this.notify();
  }

  public toggleLockGuide(id: string, pageIndex?: number): void {
    const pageIdx = pageIndex !== undefined ? pageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page?.guides) return;
    const guide = page.guides.find((g) => g.id === id);
    if (!guide) return;

    guide.isLocked = !guide.isLocked;
    this.notify();
  }

  public addPresetGuides(
    type: 'margins' | 'safe-margins' | 'center' | 'thirds' | 'rule-of-thirds' | 'quads',
    pageIndex?: number
  ): void {
    const pageIdx = pageIndex !== undefined ? pageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page) return;
    if (!page.guides) page.guides = [];

    this.pushUndo(`Add ${type} preset guides`);
    const w = this.course.canvasWidth || 960;
    const h = this.course.canvasHeight || 540;

    const newGuides: CanvasGuide[] = [];
    if (type === 'margins' || type === 'safe-margins') {
      newGuides.push(
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: 40 },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: w - 40 },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: 40 },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: h - 40 }
      );
    } else if (type === 'center') {
      newGuides.push(
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: Math.round(w / 2) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: Math.round(h / 2) }
      );
    } else if (type === 'thirds' || type === 'rule-of-thirds') {
      newGuides.push(
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: Math.round(w / 3) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: Math.round((w * 2) / 3) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: Math.round(h / 3) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: Math.round((h * 2) / 3) }
      );
    } else if (type === 'quads') {
      newGuides.push(
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: Math.round(w / 4) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: Math.round(w / 2) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'vertical', position: Math.round((w * 3) / 4) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: Math.round(h / 4) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: Math.round(h / 2) },
        { id: 'g_' + Math.random().toString(36).substring(2, 9), orientation: 'horizontal', position: Math.round((h * 3) / 4) }
      );
    }

    page.guides.push(...newGuides);
    this.notify();
  }

  public setGridColor(color: string): void {
    this.gridColor = color;
    this.notify();
  }

  public setShowVariablePreview(show: boolean): void {
    this.showVariablePreview = show;
    this.listeners.forEach((l) => l());
  }

  public applyGlobalTheme(
    theme: GlobalTheme,
    options?: {
      applyBackgroundToPages?: boolean;
      applyLogoToPages?: boolean;
      applyTypographyToPages?: boolean;
      applySpacingToPages?: boolean;
      recordHistory?: boolean;
    }
  ): void {
    if (options?.recordHistory !== false) {
      this.pushUndo('Apply design tokens across slides');
    }
    this.course.theme = {
      ...theme,
      typography: {
        headingSize: theme.typography?.headingSize ?? 32,
        subheadingSize: theme.typography?.subheadingSize ?? 22,
        bodySize: theme.typography?.bodySize ?? 16,
        lineHeight: theme.typography?.lineHeight ?? 1.4,
      },
      spacing: {
        slideMargin: theme.spacing?.slideMargin ?? 40,
        elementGap: theme.spacing?.elementGap ?? 16,
        cardPadding: theme.spacing?.cardPadding ?? 16,
        borderRadius: theme.spacing?.borderRadius ?? 12,
      },
    };

    const headingFont = theme.headingFontFamily || theme.fontFamily || 'Inter, sans-serif';
    const bodyFont = theme.bodyFontFamily || theme.fontFamily || 'Inter, sans-serif';
    const logoPos = theme.logoPosition || 'top-left';
    const margin = this.course.theme.spacing?.slideMargin ?? 40;
    const radius = this.course.theme.spacing?.borderRadius ?? 12;
    const padding = this.course.theme.spacing?.cardPadding ?? 16;

    // Helper to calculate luminance of background hex
    const isDarkBg = (hex?: string) => {
      if (!hex || !hex.startsWith('#') || hex.length < 7) return false;
      const r = parseInt(hex.substring(1, 3), 16);
      const g = parseInt(hex.substring(3, 5), 16);
      const b = parseInt(hex.substring(5, 7), 16);
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      return luma < 128;
    };

    const targetBg = theme.backgroundColor;
    const shouldUpdateBg = options?.applyBackgroundToPages ?? true;
    const shouldUpdateTypography = options?.applyTypographyToPages ?? true;
    const shouldUpdateSpacing = options?.applySpacingToPages ?? true;
    const darkTheme = targetBg ? isDarkBg(targetBg) : false;

    this.course.pages.forEach((page) => {
      // 1. Cascade background color
      if (shouldUpdateBg && targetBg) {
        page.background = {
          type: 'color',
          value: targetBg,
        };
      }

      // 2. Cascade element design tokens
      page.nodes.forEach((node) => {
        if (node.type === 'text') {
          const isHeading =
            node.fontSize >= 24 || node.fontWeight === 'bold' || node.fontWeight === 'black';
          const isSubheading = !isHeading && node.fontSize >= 19;
          node.fontFamily = isHeading || isSubheading ? headingFont : bodyFont;

          if (shouldUpdateTypography && this.course.theme?.typography) {
            if (isHeading) {
              node.fontSize = this.course.theme.typography.headingSize;
            } else if (isSubheading) {
              node.fontSize = this.course.theme.typography.subheadingSize;
            } else {
              node.fontSize = this.course.theme.typography.bodySize;
            }
            node.lineHeight = this.course.theme.typography.lineHeight;
          }

          if (shouldUpdateSpacing && node.backgroundColor && node.backgroundColor !== 'transparent') {
            node.borderRadius = radius;
            node.padding = padding;
          }

          // Automatically sync text contrast or explicit textColor token
          if (shouldUpdateBg && targetBg) {
            if (
              theme.textColor &&
              ['#0f172a', '#000000', '#1e293b', '#334155', '#111827', '#ffffff', '#f8fafc', '#f1f5f9', '#e2e8f0'].includes(
                node.color.toLowerCase()
              )
            ) {
              node.color = theme.textColor;
            } else if (darkTheme) {
              if (
                ['#0f172a', '#000000', '#1e293b', '#334155', '#111827'].includes(
                  node.color.toLowerCase()
                )
              ) {
                node.color = '#f8fafc';
              }
            } else {
              if (
                ['#ffffff', '#f8fafc', '#f1f5f9', '#e2e8f0'].includes(
                  node.color.toLowerCase()
                )
              ) {
                node.color = '#0f172a';
              }
            }
          }
        } else if (node.type === 'shape') {
          if (
            node.fill &&
            !['#ffffff', '#000000', 'transparent'].includes(node.fill.toLowerCase())
          ) {
            node.fill = node.height > 120 && theme.surfaceColor ? theme.surfaceColor : theme.primaryColor;
          }
          if (
            node.stroke &&
            !['#ffffff', '#000000', 'transparent'].includes(node.stroke.toLowerCase())
          ) {
            node.stroke = theme.accentColor;
          }
          if (shouldUpdateSpacing && node.shapeType === 'rounded-rect' && (node.borderRadius ?? 0) < 999) {
            node.borderRadius = radius;
          }
        } else if (node.type === 'image') {
          if (shouldUpdateSpacing && (node.borderRadius ?? 0) < 999) {
            node.borderRadius = radius;
          }
        } else if (node.type === 'quiz') {
          node.themeColor = theme.primaryColor;
        }
      });

      // 3. Cascade Brand Logo if requested and provided
      if (options?.applyLogoToPages && theme.logoUrl?.trim()) {
        const existingLogo = page.nodes.find(
          (n) => n.type === 'image' && (n.id.startsWith('logo_') || (n as any).alt === 'Brand Logo')
        );

        let logoX = margin;
        let logoY = Math.max(20, Math.round(margin * 0.75));
        if (logoPos === 'top-right') {
          logoX = (page.width || 960) - 120 - margin;
          logoY = Math.max(20, Math.round(margin * 0.75));
        } else if (logoPos === 'bottom-right') {
          logoX = (page.width || 960) - 120 - margin;
          logoY = (page.height || 540) - 40 - Math.max(20, Math.round(margin * 0.75));
        }

        if (existingLogo) {
          (existingLogo as any).url = theme.logoUrl;
          existingLogo.x = logoX;
          existingLogo.y = logoY;
        } else {
          const maxZ = page.nodes.reduce((m, n) => Math.max(m, n.zIndex || 0), 0) + 10;
          page.nodes.push({
            id: 'logo_' + Math.random().toString(36).substring(2, 9),
            type: 'image',
            x: logoX,
            y: logoY,
            width: 120,
            height: 40,
            url: theme.logoUrl,
            alt: 'Brand Logo',
            objectFit: 'contain',
            borderRadius: Math.min(8, radius),
            opacity: 0.95,
            zIndex: maxZ,
          });
        }
      }
    });

    this.notify();
  }

  public setSlideAudioNarration(pageId: string, narration?: AudioNarration): void {
    const page = this.course.pages.find((p) => p.id === pageId);
    if (!page) return;
    this.pushUndo();
    page.audioNarration = narration;
    this.notify();
  }

  public addBranchingConnection(conn: BranchingConnection): void {
    if (!this.course.branching) this.course.branching = [];
    this.pushUndo();
    this.course.branching.push(conn);
    this.notify();
  }

  public deleteBranchingConnection(id: string): void {
    if (!this.course.branching) return;
    this.pushUndo();
    this.course.branching = this.course.branching.filter((c) => c.id !== id);
    this.notify();
  }

  public replaceAssetReference(oldUrl: string, newUrl: string): void {
    this.pushUndo();
    this.course.pages.forEach((page) => {
      page.nodes.forEach((node) => {
        if (node.type === 'image' && node.url === oldUrl) {
          node.url = newUrl;
        }
      });
    });
    this.assets = this.assets.map((a) => (a.url === oldUrl ? { ...a, url: newUrl } : a));
    this.notify();
  }

  public deleteAssetReference(url: string): void {
    this.pushUndo();
    this.course.pages.forEach((page) => {
      page.nodes = page.nodes.filter((node) => !(node.type === 'image' && node.url === url));
    });
    this.assets = this.assets.filter((a) => a.url !== url);
    this.notify();
  }

  public changeSlideBackground(pageIndices: number[], color: string): void {
    this.pushUndo();
    pageIndices.forEach((idx) => {
      const page = this.course.pages[idx];
      if (page) {
        page.background = { type: 'color', value: color };
      }
    });
    this.notify();
  }

  public duplicateMultiplePages(indices: number[]): void {
    if (indices.length === 0) return;
    this.pushUndo();
    const sorted = [...indices].sort((a, b) => b - a);
    sorted.forEach((idx) => {
      const src = this.course.pages[idx];
      if (!src) return;
      const clone: Page = JSON.parse(JSON.stringify(src));
      clone.id = 'page_' + Math.random().toString(36).substring(2, 9);
      clone.title = `${src.title} (Copy)`;
      const idRemap = new Map<string, string>();
      const groupRemap = new Map<string, string>();
      clone.nodes = clone.nodes.map((n) => {
        const nextId = n.type + '_' + Math.random().toString(36).substring(2, 9);
        idRemap.set(n.id, nextId);
        let nextGroupId = n.groupId;
        if (n.groupId) {
          if (!groupRemap.has(n.groupId)) {
            groupRemap.set(n.groupId, 'group_' + Math.random().toString(36).substring(2, 9));
          }
          nextGroupId = groupRemap.get(n.groupId);
        }
        return {
          ...n,
          id: nextId,
          groupId: nextGroupId,
        };
      });
      if (clone.groups) {
        clone.groups = clone.groups.map((g) => ({
          ...g,
          id: groupRemap.get(g.id) || 'group_' + Math.random().toString(36).substring(2, 9),
          nodeIds: g.nodeIds.map((nid) => idRemap.get(nid) || nid),
        }));
      }
      this.course.pages.splice(idx + 1, 0, clone);
    });
    this.notify();
  }

  public deleteMultiplePages(indices: number[]): void {
    if (this.course.pages.length <= indices.length) return;
    this.pushUndo();
    const sorted = [...indices].sort((a, b) => b - a);
    sorted.forEach((idx) => {
      if (this.course.pages.length > 1 && idx < this.course.pages.length) {
        this.course.pages.splice(idx, 1);
      }
    });
    this.activePageIndex = Math.min(this.activePageIndex, this.course.pages.length - 1);
    this.notify();
  }

  public setActiveCommentMode(active: boolean): void {
    this.activeCommentMode = active;
    this.notify();
  }

  public setShowComments(show: boolean): void {
    this.showComments = show;
    this.notify();
  }

  public addComment(comment: Omit<CanvasComment, 'id' | 'createdAt'>): void {
    if (!this.course.comments) this.course.comments = [];
    const newComment: CanvasComment = {
      ...comment,
      id: 'comment_' + Math.random().toString(36).substring(2, 9),
      createdAt: new Date().toISOString(),
      isResolved: false,
    };
    this.course.comments.push(newComment);
    this.activeCommentMode = false;
    this.notify();
  }

  public updateComment(id: string, updates: Partial<CanvasComment>): void {
    if (!this.course.comments) return;
    const idx = this.course.comments.findIndex((c) => c.id === id);
    if (idx !== -1) {
      this.course.comments[idx] = { ...this.course.comments[idx], ...updates };
      this.notify();
    }
  }

  public deleteComment(id: string): void {
    if (!this.course.comments) return;
    this.course.comments = this.course.comments.filter((c) => c.id !== id);
    this.notify();
  }

  public toggleCommentResolved(id: string): void {
    if (!this.course.comments) return;
    const comment = this.course.comments.find((c) => c.id === id);
    if (comment) {
      comment.isResolved = !comment.isResolved;
      this.notify();
    }
  }

  public addVariable(variable: Omit<CourseVariable, 'id'>): void {
    if (!this.course.variables) this.course.variables = [];
    const cleanName = variable.name.replace(/[^a-zA-Z0-9_-]/g, '');
    const newVar: CourseVariable = {
      ...variable,
      name: cleanName || `var_${Date.now()}`,
      id: 'var_' + Math.random().toString(36).substring(2, 9),
    };
    this.course.variables.push(newVar);
    this.notify();
  }

  public updateVariable(id: string, updates: Partial<CourseVariable>): void {
    if (!this.course.variables) return;
    const idx = this.course.variables.findIndex((v) => v.id === id);
    if (idx !== -1) {
      this.course.variables[idx] = { ...this.course.variables[idx], ...updates };
      this.notify();
    }
  }

  public deleteVariable(id: string): void {
    if (!this.course.variables) return;
    this.course.variables = this.course.variables.filter((v) => v.id !== id);
    this.notify();
  }

  public updateVariableValue(idOrName: string, value: string | number | boolean, mode: 'add' | 'set' = 'set'): void {
    if (!this.course.variables) return;
    const target = this.course.variables.find((v) => v.id === idOrName || v.name === idOrName);
    if (!target) return;

    let nextVal = String(value);
    if (mode === 'add' && target.type === 'number') {
      const current = parseFloat(target.currentValue || target.defaultValue || '0') || 0;
      const toAdd = typeof value === 'number' ? value : parseFloat(String(value)) || 0;
      nextVal = String(current + toAdd);
    }
    target.currentValue = nextVal;
    this.notify();
  }

  public saveVersion(name?: string, note?: string): VersionSnapshot {
    const nodeCount = this.course.pages.reduce((acc, p) => acc + p.nodes.length, 0);
    const projectId = this.currentProjectId ?? 'unsaved';
    const snapshot: VersionSnapshot = {
      id: 'ver_' + Date.now(),
      name:
        name?.trim() ||
        `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      timestamp: new Date().toISOString(),
      course: JSON.parse(JSON.stringify(this.course)),
      pageCount: this.course.pages.length,
      nodeCount,
      note,
      projectId,
    };
    this.versionHistory.unshift(snapshot);
    // Keep the newest 20 per project rather than 20 in total, so one busy course cannot
    // push another course's history out of the list.
    const kept: VersionSnapshot[] = [];
    const perProject = new Map<string, number>();
    for (const entry of this.versionHistory) {
      const key = entry.projectId ?? 'unsaved';
      const count = perProject.get(key) ?? 0;
      if (count >= 20) continue;
      perProject.set(key, count + 1);
      kept.push(entry);
    }
    this.versionHistory = kept;
    this.persistVersions();
    this.notify();
    return snapshot;
  }

  public restoreVersion(versionId: string): boolean {
    const snapshot = this.versionHistory.find((v) => v.id === versionId);
    if (!snapshot) return false;
    this.pushUndo();
    this.course = JSON.parse(JSON.stringify(snapshot.course));
    this.activePageIndex = Math.min(this.activePageIndex, this.course.pages.length - 1);
    this.selectedNodeId = null;
    this.selectedNodeIds = [];
    this.notify();
    // Snapshots are stored as references, so resolve their media before rendering.
    const restored = this.course;
    void hydrateManifest(restored).then((hydrated) => {
      if (this.course !== restored) return;
      this.course = hydrated;
      this.notify(false);
    });
    return true;
  }

  public deleteVersion(versionId: string): void {
    this.versionHistory = this.versionHistory.filter((v) => v.id !== versionId);
    this.persistVersions();
    this.notify();
  }

  public addCustomAsset(asset: AssetItem): void {
    this.assets.unshift(asset);
    this.notify();
  }

  public deleteAsset(assetId: string): void {
    this.assets = this.assets.filter((a) => a.id !== assetId);
    this.notify();
  }

  public bulkRenameAssets(
    assetIds: string[],
    options: {
      mode: 'prefix' | 'replace' | 'sequence';
      prefix?: string;
      find?: string;
      replaceWith?: string;
      baseName?: string;
    }
  ): void {
    this.assets = this.assets.map((asset) => {
      if (!assetIds.includes(asset.id)) return asset;
      let newName = asset.name;
      if (options.mode === 'prefix' && options.prefix) {
        newName = `${options.prefix}${asset.name}`;
      } else if (options.mode === 'replace' && options.find) {
        newName = asset.name.replaceAll(options.find, options.replaceWith || '');
      } else if (options.mode === 'sequence' && options.baseName) {
        const idx = assetIds.indexOf(asset.id) + 1;
        const numStr = idx < 10 ? `0${idx}` : `${idx}`;
        newName = `${options.baseName}_${numStr}`;
      }
      return { ...asset, name: newName };
    });
    this.notify();
  }

  public saveSelectionToMyAssets(
    name: string,
    category?: SavedCustomAsset['category'],
    targetNodeIds?: string[],
    metadata?: { tags?: string[]; description?: string }
  ): SavedCustomAsset | null {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return null;

    const ids =
      targetNodeIds ||
      (this.selectedNodeIds.length > 0
        ? this.selectedNodeIds
        : this.selectedNodeId
        ? [this.selectedNodeId]
        : []);
    if (ids.length === 0) return null;

    const nodesToSave = page.nodes.filter((n) => ids.includes(n.id));
    if (nodesToSave.length === 0) return null;

    const minX = Math.min(...nodesToSave.map((n) => n.x));
    const minY = Math.min(...nodesToSave.map((n) => n.y));
    const maxX = Math.max(...nodesToSave.map((n) => n.x + n.width));
    const maxY = Math.max(...nodesToSave.map((n) => n.y + n.height));

    const width = Math.max(20, maxX - minX);
    const height = Math.max(20, maxY - minY);

    // Normalize coordinates relative to top-left of the bounding box
    const normalizedNodes: CanvasNode[] = nodesToSave.map((node) => {
      const clone = JSON.parse(JSON.stringify(node));
      clone.x = node.x - minX;
      clone.y = node.y - minY;
      return clone;
    });

    let autoCategory: SavedCustomAsset['category'] = 'cards';
    if (category) {
      autoCategory = category;
    } else if (normalizedNodes.some((n) => n.type === 'quiz' || Boolean(n.animation))) {
      autoCategory = 'patterns';
    } else if (normalizedNodes.length > 1) {
      autoCategory = 'groups';
    } else {
      const type = normalizedNodes[0].type;
      if (type === 'shape') autoCategory = 'shapes';
      else if (type === 'text') autoCategory = 'text';
      else if (type === 'image') autoCategory = 'icons';
      else if (type === 'callout') autoCategory = 'cards';
      else autoCategory = 'groups';
    }

    const customTags = metadata?.tags?.filter(Boolean) || [];
    const defaultTags = [autoCategory, normalizedNodes.length > 1 ? 'group' : normalizedNodes[0].type];
    const mergedTags = Array.from(new Set([...customTags, ...defaultTags]));

    const newAsset: SavedCustomAsset = {
      id: 'myasset_' + Math.random().toString(36).substring(2, 9),
      name: name.trim() || 'Custom Saved Resource',
      category: autoCategory,
      createdAt: new Date().toISOString(),
      width,
      height,
      tags: mergedTags,
      description:
        metadata?.description?.trim() ||
        `${normalizedNodes.length} element${normalizedNodes.length > 1 ? 's' : ''} saved from canvas`,
      isBuiltIn: false,
      nodes: normalizedNodes,
    };

    this.myAssets.unshift(newAsset);
    this.persistMyAssets();
    this.notify();
    return newAsset;
  }

  public deleteMyAsset(id: string): void {
    this.myAssets = this.myAssets.filter((a) => a.id !== id);
    this.persistMyAssets();
    this.notify();
  }

  public renameMyAsset(id: string, newName: string): void {
    const asset = this.myAssets.find((a) => a.id === id);
    if (asset && newName.trim()) {
      asset.name = newName.trim();
      this.persistMyAssets();
      this.notify();
    }
  }

  public duplicateMyAsset(id: string): SavedCustomAsset | null {
    const asset = this.myAssets.find((a) => a.id === id);
    if (!asset) return null;
    const clone: SavedCustomAsset = JSON.parse(JSON.stringify(asset));
    clone.id = 'myasset_' + Math.random().toString(36).substring(2, 9);
    clone.name = `${asset.name} (Copy)`;
    clone.createdAt = new Date().toISOString();
    clone.isBuiltIn = false;
    this.myAssets.unshift(clone);
    this.persistMyAssets();
    this.notify();
    return clone;
  }

  public importResourcePack(items: SavedCustomAsset[]): number {
    if (!Array.isArray(items) || items.length === 0) return 0;
    const valid = items.filter((item) => item && item.name && Array.isArray(item.nodes) && item.nodes.length > 0);
    if (valid.length === 0) return 0;
    const existingIds = new Set(this.myAssets.map((a) => a.id));
    const prepared = valid.map((item) => ({
      ...item,
      id: existingIds.has(item.id)
        ? 'myasset_' + Math.random().toString(36).substring(2, 9)
        : item.id,
      isBuiltIn: false,
      createdAt: item.createdAt || new Date().toISOString(),
    }));
    this.myAssets = [...prepared, ...this.myAssets];
    this.persistMyAssets();
    this.notify();
    return prepared.length;
  }

  public addMyAssetToCanvas(
    assetId: string,
    position?: { x: number; y: number },
    options?: { applyBrandTheme?: boolean }
  ): CanvasNode[] {
    const asset = this.myAssets.find((a) => a.id === assetId);
    if (!asset || asset.nodes.length === 0) return [];

    const page = this.course.pages[this.activePageIndex];
    if (!page) return [];

    this.pushUndo(`Insert ${asset.name} from Resource Library`);

    const cW = this.course.canvasWidth || 960;
    const cH = this.course.canvasHeight || 540;

    let dropX =
      position?.x !== undefined
        ? Math.round(position.x - asset.width / 2)
        : Math.round((cW - asset.width) / 2);
    let dropY =
      position?.y !== undefined
        ? Math.round(position.y - asset.height / 2)
        : Math.round((cH - asset.height) / 2);

    dropX = Math.max(10, Math.min(cW - 30, dropX));
    dropY = Math.max(10, Math.min(cH - 30, dropY));

    const maxZ = page.nodes.reduce((m, n) => Math.max(m, n.zIndex || 0), 0);
    const newGroupId =
      asset.nodes.length > 1 ? 'group_' + Math.random().toString(36).substring(2, 9) : undefined;

    const sourceNodes =
      options?.applyBrandTheme && this.course.theme
        ? applyBrandTokensToResourceNodes(asset.nodes, this.course.theme)
        : asset.nodes;

    const instantiatedNodes: CanvasNode[] = sourceNodes.map((tpl, idx) => {
      const clone: CanvasNode = JSON.parse(JSON.stringify(tpl));
      clone.id = `${tpl.type}_${Math.random().toString(36).substring(2, 9)}_${idx}`;
      clone.x = dropX + tpl.x;
      clone.y = dropY + tpl.y;
      clone.zIndex = maxZ + idx + 1;
      if (newGroupId) {
        clone.groupId = newGroupId;
      }
      return clone;
    });

    page.nodes.push(...instantiatedNodes);
    if (newGroupId) {
      if (!page.groups) page.groups = [];
      page.groups.push({
        id: newGroupId,
        name: asset.name,
        nodeIds: instantiatedNodes.map((n) => n.id),
        createdAt: new Date().toISOString(),
      });
    }
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    this.selectedNodeIds = instantiatedNodes.map((n) => n.id);
    this.selectedNodeId = instantiatedNodes[0]?.id || null;
    this.notify();
    return instantiatedNodes;
  }

  public async exportProjectJson(): Promise<string> {
    const exportData = {
      exportedAt: new Date().toISOString(),
      generator: 'SCORM Canva v1.2',
      // Backups stay self-contained: media is inlined so the file is portable on its own.
      course: await inlineManifestMedia(this.course),
      versionHistory: this.versionHistory.map((snapshot) => ({
        ...snapshot,
        course: dehydrateManifest(snapshot.course),
      })),
    };
    return JSON.stringify(exportData, null, 2);
  }

  public importProjectJson(jsonString: string): boolean {
    try {
      const parsed = JSON.parse(jsonString);
      const courseData = parsed.course || parsed;
      if (!courseData.id || !courseData.pages || !Array.isArray(courseData.pages)) {
        throw new Error('Invalid course JSON structure');
      }
      this.pushUndo();
      this.course = courseData;
      if (!this.course.variables || this.course.variables.length === 0) {
        this.course.variables = JSON.parse(JSON.stringify(DEFAULT_COURSE_VARIABLES));
      }
      if (parsed.versionHistory && Array.isArray(parsed.versionHistory)) {
        this.versionHistory = parsed.versionHistory;
        this.persistVersions();
      }
      this.activePageIndex = 0;
      this.selectedNodeId = null;
      this.selectedNodeIds = [];
      this.notify();
      const imported = this.course;
      void hydrateManifest(imported).then((hydrated) => {
        if (this.course !== imported) return;
        this.course = hydrated;
        this.notify(false);
      });
      return true;
    } catch (err) {
      console.error('Failed to import project JSON:', err);
      return false;
    }
  }

  public undo(): void {
    this.commitUndo();
    const cmd = globalCommandManager.undo();
    if (cmd) {
      if (this.activePageIndex >= this.course.pages.length) {
        this.activePageIndex = Math.max(0, this.course.pages.length - 1);
      }
      this.notify(false);
    }
  }

  public redo(): void {
    this.commitUndo();
    const cmd = globalCommandManager.redo();
    if (cmd) {
      if (this.activePageIndex >= this.course.pages.length) {
        this.activePageIndex = Math.max(0, this.course.pages.length - 1);
      }
      this.notify(false);
    }
  }

  public loadCourse(course: CourseManifest): void {
    this.pushUndo();
    this.course = JSON.parse(JSON.stringify(course));
    this.activePageIndex = 0;
    this.selectedNodeId = null;
    this.notify();
  }

  /**
   * Starts a brand new project. The outgoing course is snapshotted first so a
   * mistaken "New Course" never destroys work.
   */
  public startNewCourse(next: CourseManifest, snapshotLabel?: string): void {
    this.saveVersion(snapshotLabel || `Before new course · ${this.course.title}`);
    this.course = JSON.parse(JSON.stringify(next));
    this.activePageIndex = 0;
    this.selectedNodeId = null;
    this.selectedNodeIds = [];
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    this.notify();
    // New projects start with a clean media timeline but keep stored files for
    // snapshots that still reference them.
    const started = this.course;
    void hydrateManifest(started).then((hydrated) => {
      if (this.course !== started) return;
      this.course = hydrated;
      this.notify(false);
    });
  }

  public updateManifest(updates: Partial<CourseManifest>): void {
    this.pushUndo();
    this.course = { ...this.course, ...updates, updatedAt: new Date().toISOString() };
    this.notify();
  }

  public setActivePage(index: number): void {
    if (index >= 0 && index < this.course.pages.length) {
      this.activePageIndex = index;
      this.selectedNodeId = null;
      this.selectedNodeIds = [];
      this.deepSelectedNodeId = null;
      this.deepSelectedGroupId = null;
      this.notify();
    }
  }

  public setSelectedNodeId(nodeId: string | null): void {
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    if (nodeId === null) {
      this.selectedNodeIds = [];
      this.selectedNodeId = null;
    } else {
      const page = this.course.pages[this.activePageIndex];
      const node = page?.nodes.find((n) => n.id === nodeId);
      if (node && node.groupId) {
        // Select all nodes in this GroupedObject
        const groupMemberIds = page.nodes
          .filter((n) => n.groupId === node.groupId)
          .map((n) => n.id);
        this.selectedNodeIds = groupMemberIds;
      } else {
        this.selectedNodeIds = [nodeId];
      }
      this.selectedNodeId = nodeId;
    }
    this.notify();
  }

  public deepSelectNode(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    const node = page?.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    this.selectedNodeIds = [nodeId];
    this.selectedNodeId = nodeId;
    this.deepSelectedNodeId = node.groupId ? nodeId : null;
    this.deepSelectedGroupId = node.groupId || null;
    this.notify();
  }

  public exitDeepSelect(): void {
    const groupId = this.deepSelectedGroupId;
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    if (groupId) {
      this.selectGroupMembers(groupId);
      return;
    }
    this.notify();
  }

  public setSelectedNodeIds(ids: string[] | null): void {
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    if (!ids || ids.length === 0) {
      this.selectedNodeIds = [];
      this.selectedNodeId = null;
    } else {
      this.selectedNodeIds = [...ids];
      this.selectedNodeId = ids[0];
    }
    this.notify();
  }

  public toggleNodeSelection(nodeId: string): void {
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    const page = this.course.pages[this.activePageIndex];
    const node = page?.nodes.find((n) => n.id === nodeId);
    const targetIds = node?.groupId
      ? page.nodes.filter((n) => n.groupId === node.groupId).map((n) => n.id)
      : [nodeId];

    const isAlreadySelected = targetIds.every((id) => this.selectedNodeIds.includes(id));
    if (isAlreadySelected) {
      this.selectedNodeIds = this.selectedNodeIds.filter((id) => !targetIds.includes(id));
    } else {
      const newSet = new Set([...this.selectedNodeIds, ...targetIds]);
      this.selectedNodeIds = Array.from(newSet);
    }
    this.selectedNodeId = this.selectedNodeIds[0] || null;
    this.notify();
  }

  public selectAllNodesOnSlide(): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    const ids = page.nodes.filter((n) => !n.isHidden).map((n) => n.id);
    this.selectedNodeIds = ids;
    this.selectedNodeId = ids[0] || null;
    this.notify();
  }

  public invertSelectionOnSlide(): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    const currentSet = new Set(this.selectedNodeIds);
    const inverted = page.nodes
      .filter((n) => !n.isHidden && !currentSet.has(n.id))
      .map((n) => n.id);
    this.selectedNodeIds = inverted;
    this.selectedNodeId = inverted[0] || null;
    this.notify();
  }

  public selectGroupMembers(groupId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page || !groupId) return;
    const ids = page.nodes.filter((n) => n.groupId === groupId).map((n) => n.id);
    if (ids.length === 0) return;
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    this.selectedNodeIds = ids;
    this.selectedNodeId = ids[0];
    this.notify();
  }

  public setPrimarySelectedNode(nodeId: string): void {
    if (!this.selectedNodeIds.includes(nodeId)) {
      this.selectedNodeIds = [nodeId, ...this.selectedNodeIds];
    } else {
      this.selectedNodeIds = [nodeId, ...this.selectedNodeIds.filter((id) => id !== nodeId)];
    }
    this.selectedNodeId = nodeId;
    this.notify();
  }

  private syncPageGroups(page: Page): void {
    const existingById = new Map<string, GroupedObject>(
      (page.groups || []).map((g) => [g.id, g])
    );
    const groupedNodesMap = new Map<string, CanvasNode[]>();
    page.nodes.forEach((node) => {
      if (node.groupId) {
        const list = groupedNodesMap.get(node.groupId) || [];
        list.push(node);
        groupedNodesMap.set(node.groupId, list);
      }
    });

    const nextGroups: GroupedObject[] = [];
    let counter = 1;
    groupedNodesMap.forEach((members, gid) => {
      if (members.length < 2) {
        // Dissolve orphan single-member groups
        members.forEach((m) => {
          delete m.groupId;
        });
        return;
      }
      const existing = existingById.get(gid);
      nextGroups.push({
        id: gid,
        name: existing?.name || `GroupedObject #${counter}`,
        nodeIds: members.map((m) => m.id),
        isLocked: members.every((m) => Boolean(m.isLocked)),
        isCollapsed: existing?.isCollapsed,
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      counter += 1;
    });

    page.groups = nextGroups;
  }

  public deleteSelectedNodes(): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const ids =
      this.selectedNodeIds.length > 0
        ? this.selectedNodeIds
        : this.selectedNodeId
        ? [this.selectedNodeId]
        : [];
    if (ids.length === 0) return;

    this.pushUndo(`Delete ${ids.length} selected element${ids.length > 1 ? 's' : ''}`);
    const idSet = new Set(ids);
    page.nodes = page.nodes.filter((n) => !idSet.has(n.id));
    this.syncPageGroups(page);
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    this.selectedNodeIds = [];
    this.selectedNodeId = null;
    this.notify();
  }

  public setSnapToGrid(enabled: boolean): void {
    this.isSnapToGridEnabled = enabled;
    this.notify();
  }

  public setGridSize(size: number): void {
    this.gridSize = Math.max(2, Math.min(100, size));
    this.notify();
  }

  public groupNodes(idsToGroup?: string[], customName?: string): GroupedObject | null {
    const rawIds = idsToGroup || this.selectedNodeIds;
    const uniqueIds = Array.from(new Set(rawIds));
    if (uniqueIds.length < 2) return null;
    const page = this.course.pages[this.activePageIndex];
    if (!page) return null;

    const validNodes = page.nodes.filter((n) => uniqueIds.includes(n.id));
    if (validNodes.length < 2) return null;

    this.pushUndo(`Group ${validNodes.length} elements`);
    const newGroupId = 'group_' + Math.random().toString(36).substring(2, 9);
    const validIdSet = new Set(validNodes.map((n) => n.id));
    page.nodes.forEach((node) => {
      if (validIdSet.has(node.id)) {
        node.groupId = newGroupId;
      }
    });

    if (!page.groups) page.groups = [];
    const nextGroupNumber = page.groups.length + 1;
    const groupedObject: GroupedObject = {
      id: newGroupId,
      name: customName?.trim() || `GroupedObject #${nextGroupNumber}`,
      nodeIds: validNodes.map((n) => n.id),
      isLocked: validNodes.every((n) => Boolean(n.isLocked)),
      createdAt: new Date().toISOString(),
    };
    page.groups.push(groupedObject);
    this.syncPageGroups(page);

    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    this.selectedNodeIds = validNodes.map((n) => n.id);
    this.selectedNodeId = validNodes[0]?.id || null;
    this.notify();
    return page.groups.find((g) => g.id === newGroupId) || groupedObject;
  }

  public ungroupNodes(targetGroupId?: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    this.pushUndo('Ungroup elements');
    const clearedGroupIds = new Set<string>();
    if (targetGroupId) {
      clearedGroupIds.add(targetGroupId);
      page.nodes.forEach((node) => {
        if (node.groupId === targetGroupId) {
          delete node.groupId;
        }
      });
    } else {
      const selectedNodes = page.nodes.filter((n) => this.selectedNodeIds.includes(n.id));
      const groupIdsToClear = new Set(
        selectedNodes.map((n) => n.groupId).filter((id): id is string => Boolean(id))
      );
      groupIdsToClear.forEach((gid) => clearedGroupIds.add(gid));
      page.nodes.forEach((node) => {
        if (node.groupId && groupIdsToClear.has(node.groupId)) {
          delete node.groupId;
        } else if (this.selectedNodeIds.includes(node.id)) {
          delete node.groupId;
        }
      });
    }
    if (page.groups) {
      page.groups = page.groups.filter((g) => !clearedGroupIds.has(g.id));
    }
    this.syncPageGroups(page);
    if (this.deepSelectedGroupId && clearedGroupIds.has(this.deepSelectedGroupId)) {
      this.deepSelectedNodeId = null;
      this.deepSelectedGroupId = null;
    }
    this.notify();
  }

  public renameGroup(groupId: string, name: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page || !groupId || !name.trim()) return;
    if (!page.groups) page.groups = [];
    this.syncPageGroups(page);
    const group = page.groups.find((g) => g.id === groupId);
    if (!group) return;

    this.pushUndo(`Rename group to ${name.trim()}`);
    group.name = name.trim();
    this.notify();
  }

  public moveGroup(
    groupIdOrNodeIds: string | string[],
    dx: number,
    dy: number,
    recordHistory = true
  ): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const roundedDx = Math.round(dx);
    const roundedDy = Math.round(dy);
    if (roundedDx === 0 && roundedDy === 0) return;

    const targetNodes =
      typeof groupIdOrNodeIds === 'string'
        ? page.nodes.filter((n) => n.groupId === groupIdOrNodeIds)
        : page.nodes.filter((n) => groupIdOrNodeIds.includes(n.id));

    const movableNodes = targetNodes.filter((n) => !n.isLocked);
    if (movableNodes.length === 0) return;

    if (recordHistory) {
      this.pushUndo('Move group');
    }

    movableNodes.forEach((node) => {
      node.x = Math.round(node.x + roundedDx);
      node.y = Math.round(node.y + roundedDy);
    });

    this.notify(recordHistory);
  }

  public transformGroup(
    groupIdOrNodeIds: string | string[],
    newBounds: { x: number; y: number; width: number; height: number },
    initialBounds: { x: number; y: number; width: number; height: number },
    recordHistory = true
  ): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    let targetNodes: CanvasNode[] = [];
    if (typeof groupIdOrNodeIds === 'string') {
      targetNodes = page.nodes.filter((n) => n.groupId === groupIdOrNodeIds);
    } else {
      targetNodes = page.nodes.filter((n) => groupIdOrNodeIds.includes(n.id));
    }

    if (targetNodes.length === 0) return;

    if (recordHistory) {
      this.pushUndo('Transform group');
    }

    const initW = Math.max(1, initialBounds.width);
    const initH = Math.max(1, initialBounds.height);
    const newW = Math.max(20, newBounds.width);
    const newH = Math.max(20, newBounds.height);

    const scaleX = newW / initW;
    const scaleY = newH / initH;
    const uniformScale = Math.min(scaleX, scaleY);

    targetNodes.forEach((node) => {
      if (node.isLocked) return;

      const relX = (node.x - initialBounds.x) / initW;
      const relY = (node.y - initialBounds.y) / initH;
      const relW = node.width / initW;
      const relH = node.height / initH;

      node.x = Math.round(newBounds.x + relX * newW);
      node.y = Math.round(newBounds.y + relY * newH);
      node.width = Math.max(16, Math.round(relW * newW));
      node.height = Math.max(16, Math.round(relH * newH));

      if (node.type === 'text') {
        const textNode = node as any;
        const currentFontSize = textNode.fontSize || 16;
        textNode.fontSize = Math.max(8, Math.min(120, Math.round(currentFontSize * uniformScale)));
      }
    });

    this.notify(recordHistory);
  }

  public scaleGroup(groupIdOrNodeIds: string | string[], scaleMultiplier: number): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    let targetNodes: CanvasNode[] = [];
    if (typeof groupIdOrNodeIds === 'string') {
      targetNodes = page.nodes.filter((n) => n.groupId === groupIdOrNodeIds && !n.isLocked);
    } else {
      targetNodes = page.nodes.filter((n) => groupIdOrNodeIds.includes(n.id) && !n.isLocked);
    }
    if (targetNodes.length === 0) return;

    const minX = Math.min(...targetNodes.map((n) => n.x));
    const minY = Math.min(...targetNodes.map((n) => n.y));
    const maxX = Math.max(...targetNodes.map((n) => n.x + n.width));
    const maxY = Math.max(...targetNodes.map((n) => n.y + n.height));

    const width = maxX - minX;
    const height = maxY - minY;

    const newWidth = Math.round(width * scaleMultiplier);
    const newHeight = Math.round(height * scaleMultiplier);
    const centerX = minX + width / 2;
    const centerY = minY + height / 2;

    const newX = Math.round(centerX - newWidth / 2);
    const newY = Math.round(centerY - newHeight / 2);

    this.transformGroup(
      targetNodes.map((n) => n.id),
      { x: newX, y: newY, width: newWidth, height: newHeight },
      { x: minX, y: minY, width, height },
      true
    );
  }

  public setZoom(zoom: number): void {
    this.zoom = Math.max(0.4, Math.min(2.0, zoom));
    this.notify();
  }

  public setIsPreviewOpen(open: boolean): void {
    this.isPreviewOpen = open;
    this.notify();
  }

  public setIsDebuggerOpen(open: boolean): void {
    this.isDebuggerOpen = open;
    this.notify();
  }

  public setIsAiPaletteOpen(open: boolean): void {
    this.isAiPaletteOpen = open;
    this.notify();
  }

  /** Opens the AI palette, optionally straight on the provider/key settings tab. */
  public openAiPalette(tab: 'course' | 'quiz' | 'settings' = 'course'): void {
    this.aiPaletteTab = tab;
    this.isAiPaletteOpen = true;
    this.notify(false);
  }

  public setSyllabusDraft(draft: { text: string; title: string }): void {
    this.syllabusDraft = draft;
  }

  public addPage(): void {
    this.pushUndo();
    const newPageNumber = this.course.pages.length + 1;
    const newPage: Page = {
      id: 'page_' + Math.random().toString(36).substring(2, 9),
      title: `Slide ${newPageNumber}`,
      width: this.course.canvasWidth,
      height: this.course.canvasHeight,
      background: {
        type: 'color',
        value: '#ffffff',
      },
      nodes: [
        {
          id: 'text_' + Math.random().toString(36).substring(2, 9),
          type: 'text',
          x: 80,
          y: 80,
          width: 800,
          height: 60,
          content: `New Slide Title`,
          fontSize: 32,
          fontWeight: 'bold',
          color: '#0f172a',
          textAlign: 'left',
          zIndex: 1,
        },
      ],
    };
    this.course.pages.push(newPage);
    this.activePageIndex = this.course.pages.length - 1;
    this.selectedNodeId = null;
    this.notify();
  }

  public applySlideLayout(layout: SlideLayout, targetPageIndex?: number): void {
    const pageIdx = targetPageIndex !== undefined ? targetPageIndex : this.activePageIndex;
    const page = this.course.pages[pageIdx];
    if (!page) return;

    this.pushUndo();

    // Instantiate unique node IDs for the new nodes
    const instantiatedNodes: CanvasNode[] = layout.nodes.map((nodeTemplate, idx) => ({
      ...nodeTemplate,
      id: `${nodeTemplate.type}_${Math.random().toString(36).substring(2, 9)}_${idx}`,
    })) as CanvasNode[];

    this.course.pages[pageIdx] = {
      ...page,
      title: layout.title,
      background: { ...layout.background },
      nodes: instantiatedNodes,
    };

    this.selectedNodeId = null;
    this.notify();
  }

  public addSlideWithLayout(layout: SlideLayout): void {
    this.pushUndo();
    const instantiatedNodes: CanvasNode[] = layout.nodes.map((nodeTemplate, idx) => ({
      ...nodeTemplate,
      id: `${nodeTemplate.type}_${Math.random().toString(36).substring(2, 9)}_${idx}`,
    })) as CanvasNode[];

    const newPage: Page = {
      id: 'page_' + Math.random().toString(36).substring(2, 9),
      title: layout.title,
      width: this.course.canvasWidth,
      height: this.course.canvasHeight,
      background: { ...layout.background },
      nodes: instantiatedNodes,
    };

    this.course.pages.push(newPage);
    this.activePageIndex = this.course.pages.length - 1;
    this.selectedNodeId = null;
    this.notify();
  }

  /** Appends (or replaces with) slides produced by the PDF importer as one undoable step. */
  public importSlides(pages: Page[], mode: 'append' | 'replace' = 'append'): void {
    if (pages.length === 0) return;
    this.pushUndo(mode === 'replace' ? 'Replace slides from PDF' : 'Import slides from PDF');
    if (mode === 'replace') {
      this.course.pages = pages;
      this.activePageIndex = 0;
    } else {
      const insertAt = this.course.pages.length;
      this.course.pages.splice(insertAt, 0, ...pages);
      this.activePageIndex = insertAt;
    }
    this.selectedNodeId = null;
    this.selectedNodeIds = [];
    this.deepSelectedNodeId = null;
    this.deepSelectedGroupId = null;
    this.course.updatedAt = new Date().toISOString();
    this.notify();
  }

  /**
   * Swaps a slide's content for a native quiz so a PDF page becomes a SCORM-scored question.
   * The page picture can stay behind the question as context.
   */
  public convertSlideToQuiz(
    pageIndex: number,
    quizNode: QuizNode,
    options: { keepPageImage?: boolean; title?: string } = {}
  ): void {
    const page = this.course.pages[pageIndex];
    if (!page) return;
    this.pushUndo('Convert slide to quiz');

    const background = options.keepPageImage
      ? page.nodes.find((node) => node.type === 'image')
      : undefined;
    const nodes: CanvasNode[] = background
      ? [{ ...background, zIndex: 0 }, { ...quizNode, zIndex: 1 }]
      : [{ ...quizNode, zIndex: 1 }];

    this.course.pages[pageIndex] = {
      ...page,
      title: (options.title || '').trim() || page.title,
      nodes,
      groups: [],
    };
    this.activePageIndex = pageIndex;
    this.selectedNodeId = quizNode.id;
    this.selectedNodeIds = [quizNode.id];
    this.course.updatedAt = new Date().toISOString();
    this.notify();
  }

  public duplicatePage(index: number): void {
    if (index < 0 || index >= this.course.pages.length) return;
    this.pushUndo();
    const src = this.course.pages[index];
    const clone: Page = JSON.parse(JSON.stringify(src));
    clone.id = 'page_' + Math.random().toString(36).substring(2, 9);
    clone.title = `${src.title} (Copy)`;
    const idRemap = new Map<string, string>();
    const groupRemap = new Map<string, string>();
    clone.nodes = clone.nodes.map((n) => {
      const nextId = n.type + '_' + Math.random().toString(36).substring(2, 9);
      idRemap.set(n.id, nextId);
      let nextGroupId = n.groupId;
      if (n.groupId) {
        if (!groupRemap.has(n.groupId)) {
          groupRemap.set(n.groupId, 'group_' + Math.random().toString(36).substring(2, 9));
        }
        nextGroupId = groupRemap.get(n.groupId);
      }
      return {
        ...n,
        id: nextId,
        groupId: nextGroupId,
      };
    });
    if (clone.groups) {
      clone.groups = clone.groups.map((g) => ({
        ...g,
        id: groupRemap.get(g.id) || 'group_' + Math.random().toString(36).substring(2, 9),
        nodeIds: g.nodeIds.map((nid) => idRemap.get(nid) || nid),
      }));
    }
    this.course.pages.splice(index + 1, 0, clone);
    this.activePageIndex = index + 1;
    this.notify();
  }

  public deletePage(index: number): void {
    if (this.course.pages.length <= 1) return;
    this.pushUndo();
    this.course.pages.splice(index, 1);
    if (this.activePageIndex >= this.course.pages.length) {
      this.activePageIndex = this.course.pages.length - 1;
    }
    this.selectedNodeId = null;
    this.notify();
  }

  public reorderPages(fromIndex: number, toIndex: number): void {
    if (
      fromIndex < 0 ||
      fromIndex >= this.course.pages.length ||
      toIndex < 0 ||
      toIndex >= this.course.pages.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    this.pushUndo();
    const [moved] = this.course.pages.splice(fromIndex, 1);
    this.course.pages.splice(toIndex, 0, moved);
    this.activePageIndex = toIndex;
    this.notify();
  }

  public updateActivePage(updates: Partial<Page>, recordHistory = true): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    if (recordHistory) {
      this.pushUndo('Update slide properties');
    }
    this.course.pages[this.activePageIndex] = { ...page, ...updates };
    this.notify(recordHistory);
  }

  public updatePageById(pageId: string, updates: Partial<Page>, recordHistory = true): void {
    const index = this.course.pages.findIndex((page) => page.id === pageId);
    if (index < 0) return;
    if (recordHistory) {
      this.pushUndo('Update slide properties');
    }
    this.course.pages[index] = { ...this.course.pages[index], ...updates };
    this.notify(recordHistory);
  }

  /** Starts a narration batch; the whole run collapses into a single undo step. */
  public beginNarrationBatch(): void {
    this.pushUndo('Generate narration');
  }

  /** Applies narration audio without persisting on every slide, so long batches stay responsive. */
  public applyPageNarration(
    pageId: string,
    narration: AudioNarration | undefined,
    narrationVoice?: string
  ): void {
    const page = this.course.pages.find((entry) => entry.id === pageId);
    if (!page) return;
    page.audioNarration = narration;
    if (narrationVoice) page.narrationVoice = narrationVoice;
    this.listeners.forEach((listener) => listener());
  }

  public endNarrationBatch(): void {
    this.notify(true);
  }

  public openNarration(): void {
    this.isNarrationOpen = true;
    this.notify(false);
  }

  public closeNarration(): void {
    this.isNarrationOpen = false;
    this.notify(false);
  }

  public openScormImport(): void {
    this.isScormImportOpen = true;
    this.notify(false);
  }

  public closeScormImport(): void {
    this.isScormImportOpen = false;
    this.notify(false);
  }

  public addNode(
    nodeType: NodeType,
    initialPos?: { x: number; y: number },
    initialData?: Partial<CanvasNode>
  ): CanvasNode {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return {} as CanvasNode;
    this.pushUndo();

    const id = nodeType + '_' + Math.random().toString(36).substring(2, 9);
    const maxZ = page.nodes.reduce((m, n) => Math.max(m, n.zIndex || 0), 0) + 1;

    const posX =
      initialPos?.x !== undefined
        ? Math.max(10, Math.min(800, Math.round(initialPos.x)))
        : initialData?.x !== undefined
        ? initialData.x
        : 100;
    const posY =
      initialPos?.y !== undefined
        ? Math.max(10, Math.min(450, Math.round(initialPos.y)))
        : initialData?.y !== undefined
        ? initialData.y
        : 120;

    let newNode: CanvasNode;
    if (nodeType === 'text') {
      newNode = {
        id,
        type: 'text',
        x: posX,
        y: posY,
        width: 400,
        height: 60,
        content: 'Edit this text content',
        fontSize: 22,
        fontWeight: 'normal',
        fontFamily: this.course.theme?.bodyFontFamily || this.course.theme?.fontFamily || 'Inter, sans-serif',
        color: '#0f172a',
        textAlign: 'left',
        zIndex: maxZ,
      };
    } else if (nodeType === 'image') {
      newNode = {
        id,
        type: 'image',
        x: posX,
        y: posY,
        width: 320,
        height: 240,
        url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=700&q=80',
        alt: 'Illustration image',
        objectFit: 'cover',
        borderRadius: 12,
        opacity: 1,
        shadow: true,
        zIndex: maxZ,
      };
    } else if (nodeType === 'quiz') {
      newNode = {
        id,
        type: 'quiz',
        x: initialPos?.x !== undefined ? Math.max(20, Math.min(200, Math.round(initialPos.x))) : 80,
        y: initialPos?.y !== undefined ? Math.max(20, Math.min(100, Math.round(initialPos.y))) : 60,
        width: 800,
        height: 400,
        quizType: 'single',
        question: 'What is the most effective defense against credential theft?',
        options: [
          {
            id: 'opt_' + Math.random().toString(36).substring(2, 7),
            text: 'Multi-Factor Authentication (MFA) and strong password managers',
            isCorrect: true,
            feedback: 'Correct! MFA blocks 99.9% of automated account compromise attempts.',
          },
          {
            id: 'opt_' + Math.random().toString(36).substring(2, 7),
            text: 'Writing down passwords on a sticky note placed on the monitor',
            isCorrect: false,
            feedback: 'Incorrect! Physical exposure creates immediate vulnerability.',
          },
          {
            id: 'opt_' + Math.random().toString(36).substring(2, 7),
            text: 'Using the word "password123" for every application',
            isCorrect: false,
            feedback: 'Incorrect! Reused passwords cause credential stuffing cascades.',
          },
        ],
        points: 25,
        showFeedbackImmediately: true,
        themeColor: this.course.theme?.primaryColor || '#2563eb',
        zIndex: maxZ,
      };
    } else if (nodeType === 'hotspot') {
      newNode = {
        id,
        type: 'hotspot',
        x: posX,
        y: posY,
        width: 560,
        height: 340,
        url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=80',
        alt: 'Interactive hotspot image',
        question: 'Click the correct area of the image.',
        quizType: 'single',
        regions: [],
        points: 10,
        showFeedbackImmediately: true,
        themeColor: this.course.theme?.primaryColor || '#2563eb',
        zIndex: maxZ,
      };
    } else if (nodeType === 'embed') {
      newNode = {
        id,
        type: 'embed',
        x: posX,
        y: posY,
        width: 640,
        height: 360,
        url: '',
        title: 'Interactive activity',
        allowFullscreen: true,
        sandbox: EMBED_SANDBOX_PRESETS.default,
        zIndex: maxZ,
      };
    } else if (nodeType === 'callout') {
      newNode = {
        id,
        type: 'callout',
        x: posX,
        y: posY,
        width: 440,
        height: 120,
        variant: 'info',
        title: 'Key Takeaway',
        content: 'Remember to verify suspicious requests out-of-band using verified internal contact information.',
        zIndex: maxZ,
      };
    } else {
      newNode = {
        id,
        type: 'shape',
        shapeType: 'rounded-rect',
        x: posX,
        y: posY,
        width: 220,
        height: 140,
        fill: this.course.theme?.primaryColor || '#3b82f6',
        opacity: 0.9,
        borderRadius: 12,
        zIndex: maxZ,
      };
    }

    if (initialData) {
      newNode = {
        ...newNode,
        ...initialData,
        id,
        x: posX,
        y: posY,
        zIndex: maxZ,
      } as CanvasNode;
    }

    page.nodes.push(newNode);
    this.selectedNodeId = id;
    this.selectedNodeIds = [id];
    this.notify();
    return newNode;
  }

  public addQuizNode(quizData: Partial<QuizNode>, pos?: { x: number; y: number }): QuizNode {
    return this.addNode('quiz', pos, quizData) as QuizNode;
  }

  public toggleLockNode(nodeId?: string): void {
    const targetId = nodeId || this.selectedNodeId;
    if (!targetId) return;
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === targetId);
    if (!node) return;

    this.pushUndo();
    const newLockState = !node.isLocked;

    const targetIds = node.groupId
      ? page.nodes.filter((n) => n.groupId === node.groupId).map((n) => n.id)
      : this.selectedNodeIds.includes(targetId)
      ? this.selectedNodeIds
      : [targetId];

    page.nodes.forEach((n) => {
      if (targetIds.includes(n.id)) {
        n.isLocked = newLockState;
      }
    });

    this.notify();
  }

  public toggleHideNode(nodeId?: string): void {
    const targetId = nodeId || this.selectedNodeId;
    if (!targetId) return;
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === targetId);
    if (!node) return;

    this.pushUndo();
    const newHideState = !node.isHidden;

    const targetIds = node.groupId
      ? page.nodes.filter((n) => n.groupId === node.groupId).map((n) => n.id)
      : this.selectedNodeIds.includes(targetId)
      ? this.selectedNodeIds
      : [targetId];

    page.nodes.forEach((n) => {
      if (targetIds.includes(n.id)) {
        n.isHidden = newHideState;
      }
    });

    this.notify();
  }

  public reorderLayerNodes(orderedIdsFromTopToBottom: string[]): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    this.pushUndo('Reordered layer stack');
    const total = orderedIdsFromTopToBottom.length;
    orderedIdsFromTopToBottom.forEach((id, index) => {
      const node = page.nodes.find((n) => n.id === id);
      if (node) {
        node.zIndex = total - index;
      }
    });
    this.notify();
  }

  public updateNode(nodeId: string, updates: Partial<CanvasNode>, recordHistory = true): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const nodeIdx = page.nodes.findIndex((n) => n.id === nodeId);
    if (nodeIdx === -1) return;

    if (recordHistory) {
      this.pushUndo();
    }

    const sanitizedUpdates: Partial<CanvasNode> = { ...updates };
    if (typeof sanitizedUpdates.x === 'number' && Number.isFinite(sanitizedUpdates.x)) {
      sanitizedUpdates.x = Math.round(sanitizedUpdates.x);
    }
    if (typeof sanitizedUpdates.y === 'number' && Number.isFinite(sanitizedUpdates.y)) {
      sanitizedUpdates.y = Math.round(sanitizedUpdates.y);
    }
    if (typeof sanitizedUpdates.width === 'number' && Number.isFinite(sanitizedUpdates.width)) {
      sanitizedUpdates.width = Math.max(10, Math.round(sanitizedUpdates.width));
    }
    if (typeof sanitizedUpdates.height === 'number' && Number.isFinite(sanitizedUpdates.height)) {
      sanitizedUpdates.height = Math.max(10, Math.round(sanitizedUpdates.height));
    }

    page.nodes[nodeIdx] = { ...page.nodes[nodeIdx], ...sanitizedUpdates } as CanvasNode;
    this.notify(recordHistory);
  }

  public deleteNode(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const nodeIdx = page.nodes.findIndex((n) => n.id === nodeId);
    if (nodeIdx === -1) return;

    this.pushUndo();
    page.nodes.splice(nodeIdx, 1);
    this.syncPageGroups(page);
    this.selectedNodeIds = this.selectedNodeIds.filter((id) => id !== nodeId);
    if (this.deepSelectedNodeId === nodeId) {
      this.deepSelectedNodeId = null;
      this.deepSelectedGroupId = null;
    }
    if (this.selectedNodeId === nodeId) {
      this.selectedNodeId = this.selectedNodeIds[0] || null;
    }
    this.notify();
  }

  public duplicateNode(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    this.pushUndo();
    const clone: CanvasNode = JSON.parse(JSON.stringify(node));
    clone.id = clone.type + '_' + Math.random().toString(36).substring(2, 9);
    clone.x += 20;
    clone.y += 20;
    const maxZ = page.nodes.reduce((m, n) => Math.max(m, n.zIndex || 0), 0) + 1;
    clone.zIndex = maxZ;

    page.nodes.push(clone);
    this.selectedNodeId = clone.id;
    this.notify();
  }

  public bringToFront(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const otherNodes = page.nodes.filter((n) => n.id !== nodeId);
    if (otherNodes.length === 0) return;

    this.pushUndo('Bring element to front');
    const maxOtherZ = otherNodes.reduce((m, n) => Math.max(m, n.zIndex ?? 1), 0);
    if ((node.zIndex ?? 1) <= maxOtherZ) {
      node.zIndex = maxOtherZ + 1;
    }
    this.notify();
  }

  public sendToBack(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const otherNodes = page.nodes.filter((n) => n.id !== nodeId);
    if (otherNodes.length === 0) return;

    this.pushUndo('Send element to back');
    const minOtherZ = otherNodes.reduce((m, n) => Math.min(m, n.zIndex ?? 1), Infinity);
    if (minOtherZ <= 0) {
      const shift = 1 - minOtherZ;
      otherNodes.forEach((other) => {
        other.zIndex = (other.zIndex ?? 1) + shift;
      });
      node.zIndex = 0;
    } else if ((node.zIndex ?? 1) >= minOtherZ) {
      node.zIndex = minOtherZ - 1;
    }
    this.notify();
  }

  public moveUp(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    this.pushUndo('Bring element forward');
    node.zIndex = (node.zIndex ?? 1) + 1;
    this.notify();
  }

  public moveDown(nodeId: string): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    this.pushUndo('Send element backward');
    const currentZ = node.zIndex ?? 1;
    if (currentZ > 0) {
      node.zIndex = currentZ - 1;
    } else {
      const otherNodes = page.nodes.filter((n) => n.id !== nodeId);
      const hasSameOrLower = otherNodes.some((n) => (n.zIndex ?? 1) <= 0);
      if (hasSameOrLower) {
        otherNodes.forEach((other) => {
          if ((other.zIndex ?? 1) <= 0) {
            other.zIndex = (other.zIndex ?? 1) + 1;
          }
        });
      }
      node.zIndex = 0;
    }
    this.notify();
  }

  public alignSelected(
    alignType:
      | 'left'
      | 'center-h'
      | 'right'
      | 'top'
      | 'center-v'
      | 'bottom'
      | 'baseline'
      | 'distribute-h'
      | 'distribute-v'
  ): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    const ids =
      this.selectedNodeIds.length > 0
        ? this.selectedNodeIds
        : this.selectedNodeId
        ? [this.selectedNodeId]
        : [];

    if (ids.length === 0) return;

    const cW = this.course.canvasWidth || 960;
    const cH = this.course.canvasHeight || 540;

    const selectedNodes = page.nodes.filter((n) => ids.includes(n.id) && !n.isLocked);
    if (selectedNodes.length === 0) return;

    this.pushUndo();

    if (selectedNodes.length === 1) {
      const node = selectedNodes[0];
      switch (alignType) {
        case 'left':
          node.x = 0;
          break;
        case 'center-h':
          node.x = Math.round((cW - node.width) / 2);
          break;
        case 'right':
          node.x = cW - node.width;
          break;
        case 'top':
          node.y = 0;
          break;
        case 'center-v':
          node.y = Math.round((cH - node.height) / 2);
          break;
        case 'bottom':
        case 'baseline':
          node.y = cH - node.height;
          break;
        default:
          break;
      }
    } else {
      const minX = Math.min(...selectedNodes.map((n) => n.x));
      const maxX = Math.max(...selectedNodes.map((n) => n.x + n.width));
      const minY = Math.min(...selectedNodes.map((n) => n.y));
      const maxY = Math.max(...selectedNodes.map((n) => n.y + n.height));

      switch (alignType) {
        case 'left':
          selectedNodes.forEach((n) => (n.x = minX));
          break;
        case 'center-h': {
          const midX = (minX + maxX) / 2;
          selectedNodes.forEach((n) => (n.x = Math.round(midX - n.width / 2)));
          break;
        }
        case 'right':
          selectedNodes.forEach((n) => (n.x = Math.round(maxX - n.width)));
          break;
        case 'top':
          selectedNodes.forEach((n) => (n.y = minY));
          break;
        case 'center-v': {
          const midY = (minY + maxY) / 2;
          selectedNodes.forEach((n) => (n.y = Math.round(midY - n.height / 2)));
          break;
        }
        case 'bottom':
          selectedNodes.forEach((n) => (n.y = Math.round(maxY - n.height)));
          break;
        case 'baseline': {
          const commonBaseline = Math.max(...selectedNodes.map((n) => n.y + n.height));
          selectedNodes.forEach((n) => (n.y = Math.round(commonBaseline - n.height)));
          break;
        }
        case 'distribute-h':
          this.distributeNodes('horizontal', ids);
          return;
        case 'distribute-v':
          this.distributeNodes('vertical', ids);
          return;
      }
    }

    this.notify();
  }

  public alignNode(
    nodeId: string,
    align: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'
  ): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const node = page.nodes.find((n) => n.id === nodeId);
    if (!node || node.isLocked) return;

    this.pushUndo();
    const cW = this.course.canvasWidth || 960;
    const cH = this.course.canvasHeight || 540;

    if (align === 'left') node.x = 0;
    else if (align === 'center-x') node.x = Math.round((cW - node.width) / 2);
    else if (align === 'right') node.x = cW - node.width;
    else if (align === 'top') node.y = 0;
    else if (align === 'center-y') node.y = Math.round((cH - node.height) / 2);
    else if (align === 'bottom') node.y = cH - node.height;

    this.notify();
  }

  public distributeNodes(axis: 'horizontal' | 'vertical', targetIds?: string[]): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    const ids = targetIds || (this.selectedNodeIds.length >= 3 ? this.selectedNodeIds : page.nodes.map((n) => n.id));
    if (ids.length < 3) return;

    const nodesToDistribute = page.nodes.filter((n) => ids.includes(n.id) && !n.isLocked);
    if (nodesToDistribute.length < 3) return;

    this.pushUndo();

    if (axis === 'horizontal') {
      const sorted = [...nodesToDistribute].sort((a, b) => a.x - b.x);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const totalDistance = (last.x + last.width) - first.x;
      const totalNodesWidth = sorted.reduce((sum, n) => sum + n.width, 0);
      const availableSpace = Math.max(0, totalDistance - totalNodesWidth);
      const gap = availableSpace / (sorted.length - 1);

      let currentX = first.x + first.width + gap;
      for (let idx = 1; idx < sorted.length - 1; idx++) {
        sorted[idx].x = Math.round(currentX);
        currentX += sorted[idx].width + gap;
      }
    } else {
      const sorted = [...nodesToDistribute].sort((a, b) => a.y - b.y);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const totalDistance = (last.y + last.height) - first.y;
      const totalNodesHeight = sorted.reduce((sum, n) => sum + n.height, 0);
      const availableSpace = Math.max(0, totalDistance - totalNodesHeight);
      const gap = availableSpace / (sorted.length - 1);

      let currentY = first.y + first.height + gap;
      for (let idx = 1; idx < sorted.length - 1; idx++) {
        sorted[idx].y = Math.round(currentY);
        currentY += sorted[idx].height + gap;
      }
    }

    this.notify();
  }

  public alignSelectedToMargins(edge: 'left' | 'right' | 'top' | 'bottom'): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;
    const ids =
      this.selectedNodeIds.length > 0
        ? this.selectedNodeIds
        : this.selectedNodeId
        ? [this.selectedNodeId]
        : [];
    if (ids.length === 0) return;

    const nodes = page.nodes.filter((n) => ids.includes(n.id) && !n.isLocked);
    if (nodes.length === 0) return;

    const margin = this.course.theme?.spacing?.slideMargin ?? 40;
    const cW = this.course.canvasWidth || 960;
    const cH = this.course.canvasHeight || 540;

    this.pushUndo(`Align selected to ${edge} slide margin`);
    nodes.forEach((node) => {
      if (edge === 'left') node.x = margin;
      else if (edge === 'right') node.x = Math.max(0, cW - margin - node.width);
      else if (edge === 'top') node.y = margin;
      else if (edge === 'bottom') node.y = Math.max(0, cH - margin - node.height);
    });
    this.notify();
  }

  public spaceNodesEvenly(
    axis: 'horizontal' | 'vertical',
    gapPx: number,
    targetIds?: string[]
  ): void {
    const page = this.course.pages[this.activePageIndex];
    if (!page) return;

    const ids = targetIds || this.selectedNodeIds;
    if (ids.length < 2) return;

    const nodes = page.nodes.filter((n) => ids.includes(n.id) && !n.isLocked);
    if (nodes.length < 2) return;

    const safeGap = Math.max(0, Math.round(gapPx));
    this.pushUndo(`Space ${nodes.length} elements evenly (${safeGap}px ${axis})`);

    if (axis === 'horizontal') {
      const sorted = [...nodes].sort((a, b) => a.x - b.x);
      let cursorX = sorted[0].x + sorted[0].width + safeGap;
      for (let i = 1; i < sorted.length; i++) {
        sorted[i].x = Math.round(cursorX);
        cursorX += sorted[i].width + safeGap;
      }
    } else {
      const sorted = [...nodes].sort((a, b) => a.y - b.y);
      let cursorY = sorted[0].y + sorted[0].height + safeGap;
      for (let i = 1; i < sorted.length; i++) {
        sorted[i].y = Math.round(cursorY);
        cursorY += sorted[i].height + safeGap;
      }
    }

    this.notify();
  }
}

export const globalCourseStore = new CourseStore();

/**
 * Custom React Hook for accessing and subscribing to global CourseStore
 */
export function useCourseStore() {
  const [state, setState] = useState<CourseStoreState>(() => globalCourseStore.getState());

  useEffect(() => {
    return globalCourseStore.subscribe(() => {
      setState(globalCourseStore.getState());
    });
  }, []);

  return {
    ...state,
    currentPage: state.course.pages[state.activePageIndex],
    selectedNode: state.course.pages[state.activePageIndex]?.nodes.find(
      (n) => n.id === state.selectedNodeId
    ),
    loadCourse: (course: CourseManifest) => globalCourseStore.loadCourse(course),
    refreshProjects: () => globalCourseStore.refreshProjects(),
    saveCurrentProject: (asNewCopy?: boolean) => globalCourseStore.saveCurrentProject(asNewCopy),
    openProjectById: (id: string) => globalCourseStore.openProjectById(id),
    deleteProjectById: (id: string) => globalCourseStore.deleteProjectById(id),
    renameProjectById: (id: string, title: string) => globalCourseStore.renameProjectById(id, title),
    duplicateProjectById: (id: string) => globalCourseStore.duplicateProjectById(id),
    setCurrentProjectId: (id: string | null) => globalCourseStore.setCurrentProjectId(id),
    cleanupUnusedMedia: () => globalCourseStore.cleanupUnusedMedia(),
    backupAllProjects: () => globalCourseStore.backupAllProjects(),
    restoreBackup: (file: Blob) => globalCourseStore.restoreBackup(file),
    startNewCourse: (course: CourseManifest, snapshotLabel?: string) =>
      globalCourseStore.startNewCourse(course, snapshotLabel),
    updateManifest: (updates: Partial<CourseManifest>) => globalCourseStore.updateManifest(updates),
    setActivePage: (idx: number) => globalCourseStore.setActivePage(idx),
    setSelectedNodeId: (id: string | null) => globalCourseStore.setSelectedNodeId(id),
    deepSelectNode: (id: string) => globalCourseStore.deepSelectNode(id),
    exitDeepSelect: () => globalCourseStore.exitDeepSelect(),
    setSelectedNodeIds: (ids: string[] | null) => globalCourseStore.setSelectedNodeIds(ids),
    toggleNodeSelection: (id: string) => globalCourseStore.toggleNodeSelection(id),
    selectAllNodesOnSlide: () => globalCourseStore.selectAllNodesOnSlide(),
    invertSelectionOnSlide: () => globalCourseStore.invertSelectionOnSlide(),
    selectGroupMembers: (groupId: string) => globalCourseStore.selectGroupMembers(groupId),
    setPrimarySelectedNode: (nodeId: string) => globalCourseStore.setPrimarySelectedNode(nodeId),
    deleteSelectedNodes: () => globalCourseStore.deleteSelectedNodes(),
    setSnapToGrid: (enabled: boolean) => globalCourseStore.setSnapToGrid(enabled),
    setSmartGuidesEnabled: (enabled: boolean) => globalCourseStore.setSmartGuidesEnabled(enabled),
    setGridSize: (size: number) => globalCourseStore.setGridSize(size),
    groupNodes: (ids?: string[], name?: string) => globalCourseStore.groupNodes(ids, name),
    ungroupNodes: (groupId?: string) => globalCourseStore.ungroupNodes(groupId),
    renameGroup: (groupId: string, name: string) => globalCourseStore.renameGroup(groupId, name),
    moveGroup: (groupIdOrNodeIds: string | string[], dx: number, dy: number, recordHistory = true) =>
      globalCourseStore.moveGroup(groupIdOrNodeIds, dx, dy, recordHistory),
    transformGroup: (
      groupIdOrNodeIds: string | string[],
      newBounds: { x: number; y: number; width: number; height: number },
      initialBounds: { x: number; y: number; width: number; height: number },
      recordHistory = true
    ) => globalCourseStore.transformGroup(groupIdOrNodeIds, newBounds, initialBounds, recordHistory),
    scaleGroup: (groupIdOrNodeIds: string | string[], scaleMultiplier: number) =>
      globalCourseStore.scaleGroup(groupIdOrNodeIds, scaleMultiplier),
    saveSelectionToMyAssets: (
      name: string,
      category?: SavedCustomAsset['category'],
      targetNodeIds?: string[],
      metadata?: { tags?: string[]; description?: string }
    ) => globalCourseStore.saveSelectionToMyAssets(name, category, targetNodeIds, metadata),
    deleteMyAsset: (id: string) => globalCourseStore.deleteMyAsset(id),
    renameMyAsset: (id: string, newName: string) => globalCourseStore.renameMyAsset(id, newName),
    duplicateMyAsset: (id: string) => globalCourseStore.duplicateMyAsset(id),
    importResourcePack: (items: SavedCustomAsset[]) => globalCourseStore.importResourcePack(items),
    addMyAssetToCanvas: (
      assetId: string,
      position?: { x: number; y: number },
      options?: { applyBrandTheme?: boolean }
    ) => globalCourseStore.addMyAssetToCanvas(assetId, position, options),
    toggleLockNode: (nodeId?: string) => globalCourseStore.toggleLockNode(nodeId),
    toggleHideNode: (nodeId?: string) => globalCourseStore.toggleHideNode(nodeId),
    reorderLayerNodes: (orderedIdsFromTopToBottom: string[]) =>
      globalCourseStore.reorderLayerNodes(orderedIdsFromTopToBottom),
    setZoom: (z: number) => globalCourseStore.setZoom(z),
    setPan: (pan: { x: number; y: number }) => globalCourseStore.setPan(pan),
    resetView: () => globalCourseStore.resetView(),
    setIsPreviewOpen: (open: boolean) => globalCourseStore.setIsPreviewOpen(open),
    setIsDebuggerOpen: (open: boolean) => globalCourseStore.setIsDebuggerOpen(open),
    setIsAiPaletteOpen: (open: boolean) => globalCourseStore.setIsAiPaletteOpen(open),
    openAiPalette: (tab?: 'course' | 'quiz' | 'settings') => globalCourseStore.openAiPalette(tab),
    setSyllabusDraft: (draft: { text: string; title: string }) =>
      globalCourseStore.setSyllabusDraft(draft),
    setIsExportModalOpen: (open: boolean) => globalCourseStore.setIsExportModalOpen(open),
    setIsShortcutsModalOpen: (open: boolean) => globalCourseStore.setIsShortcutsModalOpen(open),
    setIsVersionHistoryOpen: (open: boolean) => globalCourseStore.setIsVersionHistoryOpen(open),
    setIsAccessibilityModalOpen: (open: boolean) =>
      globalCourseStore.setIsAccessibilityModalOpen(open),
    setIsCollaborateModalOpen: (open: boolean) =>
      globalCourseStore.setIsCollaborateModalOpen(open),
    setIsGridSettingsModalOpen: (open: boolean) =>
      globalCourseStore.setIsGridSettingsModalOpen(open),
    setIsMediaManagerOpen: (open: boolean) =>
      globalCourseStore.setIsMediaManagerOpen(open),
    setIsBranchingFlowOpen: (open: boolean) =>
      globalCourseStore.setIsBranchingFlowOpen(open),
    setIsPdfModalOpen: (open: boolean) =>
      globalCourseStore.setIsPdfModalOpen(open),
    openPdfImporter: (file?: File) => globalCourseStore.openPdfImporter(file),
    setIsPdfImportOpen: (open: boolean) => globalCourseStore.setIsPdfImportOpen(open),
    consumePendingPdfImportFile: () => globalCourseStore.consumePendingPdfImportFile(),
    importSlides: (pages: Page[], mode?: 'append' | 'replace') =>
      globalCourseStore.importSlides(pages, mode),
    openQuizFromSlide: (pageIndex?: number) => globalCourseStore.openQuizFromSlide(pageIndex),
    setIsQuizFromSlideOpen: (open: boolean) => globalCourseStore.setIsQuizFromSlideOpen(open),
    openSyllabusBuilder: () => globalCourseStore.openSyllabusBuilder(),
    setIsSyllabusBuilderOpen: (open: boolean) => globalCourseStore.setIsSyllabusBuilderOpen(open),
    openNarration: () => globalCourseStore.openNarration(),
    closeNarration: () => globalCourseStore.closeNarration(),
    openScormImport: () => globalCourseStore.openScormImport(),
    closeScormImport: () => globalCourseStore.closeScormImport(),
    beginNarrationBatch: () => globalCourseStore.beginNarrationBatch(),
    endNarrationBatch: () => globalCourseStore.endNarrationBatch(),
    applyPageNarration: (pageId: string, narration: AudioNarration | undefined, narrationVoice?: string) =>
      globalCourseStore.applyPageNarration(pageId, narration, narrationVoice),
    updatePageById: (pageId: string, updates: Partial<Page>, recordHistory?: boolean) =>
      globalCourseStore.updatePageById(pageId, updates, recordHistory),
    convertSlideToQuiz: (
      pageIndex: number,
      quizNode: QuizNode,
      options?: { keepPageImage?: boolean; title?: string }
    ) => globalCourseStore.convertSlideToQuiz(pageIndex, quizNode, options),
    setIsCommandBarOpen: (open: boolean) =>
      globalCourseStore.setIsCommandBarOpen(open),
    setActiveInspectorTab: (tab: InspectorTab) =>
      globalCourseStore.setActiveInspectorTab(tab),
    setActiveSidebarTab: (tab: SidebarTab) =>
      globalCourseStore.setActiveSidebarTab(tab),
    setShowRulers: (show: boolean) => globalCourseStore.setShowRulers(show),
    setShowGuides: (show: boolean) => globalCourseStore.setShowGuides(show),
    addGuide: (
      orientation: 'horizontal' | 'vertical',
      position: number,
      pageIndex?: number
    ) => globalCourseStore.addGuide(orientation, position, pageIndex),
    updateGuide: (id: string, position: number, pageIndex?: number) =>
      globalCourseStore.updateGuide(id, position, pageIndex),
    deleteGuide: (id: string, pageIndex?: number) =>
      globalCourseStore.deleteGuide(id, pageIndex),
    clearAllGuides: (pageIndex?: number) => globalCourseStore.clearAllGuides(pageIndex),
    toggleLockGuide: (id: string, pageIndex?: number) =>
      globalCourseStore.toggleLockGuide(id, pageIndex),
    addPresetGuides: (
      type: 'margins' | 'safe-margins' | 'center' | 'thirds' | 'rule-of-thirds' | 'quads',
      pageIndex?: number
    ) => globalCourseStore.addPresetGuides(type, pageIndex),
    setGridColor: (color: string) => globalCourseStore.setGridColor(color),
    applyGlobalTheme: (
      theme: GlobalTheme,
      options?: {
        applyBackgroundToPages?: boolean;
        applyLogoToPages?: boolean;
        applyTypographyToPages?: boolean;
        applySpacingToPages?: boolean;
        recordHistory?: boolean;
      }
    ) => globalCourseStore.applyGlobalTheme(theme, options),
    setShowVariablePreview: (show: boolean) => globalCourseStore.setShowVariablePreview(show),
    setSlideAudioNarration: (pageId: string, narration?: AudioNarration) =>
      globalCourseStore.setSlideAudioNarration(pageId, narration),
    addBranchingConnection: (conn: BranchingConnection) =>
      globalCourseStore.addBranchingConnection(conn),
    deleteBranchingConnection: (id: string) =>
      globalCourseStore.deleteBranchingConnection(id),
    replaceAssetReference: (oldUrl: string, newUrl: string) =>
      globalCourseStore.replaceAssetReference(oldUrl, newUrl),
    deleteAssetReference: (url: string) =>
      globalCourseStore.deleteAssetReference(url),
    changeSlideBackground: (pageIndices: number[], color: string) =>
      globalCourseStore.changeSlideBackground(pageIndices, color),
    duplicateMultiplePages: (indices: number[]) =>
      globalCourseStore.duplicateMultiplePages(indices),
    deleteMultiplePages: (indices: number[]) =>
      globalCourseStore.deleteMultiplePages(indices),
    setActiveCommentMode: (active: boolean) => globalCourseStore.setActiveCommentMode(active),
    setShowComments: (show: boolean) => globalCourseStore.setShowComments(show),
    addComment: (comment: Omit<CanvasComment, 'id' | 'createdAt'>) =>
      globalCourseStore.addComment(comment),
    updateComment: (id: string, updates: Partial<CanvasComment>) =>
      globalCourseStore.updateComment(id, updates),
    deleteComment: (id: string) => globalCourseStore.deleteComment(id),
    toggleCommentResolved: (id: string) => globalCourseStore.toggleCommentResolved(id),
    addVariable: (variable: Omit<CourseVariable, 'id'>) => globalCourseStore.addVariable(variable),
    updateVariable: (id: string, updates: Partial<CourseVariable>) =>
      globalCourseStore.updateVariable(id, updates),
    deleteVariable: (id: string) => globalCourseStore.deleteVariable(id),
    updateVariableValue: (idOrName: string, value: string | number | boolean, mode?: 'add' | 'set') =>
      globalCourseStore.updateVariableValue(idOrName, value, mode),
    saveVersion: (name?: string, note?: string) => globalCourseStore.saveVersion(name, note),
    restoreVersion: (versionId: string) => globalCourseStore.restoreVersion(versionId),
    deleteVersion: (versionId: string) => globalCourseStore.deleteVersion(versionId),
    addCustomAsset: (asset: AssetItem) => globalCourseStore.addCustomAsset(asset),
    deleteAsset: (assetId: string) => globalCourseStore.deleteAsset(assetId),
    bulkRenameAssets: (
      assetIds: string[],
      options: {
        mode: 'prefix' | 'replace' | 'sequence';
        prefix?: string;
        find?: string;
        replaceWith?: string;
        baseName?: string;
      }
    ) => globalCourseStore.bulkRenameAssets(assetIds, options),
    exportProjectJson: () => globalCourseStore.exportProjectJson(),
    importProjectJson: (jsonString: string) => globalCourseStore.importProjectJson(jsonString),
    addPage: () => globalCourseStore.addPage(),
    applySlideLayout: (layout: SlideLayout, pageIndex?: number) =>
      globalCourseStore.applySlideLayout(layout, pageIndex),
    addSlideWithLayout: (layout: SlideLayout) => globalCourseStore.addSlideWithLayout(layout),
    duplicatePage: (idx: number) => globalCourseStore.duplicatePage(idx),
    deletePage: (idx: number) => globalCourseStore.deletePage(idx),
    reorderPages: (from: number, to: number) => globalCourseStore.reorderPages(from, to),
    updateActivePage: (updates: Partial<Page>, recordHistory?: boolean) =>
      globalCourseStore.updateActivePage(updates, recordHistory),
    addNode: (type: NodeType, pos?: { x: number; y: number }, initialData?: Partial<CanvasNode>) =>
      globalCourseStore.addNode(type, pos, initialData),
    addQuizNode: (quizData: Partial<QuizNode>, pos?: { x: number; y: number }) =>
      globalCourseStore.addQuizNode(quizData, pos),
    updateNode: (id: string, updates: Partial<CanvasNode>, recordHistory?: boolean) =>
      globalCourseStore.updateNode(id, updates, recordHistory),
    deleteNode: (id: string) => globalCourseStore.deleteNode(id),
    duplicateNode: (id: string) => globalCourseStore.duplicateNode(id),
    bringToFront: (id: string) => globalCourseStore.bringToFront(id),
    sendToBack: (id: string) => globalCourseStore.sendToBack(id),
    moveUp: (id: string) => globalCourseStore.moveUp(id),
    moveDown: (id: string) => globalCourseStore.moveDown(id),
    alignNode: (
      id: string,
      align: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'
    ) => globalCourseStore.alignNode(id, align),
    alignSelected: (
      alignType:
        | 'left'
        | 'center-h'
        | 'right'
        | 'top'
        | 'center-v'
        | 'bottom'
        | 'baseline'
        | 'distribute-h'
        | 'distribute-v'
    ) => globalCourseStore.alignSelected(alignType),
    alignSelectedToMargins: (edge: 'left' | 'right' | 'top' | 'bottom') =>
      globalCourseStore.alignSelectedToMargins(edge),
    distributeNodes: (axis: 'horizontal' | 'vertical', targetIds?: string[]) =>
      globalCourseStore.distributeNodes(axis, targetIds),
    spaceNodesEvenly: (axis: 'horizontal' | 'vertical', gapPx: number, targetIds?: string[]) =>
      globalCourseStore.spaceNodesEvenly(axis, gapPx, targetIds),
    pushUndo: (desc?: string) => globalCourseStore.pushUndo(desc),
    commitUndo: (desc?: string) => globalCourseStore.commitUndo(desc),
    undo: () => globalCourseStore.undo(),
    redo: () => globalCourseStore.redo(),
    executeCommand: (command: Command) => globalCourseStore.executeCommand(command),
  };
}
