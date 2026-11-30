import { splitNarrationText, type NarrationPlan } from '../audio/narration';
import { addMediaBlob } from '../media/mediaStore';
import type { AudioNarration } from '../types/schema';

export type NarrationVoice = { shortName: string; locale: string; gender: string };

export type NarrationProgress = { chunk: number; chunks: number };

function bridge() {
  return typeof window !== 'undefined' ? window.desktop : undefined;
}

/** Text-to-speech needs the desktop shell; a plain browser tab cannot reach the voice service. */
export function isNarrationAvailable(): boolean {
  return Boolean(bridge()?.ttsSynthesize);
}

let voiceCache: NarrationVoice[] | null = null;

export async function loadNarrationVoices(): Promise<NarrationVoice[]> {
  if (voiceCache) return voiceCache;
  const desktop = bridge();
  if (!desktop?.ttsVoices) throw new Error('Voice generation is only available in the desktop app.');
  const result = await desktop.ttsVoices();
  if (!result.ok) throw new Error(result.error);
  voiceCache = result.voices;
  return voiceCache;
}

export function __resetNarrationVoiceCacheForTests(): void {
  voiceCache = null;
}

const MP3_BYTES_PER_SECOND = 6000; // 24 kHz mono, 48 kbit/s

/**
 * Synthesises a script to a single MP3. Long scripts are split on sentence boundaries and the
 * resulting streams are joined, which keeps one slide to one media asset.
 */
export async function synthesizeNarration(
  text: string,
  voice: string,
  onProgress?: (progress: NarrationProgress) => void
): Promise<Blob> {
  const desktop = bridge();
  if (!desktop?.ttsSynthesize) throw new Error('Voice generation is only available in the desktop app.');

  const chunks = splitNarrationText(text);
  if (chunks.length === 0) throw new Error('There is no text to read aloud.');

  const parts: Uint8Array[] = [];
  let total = 0;
  for (let index = 0; index < chunks.length; index += 1) {
    onProgress?.({ chunk: index + 1, chunks: chunks.length });
    const result = await desktop.ttsSynthesize(chunks[index], voice);
    if (!result.ok) throw new Error(result.error);
    if (result.bytes.byteLength === 0) throw new Error('The voice service returned empty audio.');
    parts.push(result.bytes);
    total += result.bytes.byteLength;
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    combined.set(part, offset);
    offset += part.byteLength;
  }
  return new Blob([combined], { type: 'audio/mpeg' });
}

/** Real duration and a real peak envelope, so the editor waveform reflects the audio. */
export async function analyseAudio(blob: Blob, buckets = 36): Promise<{ duration: number; waveform: number[] }> {
  const fallbackDuration = Math.max(1, Math.round(blob.size / MP3_BYTES_PER_SECOND));
  const AudioContextCtor =
    typeof window !== 'undefined'
      ? window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioContextCtor) return { duration: fallbackDuration, waveform: [] };

  const context = new AudioContextCtor();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const channel = buffer.getChannelData(0);
    const bucketSize = Math.max(1, Math.floor(channel.length / buckets));
    const peaks: number[] = [];
    for (let bucket = 0; bucket < buckets; bucket += 1) {
      const start = bucket * bucketSize;
      const end = Math.min(channel.length, start + bucketSize);
      let peak = 0;
      for (let i = start; i < end; i += 1) {
        const value = Math.abs(channel[i]);
        if (value > peak) peak = value;
      }
      peaks.push(peak);
    }
    const loudest = Math.max(...peaks, 0.01);
    return {
      duration: Math.max(1, Math.round(buffer.duration)),
      waveform: peaks.map((peak) => Math.max(8, Math.round((peak / loudest) * 100))),
    };
  } catch {
    return { duration: fallbackDuration, waveform: [] };
  } finally {
    void context.close().catch(() => undefined);
  }
}

export type NarrationRunOptions = {
  autoPlay?: boolean;
  onProgress?: (progress: NarrationProgress) => void;
};

/** Generates narration for one slide and stores the audio in the media store. */
export async function generateNarration(
  plan: NarrationPlan,
  options: NarrationRunOptions = {}
): Promise<AudioNarration> {
  const blob = await synthesizeNarration(plan.script, plan.voice, options.onProgress);
  const media = await addMediaBlob(blob);
  const analysis = await analyseAudio(blob);

  return {
    audioUrl: media.url,
    name: `Narration_${plan.pageIndex + 1}_${plan.voice.replace(/Neural$/, '')}.mp3`,
    duration: analysis.duration,
    waveform: analysis.waveform.length > 0 ? analysis.waveform : undefined,
    autoPlay: options.autoPlay ?? true,
    voice: plan.voice,
    source: 'tts',
  };
}
