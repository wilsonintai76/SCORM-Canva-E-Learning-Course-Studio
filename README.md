# SCORM Canva — E-Learning Course Studio

A Canva-style visual authoring studio for **SCORM 1.2** e-learning courses: slide canvas, interactive
quizzes, branching, live SCORM player simulation, and one-click `.zip` packaging for any LMS.
Runs as a Windows desktop app (Electron) or in a browser.

## Requirements

- Node.js 20+

## Development

```bash
npm ci                 # install exactly what the lockfile pins
npm run dev            # browser dev server on http://localhost:3000
npm run desktop        # build + run the Electron app
```

Quality gates (the same checks CI runs on every push):

```bash
npm run lint           # tsc (both projects) + oxlint — errors only
npm run lint:all       # the same, plus advisory warnings
npm test               # unit tests (node:test via tsx)
npm run verify         # lint + test + build in one go
npm run format         # Prettier write; format:check verifies formatting
```

ESLint is deliberately not used: it cannot run against TypeScript 7 yet, because
`typescript-eslint` supports `<6.1.0`. `oxlint` parses TypeScript natively and covers the same
correctness rules. Revisit once `typescript-eslint` ships TypeScript 7 support.

## Desktop app

```bash
npm run desktop    # build + launch the Electron shell (loads the real build from dist/)
npm run pack       # unpacked build in release/win-unpacked (fast smoke test)
```

## Building and signing the Windows installer

```bash
npm run dist:win
```

The installer is named from `package.json` (`SCORM Canva Studio-<version>-Setup.exe`) and the version
appears in the title bar plus a comment at the top of every exported SCORM package.

Unsigned builds trigger Windows SmartScreen ("unknown publisher"). To produce a signed build:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/create-self-signed-cert.ps1
$env:CSC_LINK='build\scorm-canva-selfsigned.pfx'
$env:CSC_KEY_PASSWORD='scorm-canva-dev'
npm run dist:win
```

A self-signed certificate only removes the warning for people who explicitly trust that
certificate — usually just you, for testing. Distributing to others needs a certificate from a
public CA; electron-builder picks it up through the same two environment variables. Never commit a
`.pfx` file (`.gitignore` already blocks it).

## Preview

**Project Actions → Preview SCORM Player** loads the *generated* player HTML in an iframe — the same
file that goes into the `.zip` — with the in-app mock LMS exposed as `window.API`. There is no second
renderer to keep in sync: navigation, quizzes, hotspots, embedded activities, narration, scoring and
`cmi.core.lesson_status` all behave exactly as they will in Moodle. The SCORM debugger records the
same traffic. *Restart attempt* resets the mock and reloads the frame.

## Importing PDFs

Existing decks and worksheets can be pulled straight into a course: **Project Actions → Import PDF
as Slides**, the Quick Actions palette (`import`), or drop a `.pdf` onto the canvas.

- Every PDF page is rendered to a PNG (1440 / 1920 / 2560 px wide) and becomes one slide, so the
  result is pixel-perfect without reconstructing fonts or layout.
- The slide title comes from the first line of text on the page, and the same text is stored as the
  image's alt text for accessibility.
- The page's **text layer is copied into the speaker notes** (unless you untick it), rebuilt from the
  PDF's fragments into reading-order paragraphs. The importer reports how many pages had text, so a
  scanned PDF is obvious up front.
- Page fit: *Fit inside slide* (letterbox) or *Fill slide* (crops the edges).
- Slides are added after the current ones, or replace the whole deck — either way it is a single
  undo step.
- Imported pages are copied into the media store as `media://<hash>.png` and written as real
  `media/` files inside the SCORM package, so the LMS plays them offline.
- The picture itself stays a picture (use *Convert page to quiz* for a native question); the notes
  are plain editable text, and PDF links/animations are not carried over.

### Turning an imported page into a scored question

A picture of a test cannot be graded, so convert those pages instead: select the page picture and
use **Convert page to quiz** in the inspector, or run **Convert Slide to Quiz** from Quick Actions.

- Pick the slide, write the prompt and answers, mark the correct one (single, multiple or true/false).
- Feedback and an optional explanation are pre-filled with sensible SCORM defaults.
- The picture is replaced by a native quiz node; tick *Keep the page picture behind the question*
  when the page is a diagram the learner should still see.
- The conversion is a single undo step, and the result is validated against the same rules the
  SCORM export uses, so the question really does report `score.raw` to the LMS.

## Hotspot questions

**Elements → Hotspot Question** adds a picture the learner has to click: "click the micrometer",
"click the worn tooth", "click the valve that is open".

- Drop regions on the picture in the inspector (drag to move, drag a corner to resize). Region
  coordinates are stored relative to the image, so they survive resizing the node or the slide.
- Mark one or more regions correct, give each a label and optional feedback.
- Answer type: *One region* (single choice) or *All correct regions* (multiple select).
- Scored exactly like a quiz: points roll into `cmi.core.score.raw`, and a course whose completion
  rule requires the quiz needs the hotspot answered correctly.
- The editor draws regions as overlays; the learner only sees them in Preview and in the packaged
  player. A drag pushes a single undo entry that restores the original position.

## Reopening an exported package

**Project Actions → Open SCORM Package** reads a `.zip` this app produced and rebuilds the course
so you can keep editing it — slides, text, quizzes, hotspots, images and narration.

- The course definition comes from `course_data.json`; packages that only kept `index.html` are
  recovered from the embedded `course.json` script instead.
- Media referenced as `media/<hash>.<ext>` is read back out of the zip and stored again, so pictures
  and voiceovers render immediately and are re-bundled on the next export.
