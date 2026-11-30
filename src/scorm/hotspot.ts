export interface HotspotRegionInput {
  id: string;
  /** Relative to the image box, 0–1. */
  x: number;
  y: number;
  width: number;
  height: number;
  isCorrect: boolean;
}

const MIN_REGION_SIZE = 0.02;

function clamp01(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/** Keeps a region inside the image and never smaller than a clickable sliver. */
export function clampHotspotRegion(region: HotspotRegionInput): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const width = Math.max(MIN_REGION_SIZE, clamp01(region.width, MIN_REGION_SIZE));
  const height = Math.max(MIN_REGION_SIZE, clamp01(region.height, MIN_REGION_SIZE));
  return {
    x: clamp01(region.x, 0),
    y: clamp01(region.y, 0),
    width: Math.min(width, 1),
    height: Math.min(height, 1),
  };
}

/**
 * A hotspot answer is right when every correct region was clicked and nothing else was.
 *
 * Kept dependency-free: the packaged player embeds this via `toString()`.
 */
export function isHotspotAnswerCorrect(
  regions: HotspotRegionInput[],
  selectedIds: string[]
): boolean {
  const correctIds = regions.filter((region) => region.isCorrect).map((region) => region.id);
  if (correctIds.length === 0) return false;
  const selected = selectedIds || [];
  const allCorrectPicked = correctIds.every((id) => selected.indexOf(id) !== -1);
  const noIncorrectPicked = selected.every((id) => correctIds.indexOf(id) !== -1);
  return allCorrectPicked && noIncorrectPicked;
}

export function createHotspotRegion(index: number): {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isCorrect: boolean;
  label: string;
  feedback: string;
} {
  const step = (index % 4) * 0.06;
  return {
    id: 'hs_' + Math.random().toString(36).slice(2, 8),
    x: 0.18 + step,
    y: 0.18 + step,
    width: 0.22,
    height: 0.22,
    isCorrect: index === 0,
    label: `Region ${index + 1}`,
    feedback: '',
  };
}
