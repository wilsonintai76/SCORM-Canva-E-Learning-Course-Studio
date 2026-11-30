import React from 'react';
import {
  Crosshair,
  Database,
  Download,
  FileImage,
  FileArchive,
  FileText,
  FileUp,
  FolderDown,
  GitBranch,
  Grid,
  HelpCircle,
  History,
  Keyboard,
  Layers,
  ListChecks,
  MessageSquare,
  Mic,
  Moon,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Ruler,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Terminal,
  Type,
  Wand2,
} from 'lucide-react';
import { QuickActionItem } from '../../utils/quickActions';
import type { CourseManifest, NodeType, Page } from '../../types/schema';
import type { InspectorTab, SidebarTab } from '../../store/courseStore';

/**
 * Everything the studio can be asked to do, in one searchable list.
 * Kept out of TopNavBar so the toolbar stays about layout, not commands.
 */
export interface QuickActionContext {
  course: CourseManifest;
  showRulers: boolean;
  showGuides: boolean;
  setActiveInspectorTab: (tab: InspectorTab) => void;
  setActiveSidebarTab: (tab: SidebarTab) => void;
  setActivePage: (index: number) => void;
  setIsGridSettingsModalOpen: (open: boolean) => void;
  setThemeMode: (mode: 'dark' | 'light') => void;
  setIsPreviewOpen: (open: boolean) => void;
  addPage: () => void;
  addNode: (type: NodeType) => void;
  openAiPalette: (tab?: 'course' | 'quiz' | 'settings') => void;
  setShowRulers: (show: boolean) => void;
  setShowGuides: (show: boolean) => void;
  resetView: () => void;
  setIsAccessibilityModalOpen: (open: boolean) => void;
  setIsBranchingFlowOpen: (open: boolean) => void;
  setIsMediaManagerOpen: (open: boolean) => void;
  setIsVersionHistoryOpen: (open: boolean) => void;
  setIsDebuggerOpen: (open: boolean) => void;
  setIsShortcutsModalOpen: (open: boolean) => void;
  openQuizFromSlide: () => void;
  openSyllabusBuilder: () => void;
  openNarration: () => void;
  openScormImport: () => void;
  setIsPdfImportOpen: (open: boolean) => void;
  setIsExportModalOpen: (open: boolean) => void;
  setIsPdfModalOpen: (open: boolean) => void;
  onDownloadImage: () => void;
  onDownloadProject: () => void;
}

