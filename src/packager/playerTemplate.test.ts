import test from 'node:test';
import assert from 'node:assert/strict';
import { CYBERSECURITY_COURSE } from '../data/templates';
import { generateStandalonePlayerHtml } from './playerTemplate';

const html = generateStandalonePlayerHtml(CYBERSECURITY_COURSE);

test('standalone player ships the SCORM 1.2 runtime API', () => {
  assert.ok(html.includes('LMSSetValue'));
  assert.ok(html.includes('LMSGetValue'));
  assert.ok(html.includes('suspend_data'));
  assert.ok(html.includes('course-manifest'));
});

test('the generated runtime script compiles without syntax errors', () => {
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, 'runtime script not found');
  // Compiles (does not execute) the generated browser script.
  assert.doesNotThrow(() => new Function(match![1]));
});

test('course JSON is safely embedded', () => {
  assert.ok(html.includes('id="course-manifest"'));
  assert.ok(!html.includes('</script></script>'));
});

test('the player exposes the DOM contract the in-app preview depends on', () => {
  // Preview loads this exact HTML in an iframe and drives it through these ids.
  for (const id of [
    'course-title',
    'slide-stage',
    'page-counter',
    'progress-bar',
    'status-badge',
    'score-badge',
    'btn-prev',
    'btn-next',
    'narration-bar',
    'course-manifest',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `missing element #${id}`);
  }

  // The preview supplies window.API on the host window; the player must look for it there.
  assert.ok(html.includes('function findScormApi'), 'API discovery missing');
  assert.match(html, /win\.parent/, 'API discovery must walk to the parent frame');
});

test('the player reports completion through the shared criteria resolver', () => {
  assert.ok(html.includes('function resolveLessonStatus'), 'resolver missing from the player');
  assert.match(html, /criteria:\s*completionCriteria/);
  assert.match(html, /hasQuizzes:\s*courseHasQuizzes/);
  assert.ok(html.includes('visitedPages'), 'page visits are not tracked');
  assert.ok(html.includes('"cmi.core.lesson_status"'));
});

test('embedded activities are rendered through a sanitised iframe', () => {  const manifest = {
    ...CYBERSECURITY_COURSE,
    pages: [
      {
        ...CYBERSECURITY_COURSE.pages[0],
        nodes: [
          {
            id: 'embed_1',
            type: 'embed' as const,
            x: 60,
            y: 60,
            width: 640,
            height: 360,
            zIndex: 1,
            url: 'https://app.example.com/lab',
            title: 'Simulator',
            allowFullscreen: true,
            sandbox: 'allow-scripts allow-same-origin',
          },
        ],
      },
    ],
  };
  const withEmbed = generateStandalonePlayerHtml(manifest);

  assert.ok(withEmbed.includes('function sanitizeEmbedUrl'), 'URL guard missing from the player');
  assert.ok(withEmbed.includes('createElement("iframe")'));
  assert.ok(withEmbed.includes('app.example.com/lab'));
  assert.ok(withEmbed.includes('setAttribute("sandbox"'));
  assert.doesNotThrow(() => new Function(withEmbed.match(/<script>([\s\S]*?)<\/script>/)![1]));
});

test('hotspot questions render regions and feed the shared scorer', () => {
  const manifest = {
    ...CYBERSECURITY_COURSE,
    pages: [
      {
        ...CYBERSECURITY_COURSE.pages[0],
        nodes: [
          {
            id: 'hotspot_1',
            type: 'hotspot' as const,
            x: 60,
            y: 60,
            width: 560,
            height: 340,
            zIndex: 1,
            url: 'https://images.example.com/bench.jpg',
            alt: 'Workbench',
            question: 'Click the micrometer.',
            quizType: 'single' as const,
            points: 15,
            showFeedbackImmediately: true,
            regions: [
              { id: 'r1', x: 0.1, y: 0.1, width: 0.2, height: 0.2, isCorrect: true, label: 'Micrometer' },
              { id: 'r2', x: 0.5, y: 0.5, width: 0.2, height: 0.2, isCorrect: false, label: 'Rule' },
            ],
          },
        ],
      },
    ],
  };
  const withHotspot = generateStandalonePlayerHtml(manifest);
  const script = withHotspot.match(/<script>([\s\S]*?)<\/script>/)![1];

  assert.ok(withHotspot.includes('function isHotspotAnswerCorrect'), 'shared scorer missing');
  assert.ok(withHotspot.includes('node.type === "hotspot"'));
  assert.match(withHotspot, /n\.type === 'quiz' \|\| n\.type === 'hotspot'/, 'hotspot points excluded from scoring');
  assert.doesNotThrow(() => new Function(script));
});

test('slide narration is played from the packaged audio', () => {
  const manifest = {
    ...CYBERSECURITY_COURSE,
    pages: [
      {
        ...CYBERSECURITY_COURSE.pages[0],
        audioNarration: {
          audioUrl: 'media/narration.mp3',
          name: 'Slide 1 narration',
          duration: 12,
          autoPlay: true,
        },
      },
    ],
  };
  const withNarration = generateStandalonePlayerHtml(manifest);
  const script = withNarration.match(/<script>([\s\S]*?)<\/script>/)![1];

  assert.ok(withNarration.includes('id="narration-bar"'), 'narration controls missing from the player UI');
  assert.ok(withNarration.includes('function loadNarration'), 'narration loader missing');
  assert.match(withNarration, /renderPage\(\)[\s\S]*?loadNarration\(p\)/, 'narration never starts on page render');
  assert.ok(withNarration.includes('new Audio(audio.audioUrl)'), 'audio element never created');
  assert.ok(withNarration.includes('media/narration.mp3'), 'narration URL missing from the bundle');
  assert.ok(script.includes('autoPlay !== false'), 'autoPlay preference ignored');
  assert.doesNotThrow(() => new Function(script));
});
