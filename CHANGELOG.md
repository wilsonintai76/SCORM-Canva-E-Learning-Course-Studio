# Changelog

Versions follow [Semantic Versioning](https://semver.org/). The version in `package.json` is the
single source of truth: it names the installer, appears in the title bar, and is written into every
exported SCORM package as a comment, so a package on an LMS can always be traced to a build.

## [1.2.0] - 2026-11-30

### One player instead of two

The preview was a separate React re-implementation of the player (747 lines) that had to be edited
in lockstep with the generated package player. It had already drifted: narration played in neither
until both were fixed, and every later feature had to be written twice.

- Preview now renders the generated player HTML in an iframe and exposes the in-app mock LMS as
  `window.API`, so the frame finds it exactly the way it finds an LMS in Moodle.
- All runtime behaviour — navigation, quizzes, hotspots, embeds, narration, scoring, lesson status,
  `suspend_data` — comes from the shipped player. The SCORM debugger still records the traffic.
- Deleted `ScormPlayerModal.tsx` (747 lines) and `NarrationPlayer.tsx` (82 lines); the replacement is
  ~100 lines.
- Added a contract test asserting the player keeps the element ids and `window.parent.API` discovery
  the preview depends on, so the two cannot silently diverge again.

## [1.1.1] - 2026-11-30

### Tooling

- `npm run lint` now type-checks both projects **and** lints with `oxlint`; `npm run lint:all` also
  reports advisory warnings (accessibility and hook dependencies). ESLint could not be used because
  the installed TypeScript 7 is ahead of `typescript-eslint`'s supported range.
- Added Prettier, `.editorconfig`, and `npm run format` / `format:check`.
- `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` and `noImplicitOverride` are
  enabled in `tsconfig.json`; 93 unused imports and 27 dead declarations were removed.
- Added GitHub Actions CI (type-check, lint, tests, builds) and repaired `package-lock.json` so
  `npm ci` installs reproducibly.
- Added `LICENSE` (MIT) and a self-signed code-signing helper at
  `scripts/create-self-signed-cert.ps1`.
- Removed the dead second SCORM packager (`zipPackager.ts`); exports have always used
  `scormBundleService`.
- Added an error boundary so a render failure offers a reload instead of a blank window.

### Fixes

- The offline course generator now honours the requested course length. It previously always emitted
  three slides, so asking for 4–6 slides without an API key silently produced three.

## [1.1.0] - 2026-11-30

### Course library

- The **Courses** tab now lists your own projects under *My Courses*, above the starter templates.
- Save the open course, save a copy, open, rename inline, duplicate and delete (with confirmation).
  Each project is a JSON file under the user data folder, so it survives reinstalling the app.
- Once saved, a project autosaves shortly after you stop editing, and the header stays in sync.
- Opening a project snapshots the outgoing course into Version History first.

### Fixes

- Loading a starter course from the Courses panel no longer replaces the open project without a
  version snapshot — it goes through the same safe path as *New Course*.

## [1.0.0] - 2026-11-30

First versioned release. Everything below is included in this build; earlier installers were all
labelled `0.0.0` and could not be told apart.

### Authoring

- Import a PDF as slides — one full-slide image per page, with the page text extracted into speaker
  notes. Quality, fit mode, destination and notes can be set before importing.
- Convert an imported page into a native scored quiz in a single undo step, optionally keeping the
  page picture behind the question.
- Build a course skeleton from a pasted syllabus: AI outline when a provider is configured,
  deterministic heading-based outline otherwise.
- Hotspot questions — regions drawn on a picture, single or multi-select answers, per-region
  feedback, scored into `cmi.core.score.raw`.
- Embed node for external activities, restricted to `http`/`https` with sandbox presets.
- Spoken narration — read a slide's speaker notes with Edge neural voices (318 voices including
  Malay), per-slide voice choice or one voice for the whole course, stored and bundled with the
  course.
- Reopen an exported `.zip` and keep editing it; media is restored from the package.

### SCORM

- `cmi.core.lesson_status` now honours `completionCriteria` and can report `failed`. Previously the
  package only reported success on reaching the last slide, so an LMS could never see a failed
  attempt.
- Visited pages are tracked and persisted through `suspend_data`.
- Narration audio is externalised to `media/<id>.mp3` instead of being inlined as base64, so
  narrated courses no longer duplicate every file inside `index.html`.

### AI

- Bring-your-own-key providers (Gemini, DeepSeek, OpenAI, Ollama, custom) with keys encrypted at
  rest via the OS keychain.
- AI Studio reachable from the top bar and from the syllabus builder.

### Platform

- Electron desktop build with an offline media store and a filesystem-backed course cache.
- Version history: named snapshots, restore, delete, 20 retained, plus an automatic snapshot before
  any action that replaces the current course.
