import { Page } from '../types/schema';
import { AiSettings, loadAiSettings, providerInfo, validateAiSettings } from './aiSettings';
import { loadApiKey } from './aiKeyStore';
import { requestGeneratedJson } from './aiProviders';
import { GeneratedCourseSlide, asGeneratedCourse, buildSlidePage } from './aiService';

export interface SyllabusTopic {
  title: string;
  summary?: string;
  objectives: string[];
}

export interface SyllabusModule {
  title: string;
  topics: SyllabusTopic[];
}

export interface SyllabusOutline {
  courseTitle: string;
  description: string;
  modules: SyllabusModule[];
}

export interface FlatSyllabusTopic {
  /** Stable selection key: `<moduleIndex>-<topicIndex>`. */
  key: string;
  moduleIndex: number;
  moduleTitle: string;
  topicIndex: number;
  topic: SyllabusTopic;
  /** True for the last topic of a module, where a knowledge check is usually placed. */
  isModuleLast: boolean;
}

export interface OutlineResult {
  outline: SyllabusOutline | null;
  providerLabel: string;
  usedFallback: boolean;
  error?: string;
}

export interface TopicSlideResult {
  slide: GeneratedCourseSlide | null;
  providerLabel: string;
  usedFallback: boolean;
  error?: string;
}

export const MAX_OUTLINE_MODULES = 12;
export const MAX_OUTLINE_TOPICS = 60;
export const MAX_SYLLABUS_PROMPT_CHARS = 20000;

const HEADING_PATTERN =
  /^(?:(?:\d+(?:\.\d+)*)[).]?\s+|(?:module|unit|chapter|section|topic|week|lesson|part)\s+\d+)/i;

function clampText(value: unknown, max = 400): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function asStringList(value: unknown, max = 6): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => clampText(item, 240))
    .filter((item) => item.length > 0)
    .slice(0, max);
}

/**
 * Reads whatever shape a model returned and narrows it to an outline. Tolerates the usual
 * aliases (`units`/`sections`, `lessons`/`items`, plain-string topics) and caps the size.
 */
export function asSyllabusOutline(value: unknown): SyllabusOutline | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const candidate = (raw.outline && typeof raw.outline === 'object'
    ? raw.outline
    : raw.course && typeof raw.course === 'object'
    ? raw.course
    : raw) as Record<string, unknown>;

  const modulesRaw = [candidate.modules, candidate.units, candidate.sections, candidate.chapters].find(
    (entry) => Array.isArray(entry) && entry.length > 0
  ) as unknown[] | undefined;
  if (!modulesRaw) return null;

  const modules: SyllabusModule[] = [];
  let topicBudget = MAX_OUTLINE_TOPICS;

  for (const entry of modulesRaw.slice(0, MAX_OUTLINE_MODULES)) {
    if (!entry || typeof entry !== 'object' || topicBudget <= 0) continue;
    const moduleRaw = entry as Record<string, unknown>;
    const moduleTitle = clampText(moduleRaw.title ?? moduleRaw.name, 120);
    const topicsRaw = [moduleRaw.topics, moduleRaw.lessons, moduleRaw.items, moduleRaw.slides].find(
      (item) => Array.isArray(item) && item.length > 0
    ) as unknown[] | undefined;
    if (!topicsRaw) continue;

    const topics: SyllabusTopic[] = [];
    for (const topicEntry of topicsRaw) {
      if (topicBudget <= 0) break;
      const topicRaw =
        typeof topicEntry === 'string'
          ? { title: topicEntry }
          : topicEntry && typeof topicEntry === 'object'
          ? (topicEntry as Record<string, unknown>)
          : null;
      if (!topicRaw) continue;
      const title = clampText(topicRaw.title ?? topicRaw.name ?? topicRaw.topic, 160);
      if (!title) continue;
      topics.push({
        title,
        summary: clampText(topicRaw.summary ?? topicRaw.description, 400) || undefined,
        objectives: asStringList(
          topicRaw.objectives ?? topicRaw.keyPoints ?? topicRaw.points ?? topicRaw.bullets
        ),
      });
      topicBudget -= 1;
    }
    if (topics.length > 0) {
      modules.push({ title: moduleTitle || `Module ${modules.length + 1}`, topics });
    }
  }

  if (modules.length === 0) return null;

  return {
    courseTitle: clampText(candidate.courseTitle ?? candidate.title, 120) || 'Untitled Course',
    description: clampText(candidate.description ?? candidate.summary, 600),
    modules,
  };
}

