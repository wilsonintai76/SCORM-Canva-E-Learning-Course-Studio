import type { CourseManifest, Page, CanvasNode, AudioNarration } from '../types/schema';

const MANIFEST_SCRIPT = /<script[^>]*id=["']course-manifest["'][^>]*>([\s\S]*?)<\/script>/i;

/** Pulls the embedded course JSON out of a generated player page. */
export function extractManifestFromPlayerHtml(html: string): unknown | null {
  const match = html.match(MANIFEST_SCRIPT);
  if (!match) return null;
  try {
    return JSON.parse(match[1].replace(/<\\\//g, '</'));
  } catch {
    return null;
  }
}

export type ImportedCourseResult =
  | { ok: true; course: CourseManifest; mediaPaths: string[] }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toStringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

/** Relative asset paths the package ships with, e.g. `media/<hash>.png`. */
export function collectRelativeMediaPaths(course: CourseManifest): string[] {
  const paths = new Set<string>();
  const isRelative = (url: string) =>
    url.length > 0 &&
    !/^(https?:|data:|blob:|media:|file:|about:)/i.test(url) &&
    !url.startsWith('#');

  for (const page of course.pages) {
    for (const node of page.nodes) {
      const url = (node as { url?: unknown }).url;
      if (typeof url === 'string' && isRelative(url)) paths.add(url);
    }
    const audioUrl = page.audioNarration?.audioUrl;
    if (typeof audioUrl === 'string' && isRelative(audioUrl)) paths.add(audioUrl);
  }
  return [...paths];
}

export function rewriteCourseMediaPaths(
  course: CourseManifest,
  resolve: (path: string) => string | undefined
): CourseManifest {
  const pages: Page[] = course.pages.map((page) => {
    const nodes: CanvasNode[] = page.nodes.map((node) => {
      const url = (node as { url?: unknown }).url;
      if (typeof url !== 'string') return node;
      const next = resolve(url);
      return next && next !== url ? ({ ...node, url: next } as CanvasNode) : node;
    });
    const narration = page.audioNarration as AudioNarration | undefined;
    const narrationUrl = narration?.audioUrl;
    const nextNarrationUrl =
      narration && typeof narrationUrl === 'string' ? resolve(narrationUrl) : undefined;
    const nextNarration =
      narration && nextNarrationUrl ? { ...narration, audioUrl: nextNarrationUrl } : narration;
    return { ...page, nodes, audioNarration: nextNarration };
  });

  return { ...course, pages };
}

/**
 * Accepts a course definition from another SCORM package. Only the structure the editor can
 * actually render is kept; unknown node types are dropped rather than crashing the canvas.
 */
export function normalizeImportedCourse(raw: unknown): ImportedCourseResult {
  if (!isRecord(raw)) return { ok: false, error: 'The file does not contain a course definition.' };

  const rawPages = raw.pages;
  if (!Array.isArray(rawPages) || rawPages.length === 0) {
    return { ok: false, error: 'No slides were found in the course definition.' };
  }

  const pages: Page[] = [];
  rawPages.forEach((entry, index) => {
    if (!isRecord(entry)) return;
    const rawNodes = Array.isArray(entry.nodes) ? entry.nodes : [];
    const nodes = rawNodes.filter((node): node is CanvasNode => isRecord(node) && typeof node.type === 'string');
    pages.push({
      id: toStringOr(entry.id, `page_import_${index}`),
      title: toStringOr(entry.title, `Slide ${index + 1}`),
      width: toNumber(entry.width, 960),
      height: toNumber(entry.height, 540),
      background: isRecord(entry.background)
        ? {
            type: entry.background.type === 'gradient' ? 'gradient' : 'color',
            value: toStringOr(entry.background.value, '#ffffff'),
          }
        : { type: 'color', value: '#ffffff' },
      nodes,
      groups: Array.isArray(entry.groups) ? (entry.groups as Page['groups']) : undefined,
      guides: Array.isArray(entry.guides) ? (entry.guides as Page['guides']) : undefined,
      transition: isRecord(entry.transition) ? (entry.transition as unknown as Page['transition']) : undefined,
      audioNarration: isRecord(entry.audioNarration)
        ? (entry.audioNarration as AudioNarration)
        : undefined,
      notes: typeof entry.notes === 'string' ? entry.notes : undefined,
    });
  });

  if (pages.length === 0) return { ok: false, error: 'Every slide in the course was unreadable.' };

  const criteria = raw.completionCriteria;
  const course: CourseManifest = {
    id: toStringOr(raw.id, `imported_${Date.now()}`),
    title: toStringOr(raw.title, 'Imported Course'),
    description: toStringOr(raw.description, ''),
    version: toStringOr(raw.version, '1.0.0'),
    author: toStringOr(raw.author, 'Imported'),
    passingScore: toNumber(raw.passingScore, 80),
    estimatedMinutes: toNumber(raw.estimatedMinutes, pages.length * 2),
    completionCriteria:
      criteria === 'all_pages' || criteria === 'quiz_passed' ? criteria : 'all_pages_and_quiz',
    pages,
    canvasWidth: toNumber(raw.canvasWidth, pages[0].width),
    canvasHeight: toNumber(raw.canvasHeight, pages[0].height),
    createdAt: toStringOr(raw.createdAt, new Date().toISOString()),
    updatedAt: new Date().toISOString(),
    theme: isRecord(raw.theme) ? (raw.theme as unknown as CourseManifest['theme']) : undefined,
    narrationVoice: typeof raw.narrationVoice === 'string' ? raw.narrationVoice : undefined,
  };

  return { ok: true, course, mediaPaths: collectRelativeMediaPaths(course) };
}

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

export function mimeForMediaPath(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? 'application/octet-stream';
}
