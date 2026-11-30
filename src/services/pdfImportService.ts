import { assemblePdfText, assemblePdfTextLines } from './pdfTextLayout';

type PdfjsModule = typeof import('pdfjs-dist');

export interface RenderedPdfPage {
  /** 1-based page number inside the source PDF. */
  pageNumber: number;
  /** Pixel size of the rendered page image. */
  width: number;
  height: number;
  /** First line of text on the page, used as the slide title. */
  title?: string;
  /** Full page text, used as the speaker script. */
  notes: string;
  blob: Blob;
}

export interface RenderedPdf {
  pages: RenderedPdfPage[];
  /** Total page count of the source document. */
  totalPages: number;
  /** True when `maxPages` stopped the import short of `totalPages`. */
  truncated: boolean;
}

export interface RenderPdfOptions {
  /** Rendered pixel width per page; the height follows the page aspect ratio. */
  targetWidth?: number;
  /** Upper bound on the rendered height, so very tall pages stay affordable. */
  maxHeight?: number;
  /** Safety valve for enormous decks. */
  maxPages?: number;
  onProgress?: (rendered: number, total: number) => void;
}

export const DEFAULT_PDF_RENDER_WIDTH = 1920;
export const MAX_PDF_IMPORT_PAGES = 200;

let pdfjsPromise: Promise<PdfjsModule> | null = null;
let workerUrl: string | null = null;

/**
 * The worker is started from a blob URL built out of the bundled worker source, so PDF
 * rendering also works when the app is loaded from `file://` inside the Electron shell.
 */
function createPdfWorker(source: string): Worker {
  if (!workerUrl) {
    workerUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  }
  return new Worker(workerUrl, { type: 'module' });
}

async function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      // Both stay in lazy chunks: the pdf.js library and its ~1.2 MB worker source.
      const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?raw'),
      ]);
      pdfjs.GlobalWorkerOptions.workerPort = createPdfWorker(worker.default);
      return pdfjs;
    })().catch((error) => {
      pdfjsPromise = null;
      throw error;
    });
  }
  return pdfjsPromise;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the rendered PDF page as an image.'));
    }, 'image/png');
  });
}

async function extractPageText(page: {
  getTextContent: () => Promise<{ items: unknown[] }>;
}): Promise<{ title: string | undefined; notes: string }> {
  try {
    const content = await page.getTextContent();
    const fragments = content.items.flatMap((item) => {
      const raw = item as { str?: unknown; transform?: number[]; width?: unknown; height?: unknown };
      if (typeof raw.str !== 'string' || !raw.transform || raw.transform.length < 6) return [];
      return [
        {
          text: raw.str,
          x: raw.transform[4],
          y: raw.transform[5],
          width: typeof raw.width === 'number' ? raw.width : 0,
          height: typeof raw.height === 'number' ? raw.height : 0,
        },
      ];
    });
    const lines = assemblePdfTextLines(fragments);
    return {
      title: lines[0]?.text,
      notes: assemblePdfText(fragments),
    };
  } catch {
    // Text is optional: the slide still works as a picture.
    return { title: undefined, notes: '' };
  }
}

/** Extracts the text layer of a PDF without rendering it (used for syllabus import). */
export async function extractPdfText(
  data: ArrayBuffer,
  options: { maxPages?: number; onProgress?: (done: number, total: number) => void } = {}
): Promise<{ text: string; totalPages: number; truncated: boolean }> {
  const { maxPages = MAX_PDF_IMPORT_PAGES, onProgress } = options;
  const pdfjs = await loadPdfjs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
  const doc = await loadingTask.promise;
  const totalPages = doc.numPages;
  const limit = Math.min(totalPages, maxPages);
  const parts: string[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= limit; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const text = await extractPageText(page);
      if (text.notes.trim()) parts.push(text.notes.trim());
      page.cleanup();
      onProgress?.(pageNumber, limit);
    }
  } finally {
    await loadingTask.destroy();
  }

  return { text: parts.join('\n\n'), totalPages, truncated: limit < totalPages };
}

/** Rasterises every page of a PDF to a PNG image, one image per page. */
export async function renderPdfPages(
  data: ArrayBuffer,
  options: RenderPdfOptions = {}
): Promise<RenderedPdf> {
  const {
    targetWidth = DEFAULT_PDF_RENDER_WIDTH,
    maxHeight = 2400,
    maxPages = MAX_PDF_IMPORT_PAGES,
    onProgress,
  } = options;

  const pdfjs = await loadPdfjs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
  const doc = await loadingTask.promise;
  const totalPages = doc.numPages;
  const total = Math.min(totalPages, maxPages);
  const pages: RenderedPdfPage[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(targetWidth / base.width, maxHeight / base.height);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      await page.render({ canvas, viewport, background: '#ffffff' }).promise;

      const text = await extractPageText(page);
      pages.push({
        pageNumber,
        width: canvas.width,
        height: canvas.height,
        title: text.title,
        notes: text.notes,
        blob: await canvasToBlob(canvas),
      });

      page.cleanup();
      onProgress?.(pages.length, total);
    }
  } finally {
    await loadingTask.destroy();
  }

  return { pages, totalPages, truncated: total < totalPages };
}
