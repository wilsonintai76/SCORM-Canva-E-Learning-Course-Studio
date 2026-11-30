import path from 'node:path';

export type ProjectSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  slideCount: number;
  bytes: number;
};

const PROJECT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidProjectId(id: unknown): id is string {
  return typeof id === 'string' && PROJECT_ID_PATTERN.test(id);
}

export function projectFilePath(directory: string, id: string): string {
  return path.join(directory, `${id}.json`);
}

/** Reads just enough of a stored project to describe it in the library list. */
export function summariseProject(id: string, raw: string, bytes: number): ProjectSummary | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const record = parsed as {
    title?: unknown;
    createdAt?: unknown;
    updatedAt?: unknown;
    pages?: unknown;
    course?: { title?: unknown; pages?: unknown };
  };

  // Projects are stored as { id, title, createdAt, updatedAt, course }.
  const course = record.course && typeof record.course === 'object' ? record.course : record;
  const pages = Array.isArray(course.pages) ? course.pages.length : 0;
  const title =
    typeof record.title === 'string' && record.title.trim()
      ? record.title
      : typeof course.title === 'string'
        ? course.title
        : 'Untitled course';

  return {
    id,
    title,
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date(0).toISOString(),
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : new Date(0).toISOString(),
    slideCount: pages,
    bytes,
  };
}