/** Command palette entries: settings, studio commands, imports, tools and exports. */
export function buildQuickActions(ctx: QuickActionContext): QuickActionItem[] {
  const {
    course,
    showRulers,
    showGuides,
    setActiveInspectorTab,
    setActiveSidebarTab,
    setActivePage,
    setIsGridSettingsModalOpen,
    setThemeMode,
    setIsPreviewOpen,
    addPage,
    addNode,
    openAiPalette,
    setShowRulers,
    setShowGuides,
    resetView,
    setIsAccessibilityModalOpen,
    setIsBranchingFlowOpen,
    setIsMediaManagerOpen,
    setIsVersionHistoryOpen,
    setIsDebuggerOpen,
    setIsShortcutsModalOpen,
    openQuizFromSlide,
    openSyllabusBuilder,
    openNarration,
    openScormImport,
    setIsPdfImportOpen,
    setIsExportModalOpen,
    setIsPdfModalOpen,
    onDownloadImage,
    onDownloadProject,
  } = ctx;
    const baseItems: QuickActionItem[] = [
      // Settings Navigation
      {
        id: 'setting_course',
        category: 'Settings',
        title: 'Course Settings & Manifest',
        subtitle: 'Passing score, completion criteria, title & metadata',
        keywords: ['course', 'manifest', 'settings', 'passing', 'score', 'scorm'],
        icon: <Settings className="w-3.5 h-3.5 text-blue-400" />,
        execute: () => setActiveInspectorTab('course'),
      },
      {
        id: 'setting_tokens',
        category: 'Settings',
        title: 'Design Tokens Panel',
        subtitle: 'Global color, typography & spacing tokens',
        keywords: ['tokens', 'design', 'typography', 'spacing', 'colors'],
        icon: <Palette className="w-3.5 h-3.5 text-pink-400" />,
        execute: () => setActiveInspectorTab('tokens'),
      },
      {
        id: 'setting_variables',
        category: 'Settings',
        title: 'Global Variables Manager',
        subtitle: 'Manage dynamic score, learner name & state variables',
        keywords: ['variables', 'state', 'score', 'user_name', 'dynamic'],
        icon: <Database className="w-3.5 h-3.5 text-cyan-400" />,
        execute: () => setActiveInspectorTab('variables'),
      },
      {
        id: 'setting_slide',
        category: 'Settings',
        title: 'Slide Properties & Audio',
        subtitle: 'Slide background, transitions & narration settings',
        keywords: ['slide', 'transitions', 'audio', 'narration', 'background'],
        icon: <Sliders className="w-3.5 h-3.5 text-sky-400" />,
        execute: () => setActiveInspectorTab('slide'),
      },
      {
        id: 'setting_grid',
        category: 'Settings',
        title: 'Grid & Snapping Settings',
        subtitle: 'Configure grid spacing, color & magnetic guides',
        keywords: ['grid', 'snap', 'spacing', 'color', 'rulers'],
        icon: <Grid className="w-3.5 h-3.5 text-indigo-400" />,
        execute: () => setIsGridSettingsModalOpen(true),
      },
      {
        id: 'setting_theme_editor',
        category: 'Settings',
        title: 'Global Theme & Brand Editor',
        subtitle: 'Configure project palette, fonts & course logo',
        keywords: ['theme', 'brand', 'logo', 'font'],
        icon: <Palette className="w-3.5 h-3.5 text-purple-400" />,
        execute: () => setActiveSidebarTab('theme'),
      },
      {
        id: 'setting_theme_dark',
        category: 'Settings',
        title: 'Switch Theme: Dark Mode',
        subtitle: 'Set studio interface to Dark slate mode',
        keywords: ['dark', 'theme', 'appearance', 'mode'],
        icon: <Moon className="w-3.5 h-3.5 text-blue-400" />,
        execute: () => setThemeMode('dark'),
      },
      {
        id: 'setting_theme_light',
        category: 'Settings',
        title: 'Switch Theme: Light Mode',
        subtitle: 'Set studio interface to Light mode',
        keywords: ['light', 'theme', 'appearance', 'mode'],
        icon: <Sun className="w-3.5 h-3.5 text-amber-400" />,
        execute: () => setThemeMode('light'),
      },

      // Commands & Creation
      {
        id: 'cmd_preview',
        category: 'Commands',
        title: 'Preview Live SCORM Player',
        subtitle: 'Test interactive course playback & CMI state',
        keywords: ['preview', 'play', 'simulate', 'player', 'test'],
        icon: <Play className="w-3.5 h-3.5 text-sky-400" />,
        execute: () => setIsPreviewOpen(true),
      },
      {
        id: 'cmd_add_slide',
        category: 'Commands',
        title: 'Add New Slide',
        subtitle: 'Append a new slide to the course filmstrip',
        keywords: ['new slide', 'add slide', 'page', 'create'],
        icon: <Plus className="w-3.5 h-3.5 text-blue-400" />,
        execute: () => addPage(),
      },
      {
        id: 'cmd_add_text',
        category: 'Commands',
        title: 'Insert Text Box',
        subtitle: 'Add a formatted text block to current slide',
        keywords: ['text', 'heading', 'paragraph', 'insert'],
        icon: <Type className="w-3.5 h-3.5 text-indigo-400" />,
        execute: () => addNode('text'),
      },
      {
        id: 'cmd_add_quiz',
        category: 'Commands',
        title: 'Insert Interactive Quiz',
        subtitle: 'Add a SCORM-graded question block',
        keywords: ['quiz', 'question', 'assessment', 'test'],
        icon: <HelpCircle className="w-3.5 h-3.5 text-amber-400" />,
        execute: () => addNode('quiz'),
      },
      {
        id: 'cmd_add_callout',
        category: 'Commands',
        title: 'Insert Callout Card',
        subtitle: 'Add an info, tip, or warning highlight box',
        keywords: ['callout', 'alert', 'tip', 'note'],
        icon: <MessageSquare className="w-3.5 h-3.5 text-teal-400" />,
        execute: () => addNode('callout'),
      },
      {
        id: 'cmd_ai_gen',
        category: 'Commands',
        title: 'AI Course Generator',
        subtitle: 'Generate multi-slide lessons or quizzes',
        keywords: ['ai', 'generate', 'assistant'],
        icon: <Sparkles className="w-3.5 h-3.5 text-purple-400" />,
        execute: () => openAiPalette('course'),
      },
      {
        id: 'cmd_toggle_rulers',
        category: 'Commands',
        title: `Toggle Canvas Rulers (${showRulers ? 'On' : 'Off'})`,
        subtitle: 'Show or hide pixel rulers on workspace edges',
        keywords: ['rulers', 'view', 'measure'],
        icon: <Ruler className="w-3.5 h-3.5 text-sky-400" />,
        execute: () => setShowRulers(!showRulers),
      },
      {
        id: 'cmd_toggle_guides',
        category: 'Commands',
        title: `Toggle Smart Guides (${showGuides ? 'On' : 'Off'})`,
        subtitle: 'Enable or disable alignment snap guides',
        keywords: ['guides', 'snap', 'align'],
        icon: <Crosshair className="w-3.5 h-3.5 text-indigo-400" />,
        execute: () => setShowGuides(!showGuides),
      },
      {
        id: 'cmd_reset_view',
        category: 'Commands',
        title: 'Reset Canvas View (100%)',
        subtitle: 'Reset canvas zoom & center pan position',
        keywords: ['zoom', 'fit', 'reset', '100%'],
        icon: <RotateCcw className="w-3.5 h-3.5 text-slate-300" />,
        execute: () => resetView(),
      },

      // Studio Tools & Audits
      {
        id: 'tool_wcag',
        category: 'Tools',
        title: 'WCAG 2.1 Accessibility Audit',
        subtitle: 'Scan contrast ratios, readability & alt text',
        keywords: ['accessibility', 'wcag', 'contrast', 'audit'],
        icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />,
        execute: () => setIsAccessibilityModalOpen(true),
      },
      {
        id: 'tool_branching',
        category: 'Tools',
        title: 'Branching Flow Map',
        subtitle: 'Inspect & configure non-linear slide paths',
        keywords: ['branching', 'flow', 'map', 'navigation'],
        icon: <GitBranch className="w-3.5 h-3.5 text-sky-400" />,
        execute: () => setIsBranchingFlowOpen(true),
      },
      {
        id: 'tool_media',
        category: 'Tools',
        title: 'Media Manager',
        subtitle: 'Audit, inspect & bulk replace course assets',
        keywords: ['media', 'images', 'assets', 'manager'],
        icon: <Layers className="w-3.5 h-3.5 text-purple-400" />,
        execute: () => setIsMediaManagerOpen(true),
      },
      {
        id: 'tool_versions',
        category: 'Tools',
        title: 'Version History & Snapshots',
        subtitle: 'Create or restore project revision points',
        keywords: ['version', 'history', 'snapshot', 'restore'],
        icon: <History className="w-3.5 h-3.5 text-amber-400" />,
        execute: () => setIsVersionHistoryOpen(true),
      },
      {
        id: 'tool_lms',
        category: 'Tools',
        title: 'LMS SCORM Debugger',
        subtitle: 'Inspect CMI telemetry & completion logs',
        keywords: ['lms', 'debugger', 'scorm', 'cmi', 'logs'],
        icon: <Terminal className="w-3.5 h-3.5 text-emerald-400" />,
        execute: () => setIsDebuggerOpen(true),
      },
      {
        id: 'tool_shortcuts',
        category: 'Tools',
        title: 'Keyboard Shortcuts Guide',
        subtitle: 'View all editor hotkeys',
        keywords: ['shortcuts', 'hotkeys', 'keyboard', 'help'],
        shortcut: '?',
        icon: <Keyboard className="w-3.5 h-3.5 text-sky-400" />,
        execute: () => setIsShortcutsModalOpen(true),
      },

      // Import Actions
      {
        id: 'build_from_syllabus',
        category: 'Import',
        title: 'Build Course from Syllabus',
        subtitle: 'Paste or upload a syllabus, review the outline, generate slides',
        keywords: ['syllabus', 'outline', 'curriculum', 'modules', 'ai', 'skeleton', 'course plan'],
        icon: <Wand2 className="w-3.5 h-3.5 text-violet-400" />,
        execute: () => openSyllabusBuilder(),
      },
      {
        id: 'quiz_from_slide',
        category: 'Tools',
        title: 'Convert Slide to Quiz',
        subtitle: 'Turn the current page into a scored question',
        keywords: ['quiz', 'question', 'convert', 'self test', 'assessment', 'score'],
        icon: <ListChecks className="w-3.5 h-3.5 text-emerald-400" />,
        execute: () => openQuizFromSlide(),
      },
      {
        id: 'narrate_slides',
        category: 'Tools',
        title: 'Narrate Slides',
        subtitle: 'Read each slide’s speaker notes aloud and bundle the audio',
        keywords: ['narration', 'voice', 'tts', 'text to speech', 'audio', 'voiceover', 'speak', 'malay'],
        icon: <Mic className="w-3.5 h-3.5 text-cyan-400" />,
        execute: () => openNarration(),
      },
      {
        id: 'import_scorm_package',
        category: 'Import',
        title: 'Open SCORM Package',
        subtitle: 'Reopen an exported .zip and keep editing it',
        keywords: ['scorm', 'zip', 'package', 'import', 'open', 'reopen', 'restore', 'edit'],
        icon: <FileArchive className="w-3.5 h-3.5 text-amber-400" />,
        execute: () => openScormImport(),
      },
      {
        id: 'import_pdf',
        category: 'Import',
        title: 'Import PDF as Slides',
        subtitle: 'Turn each PDF page into a full-slide image',
        keywords: ['import', 'pdf', 'upload', 'convert', 'powerpoint', 'slides', 'documents'],
        icon: <FileUp className="w-3.5 h-3.5 text-rose-400" />,
        execute: () => setIsPdfImportOpen(true),
      },

      // Export Actions
      {
        id: 'export_zip',
        category: 'Export',
        title: 'Export SCORM Package (.zip)',
        subtitle: 'Build LMS-ready SCORM 1.2 / 2004 zip archive',
        keywords: ['export', 'scorm', 'zip', 'publish', 'lms'],
        icon: <Download className="w-3.5 h-3.5 text-blue-400" />,
        execute: () => setIsExportModalOpen(true),
      },
      {
        id: 'export_pdf',
        category: 'Export',
        title: 'Export PDF Handout',
        subtitle: 'Generate printable course lesson handout',
        keywords: ['pdf', 'handout', 'print', 'export'],
        icon: <FileText className="w-3.5 h-3.5 text-rose-400" />,
        execute: () => setIsPdfModalOpen(true),
      },
      {
        id: 'export_png',
        category: 'Export',
        title: 'Download Slide PNG Image',
        subtitle: 'Save current slide canvas as high-res PNG',
        keywords: ['png', 'image', 'screenshot', 'export'],
        icon: <FileImage className="w-3.5 h-3.5 text-emerald-400" />,
        execute: () => onDownloadImage(),
      },
      {
        id: 'export_json',
        category: 'Export',
        title: 'Download Project JSON Backup',
        subtitle: 'Export raw course manifest & slide data',
        keywords: ['json', 'backup', 'download', 'export'],
        icon: <FolderDown className="w-3.5 h-3.5 text-amber-400" />,
        execute: () => onDownloadProject(),
      },
    ];

    // Slide navigation entries: one per page, so the palette doubles as a jump list.
    course.pages.forEach((page, idx) => {
      baseItems.push({
        id: `nav_slide_${page.id}`,
        category: 'Navigation',
        title: `Go to Slide #${idx + 1}: ${page.title || 'Untitled Slide'}`,
        subtitle: `${page.nodes.length} element${page.nodes.length === 1 ? '' : 's'}`,
        keywords: ['slide', 'page', 'navigate', `slide ${idx + 1}`, page.title || ''],
        icon: <FileText className="w-3.5 h-3.5 text-slate-400" />,
        execute: () => setActivePage(idx),
      });
    });

  return baseItems;
}
