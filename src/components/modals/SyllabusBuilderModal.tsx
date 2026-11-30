import React, { useEffect, useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import { extractPdfText } from '../../services/pdfImportService';
import {
  FlatSyllabusTopic,
  SyllabusOutline,
  buildSlidePagesForTopics,
  flattenOutlineTopics,
  generateSlideForTopic,
  generateSyllabusOutline,
} from '../../services/syllabusService';
import { GeneratedCourseSlide } from '../../services/aiService';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';

type Step = 'source' | 'outline' | 'build';
type Notice = { kind: 'error' | 'info'; message: string } | null;

const STEPS: { id: Step; label: string }[] = [
  { id: 'source', label: 'Syllabus' },
  { id: 'outline', label: 'Outline' },
  { id: 'build', label: 'Slides' },
];

export const SyllabusBuilderModal: React.FC = () => {
  const {
    isSyllabusBuilderOpen,
    setIsSyllabusBuilderOpen,
    course,
    syllabusDraft,
    setSyllabusDraft,
    openAiPalette,
    importSlides,
    updateManifest,
  } = useCourseStore();

  const [step, setStep] = useState<Step>('source');
  const [syllabusText, setSyllabusText] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [outline, setOutline] = useState<SyllabusOutline | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [quizOnModuleEnd, setQuizOnModuleEnd] = useState(true);
  const [applyTitle, setApplyTitle] = useState(true);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, current: '' });
  const [fallbackCount, setFallbackCount] = useState(0);
  const [addedSlides, setAddedSlides] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const cancelRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef(syllabusDraft);
  draftRef.current = syllabusDraft;

  const rememberDraft = (next: { text: string; title: string }) => {
    setSyllabusDraft(next);
  };

  useEffect(() => {
    if (!isSyllabusBuilderOpen) return;
    const draft = draftRef.current;
    setStep('source');
    setSyllabusText(draft.text);
    setCourseTitle(draft.title);
    setOutline(null);
    setSelected(new Set());
    setNotice(null);
    setProgress({ done: 0, total: 0, current: '' });
    setFallbackCount(0);
    setAddedSlides(0);
    setApplyTitle(true);
    setQuizOnModuleEnd(true);
  }, [isSyllabusBuilderOpen]);

  if (!isSyllabusBuilderOpen) return null;

  const flatTopics: FlatSyllabusTopic[] = outline ? flattenOutlineTopics(outline) : [];
  const selectedTopics = flatTopics.filter((entry) => selected.has(entry.key));

  const toggleTopic = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleModule = (moduleIndex: number) => {
    const keys = flatTopics.filter((entry) => entry.moduleIndex === moduleIndex).map((entry) => entry.key);
    const allSelected = keys.every((key) => selected.has(key));
    setSelected((prev) => {
      const next = new Set(prev);
      keys.forEach((key) => (allSelected ? next.delete(key) : next.add(key)));
      return next;
    });
  };

  const handlePdf = async (file: File | undefined) => {
    if (!file) return;
    setPdfBusy(true);
    setNotice(null);
    try {
      const result = await extractPdfText(await file.arrayBuffer());
      if (!result.text.trim()) {
        setNotice({ kind: 'error', message: 'That PDF has no text layer (scanned pages).' });
      } else {
        setSyllabusText((prev) => (prev.trim() ? `${prev.trim()}\n\n${result.text}` : result.text));
        setNotice({
          kind: 'info',
          message: `Extracted ${result.text.length.toLocaleString()} characters from ${result.totalPages} page${
            result.totalPages === 1 ? '' : 's'
          }.`,
        });
      }
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? `Could not read that PDF: ${error.message}` : 'Could not read that PDF.',
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const handleAnalyse = async () => {
    if (!syllabusText.trim()) return;
    setIsAnalysing(true);
    setNotice(null);
    try {
      const result = await generateSyllabusOutline(syllabusText, { courseTitle });
      if (!result.outline) {
        setNotice({ kind: 'error', message: result.error || 'Could not read an outline from that text.' });
        return;
      }
      setOutline(result.outline);
      setCourseTitle((prev) => prev.trim() || result.outline!.courseTitle);
      setSelected(new Set(flattenOutlineTopics(result.outline).map((entry) => entry.key)));
      setStep('outline');
      if (result.usedFallback) {
        setNotice({
          kind: 'info',
          message: result.error
            ? `Built the outline offline (${result.error}). Review it, then generate.`
            : 'Built the outline offline from headings — review before generating.',
        });
      } else {
        setNotice({
          kind: 'info',
          message: `${result.providerLabel} mapped ${result.outline.modules.length} module(s). Review the outline.`,
        });
      }
    } finally {
      setIsAnalysing(false);
    }
  };

  const handleBuild = async () => {
    if (!outline || selectedTopics.length === 0) return;
    cancelRef.current = false;
    setIsBuilding(true);
    setFallbackCount(0);
    setAddedSlides(0);
    setProgress({ done: 0, total: selectedTopics.length, current: selectedTopics[0]?.topic.title ?? '' });

    const slides = new Map<string, GeneratedCourseSlide>();
    let fallbacks = 0;
    let providerLabel = '';

    for (let index = 0; index < selectedTopics.length; index++) {
      if (cancelRef.current) break;
      const entry = selectedTopics[index];
      setProgress({ done: index, total: selectedTopics.length, current: entry.topic.title });
      const module = outline.modules[entry.moduleIndex];
      const result = await generateSlideForTopic(module, entry.topic, {
        courseTitle,
        includeQuiz: quizOnModuleEnd && entry.isModuleLast,
      });
      if (result.usedFallback) fallbacks += 1;
      else providerLabel = result.providerLabel;
      if (result.slide) slides.set(entry.key, result.slide);
      setProgress({ done: index + 1, total: selectedTopics.length, current: entry.topic.title });
      setFallbackCount(fallbacks);
    }

    const pages = buildSlidePagesForTopics(
      selectedTopics.filter((entry) => slides.has(entry.key)),
      slides
    );
    if (pages.length > 0) {
      importSlides(pages, 'append');
      setAddedSlides(pages.length);
      if (applyTitle && courseTitle.trim()) {
        updateManifest({
          title: courseTitle.trim(),
          description:
            outline.description || course.description || `Course built from a syllabus (${pages.length} slides).`,
        });
      }
      setNotice({
        kind: 'info',
        message:
          fallbacks > 0
            ? `Added ${pages.length} slide(s); ${fallbacks} used the offline skeleton because the model failed.`
            : `Added ${pages.length} slide(s) with ${providerLabel || 'the configured provider'}.`,
      });
    } else {
      setNotice({ kind: 'error', message: 'No slides were generated.' });
    }

    setIsBuilding(false);
    setProgress({ done: 0, total: 0, current: '' });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="h-16 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-linear-to-tr from-violet-600 to-fuchsia-500 flex items-center justify-center text-white shadow-md shadow-violet-500/20">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">Build a course from a syllabus</h3>
              <p className="text-[11px] text-slate-400">
                Outline first, slides second — each module keeps its structure
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsSyllabusBuilderOpen(false)}
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-6 pt-3 text-[11px]">
          {STEPS.map((entry, index) => {
            const activeIndex = STEPS.findIndex((s) => s.id === step);
            const isDone = index < activeIndex;
            const isActive = entry.id === step;
            return (
              <React.Fragment key={entry.id}>
                <span
                  className={`px-2 py-0.5 rounded-full border ${
                    isActive
                      ? 'border-violet-500/60 bg-violet-500/15 text-violet-200'
                      : isDone
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-700 text-slate-500'
                  }`}
                >
                  {index + 1}. {entry.label}
                </span>
                {index < STEPS.length - 1 && <span className="text-slate-700">→</span>}
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {notice && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                notice.kind === 'error'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-sky-500/40 bg-sky-500/10 text-sky-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="min-w-0 flex-1">{notice.message}</span>
              {/requires an API key|Configure a provider|provider/i.test(notice.message) && (
                <button
                  onClick={() => {
                    rememberDraft({ text: syllabusText, title: courseTitle });
                    setIsSyllabusBuilderOpen(false);
                    openAiPalette('settings');
                  }}
                  className="shrink-0 px-2 py-1 rounded-md border border-current/40 font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                  title="Your syllabus is kept — add a Gemini/DeepSeek/OpenAI key or pick a local model"
                >
                  Set up AI provider
                </button>
              )}
            </div>
          )}

          {step === 'source' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Course title</span>
                  <input
                    type="text"
                    value={courseTitle}
                    onChange={(e) => {
                      setCourseTitle(e.target.value);
                      rememberDraft({ text: syllabusText, title: e.target.value });
                    }}
                    placeholder="e.g. Hand Tools & Measuring Instruments"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-violet-500"
                  />
                </label>
                <div className="flex items-end gap-2">
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={pdfBusy}
                    className="flex-1 px-2.5 py-2 rounded-lg border border-slate-700 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    Load syllabus PDF
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      void handlePdf(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <label className="block">
                <span className="block text-[11px] font-medium text-slate-400 mb-1.5">
                  Paste the syllabus — modules, topics, learning outcomes
                </span>
                <textarea
                  value={syllabusText}
                  onChange={(e) => {
                    setSyllabusText(e.target.value);
                    rememberDraft({ text: e.target.value, title: courseTitle });
                  }}
                  rows={14}
                  placeholder={'Module 1: Hand Tools\n- Identify measuring, testing and holding tools\n- Safe use of hacksaws and files\n\nModule 2: Measuring Instruments\n...'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-[11px] leading-relaxed text-slate-200 outline-none focus:border-violet-500 resize-none font-mono"
                />
              </label>
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>{syllabusText.trim().length.toLocaleString()} characters</span>
                <span>Long syllabi are truncated to 20,000 characters for the outline pass.</span>
              </div>
            </>
          )}

          {step === 'outline' && outline && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-300">
                  <span className="font-semibold">{outline.courseTitle}</span>
                  <span className="text-slate-500">
                    {' '}
                    · {outline.modules.length} module(s) · {flatTopics.length} topic(s) ·{' '}
                    {selectedTopics.length} selected
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <button
                    onClick={() => setSelected(new Set(flatTopics.map((entry) => entry.key)))}
                    className="text-violet-300 hover:text-violet-200 cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    onClick={() => setSelected(new Set())}
                    className="text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {outline.modules.map((module, moduleIndex) => {
                  const moduleTopics = flatTopics.filter((entry) => entry.moduleIndex === moduleIndex);
                  const allSelected = moduleTopics.every((entry) => selected.has(entry.key));
                  return (
                    <div key={`${module.title}-${moduleIndex}`} className="rounded-lg border border-slate-700/80 bg-slate-950/40">
                      <button
                        onClick={() => toggleModule(moduleIndex)}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            allSelected ? 'bg-violet-500 border-violet-400 text-slate-950' : 'border-slate-600'
                          }`}
                        >
                          {allSelected && <CheckCircle2 className="w-3 h-3" />}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-200 truncate">{module.title}</span>
                        <span className="text-[10px] text-slate-500 shrink-0">{moduleTopics.length} topic(s)</span>
                      </button>
                      <div className="px-3 pb-2 space-y-1">
                        {moduleTopics.map((entry) => (
                          <button
                            key={entry.key}
                            onClick={() => toggleTopic(entry.key)}
                            className="w-full flex items-start gap-2 px-1.5 py-1 rounded text-left hover:bg-slate-800/60 cursor-pointer"
                          >
                            <span
                              className={`mt-0.5 w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                                selected.has(entry.key)
                                  ? 'bg-violet-500 border-violet-400 text-slate-950'
                                  : 'border-slate-600'
                              }`}
                            >
                              {selected.has(entry.key) && <CheckCircle2 className="w-2.5 h-2.5" />}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[11px] text-slate-300 truncate">{entry.topic.title}</span>
                              {(entry.topic.summary || entry.topic.objectives.length > 0) && (
                                <span className="block text-[10px] text-slate-500 truncate">
                                  {entry.topic.summary || entry.topic.objectives.join(' · ')}
                                </span>
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quizOnModuleEnd}
                    onChange={(e) => setQuizOnModuleEnd(e.target.checked)}
                    className="accent-violet-500 cursor-pointer"
                  />
                  Add a scored quiz to each module&rsquo;s last topic
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyTitle}
                    onChange={(e) => setApplyTitle(e.target.checked)}
                    className="accent-violet-500 cursor-pointer"
                  />
                  Use this course title
                </label>
              </div>
            </>
          )}

          {step === 'build' && (
            <div className="space-y-3">
              {isBuilding && (
                <>
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                      Writing {progress.current || 'slide'}…
                    </span>
                    <span className="tabular-nums text-slate-400">
                      {progress.done}/{progress.total}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-linear-to-r from-violet-500 to-fuchsia-400 transition-all"
                      style={{
                        width: `${progress.total ? Math.max(4, (progress.done / progress.total) * 100) : 4}%`,
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {fallbackCount > 0
                      ? `${fallbackCount} slide(s) fell back to the offline skeleton.`
                      : 'Each slide is one model call, so longer outlines take proportionally longer.'}
                  </p>
                  <button
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    Stop after this slide
                  </button>
                </>
              )}

              {!isBuilding && addedSlides > 0 && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-3 text-[11px] text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {addedSlides} slide(s) added to the course. Undo with Ctrl+Z if the outline was off, then
                    adjust the selection and build again.
                  </span>
                </div>
              )}

              {!isBuilding && addedSlides === 0 && (
                <div className="rounded-lg border border-slate-700 bg-slate-950/40 px-3 py-3 text-[11px] text-slate-300 flex items-start gap-2">
                  <FileText className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                  <span>
                    {selectedTopics.length} topic(s) ready to write. Nothing is added until every selected topic
                    has been processed.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="h-16 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between px-6 gap-3 shrink-0">
          <div className="text-[11px] text-slate-400 truncate">
            {step === 'source' && 'Paste or upload the syllabus, then analyse it into modules.'}
            {step === 'outline' && 'Untick anything you do not want as a slide.'}
            {step === 'build' && 'Slides are appended after the existing ones, in syllabus order.'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsSyllabusBuilderOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              {addedSlides > 0 ? 'Done' : 'Cancel'}
            </button>

            {step === 'source' && (
              <button
                onClick={() => void handleAnalyse()}
                disabled={!syllabusText.trim() || isAnalysing}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  !syllabusText.trim() || isAnalysing
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-linear-to-r from-violet-600 to-fuchsia-500 text-white hover:from-violet-500 hover:to-fuchsia-400 cursor-pointer'
                }`}
              >
                {isAnalysing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analysing…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" /> Build outline
                  </>
                )}
              </button>
            )}

            {step === 'outline' && (
              <>
                <button
                  onClick={() => setStep('source')}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={() => {
                    setStep('build');
                    void handleBuild();
                  }}
                  disabled={selectedTopics.length === 0 || isBuilding}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    selectedTopics.length === 0
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-linear-to-r from-violet-600 to-fuchsia-500 text-white hover:from-violet-500 hover:to-fuchsia-400 cursor-pointer'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" /> Generate {selectedTopics.length} slide
                  {selectedTopics.length === 1 ? '' : 's'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
