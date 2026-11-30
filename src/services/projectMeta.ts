export type ProjectSummaryLike = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  slideCount: number;
  bytes?: number;
};

export function makeProjectId(): string {
  return `prj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Newest first — the course you touched last is the one you want to reopen. */
export function sortProjects<T extends ProjectSummaryLike>(projects: T[]): T[] {
  return [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'unknown';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return new Date(iso).toLocaleDateString();
}

export function describeProject(project: ProjectSummaryLike): string {
  const slides = `${project.slideCount} slide${project.slideCount === 1 ? '' : 's'}`;
  return `${slides} · ${formatRelativeTime(project.updatedAt)}`;
}

/** Copy titles must stay distinguishable in the library list. */
export function copyTitle(title: string): string {
  const base = title.trim() || 'Untitled course';
  return `${base} (copy)`;
}
