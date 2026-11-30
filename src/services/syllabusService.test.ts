import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_OUTLINE_MODULES,
  MAX_OUTLINE_TOPICS,
  SyllabusModule,
  asGeneratedSlide,
  asSyllabusOutline,
  buildOutlineFromText,
  buildOutlinePrompt,
  buildSkeletonSlide,
  buildSlidePagesForTopics,
  buildTopicSlidePrompt,
  flattenOutlineTopics,
} from './syllabusService';

const SYLLABUS = `Module 1: Hand Tools
- Identify measuring, testing and holding tools
- Explain safe use of hacksaws and files
Module 2: Measuring Instruments
- Read a vernier caliper
- Use a micrometer screw gauge`;

test('asSyllabusOutline accepts the expected shape and trims content', () => {
  const outline = asSyllabusOutline({
    courseTitle: '  Hand Tools  ',
    description: ' Workshop fundamentals ',
    modules: [
      {
        title: ' Hand Tools ',
        topics: [{ title: ' Hacksaw ', summary: ' Blade types ', objectives: ['Choose a blade', 42, ' '] }],
      },
    ],
  });

  assert.ok(outline);
  assert.equal(outline.courseTitle, 'Hand Tools');
  assert.equal(outline.modules[0].title, 'Hand Tools');
  assert.equal(outline.modules[0].topics[0].title, 'Hacksaw');
  assert.deepEqual(outline.modules[0].topics[0].objectives, ['Choose a blade']);
});

test('asSyllabusOutline tolerates model aliases and plain-string topics', () => {
  const outline = asSyllabusOutline({
    title: 'Workshop',
    units: [{ name: 'Unit A', lessons: ['Steel rule', { name: 'Calipers', keyPoints: ['Zero the jaws'] }] }],
  });

  assert.ok(outline);
  assert.equal(outline.courseTitle, 'Workshop');
  assert.deepEqual(
    outline.modules[0].topics.map((topic) => topic.title),
    ['Steel rule', 'Calipers']
  );
  assert.deepEqual(outline.modules[0].topics[1].objectives, ['Zero the jaws']);
});

test('asSyllabusOutline rejects junk and caps the outline size', () => {
  assert.equal(asSyllabusOutline(null), null);
  assert.equal(asSyllabusOutline({ modules: [] }), null);
  assert.equal(asSyllabusOutline({ modules: [{ title: 'Empty', topics: [] }] }), null);

  const huge = {
    courseTitle: 'Huge',
    modules: Array.from({ length: MAX_OUTLINE_MODULES + 6 }, (_, moduleIndex) => ({
      title: `Module ${moduleIndex}`,
      topics: Array.from({ length: 10 }, (_, topicIndex) => ({ title: `Topic ${moduleIndex}-${topicIndex}` })),
    })),
  };
  const capped = asSyllabusOutline(huge);
  assert.ok(capped);
  assert.ok(capped.modules.length <= MAX_OUTLINE_MODULES);
  const totalTopics = capped.modules.reduce((sum, module) => sum + module.topics.length, 0);
  assert.equal(totalTopics, MAX_OUTLINE_TOPICS);
});

test('buildOutlineFromText groups numbered headings into modules without any model call', () => {
  const outline = buildOutlineFromText(SYLLABUS, 'Hand Tools Fundamentals');

  assert.ok(outline);
  assert.equal(outline.courseTitle, 'Hand Tools Fundamentals');
  assert.deepEqual(
    outline.modules.map((module) => module.title),
    ['Module 1: Hand Tools', 'Module 2: Measuring Instruments']
  );
  assert.equal(outline.modules[0].topics.length, 2);
  assert.equal(outline.modules[1].topics[1].title, 'Use a micrometer screw gauge');
});

test('flattenOutlineTopics marks the last topic of each module', () => {
  const outline = asSyllabusOutline({
    courseTitle: 'C',
    modules: [
      { title: 'M1', topics: [{ title: 'A' }, { title: 'B' }] },
      { title: 'M2', topics: [{ title: 'C' }] },
    ],
  });
  assert.ok(outline);

  const flat = flattenOutlineTopics(outline);
  assert.deepEqual(
    flat.map((entry) => [entry.key, entry.isModuleLast]),
    [
      ['0-0', false],
      ['0-1', true],
      ['1-0', true],
    ]
  );
});

test('prompts carry the syllabus, the objectives and the quiz switch', () => {
  const outline = buildOutlinePrompt(SYLLABUS, { courseTitle: 'Hand Tools' });
  assert.match(outline, /Hand Tools/);
  assert.match(outline, /Module 1: Hand Tools/);
  assert.match(outline, /"modules"/);

  const module: SyllabusModule = { title: 'Measuring', topics: [] };
  const withQuiz = buildTopicSlidePrompt(
    module,
    { title: 'Vernier caliper', objectives: ['Read the main scale'] },
    { courseTitle: 'Hand Tools', includeQuiz: true }
  );
  assert.match(withQuiz, /Read the main scale/);
  assert.match(withQuiz, /add a knowledge check/);

  const withoutQuiz = buildTopicSlidePrompt(module, { title: 'Steel rule', objectives: [] });
  assert.match(withoutQuiz, /Do not include a quiz/);
});

test('asGeneratedSlide reads a single slide response and rejects empty payloads', () => {
  const slide = asGeneratedSlide({
    title: 'Hacksaw use',
    headline: 'Cut with the frame, not the blade',
    body: 'Mount the blade teeth forward.',
    quizOptions: [{ text: 'True', isCorrect: true, feedback: 'Yes' }],
  });
  assert.ok(slide);
  assert.equal(slide.title, 'Hacksaw use');
  assert.equal(slide.body, 'Mount the blade teeth forward.');

  assert.equal(asGeneratedSlide({}), null);
  assert.equal(asGeneratedSlide('nope'), null);
});

test('buildSkeletonSlide never invents content beyond the outline', () => {
  const slide = buildSkeletonSlide(
    { title: 'Measuring', topics: [] },
    { title: 'Vernier caliper', objectives: ['Read the main scale', 'Read the vernier scale'] }
  );

  assert.equal(slide.title, 'Vernier caliper');
  assert.equal(slide.headline, 'Vernier caliper');
  assert.equal(slide.calloutContent, 'Read the main scale • Read the vernier scale');
  assert.equal(slide.quizQuestion, undefined);
});

test('buildSlidePagesForTopics only emits pages for slides that exist', () => {
  const outline = asSyllabusOutline({
    courseTitle: 'C',
    modules: [{ title: 'M1', topics: [{ title: 'A' }, { title: 'B' }] }],
  });
  assert.ok(outline);
  const flat = flattenOutlineTopics(outline);
  const slides = new Map([['0-0', buildSkeletonSlide(outline.modules[0], outline.modules[0].topics[0])]]);

  const pages = buildSlidePagesForTopics(flat, slides);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].title, 'A');
  assert.equal(pages[0].width, 960);
  assert.equal(pages[0].height, 540);
});