/** Deterministic outline for when no provider is configured: headings win, otherwise paragraphs. */
export function buildOutlineFromText(text: string, fallbackTitle = 'Course from syllabus'): SyllabusOutline | null {
  const lines = (text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .map((line) => line.replace(/^[-–—•*·]\s+/, '').trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return null;

  const modules: SyllabusModule[] = [];
  let current: SyllabusModule | null = null;

  for (const line of lines) {
    const isHeading = line.length <= 90 && (HEADING_PATTERN.test(line) || line === line.toUpperCase());
    if (isHeading) {
      current = { title: line.slice(0, 120), topics: [] };
      modules.push(current);
      continue;
    }
    if (!current) {
      current = { title: fallbackTitle, topics: [] };
      modules.push(current);
    }
    if (current.topics.length < MAX_OUTLINE_TOPICS) {
      const sentence = line.split(/(?<=[.!?])\s/)[0] || line;
      current.topics.push({ title: sentence.slice(0, 120), objectives: [] });
    }
  }

  const cleaned = modules
    .filter((module) => module.topics.length > 0)
    .map((module) => ({ ...module, topics: module.topics.slice(0, 12) }))
    .slice(0, MAX_OUTLINE_MODULES);

  if (cleaned.length === 0) {
    return {
      courseTitle: fallbackTitle,
      description: '',
      modules: [
        {
          title: fallbackTitle,
          topics: lines.slice(0, 12).map((line) => ({ title: line.slice(0, 120), objectives: [] })),
        },
      ],
    };
  }

  return { courseTitle: fallbackTitle, description: '', modules: cleaned };
}

export function flattenOutlineTopics(outline: SyllabusOutline): FlatSyllabusTopic[] {
  const flat: FlatSyllabusTopic[] = [];
  outline.modules.forEach((module, moduleIndex) => {
    module.topics.forEach((topic, topicIndex) => {
      flat.push({
        key: `${moduleIndex}-${topicIndex}`,
        moduleIndex,
        moduleTitle: module.title,
        topicIndex,
        topic,
        isModuleLast: topicIndex === module.topics.length - 1,
      });
    });
  });
  return flat;
}

export function buildOutlinePrompt(syllabusText: string, options: { courseTitle?: string } = {}): string {
  const syllabus = syllabusText.trim().slice(0, MAX_SYLLABUS_PROMPT_CHARS);
  return `You are an expert instructional designer. Read the syllabus below and turn it into a course outline.

${options.courseTitle ? `Suggested course title: "${options.courseTitle}"\n` : ''}Rules:
- Group the syllabus into modules (units/chapters). Never invent topics that the syllabus does not cover.
- Each module needs a short title and its topics; each topic gets a one-sentence summary and up to 4 learning objectives.
- Keep it between 2 and ${MAX_OUTLINE_MODULES} modules and no more than ${MAX_OUTLINE_TOPICS} topics in total.
- Mirror the syllabus order and its own terminology.

Syllabus:
"""
${syllabus}
"""

Output purely valid JSON:
{
  "courseTitle": "Course Title",
  "description": "One or two sentence course overview",
  "modules": [
    {
      "title": "Module title",
      "topics": [
        { "title": "Topic title", "summary": "What this topic covers", "objectives": ["objective 1", "objective 2"] }
      ]
    }
  ]
}`;
}

export function buildTopicSlidePrompt(
  module: SyllabusModule,
  topic: SyllabusTopic,
  options: { courseTitle?: string; includeQuiz?: boolean } = {}
): string {
  const objectives = topic.objectives.length > 0 ? topic.objectives : [topic.summary || topic.title];
  return `You are an expert instructional designer writing one slide of a SCORM 1.2 course.

Course: "${options.courseTitle || 'Training course'}"
Module: "${module.title}"
Topic: "${topic.title}"
${topic.summary ? `Coverage: ${topic.summary}\n` : ''}Learning objectives:
${objectives.map((objective) => `- ${objective}`).join('\n')}

Write exactly ONE slide that teaches this topic. Keep body text under 60 words and make it concrete.
${
  options.includeQuiz
    ? 'This is the last topic of its module: add a knowledge check with a single correct answer, 3 answer options and per-option feedback.'
    : 'Do not include a quiz for this slide.'
}

Output purely valid JSON for one slide:
{
  "title": "Slide title",
  "headline": "Bold main headline",
  "body": "Instructional paragraph.",
  "calloutTitle": "Pro Tip / Warning",
  "calloutContent": "Actionable takeaway.",
  "quizQuestion": "Optional scenario question",
  "quizOptions": [
    { "text": "Option 1", "isCorrect": true, "feedback": "Why this is correct" }
  ]
}`;
}

export function asGeneratedSlide(value: unknown): GeneratedCourseSlide | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  const wrapped = {
    title: typeof candidate.title === 'string' ? candidate.title : '',
    description: '',
    slides: [candidate],
  };
  return asGeneratedCourse(wrapped)?.slides[0] ?? null;
}

/** Deterministic slide used when no provider is available: title + objectives, no invented facts. */
export function buildSkeletonSlide(module: SyllabusModule, topic: SyllabusTopic): GeneratedCourseSlide {
  const objectives =
    topic.objectives.length > 0
      ? topic.objectives
      : topic.summary
      ? [topic.summary]
      : [`Cover the key points of ${topic.title}.`];

  return {
    title: topic.title,
    headline: topic.title,
    body: topic.summary || `This slide covers ${topic.title} in the "${module.title}" module.`,
    calloutTitle: 'Learning objectives',
    calloutContent: objectives.join(' • '),
  };
}

export function buildSlidePagesForTopics(
  flat: FlatSyllabusTopic[],
  slides: Map<string, GeneratedCourseSlide>
): Page[] {
  return flat
    .map((entry, index) => {
      const slide = slides.get(entry.key);
      if (!slide) return null;
      return buildSlidePage(slide, { index, dark: index === 0 });
    })
    .filter((page): page is Page => page !== null);
}

export async function generateSyllabusOutline(
  syllabusText: string,
  options: { courseTitle?: string; settingsOverride?: AiSettings } = {}
): Promise<OutlineResult> {
  const settings = options.settingsOverride ?? loadAiSettings();
  const info = providerInfo(settings.provider);
  const fallbackTitle = options.courseTitle?.trim() || 'Course from syllabus';

  if (!syllabusText.trim()) {
    return {
      outline: null,
      providerLabel: 'Offline outline',
      usedFallback: true,
      error: 'Paste a syllabus first.',
    };
  }

  const apiKey = await loadApiKey(settings.provider);
  const validation = validateAiSettings(settings, apiKey);

  if (!validation.ok) {
    return {
      outline: buildOutlineFromText(syllabusText, fallbackTitle),
      providerLabel: 'Offline outline',
      usedFallback: true,
      error: validation.error,
    };
  }

  try {
    const generated = await requestGeneratedJson(
      settings,
      apiKey,
      buildOutlinePrompt(syllabusText, { courseTitle: options.courseTitle })
    );
    const outline = asSyllabusOutline(generated);
    if (!outline) throw new Error('The model did not return a usable outline.');
    if (!options.courseTitle?.trim()) return { outline, providerLabel: info.label, usedFallback: false };
    return {
      outline: { ...outline, courseTitle: options.courseTitle.trim() },
      providerLabel: info.label,
      usedFallback: false,
    };
  } catch (error) {
    return {
      outline: buildOutlineFromText(syllabusText, fallbackTitle),
      providerLabel: 'Offline outline',
      usedFallback: true,
      error: error instanceof Error ? error.message : 'Outline generation failed',
    };
  }
}

export async function generateSlideForTopic(
  module: SyllabusModule,
  topic: SyllabusTopic,
  options: { courseTitle?: string; includeQuiz?: boolean; settingsOverride?: AiSettings } = {}
): Promise<TopicSlideResult> {
  const settings = options.settingsOverride ?? loadAiSettings();
  const info = providerInfo(settings.provider);
  const apiKey = await loadApiKey(settings.provider);
  const validation = validateAiSettings(settings, apiKey);

  if (!validation.ok) {
    return {
      slide: buildSkeletonSlide(module, topic),
      providerLabel: 'Skeleton',
      usedFallback: true,
      error: validation.error,
    };
  }

  try {
    const generated = await requestGeneratedJson(
      settings,
      apiKey,
      buildTopicSlidePrompt(module, topic, {
        courseTitle: options.courseTitle,
        includeQuiz: options.includeQuiz,
      })
    );
    const slide = asGeneratedSlide(generated);
    if (!slide) throw new Error('The model did not return a usable slide.');
    return { slide, providerLabel: info.label, usedFallback: false };
  } catch (error) {
    return {
      slide: buildSkeletonSlide(module, topic),
      providerLabel: 'Skeleton',
      usedFallback: true,
      error: error instanceof Error ? error.message : 'Slide generation failed',
    };
  }
}
