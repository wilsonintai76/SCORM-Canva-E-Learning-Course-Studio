import { CourseManifest, Page, QuizNode } from '../types/schema';
import {
  AiSettings,
  loadAiSettings,
  providerInfo,
  validateAiSettings,
} from './aiSettings';
import { loadApiKey } from './aiKeyStore';
import { requestGeneratedJson } from './aiProviders';
import { generateAlgorithmicCourse } from './aiOfflineCourse';

export interface GeneratedCourseSlide {
  title: string;
  headline: string;
  body: string;
  calloutTitle?: string;
  calloutContent?: string;
  quizQuestion?: string;
  quizOptions?: { text: string; isCorrect: boolean; feedback: string }[];
}

export interface GeneratedCourseData {
  title: string;
  description: string;
  slides: GeneratedCourseSlide[];
}

export interface AiGenerationResult {
  course: CourseManifest;
  providerLabel: string;
  usedFallback: boolean;
  error?: string;
}

export interface GeneratedQuizData {
  question: string;
  quizType?: 'single' | 'multiple' | 'true-false';
  explanation?: string;
  points?: number;
  options: {
    text: string;
    isCorrect: boolean;
    feedback?: string;
  }[];
}

export interface AiQuizGenerationResult {
  quiz: Partial<QuizNode>;
  providerLabel: string;
  usedFallback: boolean;
  error?: string;
}

export interface GenerateQuizOptions {
  topic?: string;
  slideContext?: string;
  quizType?: 'single' | 'multiple' | 'true-false';
}

function buildPrompt(topic: string, slideCount: number): string {
  return `You are an expert instructional designer building an interactive SCORM 1.2 e-learning course on: "${topic}".
Generate exactly ${slideCount} structured slides in strict JSON format.
Each slide must include a title, strong headline, clear instructional body text, and a key takeaway callout.
The final slide or one of the middle slides must include an interactive quiz question with 3 options, indicating which isCorrect and clear feedback.

Output purely valid JSON conforming to this schema:
{
  "title": "Course Title",
  "description": "Short overview description",
  "slides": [
    {
      "title": "Slide Title",
      "headline": "Bold Main Headline",
      "body": "Instructional paragraph explaining the concept.",
      "calloutTitle": "Pro Tip / Warning",
      "calloutContent": "Key actionable takeaway.",
      "quizQuestion": "Optional scenario question",
      "quizOptions": [
        { "text": "Option 1", "isCorrect": true, "feedback": "Why this is correct" },
        { "text": "Option 2", "isCorrect": false, "feedback": "Why this is wrong" },
        { "text": "Option 3", "isCorrect": false, "feedback": "Why this is wrong" }
      ]
    }
  ]
}`;
}

export function asGeneratedCourse(value: unknown): GeneratedCourseData | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<GeneratedCourseData>;
  if (!Array.isArray(candidate.slides) || candidate.slides.length === 0) return null;
  const slides = candidate.slides.filter(
    (slide) => slide && typeof slide === 'object' && typeof slide.title === 'string'
  );
  if (slides.length === 0) return null;
  return {
    title: typeof candidate.title === 'string' ? candidate.title : 'AI Generated Course',
    description: typeof candidate.description === 'string' ? candidate.description : '',
    slides,
  };
}

