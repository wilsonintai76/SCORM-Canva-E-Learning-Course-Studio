import type { CourseManifest } from '../types/schema';
import { dehydrateManifest } from '../media/mediaStore';
import { makeProjectId, sortProjects } from './projectMeta';

export type ProjectSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  slideCount: number;
  bytes: number;
};

export type StoredProject = ProjectSummary & { course: CourseManifest };

const INDEX_KEY = 'scorm_canva_projects';
const RECORD_PREFIX = 'scorm_canva_project_';

export { copyTitle, describeProject, formatRelativeTime, makeProjectId, sortProjects } from './projectMeta';


function bridge() {
  return typeof window !== 'undefined' ? window.desktop : undefined;
}

/** Projects live as JSON files in the desktop app, and in localStorage in a browser tab. */
function hasDesktopBackend(): boolean {
  return Boolean(bridge()?.projectsList);
}

function readBrowserIndex(): ProjectSummary[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ProjectSummary[]) : [];
  } catch {
    return [];
  }
}

function writeBrowserIndex(projects: ProjectSummary[]): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(sortProjects(projects)));
  } catch {
    // Storage full or unavailable; the in-memory list still works for this session.
  }
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const desktop = bridge();
  if (hasDesktopBackend() && desktop) {
    const result = await desktop.projectsList();
    return result.ok ? sortProjects(result.projects) : [];
  }
  return sortProjects(readBrowserIndex());
}

export type SaveProjectOptions = { id?: string; createdAt?: string };

export async function saveProject(
  course: CourseManifest,
  options: SaveProjectOptions = {}
): Promise<StoredProject> {
  const id = options.id ?? makeProjectId();
  const now = new Date().toISOString();
  const dehydrated = dehydrateManifest(course);
  const project: StoredProject = {
    id,
    title: course.title || 'Untitled course',
    createdAt: options.createdAt ?? now,
    updatedAt: now,
    slideCount: course.pages.length,
    bytes: JSON.stringify(dehydrated).length,
    course: dehydrated,
  };
  const json = JSON.stringify(project);

  const desktop = bridge();
  if (hasDesktopBackend() && desktop) {
    const result = await desktop.projectsSave(id, json);
    if (!result.ok) throw new Error(result.error || 'Could not save the project');
    return project;
  }

  try {
    localStorage.setItem(RECORD_PREFIX + id, json);
  } catch {
    throw new Error('Browser storage is full — switch to the desktop app to keep projects.');
  }
  const index = readBrowserIndex().filter((entry) => entry.id !== id);
  index.push({
    id: project.id,
    title: project.title,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    slideCount: project.slideCount,
    bytes: project.bytes,
  });
  writeBrowserIndex(index);
  return project;
}

export async function loadProject(id: string): Promise<StoredProject | null> {
  const desktop = bridge();
  let json: string | null = null;

  if (hasDesktopBackend() && desktop) {
    const result = await desktop.projectsLoad(id);
    json = result.ok ? result.json : null;
  } else {
    json = localStorage.getItem(RECORD_PREFIX + id);
  }
  if (!json) return null;

  try {
    const parsed = JSON.parse(json) as StoredProject;
    if (!parsed?.course || !Array.isArray(parsed.course.pages)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function deleteProject(id: string): Promise<void> {
  const desktop = bridge();
  if (hasDesktopBackend() && desktop) {
    await desktop.projectsDelete(id);
    return;
  }
  localStorage.removeItem(RECORD_PREFIX + id);
  writeBrowserIndex(readBrowserIndex().filter((entry) => entry.id !== id));
}

export async function renameProject(id: string, title: string): Promise<void> {
  const project = await loadProject(id);
  if (!project) return;
  const next = { ...project, title: title.trim() || project.title, course: { ...project.course, title } };
  await saveProject(next.course, { id, createdAt: project.createdAt });
}
