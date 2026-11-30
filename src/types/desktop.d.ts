type DesktopSaveFileResult = { canceled: boolean; filePath?: string; error?: string };
type DesktopOpenCourseResult = { filePath: string; text: string } | null;
type DesktopAppPaths = {
  userData: string;
  courses: string;
  exports: string;
  documents: string;
  appVersion: string;
  isPackaged: boolean;
};

/** Bridge exposed by electron/preload.ts. Absent when the UI runs in a plain browser. */
interface DesktopBridge {
  readonly isDesktop: true;
  readonly platform: string;
  saveFile(defaultName: string, data: Uint8Array): Promise<DesktopSaveFileResult>;
  openCourseJson(): Promise<DesktopOpenCourseResult>;
  mediaPut(id: string, bytes: Uint8Array, mime: string): Promise<{ ok: boolean; error?: string }>;
  mediaGet(id: string): Promise<{ bytes: Uint8Array; mime: string } | null>;
  mediaList?(): Promise<{ ok: true; ids: string[] }>;
  mediaDelete?(id: string): Promise<{ ok: boolean; error?: string }>;
  aiRequest(payload: {
    url: string;
    method?: 'GET' | 'POST';
    headers: Record<string, string>;
    body: string;
    timeoutMs?: number;
  }): Promise<{ status: number; text: string }>;
  secretSet(provider: string, key: string): Promise<{ ok: boolean; encrypted?: boolean; error?: string }>;
  secretGet(provider: string): Promise<string>;
  ttsVoices(): Promise<
    | { ok: true; voices: { shortName: string; locale: string; gender: string }[] }
    | { ok: false; error: string }
  >;
  ttsSynthesize(text: string, voice: string): Promise<
    { ok: true; bytes: Uint8Array } | { ok: false; error: string }
  >;
  projectsList(): Promise<
    | {
        ok: true;
        projects: {
          id: string;
          title: string;
          createdAt: string;
          updatedAt: string;
          slideCount: number;
          bytes: number;
        }[];
      }
    | { ok: false; error: string }
  >;
  projectsSave(id: string, json: string): Promise<{ ok: boolean; error?: string }>;
  projectsLoad(id: string): Promise<{ ok: true; json: string } | { ok: false; error: string }>;
  projectsDelete(id: string): Promise<{ ok: boolean; error?: string }>;
  getPaths(): Promise<DesktopAppPaths>;
  onMenuAction(callback: (action: string) => void): () => void;
}

interface Window {
  desktop?: DesktopBridge;
}