/** Generates a course with the configured provider, falling back to the offline template. */
export async function generateCourseWithAi(
  topic: string,
  slideCount = 4,
  settingsOverride?: AiSettings
): Promise<AiGenerationResult> {
  const settings = settingsOverride ?? loadAiSettings();
  const info = providerInfo(settings.provider);
  const apiKey = await loadApiKey(settings.provider);

  const validation = validateAiSettings(settings, apiKey);
  if (!validation.ok) {
    return {
      course: generateAlgorithmicCourse(topic, slideCount),
      providerLabel: 'Offline template',
      usedFallback: true,
      error: validation.error,
    };
  }

  try {
    const generated = await requestGeneratedJson(settings, apiKey, buildPrompt(topic, slideCount));
    const data = asGeneratedCourse(generated);
    if (!data) throw new Error('The AI response did not contain any slides.');
    return {
      course: buildManifestFromAiData(data, topic),
      providerLabel: info.label,
      usedFallback: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown AI error';
    console.warn(`[AI] ${info.label} generation failed, using offline template:`, message);
    return {
      course: generateAlgorithmicCourse(topic, slideCount),
      providerLabel: 'Offline template',
      usedFallback: true,
      error: message,
    };
  }
}

export function buildQuizPrompt(options: GenerateQuizOptions): string {
  const qType = options.quizType || 'single';
  let typeConstraint = '';
  if (qType === 'true-false') {
    typeConstraint = 'Must be a True/False question with exactly two options: "True" and "False". Exactly one option must have isCorrect: true.';
  } else if (qType === 'multiple') {
    typeConstraint = 'Must be a multiple-response question with 4 options total, where 2 or more options have isCorrect: true.';
  } else {
    typeConstraint = 'Must be a single-choice question with 3 to 4 options, where exactly one option has isCorrect: true.';
  }

  const topicText = options.topic?.trim() || 'Core Knowledge Check';
  const contextSnippet = options.slideContext?.trim()
    ? `\nActive Lesson Slide Content:\n"""\n${options.slideContext.trim().slice(0, 1500)}\n"""\n`
    : '';

  return `You are an expert instructional designer building an interactive SCORM 1.2 assessment question.
Topic/Objective: "${topicText}"
${contextSnippet}
Question Type: ${qType} choice. ${typeConstraint}
Make the question practical, clear, and pedagogically sound. Each option must have instructive feedback explaining why it is correct or incorrect.

Output purely valid JSON conforming to this schema:
{
  "question": "Scenario or knowledge evaluation question prompt",
  "quizType": "${qType}",
  "explanation": "Concise key takeaway explanation for learners",
  "points": 25,
  "options": [
    {
      "text": "Option text",
      "isCorrect": true,
      "feedback": "Why this option is correct"
    },
    {
      "text": "Distractor option text",
      "isCorrect": false,
      "feedback": "Why this distractor is incorrect"
    }
  ]
}`;
}

export function asGeneratedQuiz(value: unknown): GeneratedQuizData | null {
  if (!value || typeof value !== 'object') return null;
  let candidate = value as Record<string, any>;
  if (candidate.quiz && typeof candidate.quiz === 'object') {
    candidate = candidate.quiz;
  } else if (candidate.questionData && typeof candidate.questionData === 'object') {
    candidate = candidate.questionData;
  }

  if (typeof candidate.question !== 'string' || !candidate.question.trim()) return null;
  if (!Array.isArray(candidate.options) || candidate.options.length < 2) return null;

  const validOptions = candidate.options
    .filter((opt: any) => opt && typeof opt === 'object' && typeof opt.text === 'string' && opt.text.trim())
    .map((opt: any) => ({
      text: String(opt.text).trim(),
      isCorrect: Boolean(opt.isCorrect),
      feedback: typeof opt.feedback === 'string' && opt.feedback.trim() ? opt.feedback.trim() : '',
    }));

  if (validOptions.length < 2) return null;

  const hasCorrect = validOptions.some((o) => o.isCorrect);
  if (!hasCorrect) {
    validOptions[0].isCorrect = true;
  }

  const validQuizTypes: ('single' | 'multiple' | 'true-false')[] = ['single', 'multiple', 'true-false'];
  let quizType: 'single' | 'multiple' | 'true-false' = 'single';
  if (validQuizTypes.includes(candidate.quizType)) {
    quizType = candidate.quizType;
  }

  return {
    question: candidate.question.trim(),
    quizType,
    options: validOptions,
    explanation: typeof candidate.explanation === 'string' ? candidate.explanation.trim() : undefined,
    points: typeof candidate.points === 'number' && candidate.points > 0 ? candidate.points : 25,
  };
}

export function generateAlgorithmicQuiz(options: GenerateQuizOptions): Partial<QuizNode> {
  const cleanTopic = options.topic?.trim() || 'Core Knowledge Check';
  const quizType = options.quizType || 'single';

  if (quizType === 'true-false') {
    return {
      type: 'quiz',
      quizType: 'true-false',
      x: 80,
      y: 60,
      width: 800,
      height: 400,
      question: `True or False: In ${cleanTopic}, following verified standard procedures reduces risk and improves operational reliability.`,
      options: [
        {
          id: 'opt_' + Math.random().toString(36).substring(2, 7),
          text: 'True',
          isCorrect: true,
          feedback: `Correct! Documented protocols and continuous verification in ${cleanTopic} directly mitigate risks and enhance quality.`,
        },
        {
          id: 'opt_' + Math.random().toString(36).substring(2, 7),
          text: 'False',
          isCorrect: false,
          feedback: 'Incorrect. Empirical evidence demonstrates that verified standardization significantly reduces failure rates.',
        },
      ],
      points: 25,
      showFeedbackImmediately: true,
      explanation: `Verification and standard protocols form the cornerstone of success in ${cleanTopic}.`,
      quizLogic: {
        onPass: 'next_slide',
        onFail: 'retry',
        correctFeedback: 'Great job! You identified the correct principle.',
        incorrectFeedback: 'Review the key takeaways and try again.',
      },
    };
  }

  if (quizType === 'multiple') {
    return {
      type: 'quiz',
      quizType: 'multiple',
      x: 80,
      y: 60,
      width: 800,
      height: 420,
      question: `Which of the following are recommended best practices when applying principles of ${cleanTopic}? (Select all that apply)`,
      options: [
        {
          id: 'opt_' + Math.random().toString(36).substring(2, 7),
          text: 'Establish baseline metrics and evaluate performance indicators systematically.',
          isCorrect: true,
          feedback: 'Correct! Systematic measurement is essential for identifying bottlenecks and tracking improvements.',
        },
        {
          id: 'opt_' + Math.random().toString(36).substring(2, 7),
          text: 'Maintain clear documentation and follow verified standard operating procedures.',
          isCorrect: true,
          feedback: 'Correct! Standardized operating procedures ensure consistency and reliability.',
        },
        {
          id: 'opt_' + Math.random().toString(36).substring(2, 7),
          text: 'Bypass formal validation steps when under pressure to speed up delivery.',
          isCorrect: false,
          feedback: 'Incorrect. Skipping validation introduces severe defects and risk.',
        },
        {
          id: 'opt_' + Math.random().toString(36).substring(2, 7),
          text: 'Assume team alignment without conducting structured reviews or communications.',
          isCorrect: false,
          feedback: 'Incorrect. Unverified assumptions lead to misalignment and rework.',
        },
      ],
      points: 25,
      showFeedbackImmediately: true,
      explanation: `Effective execution in ${cleanTopic} requires both measurement and standardization.`,
      quizLogic: {
        onPass: 'next_slide',
        onFail: 'retry',
        correctFeedback: 'Excellent! You selected all correct practices.',
        incorrectFeedback: 'One or more choices were incorrect. Review the concepts and retry.',
      },
    };
  }

  return {
    type: 'quiz',
    quizType: 'single',
    x: 80,
    y: 60,
    width: 800,
    height: 400,
    question: `When implementing best practices for ${cleanTopic}, what is the recommended primary approach to ensure success?`,
    options: [
      {
        id: 'opt_' + Math.random().toString(36).substring(2, 7),
        text: 'Follow verified standard operating procedures and measure performance iteratively.',
        isCorrect: true,
        feedback: `Correct! Systematic execution and feedback loops guarantee consistent outcomes in ${cleanTopic}.`,
      },
      {
        id: 'opt_' + Math.random().toString(36).substring(2, 7),
        text: 'Rely solely on ad-hoc methods and avoid documenting repeatable steps.',
        isCorrect: false,
        feedback: 'Incorrect. Ad-hoc workflows create variance and prevent scalable quality.',
      },
      {
        id: 'opt_' + Math.random().toString(36).substring(2, 7),
        text: 'Ignore historical performance data and omit continuous quality checks.',
        isCorrect: false,
        feedback: 'Incorrect. Without metrics and quality checks, regressions go unnoticed.',
      },
    ],
    points: 25,
    showFeedbackImmediately: true,
    explanation: `Demonstrating understanding of structured methodologies in ${cleanTopic}.`,
    quizLogic: {
      onPass: 'next_slide',
      onFail: 'retry',
      correctFeedback: 'Great job! You answered correctly.',
      incorrectFeedback: 'Review the guidance and try again.',
    },
  };
}

/** Generates an interactive quiz question with the configured AI provider, falling back to offline template. */
export async function generateQuizWithAi(
  options: GenerateQuizOptions,
  settingsOverride?: AiSettings
): Promise<AiQuizGenerationResult> {
  const settings = settingsOverride ?? loadAiSettings();
  const info = providerInfo(settings.provider);
  const apiKey = await loadApiKey(settings.provider);

  const validation = validateAiSettings(settings, apiKey);
  if (!validation.ok) {
    return {
      quiz: generateAlgorithmicQuiz(options),
      providerLabel: 'Offline template',
      usedFallback: true,
      error: validation.error,
    };
  }

  try {
    const prompt = buildQuizPrompt(options);
    const generated = await requestGeneratedJson(settings, apiKey, prompt);
    const data = asGeneratedQuiz(generated);
    if (!data) throw new Error('The AI response did not contain a valid quiz question schema.');

    const qType = data.quizType || options.quizType || 'single';
    const quizNode: Partial<QuizNode> = {
      type: 'quiz',
      quizType: qType,
      x: 80,
      y: 60,
      width: 800,
      height: qType === 'multiple' ? 420 : 400,
      question: data.question,
      options: data.options.map((opt) => ({
        id: 'opt_' + Math.random().toString(36).substring(2, 7),
        text: opt.text,
        isCorrect: opt.isCorrect,
        feedback: opt.feedback || (opt.isCorrect ? 'Correct! Well done.' : 'Incorrect. Review the lesson material.'),
      })),
      explanation: data.explanation || `Assessment on ${options.topic || 'the topic'}.`,
      points: data.points ?? 25,
      showFeedbackImmediately: true,
      quizLogic: {
        onPass: 'next_slide',
        onFail: 'retry',
        correctFeedback: 'Great job! You answered correctly.',
        incorrectFeedback: 'Review the guidance and try again.',
      },
    };

    return {
      quiz: quizNode,
      providerLabel: info.label,
      usedFallback: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown AI error';
    console.warn(`[AI] ${info.label} quiz generation failed, using offline template:`, message);
    return {
      quiz: generateAlgorithmicQuiz(options),
      providerLabel: 'Offline template',
      usedFallback: true,
      error: message,
    };
  }
}

export interface AiConnectionCheck {
  ok: boolean;
  message: string;
  providerLabel: string;
}

/** Sends a tiny prompt to confirm the key, URL and model actually work. */
export async function testAiConnection(settings: AiSettings, apiKey: string): Promise<AiConnectionCheck> {
  const info = providerInfo(settings.provider);
  const validation = validateAiSettings(settings, apiKey);
  if (!validation.ok) {
    return { ok: false, message: validation.error ?? 'Invalid configuration', providerLabel: info.label };
  }

  try {
    const result = await requestGeneratedJson(
      settings,
      apiKey,
      'Reply with only this JSON object and nothing else: {"status":"ok"}'
    );
    const parsed = result as { status?: unknown } | null;
    const ok = Boolean(parsed && parsed.status === 'ok');
    return {
      ok,
      message: ok
        ? `Connected to ${info.label} · ${settings.model}`
        : `${info.label} responded, but not with the expected JSON.`,
      providerLabel: info.label,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Connection failed',
      providerLabel: info.label,
    };
  }
}


/** Builds one styled slide page from generated data, shared by course and syllabus builders. */
export function buildSlidePage(
  s: GeneratedCourseSlide,
  options: { index?: number; total?: number; dark?: boolean } = {}
): Page {
  const index = options.index ?? 0;
  const isQuizSlide = Boolean(s.quizQuestion && s.quizOptions && s.quizOptions.length > 0);
  const isDark = options.dark ?? index === 0;

  const page: Page = {
    id: 'ai_page_' + Math.random().toString(36).substring(2, 9),
    title: s.title || `Module ${index + 1}`,
    width: 960,
    height: 540,
    background: {
      type: isDark ? 'gradient' : 'color',
      value: isDark ? 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)' : '#f8fafc',
    },
    nodes: [],
  };

  if (isQuizSlide && s.quizQuestion && s.quizOptions) {
    page.nodes.push({
      id: 'ai_quiz_' + Math.random().toString(36).substring(2, 8),
      type: 'quiz',
      x: 80,
      y: 60,
      width: 800,
      height: 420,
      quizType: 'single',
      question: s.quizQuestion,
      options: s.quizOptions.map((o) => ({
        id: 'opt_' + Math.random().toString(36).substring(2, 7),
        text: o.text,
        isCorrect: Boolean(o.isCorrect),
        feedback: o.feedback || (o.isCorrect ? 'Correct!' : 'Incorrect.'),
      })),
      points: 50,
      showFeedbackImmediately: true,
      zIndex: 2,
    });
  } else {
      // Regular content slide
      page.nodes.push(
        {
          id: 'ai_txt_head_' + Math.random().toString(36).substring(2, 7),
          type: 'text',
          x: 60,
          y: 70,
          width: 540,
          height: 100,
          content: s.headline || s.title,
          fontSize: 32,
          fontWeight: 'bold',
          color: isDark ? '#ffffff' : '#0f172a',
          textAlign: 'left',
          zIndex: 2,
        },
        {
          id: 'ai_txt_body_' + Math.random().toString(36).substring(2, 7),
          type: 'text',
          x: 60,
          y: 185,
          width: 520,
          height: 120,
          content: s.body,
          fontSize: 16,
          fontWeight: 'normal',
          color: isDark ? '#94a3b8' : '#334155',
          textAlign: 'left',
          zIndex: 2,
        },
        {
          id: 'ai_callout_' + Math.random().toString(36).substring(2, 7),
          type: 'callout',
          x: 60,
          y: 330,
          width: 520,
          height: 130,
          variant: isDark ? 'tip' : 'info',
          title: s.calloutTitle || 'Key Insight',
          content: s.calloutContent || 'Apply this standard protocol across all workflows.',
          zIndex: 2,
        },
        {
          id: 'ai_img_' + Math.random().toString(36).substring(2, 7),
          type: 'image',
          x: 610,
          y: 70,
          width: 290,
          height: 390,
          url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=700&q=80',
          alt: s.title,
          objectFit: 'cover',
          borderRadius: 14,
          opacity: 0.95,
          shadow: true,
          zIndex: 2,
        }
      );
  }

  return page;
}

function buildManifestFromAiData(data: GeneratedCourseData, topic: string): CourseManifest {
  const pages: Page[] = data.slides.map((slide, index) =>
    buildSlidePage(slide, { index, dark: index === 0 || index === data.slides.length - 1 })
  );

  return {
    id: 'AI_COURSE_' + Math.random().toString(36).substring(2, 8).toUpperCase(),
    title: data.title || topic,
    description: data.description || `Interactive training module on ${topic}`,
    version: '1.0.0',
    author: 'AI Course Studio',
    passingScore: 80,
    estimatedMinutes: pages.length * 2,
    completionCriteria: 'all_pages_and_quiz',
    canvasWidth: 960,
    canvasHeight: 540,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    pages,
  };
}
