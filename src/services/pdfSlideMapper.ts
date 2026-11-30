import { ImageNode, Page } from '../types/schema';

/** `fit` keeps the whole page visible (letterboxed), `fill` crops it to the slide. */
export type PdfSlideFit = 'fit' | 'fill';

export interface PdfSlideImage {
  /** 1-based page number inside the source PDF. */
  pageNumber: number;
  /** Renderable URL for the imported picture (stored as a `media://` reference on save). */
  url: string;
  /** Pixel size of the rendered page image. */
  width: number;
  height: number;
  /** First line of text on the page, used as the slide title. */
  title?: string;
  /** Full page text, written into the slide's speaker notes. */
  notes?: string;
}

export interface PdfSlideOptions {
  canvasWidth: number;
  canvasHeight: number;
  fit?: PdfSlideFit;
}

export interface SlideImageBox {
  x: number;
  y: number;
  width: number;
  height: number;
  objectFit: 'contain' | 'cover';
}

export const PDF_SLIDE_TITLE_MAX_LENGTH = 64;

let idSequence = 0;

function nextId(prefix: string): string {
  idSequence += 1;
  return `${prefix}_${idSequence.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function positive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Slide title from the page's first line of text, falling back to `Slide <n>`. */
export function pdfPageTitle(rawText: string | undefined, slideNumber: number): string {
  const cleaned = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return `Slide ${slideNumber}`;
  if (cleaned.length <= PDF_SLIDE_TITLE_MAX_LENGTH) return cleaned;
  return `${cleaned.slice(0, PDF_SLIDE_TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

export function computeSlideImageBox(
  sourceWidth: number,
  sourceHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  fit: PdfSlideFit = 'fit'
): SlideImageBox {
  const canvasW = positive(canvasWidth, 1280);
  const canvasH = positive(canvasHeight, 720);
  if (fit === 'fill') {
    return { x: 0, y: 0, width: canvasW, height: canvasH, objectFit: 'cover' };
  }
  const sourceW = positive(sourceWidth, canvasW);
  const sourceH = positive(sourceHeight, canvasH);
  const scale = Math.min(canvasW / sourceW, canvasH / sourceH);
  const width = Math.max(1, Math.round(sourceW * scale));
  const height = Math.max(1, Math.round(sourceH * scale));
  return {
    x: Math.round((canvasW - width) / 2),
    y: Math.round((canvasH - height) / 2),
    width,
    height,
    objectFit: 'contain',
  };
}

/** Builds one slide per PDF page, each holding a single picture of that page. */
export function buildPdfSlidePages(images: PdfSlideImage[], options: PdfSlideOptions): Page[] {
  const { canvasWidth, canvasHeight, fit = 'fit' } = options;
  return images.map((image, index) => {
    const title = pdfPageTitle(image.title, index + 1);
    const box = computeSlideImageBox(image.width, image.height, canvasWidth, canvasHeight, fit);
    const node: ImageNode = {
      id: nextId('image'),
      type: 'image',
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      zIndex: 1,
      name: `PDF page ${image.pageNumber || index + 1}`,
      url: image.url,
      alt: title,
      objectFit: box.objectFit,
      borderRadius: 0,
      opacity: 1,
      shadow: false,
      isLocked: false,
    };
    return {
      id: nextId('page'),
      title,
      width: canvasWidth,
      height: canvasHeight,
      background: { type: 'color', value: '#ffffff' },
      nodes: [node],
      notes: image.notes?.trim() ? image.notes.trim() : undefined,
    };
  });
}
