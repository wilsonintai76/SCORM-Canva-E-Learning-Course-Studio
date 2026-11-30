import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';
import type { AudioNarration } from '../../types/schema';

interface Props {
  narration?: AudioNarration;
  /** Changes whenever the slide changes so playback restarts. */
  pageKey: string;
}

/**
 * Mirrors the narration bar in the packaged player: plays the slide voiceover and falls back
 * to a visible play button when the browser blocks audible autoplay.
 */
export const NarrationPlayer: React.FC<Props> = ({ narration, pageKey }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setIsBlocked(false);
    if (!narration?.audioUrl) return;

    const audio = new Audio(narration.audioUrl);
    audioRef.current = audio;
    audio.onplay = () => setIsPlaying(true);
    audio.onpause = () => setIsPlaying(false);
    audio.onended = () => setIsPlaying(false);

    if (narration.autoPlay !== false) {
      audio.play().catch(() => setIsBlocked(true));
    }

    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, [pageKey, narration?.audioUrl, narration?.autoPlay]);

  if (!narration?.audioUrl) return null;

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    setIsBlocked(false);
    if (audio.paused) {
      audio.play().catch(() => setIsBlocked(true));
    } else {
      audio.pause();
    }
  };

  return (
    <div className="absolute left-4 bottom-4 flex items-center gap-2 max-w-[70%] rounded-full bg-slate-900/90 border border-slate-700 shadow-xl pl-1.5 pr-3 py-1.5 text-[11px] text-slate-200 z-30">
      <button
        onClick={toggle}
        title={isPlaying ? 'Pause narration' : 'Play narration'}
        aria-label={isPlaying ? 'Pause narration' : 'Play narration'}
        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white transition-colors cursor-pointer ${
          isBlocked ? 'bg-amber-600 hover:bg-amber-500 animate-pulse' : 'bg-cyan-600 hover:bg-cyan-500'
        }`}
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
      </button>
      <Volume2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
      <span className="truncate">{narration.name || 'Slide narration'}</span>
    </div>
  );
};
