const MEDIA_REF_PREFIX = 'media://';

/** `media://<id>` -> `<id>`; returns null for anything that is not a stored reference. */
export function mediaIdFromRef(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  if (!url.startsWith(MEDIA_REF_PREFIX)) return null;
  const id = url.slice(MEDIA_REF_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}

/**
 * Stored files that no course still points at. Only `media://` references count as usage:
 * blob and data URLs are render-time copies, and http(s) is not stored locally at all.
 */
export function findOrphanedMediaIds(storedIds: string[], usedUrls: Iterable<string>): string[] {
  const used = new Set<string>();
  for (const url of usedUrls) {
    const id = mediaIdFromRef(url);
    if (id) used.add(id);
  }
  return storedIds.filter((id) => !used.has(id));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
