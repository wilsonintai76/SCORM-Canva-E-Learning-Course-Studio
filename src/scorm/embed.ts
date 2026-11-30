/** iframe sandbox presets offered in the inspector. */
export const EMBED_SANDBOX_PRESETS = {
  default: 'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation',
  interactive:
    'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-downloads',
  strict: 'allow-scripts',
} as const;

export type EmbedSandboxPreset = keyof typeof EMBED_SANDBOX_PRESETS;

/**
 * Only absolute http(s) URLs may be framed. Anything else (javascript:, data:, file:, relative
 * paths) is rejected so a course can never smuggle script into the player.
 *
 * Kept dependency-free: the packaged player embeds this via `toString()`.
 */
export function sanitizeEmbedUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (typeof URL !== 'function') {
    return trimmed.indexOf('https://') === 0 || trimmed.indexOf('http://') === 0 ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Host label used on the canvas placeholder, e.g. `h5p.example.org`. */
export function embedHostLabel(raw: string): string {
  const safe = sanitizeEmbedUrl(raw);
  if (!safe) return 'No valid URL';
  try {
    return new URL(safe).hostname.replace(/^www\./, '');
  } catch {
    return 'External activity';
  }
}
