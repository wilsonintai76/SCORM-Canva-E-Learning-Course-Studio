import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import {
  DEFAULT_NARRATION_VOICE,
  planNarration,
  voiceLabel,
  type NarrationPlan,
} from '../../audio/narration';
import {
  generateNarration,
  isNarrationAvailable,
  loadNarrationVoices,
  type NarrationVoice,
} from '../../services/narrationService';
import { AlertTriangle, AudioLines, Check, Loader2, Mic, Square, X } from 'lucide-react';

const MAX_CONSECUTIVE_FAILURES = 2;
const CHARS_PER_SECOND = 15;

type RunState =
  | { status: 'idle' }
  | { status: 'running'; done: number; total: number; title: string }
  | { status: 'done'; done: number; failed: number; stopped: boolean };

function groupVoices(voices: NarrationVoice[]): { locale: string; items: NarrationVoice[] }[] {
  const groups = new Map<string, NarrationVoice[]>();
  for (const voice of voices) {
    const list = groups.get(voice.locale) ?? [];
    list.push(voice);
    groups.set(voice.locale, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([locale, items]) => ({ locale, items }));
}

export const NarrationModal: React.FC = () => {
  const {
    isNarrationOpen,
    closeNarration,
    course,
    updateManifest,
    beginNarrationBatch,
    endNarrationBatch,
    applyPageNarration,
  } = useCourseStore();

  const [voices, setVoices] = useState<NarrationVoice[]>([]);
  const [voiceError, setVoiceError] = useState('');
  const [isLoadingVoices, setIsLoadingVoices] = useState(false);
  const [voice, setVoice] = useState(course.narrationVoice || DEFAULT_NARRATION_VOICE);
  const [applyToAll, setApplyToAll] = useState(true);
  const [overwrite, setOverwrite] = useState(true);
  const [run, setRun] = useState<RunState>({ status: 'idle' });
  const [failures, setFailures] = useState<string[]>([]);
  const stopRef = useRef(false);

  const available = isNarrationAvailable();

  useEffect(() => {
    if (!isNarrationOpen || !available) return;
    let cancelled = false;
    setIsLoadingVoices(true);
    loadNarrationVoices()
      .then((list) => {
        if (!cancelled) setVoices(list);
      })
      .catch((error: unknown) => {
        if (!cancelled) setVoiceError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingVoices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isNarrationOpen, available]);

  useEffect(() => {
    if (isNarrationOpen) {
      setRun({ status: 'idle' });
      setFailures([]);
      stopRef.current = false;
      setVoice(course.narrationVoice || DEFAULT_NARRATION_VOICE);
    }
    // Only reset when the dialog opens, not on every course mutation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNarrationOpen]);

  const groups = useMemo(() => groupVoices(voices), [voices]);

  const preview = useMemo(() => {
    const { plan, skipped } = planNarration(course.pages, voice);
    const voiced = plan.map((entry) => ({ ...entry, voice: applyToAll ? voice : entry.voice }));
    const targets = voiced.filter((entry) => overwrite || !course.pages[entry.pageIndex]?.audioNarration);
    const characters = targets.reduce((sum, entry) => sum + entry.script.length, 0);
    const alreadyNarrated = plan.filter((entry) => course.pages[entry.pageIndex]?.audioNarration).length;
    return {
      skipped,
      alreadyNarrated,
      targets,
      seconds: Math.round(characters / CHARS_PER_SECOND),
    };
  }, [course.pages, voice, applyToAll, overwrite]);

  if (!isNarrationOpen) return null;

  const isRunning = run.status === 'running';

  const handleGenerate = async () => {
    const items = preview.targets;
    if (items.length === 0) return;

    stopRef.current = false;
    setFailures([]);
    updateManifest({ narrationVoice: voice });
    beginNarrationBatch();

    let done = 0;
    let failed = 0;
    let consecutiveFailures = 0;
    let stopped = false;

    for (const [index, item] of items.entries()) {
      if (stopRef.current) {
        stopped = true;
        break;
      }
      setRun({ status: 'running', done: index, total: items.length, title: item.title });

      const planned: NarrationPlan = {
        pageId: item.pageId,
        pageIndex: item.pageIndex,
        title: item.title,
        voice: item.voice,
        script: item.script,
      };

      try {
        const narration = await generateNarration(planned);
        applyPageNarration(item.pageId, narration, applyToAll ? item.voice : undefined);
        done += 1;
        consecutiveFailures = 0;
      } catch (error) {
        failed += 1;
        consecutiveFailures += 1;
        const message = error instanceof Error ? error.message : String(error);
        setFailures((prev) => [...prev.slice(-4), `Slide ${item.pageIndex + 1}: ${message}`]);
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          setFailures((prev) => [...prev, 'Stopped after repeated failures — check your connection.']);
          stopped = true;
          break;
        }
      }
    }

    endNarrationBatch();
    setRun({ status: 'done', done, failed, stopped });
  };

  const characterCount = preview.targets.reduce((sum, item) => sum + item.script.length, 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="h-16 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-linear-to-tr from-cyan-600 to-blue-500 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">Narrate slides with a voice</h3>
              <p className="text-[11px] text-slate-400">
                Reads each slide&apos;s speaker notes and saves the audio in the course
              </p>
            </div>
          </div>
          <button
            onClick={closeNarration}
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {!available && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Voice generation runs in the desktop app. You are in a browser tab, so the voice service is not
                reachable — open the installed app to narrate slides.
              </span>
            </div>
          )}

          {voiceError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{voiceError}</span>
            </div>
          )}

          <label className="block">
            <span className="block text-[11px] font-medium text-slate-400 mb-1.5">
              Voice {isLoadingVoices && <span className="text-slate-500">(loading voices…)</span>}
            </span>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              disabled={isRunning || voices.length === 0}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-cyan-500 cursor-pointer disabled:opacity-60"
            >
              {groups.map((group) => (
                <optgroup key={group.locale} label={group.locale}>
                  {group.items.map((item) => (
                    <option key={item.shortName} value={item.shortName}>
                      {voiceLabel(item.shortName, item.gender)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <div className="space-y-2">
            <label className="flex items-start gap-2 rounded-lg border border-slate-700/80 bg-slate-950/50 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToAll}
                onChange={(e) => setApplyToAll(e.target.checked)}
                disabled={isRunning}
                className="mt-0.5 accent-cyan-500 cursor-pointer"
              />
              <span className="text-[11px] text-slate-300">
                Use this voice for every slide
                <span className="block text-[10px] text-slate-500">
                  Turn off to keep each slide&apos;s own voice chosen in the inspector.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-lg border border-slate-700/80 bg-slate-950/50 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={overwrite}
                onChange={(e) => setOverwrite(e.target.checked)}
                disabled={isRunning}
                className="mt-0.5 accent-cyan-500 cursor-pointer"
              />
              <span className="text-[11px] text-slate-300">
                Re-record slides that already have audio
                <span className="block text-[10px] text-slate-500">
                  {preview.alreadyNarrated} slide{preview.alreadyNarrated === 1 ? '' : 's'} already narrated.
                </span>
              </span>
            </label>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 space-y-1">
            <div className="flex items-center gap-2 text-[11px] text-slate-300 font-medium">
              <AudioLines className="w-3.5 h-3.5 text-cyan-400" />
              {preview.targets.length} slide{preview.targets.length === 1 ? '' : 's'} will be narrated
              {characterCount > 0 && (
                <span className="text-slate-500">
                  · {characterCount.toLocaleString()} characters · ~
                  {Math.max(1, Math.round(preview.seconds / 60))} min of audio
                </span>
              )}
            </div>
            {preview.skipped.length > 0 && (
              <p className="text-[10px] text-slate-500">
                Skipped {preview.skipped.length} slide{preview.skipped.length === 1 ? '' : 's'} without speaker
                notes: {preview.skipped.slice(0, 6).map((entry) => entry.title || `Slide ${entry.pageIndex + 1}`).join(', ')}
                {preview.skipped.length > 6 ? '…' : ''}
              </p>
            )}
          </div>

          {run.status === 'running' && (
            <div className="space-y-1.5">
              <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-linear-to-r from-cyan-500 to-blue-400 transition-all"
                  style={{ width: `${run.total === 0 ? 0 : Math.round((run.done / run.total) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">
                {run.done} of {run.total} — now reading “{run.title || 'Untitled slide'}”
              </p>
            </div>
          )}

          {run.status === 'done' && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Narrated {run.done} slide{run.done === 1 ? '' : 's'}
                {run.failed > 0 ? `, ${run.failed} failed` : ''}
                {run.stopped ? ' — run stopped early' : ''}. Undo with Ctrl+Z if this is not what you wanted.
              </span>
            </div>
          )}

          {failures.length > 0 && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2 space-y-0.5">
              {failures.map((failure, index) => (
                <p key={index} className="text-[10px] text-rose-300">
                  {failure}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="h-16 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between px-6 gap-3 shrink-0">
          <span className="text-[11px] text-slate-400">
            Audio is bundled into the SCORM package, so learners hear it offline
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {isRunning ? (
              <button
                onClick={() => {
                  stopRef.current = true;
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Square className="w-3 h-3 fill-white" /> Stop
              </button>
            ) : (
              <button
                onClick={closeNarration}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            )}
            <button
              onClick={handleGenerate}
              disabled={!available || isRunning || preview.targets.length === 0}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                !available || isRunning || preview.targets.length === 0
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-linear-to-r from-cyan-600 to-blue-500 text-white hover:from-cyan-500 hover:to-blue-400 cursor-pointer'
              }`}
            >
              {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
              {isRunning ? 'Generating…' : `Narrate ${preview.targets.length} slide${preview.targets.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
