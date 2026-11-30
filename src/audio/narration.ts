import type { Page } from '../types/schema';

/** Voice used when a slide has no explicit choice. */
export const DEFAULT_NARRATION_VOICE = 'ms-MY-YasminNeural';

/** edge-tts rejects very long strings, so text is sent in sentence-aligned chunks. */
export const MAX_NARRATION_CHUNK_CHARS = 1800;

const LOCALE_LABELS: Record<string, string> = {
  'ms-MY': 'Malay',
  'en-US': 'English (US)',
  'en-GB': 'English (UK)',
  'en-AU': 'English (AU)',
  'en-MY': 'English (MY)',
  'id-ID': 'Indonesian',
  'zh-CN': 'Chinese (Mandarin)',
  'zh-TW': 'Chinese (Taiwan)',
  'zh-HK': 'Chinese (Cantonese)',
  'ta-IN': 'Tamil',
  'ta-MY': 'Tamil (MY)',
  'ja-JP': 'Japanese',
  'ko-KR': 'Korean',
  'th-TH': 'Thai',
  'vi-VN': 'Vietnamese',
  'hi-IN': 'Hindi',
  'ar-SA': 'Arabic',
  'fr-FR': 'French',
  'de-DE': 'German',
  'es-ES': 'Spanish',
  'pt-BR': 'Portuguese (BR)',
  'ru-RU': 'Russian',
};

/** `ms-MY-OsmanNeural` -> `{ locale: 'ms-MY', name: 'Osman', multilingual: false }`. */
export function parseVoiceName(shortName: string): {
  locale: string;
  name: string;
  multilingual: boolean;
} {
  const parts = shortName.split('-');
  let locale = shortName;
  let rest = shortName;
  if (parts.length >= 2) {
    locale = `${parts[0]}-${parts[1]}`;
    rest = parts.slice(2).join('-');
  }
  const name = rest.replace(/Neural$/i, '').replace(/Multilingual$/i, '') || shortName;
  return { locale, name, multilingual: /Multilingual/i.test(shortName) };
}

/** Human-readable label, e.g. `Osman — Malay, male`. */
export function voiceLabel(shortName: string, gender?: string): string {
  const { locale, name, multilingual } = parseVoiceName(shortName);
  const language = `${LOCALE_LABELS[locale] ?? locale}${multilingual ? ' · multilingual' : ''}`;
  const genderLabel = (gender ?? '').toLowerCase();
  return `${name} — ${[language, genderLabel].filter(Boolean).join(', ')}`;
}

export function resolveNarrationVoice(page: Page, courseDefault?: string): string {
  return page.narrationVoice?.trim() || courseDefault?.trim() || DEFAULT_NARRATION_VOICE;
}

/**
 * The text read aloud for a slide: its speaker notes. Slides without notes are skipped
 * rather than guessed from shapes, so nothing unexpected ends up in the course audio.
 */
export function narrationScriptFor(page: Page): string {
  return (page.notes ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Splits narration into chunks small enough for one synthesis request, preferring sentence
 * boundaries so a pause never lands mid-thought.
 */
export function splitNarrationText(text: string, maxChars = MAX_NARRATION_CHUNK_CHARS): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?。！？]+[.!?。！？]*\s*/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if (piece.length > maxChars) {
      flush();
      chunks.push(...splitLongSentence(piece, maxChars));
      continue;
    }
    if (`${current} ${piece}`.trim().length > maxChars) flush();
    current = current ? `${current} ${piece}` : piece;
  }
  flush();
  return chunks;
}

function splitLongSentence(sentence: string, maxChars: number): string[] {
  const out: string[] = [];
  let current = '';
  for (const word of sentence.split(' ')) {
    if (`${current} ${word}`.trim().length > maxChars) {
      if (current) out.push(current.trim());
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

export type NarrationPlan = {
  pageId: string;
  pageIndex: number;
  title: string;
  voice: string;
  script: string;
};

export type NarrationSkip = { pageIndex: number; title: string; reason: string };

export type NarrationPlanResult = {
  plan: NarrationPlan[];
  skipped: NarrationSkip[];
};

/** Works out what will be narrated, and what cannot be, before any network call happens. */
export function planNarration(pages: Page[], courseDefault?: string): NarrationPlanResult {
  const plan: NarrationPlan[] = [];
  const skipped: NarrationSkip[] = [];

  pages.forEach((page, pageIndex) => {
    const script = narrationScriptFor(page);
    if (!script) {
      skipped.push({ pageIndex, title: page.title, reason: 'No speaker notes' });
      return;
    }
    plan.push({
      pageId: page.id,
      pageIndex,
      title: page.title,
      voice: resolveNarrationVoice(page, courseDefault),
      script,
    });
  });

  return { plan, skipped };
}
