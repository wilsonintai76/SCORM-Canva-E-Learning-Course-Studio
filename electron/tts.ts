import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

export type TtsVoice = { shortName: string; locale: string; gender: string };

export type TtsResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

const VOICE_CACHE_MS = 6 * 60 * 60 * 1000;
const MAX_TEXT_CHARS = 4000;
const SYNTHESIS_TIMEOUT_MS = 60_000;
const VOICE_PATTERN = /^[A-Za-z]{2,3}-[A-Za-z0-9]{2,20}-[A-Za-z0-9]{1,40}$/;

let voiceCache: { at: number; voices: TtsVoice[] } | null = null;

function toVoice(entry: unknown): TtsVoice | null {
  if (!entry || typeof entry !== 'object') return null;
  const value = entry as { ShortName?: unknown; Locale?: unknown; Gender?: unknown };
  if (typeof value.ShortName !== 'string' || !value.ShortName) return null;
  return {
    shortName: value.ShortName,
    locale: typeof value.Locale === 'string' ? value.Locale : '',
    gender: typeof value.Gender === 'string' ? value.Gender : '',
  };
}

function parseVoiceList(raw: unknown): TtsVoice[] {
  const payload =
    typeof raw === 'string' ? (JSON.parse(raw) as unknown) : (raw as { voices?: unknown } | unknown[]);
  const entries = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { voices?: unknown })?.voices)
      ? ((payload as { voices: unknown[] }).voices as unknown[])
      : [];
  return entries
    .map(toVoice)
    .filter((voice): voice is TtsVoice => voice !== null)
    .sort((a, b) => a.shortName.localeCompare(b.shortName));
}

/** Neural voices offered by the Edge Read Aloud service. Cached because the list is ~300 entries. */
export async function listTtsVoices(): Promise<TtsVoice[]> {
  if (voiceCache && Date.now() - voiceCache.at < VOICE_CACHE_MS) return voiceCache.voices;

  const client = new MsEdgeTTS();
  try {
    const voices = parseVoiceList(await client.getVoices());
    if (voices.length > 0) voiceCache = { at: Date.now(), voices };
    return voices;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not load voices: ${message}`, { cause: error });
  } finally {
    try {
      client.close();
    } catch {
      /* socket already gone */
    }
  }
}

function collectStream(stream: NodeJS.ReadableStream, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => reject(new Error('Timed out waiting for speech audio')), timeoutMs);
    const done = (error?: Error) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(Buffer.concat(chunks));
    };
    stream.on('data', (chunk) => chunks.push(Buffer.from(chunk as Uint8Array)));
    stream.on('end', () => done());
    stream.on('error', (error: Error) => done(error));
  });
}

/** Synthesises one chunk of text to MP3 bytes. Long scripts are chunked by the caller. */
export async function synthesizeSpeech(text: unknown, voice: unknown): Promise<TtsResult> {
  const script = typeof text === 'string' ? text.trim() : '';
  const voiceName = typeof voice === 'string' ? voice.trim() : '';

  if (!script) return { ok: false, error: 'Nothing to read aloud' };
  if (script.length > MAX_TEXT_CHARS) return { ok: false, error: 'Narration chunk is too long' };
  if (!VOICE_PATTERN.test(voiceName)) return { ok: false, error: 'Invalid voice name' };

  const client = new MsEdgeTTS();
  try {
    await client.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = client.toStream(script);
    const audio = await collectStream(audioStream, SYNTHESIS_TIMEOUT_MS);
    if (audio.byteLength === 0) return { ok: false, error: 'The voice service returned no audio' };
    return { ok: true, bytes: new Uint8Array(audio) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  } finally {
    try {
      client.close();
    } catch {
      /* socket already gone */
    }
  }
}
