import React, { useEffect, useMemo, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import {
  generateCourseWithAi,
  generateQuizWithAi,
  AiGenerationResult,
  AiQuizGenerationResult,
} from '../../services/aiService';
import { loadAiSettings, providerInfo } from '../../services/aiSettings';
import { Sparkles, X, Wand2, HelpCircle, BookOpen, Check, Settings2, TriangleAlert, ArrowLeft } from 'lucide-react';
import { AiSettingsPanel } from './AiSettingsPanel';

const SUGGESTED_TOPICS = [
  'HIPAA Compliance for Healthcare Workers',
  'Remote Work Cybersecurity & Zero Trust',
  'Conflict De-escalation & Active Listening',
  'Generative AI Safety & Ethics in Business',
  'Workplace Diversity & Micro-Aggression Awareness',
];

const QUIZ_SUGGESTIONS = [
  'Key Takeaways & Core Concepts',
  'Scenario-Based Decision Making',
  'Common Pitfalls & Mistakes',
  'Compliance & Standard Procedures',
];

export const AiPalette: React.FC = () => {
  const {
    isAiPaletteOpen,
    setIsAiPaletteOpen,
    aiPaletteTab,
    loadCourse,
    addQuizNode,
    currentPage,
    activePageIndex,
  } = useCourseStore();

  const [activeTab, setActiveTab] = useState<'course' | 'quiz' | 'settings'>('course');
  const [topic, setTopic] = useState('');
  const [slideCount, setSlideCount] = useState(4);
  const [quizTopic, setQuizTopic] = useState('');
  const [quizType, setQuizType] = useState<'single' | 'multiple' | 'true-false'>('single');
  const [useSlideContext, setUseSlideContext] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; message: string } | null>(null);

  // The palette can be opened straight on the provider/key tab from elsewhere in the app.
  useEffect(() => {
    if (isAiPaletteOpen) setActiveTab(aiPaletteTab);
  }, [isAiPaletteOpen, aiPaletteTab]);

  const activeProvider = providerInfo(loadAiSettings().provider);

  const currentSlideTitle = currentPage?.title || `Slide ${activePageIndex + 1}`;
  const currentSlideText = useMemo(() => {
    if (!currentPage?.nodes) return '';
    return currentPage.nodes
      .map((n) => {
        if (n.type === 'text') return n.content;
        if (n.type === 'callout') return `${n.title}: ${n.content}`;
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }, [currentPage]);

  if (!isAiPaletteOpen) return null;

  const handleGenerateCourse = async () => {
    if (!topic.trim()) return;
    setIsGenerating(true);
    setSuccessMsg('');
    setNotice(null);

    try {
      const result: AiGenerationResult = await generateCourseWithAi(topic, slideCount);
      loadCourse(result.course);
      if (result.usedFallback) {
        setNotice({
          kind: 'error',
          message: result.error
            ? `Used the offline template instead of ${activeProvider.label}: ${result.error}`
            : 'Used the offline template. Configure a provider in AI Settings to generate with a model.',
        });
        setSuccessMsg('Offline course template loaded into canvas.');
      } else {
        setSuccessMsg(`Generated with ${result.providerLabel} and loaded into canvas!`);
        setTimeout(() => {
          setIsAiPaletteOpen(false);
          setSuccessMsg('');
        }, 1200);
      }
    } catch (err) {
      console.error('Course generation failed:', err);
      setNotice({ kind: 'error', message: 'Course generation failed. Check AI Settings and try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateQuiz = async () => {
    const finalTopic = quizTopic.trim() || currentSlideTitle || 'Knowledge Check';
    setIsGenerating(true);
    setSuccessMsg('');
    setNotice(null);

    try {
      const result: AiQuizGenerationResult = await generateQuizWithAi({
        topic: finalTopic,
        slideContext: useSlideContext && currentSlideText ? currentSlideText : undefined,
        quizType,
      });

      addQuizNode(result.quiz, { x: 80, y: 60 });

      if (result.usedFallback) {
        setNotice({
          kind: 'error',
          message: result.error
            ? `Used offline quiz template instead of ${activeProvider.label}: ${result.error}`
            : 'Used offline quiz template. Configure a provider in AI Settings to generate with a model.',
        });
        setSuccessMsg('Offline quiz question inserted into active slide.');
      } else {
        setSuccessMsg(`Generated quiz with ${result.providerLabel} and inserted into Slide ${activePageIndex + 1}!`);
        setTimeout(() => {
          setIsAiPaletteOpen(false);
          setSuccessMsg('');
        }, 1200);
      }
    } catch (err) {
      console.error('Quiz generation failed:', err);
      setNotice({ kind: 'error', message: 'Quiz generation failed. Check AI Settings and try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150 select-none">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="h-14 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-linear-to-tr from-indigo-500 to-blue-500 flex items-center justify-center text-white shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">AI Course &amp; Content Palette</h3>
              <p className="text-[11px] text-slate-400">
                {activeProvider.label} · {loadAiSettings().model}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab(activeTab === 'settings' ? 'course' : 'settings')}
              title="AI provider settings (BYOK / local models)"
              className={`p-1.5 rounded-lg transition-colors ${
                activeTab === 'settings'
                  ? 'text-white bg-slate-800'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsAiPaletteOpen(false)}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 p-2 gap-2">
          <button
            onClick={() => setActiveTab('course')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'course'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Generate Full Course</span>
          </button>
          <button
            onClick={() => setActiveTab('quiz')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'quiz'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Instant Quiz Generator</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {activeTab === 'settings' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-100">AI Providers — bring your own key</div>
                  <div className="text-[11px] text-slate-400">
                    Use a cloud key or a local model. Nothing is sent to us.
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('course')}
                  className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Back
                </button>
              </div>
              <AiSettingsPanel />
            </div>
          ) : activeTab === 'course' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  What subject or training topic do you want to teach?
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Workplace Cybersecurity & Phishing Prevention..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleGenerateCourse();
                    }}
                  />
                </div>
              </div>

              {/* Topic chips */}
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-2">
                  Popular E-Learning Topics:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_TOPICS.map((t) => (
                    <button
                      key={t}
                      onClick={() => setTopic(t)}
                      className="px-2.5 py-1 rounded-full border border-slate-800 bg-slate-950 text-slate-300 hover:border-blue-500 hover:text-white text-xs transition-colors"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Slide count */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-slate-300">Course Length</div>
                  <div className="text-[11px] text-slate-400">Slides with interactive evaluation</div>
                </div>
                <div className="flex items-center gap-2">
                  {[3, 4, 5, 6].map((num) => (
                    <button
                      key={num}
                      onClick={() => setSlideCount(num)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                        slideCount === num
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Target Slide Banner */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-400 font-mono text-[10px] font-bold">
                    Slide {activePageIndex + 1}
                  </span>
                  <span className="font-medium text-slate-200 truncate max-w-70">
                    {currentSlideTitle}
                  </span>
                </div>
                {currentSlideText && (
                  <button
                    type="button"
                    onClick={() => setQuizTopic(currentSlideTitle)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 hover:underline cursor-pointer"
                  >
                    Use slide title
                  </button>
                )}
              </div>

              {/* Topic / Prompt input */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  What subject or concept should this question test?
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={quizTopic}
                    onChange={(e) => setQuizTopic(e.target.value)}
                    placeholder={`e.g. Assessing ${currentSlideTitle}...`}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isGenerating) handleGenerateQuiz();
                    }}
                  />
                </div>
              </div>

              {/* Topic suggestions */}
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                  Suggested Question Angles:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUIZ_SUGGESTIONS.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setQuizTopic(sug)}
                      className="px-2.5 py-1 rounded-full border border-slate-800 bg-slate-950 text-slate-300 hover:border-blue-500 hover:text-white text-xs transition-colors cursor-pointer"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question Format & Context options */}
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-300">Question Format</div>
                    <div className="text-[11px] text-slate-400">Interaction &amp; scoring model</div>
                  </div>
                  <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setQuizType('single')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        quizType === 'single'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Single Choice
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuizType('multiple')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        quizType === 'multiple'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Multiple
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuizType('true-false')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        quizType === 'true-false'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      True / False
                    </button>
                  </div>
                </div>

                {/* Slide context checkbox */}
                {currentSlideText && (
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 select-none pt-1">
                    <input
                      type="checkbox"
                      checked={useSlideContext}
                      onChange={(e) => setUseSlideContext(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Supply current slide content as instructional context to the AI</span>
                  </label>
                )}
              </div>
            </div>
          )}

          {notice && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                notice.kind === 'error'
                  ? 'bg-amber-950/70 border-amber-600/50 text-amber-200'
                  : 'bg-slate-950 border-slate-700 text-slate-300'
              }`}
            >
              <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="wrap-break-word">{notice.message}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {activeTab === 'course' ? (
          <div className="h-16 bg-slate-950 border-t border-slate-800 flex items-center justify-end px-6 gap-3">
            <button
              onClick={() => setIsAiPaletteOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              onClick={handleGenerateCourse}
              disabled={isGenerating || !topic.trim()}
              className="px-5 py-2.5 rounded-xl bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/30 transition-all cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              <span>{isGenerating ? 'Generating Slides...' : 'Generate Course'}</span>
            </button>
          </div>
        ) : activeTab === 'quiz' ? (
          <div className="h-16 bg-slate-950 border-t border-slate-800 flex items-center justify-end px-6 gap-3">
            <button
              onClick={() => setIsAiPaletteOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              onClick={handleGenerateQuiz}
              disabled={isGenerating}
              className="px-5 py-2.5 rounded-xl bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/30 transition-all cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              <span>{isGenerating ? 'Generating Quiz...' : 'Generate & Insert Quiz'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
