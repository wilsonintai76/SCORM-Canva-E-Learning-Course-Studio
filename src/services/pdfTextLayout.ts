/**
 * PDFs hand back text as unrelated fragments (one per font run). This rebuilds reading
 * order lines so a page's text can be used as a speaker script.
 */

export interface PdfTextFragment {
  text: string;
  /** Left edge in PDF user space. */
  x: number;
  /** Baseline in PDF user space (grows upwards). */
  y: number;
  width: number;
  /** Font size of the run — also used as the line height estimate. */
  height: number;
}

export interface PdfTextLine {
  text: string;
  y: number;
  height: number;
}

const NO_SPACE_BEFORE = /^[,.;:!?)\]}%’”»…]/;
const NO_SPACE_AFTER = /[(\[{“‘«/]$/;

function needsSpace(gap: number, previous: string, current: string, fontSize: number): boolean {
  if (!previous || !current) return false;
  if (/\s$/.test(previous) || /^\s/.test(current)) return false;
  if (NO_SPACE_BEFORE.test(current) || NO_SPACE_AFTER.test(previous)) return false;
  // Wide gaps are word breaks; tiny or negative ones are intra-word kerning runs.
  return gap > Math.max(0.5, 0.15 * (fontSize || 10));
}

/** Groups fragments into visual lines, top of the page first. */
export function assemblePdfTextLines(fragments: PdfTextFragment[]): PdfTextLine[] {
  const usable = fragments
    .map((fragment) => ({ ...fragment, text: (fragment.text || '').replace(/\s+/g, ' ') }))
    .filter((fragment) => fragment.text.trim().length > 0);
  if (usable.length === 0) return [];

  const sorted = [...usable].sort((a, b) => (Math.abs(b.y - a.y) > 1 ? b.y - a.y : a.x - b.x));
  const buckets: PdfTextFragment[][] = [];

  for (const fragment of sorted) {
    const bucket = buckets[buckets.length - 1];
    const reference = bucket?.[0];
    const tolerance = Math.max(2, (reference ? Math.max(reference.height, fragment.height) : fragment.height) * 0.6);
    if (bucket && Math.abs(fragment.y - reference.y) <= tolerance) bucket.push(fragment);
    else buckets.push([fragment]);
  }

  return buckets.map((bucket) => {
    const ordered = [...bucket].sort((a, b) => a.x - b.x);
    let text = '';
    let endX = Number.NEGATIVE_INFINITY;
    let previousHeight = ordered[0]?.height ?? 0;

    for (const fragment of ordered) {
      const gap = fragment.x - endX;
      if (text) {
        const normalized = fragment.text.trim();
        if (needsSpace(gap, text, normalized, fragment.height)) text += ' ';
      }
      text += fragment.text;
      endX = fragment.x + (fragment.width || 0);
      previousHeight = Math.max(previousHeight, fragment.height);
    }

    return { text: text.replace(/\s+/g, ' ').trim(), y: bucket[0].y, height: previousHeight };
  }).filter((line) => line.text.length > 0);
}

/**
 * Re-joins a line that was only wrapped by the PDF's own line breaking: the previous line
 * ends mid-sentence and the next one starts in lower case.
 */
export function mergeWrappedLines(lines: PdfTextLine[]): PdfTextLine[] {
  const merged: PdfTextLine[] = [];
  for (const line of lines) {
    const previous = merged[merged.length - 1];
    const continuesPrevious =
      previous !== undefined &&
      /[a-z,;:–-]$/.test(previous.text) &&
      /^[a-z(]/.test(line.text);
    if (continuesPrevious) {
      merged[merged.length - 1] = { ...previous, text: `${previous.text} ${line.text}` };
    } else {
      merged.push({ ...line });
    }
  }
  return merged;
}

/** The whole page as a speaker script, one paragraph per line. */
export function assemblePdfText(fragments: PdfTextFragment[]): string {
  return mergeWrappedLines(assemblePdfTextLines(fragments))
    .map((line) => line.text)
    .join('\n');
}
