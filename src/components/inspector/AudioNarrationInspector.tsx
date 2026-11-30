import React, { useEffect, useRef, useState } from 'react';
import { Page, AudioNarration } from '../../types/schema';
import { addMediaBlob } from '../../media/mediaStore';
import { narrationScriptFor, resolveNarrationVoice, voiceLabel } from '../../audio/narration';
import {
  analyseAudio,
  generateNarration,
  isNarrationAvailable,
  loadNarrationVoices,
  type NarrationVoice,
} from '../../services/narrationService';
import { Mic, Square, Play, Pause, Trash2, Upload, Volume2, Sparkles, AlertTriangle, Loader2 } from 'lucide-react';

interface Props {
  page: Page;
  onUpdatePage: (updates: Partial<Page>) => void;
}

const PLACEHOLDER_WAVEFORM = [40, 70, 50, 90, 60, 80, 100, 45, 75, 95, 35, 65, 85, 55, 70, 90];

export const AudioNarrationInspector: React.FC<Props> = ({ page, onUpdatePage }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voices, setVoices] = useState<NarrationVoice[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const narration: AudioNarration | undefined = page.audioNarration;
  const script = narrationScriptFor(page);
  const selectedVoice = resolveNarrationVoice(page);
  const ttsAvailable = isNarrationAvailable();

  useEffect(() => {
    if (!ttsAvailable) return;
    let cancelled = false;
    loadNarrationVoices()
      .then((list) => {
        if (!cancelled) setVoices(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [ttsAvailable]);

  const describeAudio = async (blob: Blob, fallbackSeconds: number) => {
    const analysis = await analyseAudio(blob);
    return {
      duration: analysis.duration || fallbackSeconds,
      waveform: analysis.waveform.length > 0 ? analysis.waveform : undefined,
    };
  };

  const startRecording = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        void (async () => {
          const media = await addMediaBlob(audioBlob);
          const described = await describeAudio(audioBlob, recordingSeconds || 5);
          onUpdatePage({
            audioNarration: {
              audioUrl: media.url,
              name: `SlideVoiceover_${Date.now()}.webm`,
              duration: described.duration,
              waveform: described.waveform,
              autoPlay: true,
              source: 'recording',
            },
          });
        })();
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError('No microphone available. Upload an audio file instead, or generate narration from the notes.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError('');

    void (async () => {
      const media = await addMediaBlob(file);
      const described = await describeAudio(file, 12);
      onUpdatePage({
        audioNarration: {
          audioUrl: media.url,
          name: file.name,
          duration: described.duration,
          waveform: described.waveform,
          autoPlay: true,
          source: 'upload',
        },
      });
    })();
  };

  const handleGenerate = async () => {
    if (!script) return;
    setError('');
    setIsGenerating(true);
    try {
      const generated = await generateNarration({
        pageId: page.id,
        pageIndex: 0,
        title: page.title,
        voice: selectedVoice,
        script,
      });
      onUpdatePage({
        audioNarration: {
          ...generated,
          name: `Narration_${page.title.replace(/\s+/g, '_') || 'slide'}.mp3`,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRemoveNarration = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    onUpdatePage({ audioNarration: undefined });
  };

  const togglePlayback = () => {
    if (!narration?.audioUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(narration.audioUrl);
      audioRef.current.onended = () => setIsPlaying(false);
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      void audioRef.current.play().catch(() => {
        setError('The browser blocked playback. Click play again to hear the narration.');
      });
      setIsPlaying(true);
    }
  };

  const waveform = narration?.waveform?.length ? narration.waveform : PLACEHOLDER_WAVEFORM;

  return (
    <div className="space-y-3 pt-3 border-t border-slate-800 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Volume2 className="w-4 h-4 text-cyan-400" />
          <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
            Audio Narration &amp; Voiceover
          </span>
        </div>
        {narration && (
          <span className="text-[10px] text-emerald-400 bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-800">
            Attached
          </span>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[10px] text-amber-200">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider">Read the notes</span>
          <span className="text-[10px] text-slate-500">
            {script ? `${script.length.toLocaleString()} characters` : 'No speaker notes'}
          </span>
        </div>

        <select
          value={selectedVoice}
          onChange={(e) => onUpdatePage({ narrationVoice: e.target.value })}
          disabled={!ttsAvailable || isGenerating || voices.length === 0}
          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-cyan-500 cursor-pointer disabled:opacity-60"
        >
          {voices.length === 0 && <option value={selectedVoice}>{selectedVoice}</option>}
          {voices.map((voice) => (
            <option key={voice.shortName} value={voice.shortName}>
              {voiceLabel(voice.shortName, voice.gender)}
            </option>
          ))}
        </select>

        <button
          onClick={handleGenerate}
          disabled={!ttsAvailable || isGenerating || !script}
          className={`w-full py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 font-medium transition-colors ${
            !ttsAvailable || isGenerating || !script
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
              : 'bg-linear-to-r from-cyan-600 to-blue-500 text-white hover:from-cyan-500 hover:to-blue-400 cursor-pointer'
          }`}
          title={
            !ttsAvailable
              ? 'Only available in the desktop app'
              : !script
                ? 'Write speaker notes first — they are the narration script'
                : `Generate narration with ${selectedVoice}`
          }
        >
          {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {isGenerating ? 'Generating voice…' : 'Generate narration from notes'}
        </button>

        {!ttsAvailable && (
          <p className="text-[10px] text-slate-500">
            Voice generation runs in the desktop app, where the neural voice service is reachable.
          </p>
        )}
        {ttsAvailable && !script && (
          <p className="text-[10px] text-slate-500">Add speaker notes to this slide to use it as the script.</p>
        )}
      </div>

      {!narration ? (
        <div className="grid grid-cols-2 gap-2">
          {!isRecording ? (
            <button
              onClick={startRecording}
              className="py-2 px-3 bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 rounded-lg flex items-center justify-center gap-1.5 font-medium transition-colors cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-red-400" />
              <span>Record Voice</span>
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="py-2 px-3 bg-red-600 hover:bg-red-500 text-white rounded-lg flex items-center justify-center gap-1.5 font-bold transition-all animate-pulse cursor-pointer shadow-lg shadow-red-600/30"
            >
              <Square className="w-3 h-3 fill-white" />
              <span>Stop ({recordingSeconds}s)</span>
            </button>
          )}

          <label className="py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-lg flex items-center justify-center gap-1.5 font-medium transition-colors cursor-pointer text-center">
            <Upload className="w-3.5 h-3.5 text-blue-400" />
            <span>Upload Audio</span>
            <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      ) : (
        <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="truncate max-w-42.5">
              <div className="font-semibold text-slate-200 truncate text-[11px]">
                {narration.name || 'Slide Audio'}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                ~{narration.duration || 5}s
                {narration.voice ? ` · ${narration.voice.replace(/Neural$/, '')}` : ''}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={togglePlayback}
                title={isPlaying ? 'Pause' : 'Play Audio'}
                className="p-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 rounded border border-blue-500/40 transition-colors cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={handleRemoveNarration}
                title="Remove Voiceover"
                className="p-1.5 bg-slate-800 hover:bg-red-950 text-slate-400 hover:text-red-400 rounded transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="h-9 bg-slate-900 rounded-lg p-1.5 flex items-end gap-0.5 border border-slate-800/80 overflow-hidden">
            {waveform.map((height, idx) => (
              <div
                key={idx}
                className="flex-1 bg-linear-to-t from-cyan-600 to-blue-400 rounded-t-[1px] transition-all"
                style={{
                  height: `${height}%`,
                  opacity: isPlaying ? 0.9 : 0.6,
                }}
              />
            ))}
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-slate-400 hover:text-slate-300 text-[11px]">
            <input
              type="checkbox"
              checked={narration.autoPlay ?? true}
              onChange={(e) =>
                onUpdatePage({
                  audioNarration: { ...narration, autoPlay: e.target.checked },
                })
              }
              className="accent-blue-500 rounded cursor-pointer"
            />
            <span>Play automatically when the slide opens</span>
          </label>
        </div>
      )}

      {narration && (
        <p className="text-[10px] text-slate-500">
          Packaged into the SCORM course, so learners hear it offline. Ctrl+Z removes it.
        </p>
      )}
    </div>
  );
};
