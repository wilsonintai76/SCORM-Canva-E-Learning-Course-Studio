import JSZip from 'jszip';
import { addMediaBlob } from '../media/mediaStore';
import type { CourseManifest } from '../types/schema';
import {
  collectRelativeMediaPaths,
  extractManifestFromPlayerHtml,
  mimeForMediaPath,
  normalizeImportedCourse,
  rewriteCourseMediaPaths,
} from './scormImport';

export type ScormImportStats = {
  slides: number;
  nodes: number;
  mediaRestored: number;
  mediaMissing: number;
  narrationRestored: number;
};

export type ScormImportResult =
  | { ok: true; course: CourseManifest; stats: ScormImportStats; warnings: string[] }
  | { ok: false; error: string };

function fileNameOf(entryPath: string): string {
  return entryPath.split('/').pop() ?? entryPath;
}

function byDepth(a: string, b: string): number {
  return a.split('/').length - b.split('/').length || a.localeCompare(b);
}

/**
 * Reads a SCORM package this app exported and rebuilds an editable course from it.
 * Packages from other tools contain compiled HTML with no course definition, so they are
 * rejected with an explanation rather than imported as something unusable.
 */
export async function readScormPackage(file: Blob): Promise<ScormImportResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    return { ok: false, error: 'That file is not a readable .zip archive.' };
  }

  const entries = Object.values(zip.files).filter((entry) => !entry.dir);

  const courseEntry = entries
    .filter((entry) => /(^|\/)course_data\.json$/i.test(entry.name))
    .sort((a, b) => byDepth(a.name, b.name))[0];

  let raw: unknown = null;
  if (courseEntry) {
    try {
      raw = JSON.parse(await courseEntry.async('string'));
    } catch {
      raw = null;
    }
  }

  if (raw === null) {
    const htmlEntries = entries
      .filter((entry) => /\.html?$/i.test(entry.name))
      .sort((a, b) => {
        const score = (name: string) => (/index\.html?$/i.test(name) ? 0 : /player\.html?$/i.test(name) ? 1 : 2);
        return score(a.name) - score(b.name) || byDepth(a.name, b.name);
      });

    for (const entry of htmlEntries) {
      const extracted = extractManifestFromPlayerHtml(await entry.async('string'));
      if (extracted) {
        raw = extracted;
        break;
      }
    }
  }

  if (raw === null) {
    return {
      ok: false,
      error:
        'No course definition found. Packages from other authoring tools contain compiled HTML only — this importer reads packages exported by SCORM Canva Studio.',
    };
  }

  const normalized = normalizeImportedCourse(raw);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  const mediaPaths = collectRelativeMediaPaths(normalized.course);
  const byName = new Map<string, JSZip.JSZipObject>();
  for (const entry of entries) {
    const name = fileNameOf(entry.name);
    if (!byName.has(name)) byName.set(name, entry);
  }

  const resolved = new Map<string, string>();
  const warnings: string[] = [];
  let mediaRestored = 0;

  for (const mediaPath of mediaPaths) {
    const entry = zip.file(mediaPath) ?? byName.get(fileNameOf(mediaPath));
    if (!entry) {
      warnings.push(`Missing ${mediaPath} in the package`);
      continue;
    }
    try {
      const bytes = await entry.async('uint8array');
      const buffer = new Uint8Array(bytes);
      const stored = await addMediaBlob(new Blob([buffer], { type: mimeForMediaPath(mediaPath) }));
      resolved.set(mediaPath, stored.ref);
      mediaRestored += 1;
    } catch {
      warnings.push(`Could not read ${mediaPath}`);
    }
  }

  const course = rewriteCourseMediaPaths(normalized.course, (path) => resolved.get(path));
  const narrationRestored = course.pages.filter((page) => {
    const url = page.audioNarration?.audioUrl;
    return Boolean(url && url.startsWith('media://'));
  }).length;

  return {
    ok: true,
    course,
    stats: {
      slides: course.pages.length,
      nodes: course.pages.reduce((total, page) => total + page.nodes.length, 0),
      mediaRestored,
      mediaMissing: mediaPaths.length - mediaRestored,
      narrationRestored,
    },
    warnings,
  };
}