- Importing replaces the open project, so the outgoing course is snapshotted first
  (`Before SCORM import · <title>`) and can be restored from Version History.
- Packages from other authoring tools (Storyline, Captivate, Articulate) contain compiled HTML with
  no course definition. They are refused with an explanation rather than imported as broken slides —
  rebuild them, or host the SCO and add it as an **Embed Web Activity**.

## My Courses

The **Courses** tab keeps your projects, not just templates. Each saved course is a JSON file, so it
survives reinstall — courses live in the user data folder, never in the installation directory.

- **Save course** stores the open project; after the first save it updates the same entry, and
  autosaves about two seconds after you stop editing.
- **Save as new** copies the open course into a second entry (the open course becomes the copy, like
  "Make a copy" in a document editor) so two entries never share a name.
- Each card can be **opened**, **renamed** inline, **duplicated**, or **deleted** (with a confirm
  step). Opening a project snapshots the outgoing one into Version History first.
- Storage: `%APPDATA%\SCORM Canva Studio\courses\<id>.json` on desktop, `localStorage` in a browser
  tab. Media stays in the shared content-addressed store, so projects do not duplicate assets.

## Version history

Every snapshot is tagged with the project it belongs to. The drawer opens on **This course** and
keeps the newest 20 snapshots per project, so a busy course can no longer push another course's
history out of the list. Switch to **All courses** to see everything; snapshots from other projects
are labelled with their course name.

Restoring always loads the snapshot into the open editor, so you can compare an old state against the
course you are working on.

## Backup and restore

**My Courses → Backup all** writes a `.zip` containing every saved project plus every image and audio
file those projects use. **Restore** reads such a zip back and adds the courses as new entries — it
never overwrites what is already here.

Media is content-addressed, so restoring the files is enough for the saved references to resolve
again; nothing is rewritten.

## Reclaiming disk space

**Project Actions → Media Manager → Clean up unused files** deletes stored media that nothing points
at any more: not the open course, not any saved project, not any version snapshot. It refuses to run
if a project cannot be read, so a read failure can never be mistaken for "unused".

## Starter E-Learning Courses

The two cards under **My Courses** are built-in templates. Loading one replaces the open course and
snapshots the previous one first.

## AI providers (bring your own key)

The AI palette works with **your own** key or a **local model** - no requests pass through any
server of ours. Open the palette, click the gear icon, then pick a provider:

| Provider | Needs a key | Notes |
| --- | --- | --- |
| Google Gemini | Yes | Free tier; reliable JSON output |
| DeepSeek | Yes | Low cost, OpenAI-compatible |
| OpenAI | Yes | Any GPT model |
| Ollama (local) | No | Fully offline; installed models are detected automatically |
| Custom endpoint | Optional | Any OpenAI-compatible server (LM Studio, vLLM, Azure, OpenRouter) |

- Keys are encrypted at rest with the OS credential vault (`safeStorage`) in
  `%APPDATA%\SCORM Canva Studio\ai-keys.json`. A plain browser falls back to local storage.
- Provider requests are proxied through the desktop main process, which allows only the listed
  hosts plus `localhost`, so local models work despite browser CORS rules.
- Local models get a 5-minute timeout (remote: 2 minutes) because 7B models are slow.
- If no provider is configured, or a call fails, the studio falls back to a built-in offline
  course template so authoring is never blocked.
- Quality note: coding-tuned models (e.g. `qwen2.5-coder`) sometimes ignore the requested topic.
  Use a general instruct model such as `llama3.1:8b` for course writing.

## Building a course from a syllabus

**Project Actions → Build from Syllabus** (or the `syllabus` quick action) turns existing curriculum
into a course in three reviewable steps:

1. **Syllabus** — paste the text, or load a `.pdf` (its text layer is extracted, no OCR). A course
   title is optional.
2. **Outline** — one model call maps the syllabus into modules → topics → learning objectives, shown
   as a checklist. Untick anything that should not become a slide. With no provider configured the
   outline is derived deterministically from headings, so this step always works offline.
3. **Slides** — one model call per selected topic writes the slide (headline, body, callout) and, if
   enabled, a scored quiz on each module's last topic. Slides are appended to the course in syllabus
   order as a single undo step.

Notes:

- The whole run is undoable with `Ctrl+Z`, so a bad outline costs nothing.
- A topic whose call fails falls back to an offline skeleton (title plus its objectives) instead of
  aborting the run; the summary says how many fell back.
- Prompts cap the syllabus at 20,000 characters and the outline at 12 modules / 60 topics.
- Local 7–8B models handle step 2 poorly on long syllabi — prefer a hosted model for the outline
  pass, or keep syllabi short.

## Where data lives

| Data | Location |
| --- | --- |
| Course, theme, editor session | app `localStorage` (autosaved) |
| Course images | `%APPDATA%\SCORM Canva Studio\media\` (content-addressed files) |
| API keys | `%APPDATA%\SCORM Canva Studio\ai-keys.json` (encrypted) |
| Exports | wherever you choose in the native Save dialog |

Media is stored as short `media://<hash>.<ext>` references in the course JSON, so project files stay
small and the SCORM package ships real `media/` files instead of base64 blobs.

## Project layout

```text
electron/          main + preload (window, native menu, IPC, AI proxy, secret store)
src/
  components/      UI (canvas, inspector, sidebar, modals, palette)
  data/            templates, slide layouts, blank-course factory
  media/           media store: refs, hydration, SCORM externalisation
  packager/        imsmanifest.xml + standalone player + zip
  scorm/           SCORM 1.2 runtime, suspend data, mock LMS
  services/        AI providers, SCORM bundling, PDF rendering, syllabus outlines
  store/           course store (undo, versions, persistence)
  utils/           pure helpers
```
