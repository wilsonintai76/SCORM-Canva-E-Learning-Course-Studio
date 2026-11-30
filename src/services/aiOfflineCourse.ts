import { CourseManifest, Page } from '../types/schema';

/**
 * Deterministic course used when no AI provider is configured (or the call fails),
 * so the studio can always produce a usable starting point.
 */export function generateAlgorithmicCourse(topic: string, count: number): CourseManifest {
  const cleanTopic = topic.trim() || 'Professional Skills Mastery';
  const pages: Page[] = [];

  // Slide 1: Introduction
  pages.push({
    id: 'p_ai_1',
    title: `${cleanTopic}: Introduction`,
    width: 960,
    height: 540,
    background: {
      type: 'gradient',
      value: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
    },
    nodes: [
      {
        id: 't_badge',
        type: 'shape',
        shapeType: 'rounded-rect',
        x: 60,
        y: 60,
        width: 140,
        height: 30,
        fill: '#3b82f6',
        borderRadius: 15,
        opacity: 1,
        zIndex: 1,
      },
      {
        id: 't_badgetxt',
        type: 'text',
        x: 60,
        y: 64,
        width: 140,
        height: 22,
        content: 'ESSENTIALS',
        fontSize: 12,
        fontWeight: 'bold',
        color: '#ffffff',
        textAlign: 'center',
        zIndex: 2,
      },
      {
        id: 't_head',
        type: 'text',
        x: 60,
        y: 110,
        width: 520,
        height: 110,
        content: `Mastering ${cleanTopic}`,
        fontSize: 36,
        fontWeight: 'bold',
        color: '#ffffff',
        textAlign: 'left',
        zIndex: 2,
      },
      {
        id: 't_desc',
        type: 'text',
        x: 60,
        y: 235,
        width: 480,
        height: 90,
        content: `This structured SCORM module equips professionals with foundational principles, operational frameworks, and actionable execution strategies in ${cleanTopic}.`,
        fontSize: 16,
        fontWeight: 'normal',
        color: '#94a3b8',
        textAlign: 'left',
        zIndex: 2,
      },
      {
        id: 'c_obj',
        type: 'callout',
        x: 60,
        y: 345,
        width: 480,
        height: 110,
        variant: 'tip',
        title: 'Learning Objective',
        content: 'Review the key concepts and pass the knowledge evaluation to receive LMS completion credit.',
        zIndex: 2,
      },
      {
        id: 'img_hero',
        type: 'image',
        x: 570,
        y: 70,
        width: 330,
        height: 390,
        url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=700&q=80',
        alt: 'Course Overview',
        objectFit: 'cover',
        borderRadius: 16,
        opacity: 0.95,
        shadow: true,
        zIndex: 2,
      },
    ],
  });

  // Content slides: enough of them to honour the requested course length.
  const contentSections = [
    {
      title: 'Core Principles & Framework',
      heading: `Fundamental Pillars of ${cleanTopic}`,
      pillars: [
        {
          title: 'Pillar 1: Analysis',
          content:
            'Systematically assess current operating benchmarks, baseline metrics, and risk factors before implementing changes.',
          variant: 'info' as const,
        },
        {
          title: 'Pillar 2: Implementation',
          content:
            'Deploy modular, repeatable procedures. Emphasize continuous quality checks and proactive communication.',
          variant: 'tip' as const,
        },
        {
          title: 'Pillar 3: Governance',
          content:
            'Document standards clearly, establish audits, and track performance indicators against organizational objectives.',
          variant: 'warning' as const,
        },
      ],
    },
    {
      title: 'Applying It Day To Day',
      heading: `Putting ${cleanTopic} Into Practice`,
      pillars: [
        {
          title: 'Prepare',
          content:
            'Check tools, permissions and the environment before starting. Most incidents trace back to skipped preparation.',
          variant: 'info' as const,
        },
        {
          title: 'Perform',
          content:
            'Follow the agreed procedure in order. Stop and escalate when a step does not match the expected result.',
          variant: 'tip' as const,
        },
        {
          title: 'Record',
          content:
            'Log what was done, by whom and when. Records prove compliance and feed the next improvement cycle.',
          variant: 'warning' as const,
        },
      ],
    },
    {
      title: 'Common Pitfalls',
      heading: `Where ${cleanTopic} Usually Goes Wrong`,
      pillars: [
        {
          title: 'Rushing',
          content:
            'Skipping checks under time pressure is the most common cause of avoidable error. Build the check into the task.',
          variant: 'warning' as const,
        },
        {
          title: 'Assumptions',
          content:
            'Unspoken expectations cause most handover failures. Confirm in writing what "done" means.',
          variant: 'info' as const,
        },
        {
          title: 'No Feedback',
          content:
            'Without a reporting loop, the same issue recurs. Always close the loop on reported problems.',
          variant: 'tip' as const,
        },
      ],
    },
    {
      title: 'Sustaining Improvement',
      heading: `Keeping ${cleanTopic} Reliable Over Time`,
      pillars: [
        {
          title: 'Measure',
          content: 'Track a small number of indicators consistently rather than many indicators badly.',
          variant: 'info' as const,
        },
        {
          title: 'Review',
          content: 'Schedule periodic reviews and treat findings as improvements rather than blame.',
          variant: 'tip' as const,
        },
        {
          title: 'Refresh',
          content: 'Update training and procedures when tools, rules or people change.',
          variant: 'warning' as const,
        },
      ],
    },
  ];

  const contentSlideCount = Math.max(1, count - 2);
  for (let index = 0; index < contentSlideCount; index += 1) {
    const section = contentSections[index % contentSections.length];
    const suffix = index === 0 ? '' : ` ${index + 1}`;
    pages.push({
      id: `p_ai_${index + 2}`,
      title: index === 0 ? section.title : `${section.title} (${index + 1})`,
      width: 960,
      height: 540,
      background: {
        type: 'color',
        value: '#f8fafc',
      },
      nodes: [
        {
          id: `t_c${index}_head`,
          type: 'text',
          x: 60,
          y: 50,
          width: 840,
          height: 45,
          content: `${section.heading}${suffix}`,
          fontSize: 28,
          fontWeight: 'bold',
          color: '#0f172a',
          textAlign: 'left',
          zIndex: 2,
        },
        ...section.pillars.map((pillar, pillarIndex) => ({
          id: `call_${index}_${pillarIndex}`,
          type: 'callout' as const,
          x: 60 + pillarIndex * 290,
          y: 130,
          width: 260,
          height: 330,
          variant: pillar.variant,
          title: pillar.title,
          content: pillar.content,
          zIndex: 2,
        })),
      ],
    });
  }

  // Slide 3: Knowledge Evaluation Quiz
  pages.push({
    id: 'p_ai_3',
    title: 'Knowledge Evaluation Quiz',
    width: 960,
    height: 540,
    background: {
      type: 'color',
      value: '#f1f5f9',
    },
    nodes: [
      {
        id: 'q_eval',
        type: 'quiz',
        x: 80,
        y: 50,
        width: 800,
        height: 440,
        quizType: 'single',
        question: `When executing high-reliability practices in ${cleanTopic}, what is the recommended primary approach?`,
        options: [
          {
            id: 'opt_1',
            text: 'Rely solely on informal memory and avoid documenting procedures.',
            isCorrect: false,
            feedback: 'Incorrect. Unstandardized processes lead to variance and elevated risk.',
          },
          {
            id: 'opt_2',
            text: 'Establish verified standard operating procedures and measure outcomes systematically.',
            isCorrect: true,
            feedback: 'Correct! Systematic standardization and continuous measurement ensure reliable outcomes.',
          },
          {
            id: 'opt_3',
            text: 'Skip initial baseline analysis to expedite final deliverables.',
            isCorrect: false,
            feedback: 'Incorrect. Skipping analysis blinds teams to fundamental failure modes.',
          },
        ],
        points: 100,
        showFeedbackImmediately: true,
        zIndex: 2,
      },
    ],
  });

  return {
    id: 'AI_COURSE_' + Math.random().toString(36).substring(2, 8).toUpperCase(),
    title: `${cleanTopic} Comprehensive Guide`,
    description: `Instructional e-learning course on ${cleanTopic} with interactive evaluation`,
    version: '1.0.0',
    author: 'AI Course Studio',
    passingScore: 80,
    estimatedMinutes: 8,
    completionCriteria: 'all_pages_and_quiz',
    canvasWidth: 960,
    canvasHeight: 540,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    pages,
  };
}
