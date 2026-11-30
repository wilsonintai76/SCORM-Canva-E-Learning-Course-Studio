import JSZip from 'jszip';
import type { CourseManifest } from '../types/schema';
import { collectMediaUrls } from '../media/mediaStore';
import { mediaIdFromRef } from '../media/mediaCleanup';

export type BackupProject = { id: string; title: string; course: CourseManifest };
export type BackupMediaFile = { id: string; bytes: Uint8Array; mime: string };
export type MediaReader = (ref: string) => Promise<{ bytes: Uint8Array; mime: string } | null>;

export type BackupManifest = {
  format: 'scorm-canva-backup';
  version: number;
  createdAt: string;
  projects: BackupProject[];
};

export const BACKUP_FORMAT = 'scorm-canva-backup';
export const BACKUP_VERSION = 1;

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
  webm: 'audio/webm',
  mp4: 'video/mp4',
};

export function mimeForBackupId(id: string): string {
  const extension = id.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? 'application/octet-stream';
}

/** Every stored file the given projects still reference. */
export function mediaRefsForProjects(projects: BackupProject[]): string[] {
  const refs = new Set<string>();
  for (const project of projects) {
    for (const url of collectMediaUrls(project.course)) {
      if (mediaIdFromRef(url)) refs.add(url);
    }
  }
  return [...refs];
}

/**
 * Builds a portable `.zip` holding every project definition plus the media those projects use.
 * Media is content-addressed, so restoring the files first is enough for the saved references to
 * resolve again — no URL rewriting is needed.
 */
export async function buildBackupZip(projects: BackupProject[], readMedia: MediaReader): Promise<Blob> {
  const zip = new JSZip();

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    projects,
  };
  zip.file('backup.json', JSON.stringify(manifest, null, 2));

  let mediaFiles = 0;
  for (const ref of mediaRefsForProjects(projects)) {
    const id = mediaIdFromRef(ref);
    if (!id) continue;
    const stored = await readMedia(ref);
    if (!stored) continue;
    zip.file(`media/${id}`, stored.bytes);
    mediaFiles += 1;
  }

  if (mediaFiles === 0) zip.file('media/', '');
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export type BackupContents = {
  projects: BackupProject[];
  media: BackupMediaFile[];
  warnings: string[];
};

export async function readBackupZip(file: Blob): Promise<BackupContents> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error('That file is not a readable .zip archive.');
  }

  const entry = zip.file('backup.json');
  if (!entry) {
    throw new Error('This is not a SCORM Canva backup — backup.json is missing.');
  }

  const parsed = JSON.parse(await entry.async('string')) as Partial<BackupManifest>;
  if (parsed.format !== BACKUP_FORMAT) {
    throw new Error('Unrecognised backup format.');
  }
  if (!Array.isArray(parsed.projects)) {
    throw new Error('The backup does not contain any projects.');
  }

  const warnings: string[] = [];
  const projects: BackupProject[] = [];
  for (const candidate of parsed.projects) {
    if (!candidate?.course || !Array.isArray(candidate.course.pages)) {
      warnings.push(`Skipped an unreadable project${candidate?.title ? `: ${candidate.title}` : ''}`);
      continue;
    }
    projects.push({
      id: typeof candidate.id === 'string' ? candidate.id : `imported_${projects.length + 1}`,
      title: candidate.title || candidate.course.title || 'Untitled course',
      course: candidate.course,
    });
  }

  const media: BackupMediaFile[] = [];
  for (const file of Object.values(zip.files)) {
    if (file.dir || !file.name.startsWith('media/')) continue;
    const id = file.name.slice('media/'.length);
    if (!id) continue;
    media.push({ id, bytes: await file.async('uint8array'), mime: mimeForBackupId(id) });
  }

  return { projects, media, warnings };
}
