import React, { useEffect, useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import {
  DEFAULT_QUIZ_CORRECT_FEEDBACK,
  MAX_QUIZ_OPTIONS,
  QuizSlideDraft,
  QuizSlideOptionDraft,
  QuizSlideType,
  buildQuizNodeFromDraft,
  buildQuizValidationInput,
  emptyQuizSlideDraft,
  trueFalseOptions,
} from '../../services/quizSlideBuilder';
import { validateQuizConfig } from '../../utils/quizValidator';
import { AlertTriangle, Check, ListChecks, Plus, Trash2, X } from 'lucide-react';

const TYPE_LABELS: Record<QuizSlideType, string> = {
  single: 'Single answer',
  multiple: 'Multiple answers',
  'true-false': 'True / False',
};

export const QuizFromSlideModal: React.FC = () => {
  const {
    isQuizFromSlideOpen,
    setIsQuizFromSlideOpen,
    quizFromSlidePageIndex,
    convertSlideToQuiz,
    course,
  } = useCourseStore();

  const [pageIndex, setPageIndex] = useState(quizFromSlidePageIndex);
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<QuizSlideDraft>(() => emptyQuizSlideDraft());
  const [keepPageImage, setKeepPageImage] = useState(false);

  const openRef = useRef({ quizFromSlidePageIndex, course });
  openRef.current = { quizFromSlidePageIndex, course };

  useEffect(() => {
    if (!isQuizFromSlideOpen) return;
    const { quizFromSlidePageIndex: targetIndex, course: currentCourse } = openRef.current;
    const page = currentCourse.pages[targetIndex];
    setPageIndex(targetIndex);
    setTitle(page?.title || '');
    setDraft(emptyQuizSlideDraft());
    setKeepPageImage(false);
  }, [isQuizFromSlideOpen]);

  if (!isQuizFromSlideOpen) return null;

  const targetPage = course.pages[pageIndex] ?? course.pages[0];
  const replacedImages = targetPage?.nodes.filter((node) => node.type === 'image').length ?? 0;
  const replacedOthers = (targetPage?.nodes.length ?? 0) - replacedImages;
  const validation = validateQuizConfig(buildQuizValidationInput(draft));

  const updateOption = (index: number, updates: Partial<QuizSlideOptionDraft>) => {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.map((option, i) => (i === index ? { ...option, ...updates } : option)),
    }));
  };

  const markCorrect = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.map((option, i) => ({
        ...option,
        isCorrect: prev.quizType === 'multiple' ? (i === index ? !option.isCorrect : option.isCorrect) : i === index,
      })),
    }));
  };

  const addOption = () => {
    setDraft((prev) =>
      prev.options.length >= MAX_QUIZ_OPTIONS
        ? prev
        : { ...prev, options: [...prev.options, { text: '', isCorrect: false }] }
    );
  };

  const removeOption = (index: number) => {
    setDraft((prev) =>
      prev.options.length <= 2
        ? prev
        : { ...prev, options: prev.options.filter((_, i) => i !== index) }
    );
  };

  const changeType = (quizType: QuizSlideType) => {
    setDraft((prev) => {
      if (quizType === 'true-false') return { ...prev, quizType, options: trueFalseOptions() };
      const wasTrueFalse = prev.quizType === 'true-false';
      return {
        ...prev,
        quizType,
        options: wasTrueFalse ? emptyQuizSlideDraft().options : prev.options,
      };
    });
  };

  const handleConvert = () => {
    if (!validation.isValid || !targetPage) return;
    const quizNode = buildQuizNodeFromDraft(draft, {
      canvasWidth: targetPage.width,
      canvasHeight: targetPage.height,
      themeColor: course.theme?.primaryColor,
    });
    convertSlideToQuiz(pageIndex, quizNode, {
      keepPageImage,
      title: title.trim() || draft.question,
    });
    setIsQuizFromSlideOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="h-16 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-linear-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">Turn this slide into a quiz</h3>
              <p className="text-[11px] text-slate-400">
                Native question — scored in the LMS, unlike an imported picture of a test
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsQuizFromSlideOpen(false)}
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Slide</span>
              <select
                value={pageIndex}
                onChange={(e) => {
                  const nextIndex = Number(e.target.value);
                  setPageIndex(nextIndex);
                  setTitle(course.pages[nextIndex]?.title || '');
                }}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500 cursor-pointer"
              >
                {course.pages.map((page, index) => (
                  <option key={page.id} value={index}>
                    {index + 1}. {page.title || 'Untitled slide'}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Slide title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Self test: measuring tools"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Question</span>
            <textarea
              value={draft.question}
              onChange={(e) => setDraft((prev) => ({ ...prev, question: e.target.value }))}
              rows={2}
              placeholder="Which tool is used to measure thread pitch?"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500 resize-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Answer type</span>
              <select
                value={draft.quizType}
                onChange={(e) => changeType(e.target.value as QuizSlideType)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500 cursor-pointer"
              >
                {(Object.keys(TYPE_LABELS) as QuizSlideType[]).map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Points</span>
              <input
                type="number"
                min={1}
                value={draft.points}
                onChange={(e) => setDraft((prev) => ({ ...prev, points: Number(e.target.value) }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-slate-400">
                Answers {draft.quizType === 'multiple' ? '(mark every correct answer)' : '(mark the correct answer)'}
              </span>
              {draft.quizType !== 'true-false' && (
                <button
                  onClick={addOption}
                  disabled={draft.options.length >= MAX_QUIZ_OPTIONS}
                  className={`text-[11px] font-medium flex items-center gap-1 ${
                    draft.options.length >= MAX_QUIZ_OPTIONS
                      ? 'text-slate-600 cursor-not-allowed'
                      : 'text-emerald-400 hover:text-emerald-300 cursor-pointer'
                  }`}
                >
                  <Plus className="w-3 h-3" /> Add answer
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {draft.options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <button
                    onClick={() => markCorrect(index)}
                    title="Mark as the correct answer"
                    className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center border transition-colors cursor-pointer ${
                      option.isCorrect
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'border-slate-600 text-transparent hover:border-emerald-500'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <input
                    type="text"
                    value={option.text}
                    onChange={(e) => updateOption(index, { text: e.target.value })}
                    readOnly={draft.quizType === 'true-false'}
                    placeholder={`Answer ${String.fromCharCode(65 + index)}`}
                    className={`flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-emerald-500 ${
                      draft.quizType === 'true-false' ? 'opacity-70' : ''
                    }`}
                  />
                  {draft.quizType !== 'true-false' && (
                    <button
                      onClick={() => removeOption(index)}
                      disabled={draft.options.length <= 2}
                      title="Remove answer"
                      className={`p-1 rounded transition-colors ${
                        draft.options.length <= 2
                          ? 'text-slate-700 cursor-not-allowed'
                          : 'text-slate-500 hover:text-rose-400 cursor-pointer'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Feedback when correct</span>
              <input
                type="text"
                value={draft.correctFeedback}
                onChange={(e) => setDraft((prev) => ({ ...prev, correctFeedback: e.target.value }))}
                placeholder={DEFAULT_QUIZ_CORRECT_FEEDBACK}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Feedback when wrong</span>
              <input
                type="text"
                value={draft.incorrectFeedback}
                onChange={(e) => setDraft((prev) => ({ ...prev, incorrectFeedback: e.target.value }))}
                placeholder="Review this topic and try again."
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-[11px] font-medium text-slate-400 mb-1.5">Explanation (optional)</span>
            <input
              type="text"
              value={draft.explanation}
              onChange={(e) => setDraft((prev) => ({ ...prev, explanation: e.target.value }))}
              placeholder="Shown after answering — one sentence on why."
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500"
            />
          </label>

          <label className="flex items-start gap-2 rounded-lg border border-slate-700/80 bg-slate-950/50 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={keepPageImage}
              onChange={(e) => setKeepPageImage(e.target.checked)}
              className="mt-0.5 accent-emerald-500 cursor-pointer"
            />
            <span className="text-[11px] text-slate-300">
              Keep the page picture behind the question
              <span className="block text-[10px] text-slate-500">
                Useful for diagrams — avoid it when the picture already shows the answers.
              </span>
            </span>
          </label>

          {replacedImages + replacedOthers > 0 && (
            <p className="text-[10px] text-slate-500">
              Replaces {replacedImages} picture{replacedImages === 1 ? '' : 's'}
              {replacedOthers > 0 ? ` and ${replacedOthers} other element${replacedOthers === 1 ? '' : 's'}` : ''} on
              slide {pageIndex + 1} — undoable with Ctrl+Z.
            </p>
          )}

          {!validation.isValid && validation.errors.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validation.errors[0].message}</span>
            </div>
          )}
        </div>

        <div className="h-16 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between px-6 gap-3 shrink-0">
          <span className="text-[11px] text-slate-400">
            Adds {draft.quizType === 'multiple' ? 'a multiple-select' : draft.quizType === 'true-false' ? 'a true/false' : 'a single-answer'} question worth{' '}
            {draft.points || 0} point{(draft.points || 0) === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsQuizFromSlideOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleConvert}
              disabled={!validation.isValid}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                validation.isValid
                  ? 'bg-linear-to-r from-emerald-600 to-teal-500 text-white hover:from-emerald-500 hover:to-teal-400 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" /> Convert to quiz
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
