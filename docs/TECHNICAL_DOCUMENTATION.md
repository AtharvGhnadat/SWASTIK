---
title: EMO AI Companion — Technical Documentation
---

# EMO AI Companion

## Technical Documentation

> Historical design snapshot from before SWASTIK v1.1.0. See the [documentation index](README.md)
> for the current requirements, API configuration, build, and release instructions.

### Document Information

| Field                 | Details                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Project               | EMO AI Companion                                                                            |
| Repository            | `AtharvGhnadat/AICA-2`                                                                      |
| Package version       | 1.0.0 (`package.json`)                                                                      |
| Documentation version | 1.0                                                                                         |
| Last updated          | 2026-08-13                                                                                  |
| Primary technology    | React 19 + TypeScript, Vite                                                                 |
| Status                | Active development, no tagged releases (128 commits, 2026-02 to 2026-07 at time of writing) |
| License               | MIT                                                                                         |

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [System Architecture](#3-system-architecture)
4. [Application Structure](#4-application-structure)
5. [Application Flow](#5-application-flow)
6. [Major Modules and Features](#6-major-modules-and-features)
7. [Data and Storage](#7-data-and-storage)
8. [API Documentation](#8-api-documentation)
9. [Authentication and Authorization](#9-authentication-and-authorization)
10. [Configuration and Environment](#10-configuration-and-environment)
11. [Development Setup](#11-development-setup)
12. [Coding Standards and Engineering Practices](#12-coding-standards-and-engineering-practices)
13. [Git and Development Workflow](#13-git-and-development-workflow)
14. [Testing](#14-testing)
15. [Deployment and Production](#15-deployment-and-production)
16. [Security](#16-security)
17. [Error Handling and Logging](#17-error-handling-and-logging)
18. [External Services and Integrations](#18-external-services-and-integrations)
19. [Important Technical Decisions](#19-important-technical-decisions)
20. [Known Limitations and Technical Debt](#20-known-limitations-and-technical-debt)
21. [Troubleshooting](#21-troubleshooting)
22. [Maintenance Notes](#22-maintenance-notes)
23. [Change History](#23-change-history)

---

## 1. Project Overview

EMO AI Companion is a voice-driven AI tutor with an animated face UI, designed to run on a
touchscreen. A user taps the screen, speaks a question, and gets a spoken answer back in real
time. When the topic calls for it, the assistant can pull up a relevant image alongside its
explanation — the system prompt frames it as a teacher who can "show" a diagram while talking.

The primary deployment target is a Raspberry Pi 5 driving a dedicated touchscreen in kiosk mode
(no window chrome, boots straight into the app), with a secondary target of an Android tablet. The
same React codebase also runs as a plain web app. There are no user accounts — this is a
single-device, walk-up-and-use interface, not a multi-tenant product.

Core capabilities, as implemented:

- Real-time voice conversation over a WebSocket connection to Google's Gemini Live API.
- On-screen image display triggered by the model itself, via three function tools it can call
  mid-conversation (`show_visual`, `close_visual`, `check_visual`).
- A three-tier image search fallback so the app keeps working with no API key configured, at
  reduced image quality.
- A settings panel for device name, mic sensitivity, volume, eye color, voice selection, and API
  keys, reached by double-tapping the screen.
- Three distribution shells from one build: browser, Electron (Pi kiosk), Capacitor (Android).

The system prompt embedded in `App.tsx` also specifies bilingual behavior (Marathi/English) and a
teacher persona, which shapes conversation style but isn't something covered further in this
document beyond noting it lives as a hardcoded string, not a configuration file.

## 2. Technology Stack

| Layer          | Technology                                                                       | Purpose                                  |
| -------------- | -------------------------------------------------------------------------------- | ---------------------------------------- |
| Framework      | React 19                                                                         | UI                                       |
| Language       | TypeScript 5.8 (strict mode)                                                     | Application code                         |
| Build tool     | Vite 6                                                                           | Dev server, bundling                     |
| Styling        | Tailwind CSS 4 (`@tailwindcss/vite`, no `tailwind.config.js` — CSS-first config) | Styling                                  |
| Animation      | Framer Motion                                                                    | Eye/face animation                       |
| AI             | `@google/genai` (Gemini Live API, model `gemini-3.1-flash-live-preview`)         | Conversational voice AI, real-time audio |
| Image search   | Serper.dev API (primary), Wikimedia Commons API (fallback)                       | Visual context images                    |
| Desktop shell  | Electron 33 + electron-builder                                                   | Raspberry Pi kiosk packaging             |
| Mobile shell   | Capacitor 8 (`@capacitor/core`, `@capacitor/android`, `@capacitor/app`)          | Android packaging                        |
| Serverless     | Vercel (auto-detected `api/` function)                                           | Image-search fallback endpoint           |
| Linting        | ESLint 9 (flat config), `typescript-eslint`, `eslint-plugin-react-hooks`         | Static analysis                          |
| Formatting     | Prettier 3                                                                       | Code formatting                          |
| Git hooks      | Husky + lint-staged                                                              | Pre-commit enforcement                   |
| Database       | None                                                                             | —                                        |
| Authentication | None                                                                             | —                                        |
| Testing        | None                                                                             | —                                        |

`express`, `cors`, `dotenv`, `axios`, and `nodemon` are listed in `package.json` dependencies but
are not imported anywhere in the tracked source. They appear to be left over from an earlier
architecture (see [Section 4](#4-application-structure), `client/`/`server/`).

## 3. System Architecture

There is no application backend in the conventional sense. The React app, running in whichever
shell (browser, Electron, or Capacitor WebView), connects directly to Gemini's Live API and to the
image-search providers over the open internet. The only server-side code that runs in production
is a single Vercel function, used purely as a fallback.

```mermaid
flowchart TD
    U[User — mic + touchscreen] --> Shell
    Shell["React app<br/>(browser / Electron / Capacitor WebView)"]
    Shell -- WebSocket, PCM audio --> Gemini[Gemini Live API]
    Shell -- HTTPS, image search --> Serper[Serper API]
    Shell -- HTTPS fallback --> Vercel["Vercel function<br/>(api/image-search.js)"]
    Vercel --> Serper
    Shell -- HTTPS fallback --> Wiki[Wikimedia Commons API]
    Shell -- read/write --> LS[(localStorage)]
```

`Shell` is the same `App.tsx` bundle in all three environments — Electron and Capacitor just point
their native container at the built output (or, for Electron in development, at the Vite dev
server) and expose a couple of native APIs for window controls and process exit.

**Frontend.** Everything lives at the repository root rather than under `src/` — see
[Section 4](#4-application-structure). `App.tsx` is a single large component that owns essentially
all application state, the Gemini session lifecycle, and the audio pipeline. Presentational pieces
live in `components/`. State management is plain `useState`/`useRef`, with no external state
library — refs specifically give long-lived async callbacks (WebSocket event handlers, timers)
access to current values without going stale between renders.

**Backend/API.** `api/image-search.js`, a Vercel serverless function. It exists because the
client-side Serper call needs a key, and not every deployment has one configured — see
[Section 8](#8-api-documentation).

**Database.** None. See [Section 7](#7-data-and-storage).

**Authentication.** None. See [Section 9](#9-authentication-and-authorization).

**External services.** Gemini Live API, Serper.dev, Wikimedia Commons, and (for the Android shell)
a fixed Vercel deployment URL. Detailed in [Section 18](#18-external-services-and-integrations).

**Background processes.** None inside the app itself. On the Raspberry Pi deployment, a systemd
user service keeps the Electron process running and restarts it on failure — this is operating
system configuration, not application code (see [Section 15](#15-deployment-and-production)).

**File/storage handling.** No file uploads exist anywhere in the app. The only persistent client
storage is `localStorage`, used for a handful of settings fields (see
[Section 7](#7-data-and-storage)).

## 4. Application Structure

There is no `src/` directory. The app is a flat Vite project.

```text
.
├── App.tsx                    entire application logic and top-level UI
├── index.tsx                  ReactDOM root, renders <App /> in <StrictMode>
├── index.html                 Vite entry HTML, CSP meta tag, font links
├── index.css                  Tailwind import + a handful of global rules
├── types.ts                   shared TS types (Settings, DeviceStatus, VisualContext, ...)
├── constants.tsx               DEFAULT_SETTINGS, audio sample rates, eye color presets
├── global.d.ts                 ambient types for window.electronAPI, navigator.app, etc.
│
├── components/
│   ├── EyeDisplay.tsx          animated eyes (blink, saccades, speaking animation)
│   ├── RobotFacePanel.tsx      left panel: face + status pill + error message
│   ├── SplitRobotLayout.tsx    cross-fades between face panel and visual context panel
│   ├── VisualContextPanel.tsx  right panel: shows the image Gemini asked for
│   ├── SettingsMenu.tsx        device name / API keys / eye color / voice / reboot
│   ├── StatusBadge.tsx         loading/success/error pill used in VisualContextPanel
│   └── TouchScrollArea.tsx     scroll container with hidden scrollbars, touch-tuned
│
├── services/
│   └── visualContextService.ts image search: Serper → Vercel fallback → Wikimedia Commons
│
├── public/
│   ├── mic-processor.js        AudioWorkletProcessor — not bundled by Vite, loaded at runtime
│   ├── manifest.webmanifest    PWA manifest
│   └── icon.png
│
├── api/
│   └── image-search.js         Vercel serverless function, the one real backend endpoint
│
├── electron/
│   ├── main.cjs                 BrowserWindow setup, mic permission grant, window IPC
│   └── preload.cjs              contextBridge → window.electronAPI
│
├── android/                     Capacitor-generated native Android project (generated)
├── icons/                       PWA icon set (multiple sizes)
├── assets/                      icon/logo/splash source images
│
├── vite.config.ts               dev server, env var injection, path alias, plugins
├── tsconfig.json                root TS config (strict mode)
├── eslint.config.js             flat ESLint config
├── capacitor.config.ts          Android shell config
├── setup-pi.sh / launch.sh      Raspberry Pi kiosk install + boot scripts
└── emo-ai-companion.desktop     Linux desktop entry for manual launch
```

**`client/` and `server/` are not used.** Every file under `client/src/` and
`server/routes/image-search.ts` contains exactly one line — `export {};`. They're empty stubs:
no logic, no exports, nothing imported from them anywhere in the codebase, and nothing in
`package.json` scripts touches either directory. This reads as an earlier restructuring — likely
toward a `client/` + `server/` split, consistent with the `server/.env` reference in an older
version of the project README — that was started and abandoned before any code was written into
it. The working implementation is the root-level structure described above. Anyone cleaning this
up should confirm with a repo-wide search for imports first, but on inspection, removing both
directories would be a no-op for the running application.

**Where new code belongs:**

| Adding...                              | Goes in                                                                                                                                            |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new visible UI piece                 | `components/`, wired into `App.tsx`                                                                                                                |
| A new Gemini tool (like `show_visual`) | Tool declaration in `App.tsx`'s `startSession` config, handling in the `onmessage` callback's `toolCall` branch                                    |
| A new external API call                | `services/`, following the try/catch-per-strategy pattern in `visualContextService.ts`                                                             |
| A new persisted setting                | `types.ts` (`Settings`), `constants.tsx` (`DEFAULT_SETTINGS`), and a `STORAGE_KEY_*` load/persist pair in `App.tsx` if it needs to survive reloads |
| A new Electron-only capability         | `electron/preload.cjs` (expose via `contextBridge`), `electron/main.cjs` (IPC handler), typed in `global.d.ts`                                     |

## 5. Application Flow

### Conversation flow

```text
Tap screen
→ getUserMedia (mic access)
→ ai.live.connect() — WebSocket session opens
→ status: "thinking" → "listening"
→ user speaks, audio streamed continuously to Gemini
→ Gemini's server-side VAD detects a turn, responds
→ status: "speaking" (audio played back through Web Audio)
→ status returns to "listening"
```

There's no explicit "end conversation" action — the session stays open until the user closes the
app, an error forces a reconnect, or the tab/window is closed. The `App.tsx` cleanup effect closes
the session on unmount.

### Tool-call flow (visual context)

```mermaid
sequenceDiagram
    participant User
    participant App as App.tsx
    participant Gemini as Gemini Live
    participant Search as visualContextService

    User->>App: speaks
    App->>Gemini: streamed PCM16 audio
    Gemini->>App: toolCall show_visual({ topic })
    App->>Search: searchImage(topic)
    Search-->>App: image result (or null)
    App->>Gemini: sendToolResponse (SUCCESS/ERROR)
    Gemini->>App: audio (spoken explanation)
    App->>User: plays audio, renders VisualContextPanel
```

The model decides on its own, based on the system prompt, when a new topic warrants an image, when
to keep the existing one, and when to close it — the app has no independent topic-detection logic
of its own. It only implements the handler side of three declared tools; see
[Section 8](#8-api-documentation).

### Image search fallback flow

```mermaid
flowchart TD
    Start[show_visual tool call] --> Direct{Serper key configured?}
    Direct -- yes --> D[Direct call to google.serper.dev/images]
    Direct -- no / fails --> V[POST to Vercel function api/image-search]
    V -- fails / no key anywhere --> W[Wikimedia Commons search API]
    D -- ok --> Cache[LRU cache, 10 entries]
    V -- ok --> Cache
    W -- ok --> Cache
    Cache --> Render[VisualContextPanel]
```

### Audio pipeline

```text
Mic (getUserMedia)
→ AudioWorklet (public/mic-processor.js) — batches raw samples into 1024-sample chunks
→ buffered to ~4096 samples in App.tsx
→ downsampled to 16kHz
→ encoded as PCM16, base64
→ sendRealtimeInput → Gemini

Gemini response (24kHz PCM16, base64)
→ decoded
→ scheduled through AudioBufferSourceNode (queued via nextStartTimeRef so chunks play back-to-back)
→ speakers
```

The AudioWorklet runs in a separate audio-rendering thread the bundler doesn't touch — it's loaded
at runtime via `audioWorklet.addModule('./mic-processor.js')`, not compiled through Vite/TypeScript.

Voice activity detection is not done client-side. An earlier version tracked speech start/end
locally; that was removed in favor of streaming continuous audio and letting Gemini Live's own
server-side VAD detect turns (see [Section 19](#19-important-technical-decisions)).

## 6. Major Modules and Features

### `App.tsx` — session lifecycle and orchestration

Owns the Gemini Live connection (`startSession`, `endSession`, `scheduleReconnect`), all audio
encode/decode utilities, the tool-call handler, and the top-level layout. Connection state is
tracked through a `DeviceStatus` enum (`idle | listening | thinking | speaking | error`) that
drives both the UI and internal logic (e.g. suppressing a forced reconnect while `thinking`).

Reconnection uses linear backoff (`RECONNECT_DELAY_MS * attempt`, capped at
`MAX_RECONNECT_ATTEMPTS = 5`), after which the UI shows "Connection lost – tap to retry" instead of
retrying automatically. `scheduleReconnect` and `startSession` each need to call the other
(reconnect needs to start a new session; session start needs to schedule a reconnect on failure).
This circular dependency is resolved with a ref indirection (`startSessionRef`) rather than a
shared dependency array, documented inline in the source.

A `setInterval` watchdog runs only while `status === 'speaking'`, and force-transitions back to
`listening` if no audio has been playing for 1.5 seconds — a defensive measure against the
connection getting stuck mid-turn.

### `services/visualContextService.ts` — image search

The only module with its own multi-strategy fetch logic. Tries direct Serper call, then the Vercel
fallback function, then Wikimedia Commons, in that order, returning on first success (flow diagram
in [Section 5](#5-application-flow)). Results are cached in an in-memory `Map` capped at 10 entries
(LRU eviction), keyed by the trimmed search question — cleared on page reload, not persisted.

### `components/EyeDisplay.tsx` — face animation

Purely presentational, driven by the `status` and `color` props. Handles three independent
animation loops: blinking (randomized interval, occasional double-blink), pupil drift/saccades
(interval length depends on status — faster when listening, slower otherwise), and a mouth-scale
animation that only runs while `status === 'speaking'`. All timers are refs, cleaned up on
unmount/status change.

### `components/SettingsMenu.tsx` — configuration UI

Edits device name, both API keys, eye color (5 presets), voice (4 of the 5 declared
`voiceName` options are actually selectable here — `Fenrir` exists in the type but has no UI
control), and triggers `onReboot`, which tears down and restarts the Gemini session with the new
settings applied. Also exposes a "Minimize" action tied to `window.electronAPI`.

### `components/VisualContextPanel.tsx` / `SplitRobotLayout.tsx` — visual context display

`SplitRobotLayout` cross-fades between the full-screen face view and a split view with the image
panel, based on `visualContext?.active`. `VisualContextPanel` renders the image with a fallback to
`thumbnailUrl` if the primary URL fails to load, and a `StatusBadge` reflecting the current search
state (`loading | success | error | none`).

## 7. Data and Storage

There is no database. Application state lives in React state for the duration of a session, and a
small subset is persisted client-side.

**`localStorage` keys** (all set/read in `App.tsx`):

| Key                                | Holds          |
| ---------------------------------- | -------------- |
| `emo_robot_name_swastik`           | Device name    |
| `emo_robot_gemini_api_key_swastik` | Gemini API key |
| `emo_robot_serper_api_key_swastik` | Serper API key |

Volume, mic sensitivity, eye color, and voice selection are **not** persisted — they reset to
`DEFAULT_SETTINGS` (`constants.tsx`) on every reload.

**In-memory only:** the image search result cache in `visualContextService.ts` (10-entry LRU,
cleared on reload).

There is no server-side data store of any kind, no migrations, and no seed data — nothing in this
repository suggests a database was ever wired in, beyond the unused `client/`/`server/` stubs
described in [Section 4](#4-application-structure).

## 8. API Documentation

### `POST /api/image-search`

Vercel serverless function (`api/image-search.js`). The fallback tier in the image-search chain —
see [Section 5](#5-application-flow).

**Authentication.** None. CORS is open (`Access-Control-Allow-Origin: *`). No rate limiting.

**Request:**

```json
{
  "question": "photosynthesis diagram",
  "serperApiKey": "optional — overrides the server's own SERPER_API_KEY"
}
```

**Response — success (200):**

```json
{
  "success": true,
  "imageUrl": "https://...",
  "thumbnailUrl": "https://...",
  "title": "Photosynthesis diagram",
  "explanation": "",
  "searchQuery": "photosynthesis diagram",
  "imageSource": "serper"
}
```

`explanation` is always an empty string — the field exists in the response shape but nothing
currently populates it.

**Errors:**

| Status | Body                                                                 | Cause                                                                   |
| ------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 400    | `{ "success": false, "error": "Question is required" }`              | Missing `question`                                                      |
| 400    | `{ "success": false, "error": "Serper API key not configured" }`     | No key anywhere (request body, `SERPER_API_KEY`, `VITE_SERPER_API_KEY`) |
| 404    | `{ "success": false, "error": "No image found" }`                    | Serper returned zero results                                            |
| 405    | `{ "success": false, "error": "Method not allowed" }`                | Non-`POST`, non-`OPTIONS` request                                       |
| 500    | `{ "success": false, "error": "Failed to fetch image from Serper" }` | Upstream Serper call threw                                              |

The handler strips common question phrasing ("what is", "explain", "show me a picture of", etc.)
before using it as both the search query and the returned title, and prefers the first of the top
5 Serper results whose `imageUrl` doesn't contain `fbsbx.com` or `lookaside` (Facebook CDN URLs
that tend to reject hotlinking). Input validation is a presence check only — no length limit, no
sanitization.

### Gemini Live tool-call contract

Declared in `App.tsx`, inside `startSession`'s `ai.live.connect(...)` config
(`tools[0].functionDeclarations`). This is the closest thing this application has to an internal
API — a contract between the app and the model, not an HTTP endpoint.

**`show_visual`** — called when the model wants to display an image for a new topic.
Parameters: `{ topic: string }` (required, used as the search query). The app calls
`visualContextService.searchImage`, shows a loading state, and responds with
`{ status: "SUCCESS", message: "..." }` or `{ status: "ERROR", message: "..." }`.

**`close_visual`** — called when the user has moved to an unrelated topic. No parameters. Sets
`visualContext.active = false` and responds `{ result: "Closed." }`.

**`check_visual`** — called when the model needs to know what's currently on screen (e.g. the user
asks about a specific part of the image). No parameters. Reads the current visual context ref and
returns the title, explanation, and image URL as text, which Gemini's multimodal capability can
resolve directly.

Unknown tool names fall through to a generic `{ result: "OK" }` response rather than erroring — no
other tools are currently declared or called.

## 9. Authentication and Authorization

Not implemented. There is no login, no session concept, no user accounts, and no server process
that could enforce access control even if one were added. This is a single-device, walk-up
interface — physical possession of the device (or the browser tab, in web mode) is the entire
trust boundary.

Settings — including both API keys — are reachable by double-tapping the screen or right-clicking,
with no PIN, password, or lock of any kind gating that panel.

## 10. Configuration and Environment

None of the environment variables below are strictly required — every key the app needs can be
typed directly into the Settings menu at runtime (persisted to `localStorage`, and given priority
over any env var). They exist for deployments where typing a key by hand isn't practical (the Pi
kiosk, the Vercel deployment).

**Root project** (`.env`, `.env.local`, read by `vite.config.ts` via `loadEnv`):

| Variable              | Required | Purpose                                                                                           |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`      | No       | Injected at build time as `process.env.API_KEY`/`process.env.GEMINI_API_KEY`; fallback Gemini key |
| `VITE_GEMINI_API_KEY` | No       | Alternate client-exposed fallback for the Gemini key                                              |
| `VITE_API_KEY`        | No       | Second alternate fallback for the Gemini key (checked last)                                       |
| `SERPER_API_KEY`      | No       | Injected at build time as `process.env.SERPER_API_KEY`; fallback Serper key                       |
| `VITE_SERPER_API_KEY` | No       | Alternate client-exposed fallback for the Serper key                                              |
| `VITE_VERCEL_API_URL` | No       | Overrides the hardcoded Vercel fallback URL (`https://aica-2.vercel.app/api/image-search`)        |

Lookup order (first non-empty wins): Gemini key — Settings/localStorage →
`VITE_GEMINI_API_KEY` → `process.env.API_KEY` → `VITE_API_KEY`. Serper key —
Settings/localStorage → `VITE_SERPER_API_KEY` → `process.env.SERPER_API_KEY`.

**Vercel deployment** (`api/image-search.js`, set in the Vercel project directly — server-side
only, never reaches the client bundle):

| Variable              | Required                                                | Purpose                                          |
| --------------------- | ------------------------------------------------------- | ------------------------------------------------ |
| `SERPER_API_KEY`      | Yes, unless the caller supplies one in the request body | Server-side Serper key for the fallback endpoint |
| `VITE_SERPER_API_KEY` | No                                                      | Alternate name the function also checks          |

No `.env.example` exists in the repository — this table is the closest equivalent. `dotenv` is a
listed dependency but unused; env loading goes through Vite's built-in `loadEnv`.

There is no distinction in code between "development" and "production" configuration beyond
`import.meta.env.MODE`/`isDev` checks already covered in [Section 15](#15-deployment-and-production)
— there's no separate config file per environment.

## 11. Development Setup

**Requirements:** Node.js 18+ (stated in the project README; not enforced via an `engines` field).
npm (the repo has a `package-lock.json`). Android Studio + SDK for Android builds. A Linux/WSL
environment for the Pi's `electron-builder --linux` targets.

**Installation:**

```bash
npm install
```

Also runs `npm run prepare` (`husky`), installing the git pre-commit hook.

**Environment setup:** see [Section 10](#10-configuration-and-environment). Not required to
launch — keys can be entered in Settings at runtime.

**Running locally:**

```bash
npm run dev            # Vite dev server, https://localhost:3000
npm run electron:dev   # Electron window against the dev server
```

The dev server runs over HTTPS via `@vitejs/plugin-basic-ssl` (a secure context is required for
microphone access) — expect a self-signed certificate warning on first load.

**Build:**

```bash
npm run build           # web build → dist/
npm run build:android   # web build + `npx cap sync android`
npm run electron:build  # Electron package, Linux/arm targets
```

**Linting:**

```bash
npm run lint
npm run lint:fix
```

**Formatting:**

```bash
npm run format
npm run format:check
```

**Type-checking** (no dedicated npm script currently wraps this):

```bash
npx tsc --noEmit
```

**Testing:** no test command exists. See [Section 14](#14-testing).

## 12. Coding Standards and Engineering Practices

### Currently enforced

**TypeScript** — `tsconfig.json` has `strict: true`, plus `noFallthroughCasesInSwitch` and
`noImplicitReturns`. ESLint's `no-explicit-any` (from `tseslint.configs.recommended`) treats `any`
as an error.

**ESLint** (`eslint.config.js`, flat config) — three scopes: browser TS/TSX (React Hooks rules,
`react-refresh/only-export-components`), Node-side TS under `server/`/`api/`, and plain JS under
`api/`, `electron/`, and config files. `eslint-config-prettier` is applied last in every scope so
formatting is never double-governed. `@typescript-eslint/no-unused-vars` is a warning, not an
error, and ignores identifiers prefixed with `_` — the project's convention for
"intentionally unused" (`catch (_) { /* reason */ }`). An empty catch block with no explanatory
comment is still a hard error.

**Prettier** — single quotes, semicolons, trailing commas, 100-character width, 2-space indent, LF
line endings (`.prettierrc.json`).

**Pre-commit hook** (Husky + lint-staged) — runs ESLint with `--fix` then Prettier on staged
`.ts`/`.tsx`/`.js`/`.cjs` files, and Prettier alone on staged `.json`/`.css`/`.md`/`.html` files.
An unfixable ESLint error blocks the commit.

### Team convention (observed, not enforced by tooling)

Components use `PascalCase` filenames, one component per file, `React.FC<Props>` with a colocated
`interface <Name>Props`. Constants are `SCREAMING_SNAKE_CASE`. Inside `App.tsx`, `useCallback` is
used for anything referenced in a `useEffect` dependency array or passed as a prop, and refs
mirror state that async callbacks need to read without going stale. Comments are sparse and
explain _why_, not _what_ — e.g. the note above the `startSessionRef` workaround. Network and
storage calls that can reasonably fail are wrapped in `try/catch` and degrade gracefully rather
than throwing; there's no central error boundary or reporting service.

## 13. Git and Development Workflow

No `CONTRIBUTING.md`, commit template, or enforced convention exists in the repository. Commit
history loosely follows a `type: description` shape (`fix:`, `feat:`, `refactor:`, `chore:`), but
nothing checks this — no commitlint, no `commit-msg` hook. History shows a single `main` branch
with at least one merged pull request; there's no documented branch-naming, review, or release
process. If a team needs one, it hasn't been decided yet in this repository — don't assume a
process that isn't written down anywhere.

## 14. Testing

There is no automated test suite. No test runner (Vitest, Jest, Playwright, or similar) is
installed, and `package.json` has no `test` script.

What currently substitutes for tests:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

These catch static issues (lint violations, type errors, bundler/import failures) but exercise
none of the runtime behavior — the Gemini connection, the audio pipeline, tool-call handling, or
the image-search fallback chain. Verifying a change today means running the app and manually
walking through the affected flow.

If tests are added later, the modules most amenable to it without new infrastructure are
`services/visualContextService.ts` and `api/image-search.js` — both are async logic with `fetch`
calls that can be mocked, with no DOM or Web Audio dependency. The Gemini session lifecycle and
audio pipeline in `App.tsx` are tightly coupled to `AudioContext`/`AudioWorklet`/`getUserMedia`/
WebSocket, none of which `jsdom` implements — meaningfully harder to test and not a good starting
point.

## 15. Deployment and Production

Three deployment targets, independent of each other at runtime.

**Vercel (web + serverless function).** The production build deploys to
`https://aica-2.vercel.app`. No `vercel.json` exists — deployment relies on Vercel's zero-config
detection (a Vite app at the root, `api/image-search.js` auto-detected as a function because it's
under `api/`). Build command is the standard `npm run build`. Required env var: `SERPER_API_KEY`.
This deployment matters beyond the web app itself: the Android build points directly at it (see
below), so a broken Vercel deploy breaks the Android app immediately with no local fallback.

**Raspberry Pi kiosk (Electron).** Installed via `setup-pi.sh`, run once on the device. It
installs Node 20 if missing, installs `unclutter` (hides the cursor), runs `npm install` and
`npm run build`, makes `launch.sh` and the built AppImage executable, and writes a systemd **user**
service (`~/.config/systemd/user/emo-ai-companion.service`) that runs `launch.sh` on boot with
`Restart=on-failure` (5 attempts / 120s window) and lingering enabled so it starts without a
desktop login. It also removes any duplicate autostart entries so systemd is the single launcher.
The actual AppImage/deb build is a separate step:

```bash
npm run electron:build:arm64   # or electron:build for armv7l
```

`launch.sh` — what systemd actually runs — takes a single-instance lock via `flock`, configures
Wayland/X11 display environment variables, disables screen blanking, hides the cursor, sets audio
to 100%, and execs the AppImage at `release/EMO AI Companion-1.0.0-arm64.AppImage`, falling back to
`npx electron .` if the AppImage isn't found. electron-builder (`package.json` → `"build"`) outputs
to `release/`, targeting `deb` and `AppImage` for `arm64`/`armv7l`, bundling `dist/`, `electron/`,
and `public/`.

**Android APK (Capacitor).**

```bash
npm run build:android   # vite build + npx cap sync android
```

Built/signed from Android Studio (`android/`, a generated Capacitor project — not meant to be
hand-edited outside its own config files). `capacitor.config.ts` sets `server.url` to the deployed
Vercel site rather than bundling `dist/`, so the installed APK is effectively a WebView shell
around the live production site, not an offline bundle.

**Rollback.** Not defined anywhere in the repository. Vercel rollback would go through Vercel's
own dashboard (standard platform behavior, not project-specific). Pi and Android rollback would
mean re-running the build/install steps against an older commit — no automated process exists for
either.

## 16. Security

**Authentication/authorization.** Not implemented — see [Section 9](#9-authentication-and-authorization).

**Implemented controls:**

- Electron process isolation: `nodeIntegration: false`, `contextIsolation: true`, and only three
  narrow IPC calls (`minimize`, `close`, `maximizeToggle`) exposed via `contextBridge`. The
  renderer has no direct Node.js or filesystem access.
- A CSP meta tag in `index.html` restricts `default-src` to `'self' file:` and allows `connect-src
*` (needed for the Gemini WebSocket and multiple image hosts with unpredictable origins).
- `referrer` meta set to `no-referrer`; images also set `referrerPolicy="no-referrer"` explicitly.
- The Vercel function sets CORS headers explicitly (see gap below for what the policy actually
  allows).

**Gaps:**

- **API keys are stored in `localStorage` as plaintext.** Any script running in the page's origin
  can read them. Combined with the CSP gap below, this is a real exposure path.
- **The CSP allows `'unsafe-inline'` scripts** (`script-src 'self' 'unsafe-inline'`), which defeats
  most of the XSS protection a CSP would otherwise provide.
- **`electron/main.cjs` disables TLS certificate validation unconditionally**
  (`app.commandLine.appendSwitch('ignore-certificate-errors')`), applied at startup regardless of
  the `isDev` check used later in the same file. The comment above it suggests this was meant for
  the local HTTPS dev server, but as written it also weakens certificate validation in the packaged
  production build, for every HTTPS connection the app makes.
- **The Vercel `image-search` endpoint has no authentication and no rate limiting.** Its CORS
  policy is wide open (`Access-Control-Allow-Origin: *`), and its own `SERPER_API_KEY` can be
  consumed by any caller who reaches the endpoint — nothing ties requests to this specific app.
- **Input validation is a presence check only**, on both `api/image-search.js` and
  `visualContextService.ts` — no length limits, no content sanitization.
- **No dependency scanning** — no Dependabot config, no `npm audit` step in any tooling (there is
  no CI to run one in).
- **Microphone permission is auto-granted in Electron**, with no consent prompt. Reasonable for a
  dedicated kiosk device where physical possession is the trust boundary; would not be appropriate
  if this shell were repurposed for general-audience distribution.

## 17. Error Handling and Logging

There's no structured logging or error-reporting service. Failures go to `console.error`/
`console.warn`, and where user-visible, to a single `errorMessage` string in `App.tsx` rendered in
`RobotFacePanel`.

Network and storage failures are handled locally and don't propagate as thrown exceptions to
callers: `visualContextService.ts` catches per-strategy and falls through to the next one;
`localStorage` reads/writes in `App.tsx` are wrapped in `try/catch` with a documented fallback
(e.g. an empty string if a saved key can't be read). Gemini connection errors (`onerror`/
`onclose` callbacks) set `errorMessage`, transition `status` to `'error'`, and trigger a
reconnect attempt through the backoff logic described in [Section 6](#6-major-modules-and-features).

There is no error boundary component — a rendering exception in the React tree isn't caught and
presented gracefully; it would surface as a blank screen, same as any unhandled React error would
without one configured.

## 18. External Services and Integrations

| Service                           | Purpose                                                              | Integration point                                                                              |
| --------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Gemini Live API (`@google/genai`) | Real-time voice conversation, function-calling for visual context    | `App.tsx`, direct WebSocket from the client                                                    |
| Serper.dev                        | Primary image search provider                                        | `services/visualContextService.ts` (direct), `api/image-search.js` (server-side fallback)      |
| Wikimedia Commons API             | Keyless last-resort image search                                     | `services/visualContextService.ts`                                                             |
| Vercel                            | Hosting for the web build and the `image-search` serverless function | `capacitor.config.ts` (Android points here), `services/visualContextService.ts` (fallback URL) |
| Google Fonts                      | Typeface (`Outfit`)                                                  | `index.html` `<link>` tags                                                                     |

The app has no fallback if Gemini Live itself is unavailable — the entire conversational feature
depends on it, and there's no offline or degraded conversation mode. The three-tier image search
fallback exists specifically because that dependency (Serper) is treated as optional, unlike
Gemini.

## 19. Important Technical Decisions

**Direct browser-to-Gemini connection, no backend relay.** The app opens its WebSocket session to
Gemini Live straight from the client rather than through a backend process. The commit history
shows this wasn't the first approach: one commit ("redesign architecture to HTTP streaming via
Vercel Edge function to bypass WebSocket 1008 errors") shows a period routing through a Vercel Edge
function with HTTP streaming instead, followed later by a commit reverting to a direct WebSocket
("completely restore original WebSocket Realtime Live API with stable...model"). A subsequent
commit stabilized the direct approach — fixing the model name, switching to `sendRealtimeInput`,
and removing client-side voice activity detection in favor of the Live API's own server-side VAD.
_Impact:_ lowest possible latency for a live voice conversation, at the cost of exposing the Gemini
API key client-side (see [Section 16](#16-security)) and removing any place to add server-side
moderation or logging without reintroducing the relay this decision moved away from. The repository
confirms the sequence of changes; the specific reasoning behind reverting the Edge-function
approach isn't recorded beyond the revert commit's own message.

**Three-tier image search fallback instead of a single provider.** Documented in
[Section 5](#5-application-flow) and [Section 8](#8-api-documentation). _Reason,_ as far as it's
recorded in code comments: avoiding a hard dependency on a paid key, and avoiding CORS issues from
arbitrary client origins (Electron, Capacitor, browser, all with different effective origins).
_Impact:_ the app degrades gracefully with zero configuration, at the cost of three code paths to
maintain and lower image relevance on the no-key path.

**One React build, two native shells (Electron + Capacitor).** Both wrap the same `App.tsx`/
`components/`/`services/` code rather than maintaining separate implementations per platform.
_Impact:_ a single codebase to fix bugs in, but the two shells behave differently at runtime — the
Electron build is offline-capable once loaded, while the Capacitor build depends on the Vercel
deployment being reachable even to load the app shell (see [Section 15](#15-deployment-and-production)).
There is currently no way to point a Capacitor build at a local dev server or a staging
deployment — testing the Android app means testing production.

**Adoption of TypeScript strict mode, a formatter, and pre-commit enforcement.** `tsconfig.json`
previously had no `strict` flag despite the codebase being nominally typed throughout; ESLint
existed but had no formatter integration and nothing ran automatically before a commit. Strict
mode was enabled along with `noFallthroughCasesInSwitch`/`noImplicitReturns`, Prettier was added
and wired into ESLint via `eslint-config-prettier`, and Husky + lint-staged were added to run
ESLint and Prettier on staged files pre-commit. _Impact:_ `npx tsc --noEmit` passed with zero
errors immediately after enabling strict mode — the codebase was already close to clean once
explicit `any` usages were replaced with real types. There is still no CI, so none of this is
enforced on a pushed branch that skips the local hook.

## 20. Known Limitations and Technical Debt

- **No automated tests** and no CI. Verification is manual. See [Section 14](#14-testing).
- **`client/` and `server/routes/image-search.ts` are dead code** — empty stub files left over
  from an abandoned restructuring, still present in the repository. See
  [Section 4](#4-application-structure).
- **Unused dependencies** (`express`, `cors`, `dotenv`, `axios`, `nodemon`) remain in
  `package.json`, adding install weight and audit surface with no corresponding usage.
- **The root README previously described an architecture that doesn't match the implementation** —
  an Express dev server (`npm run dev:server`), a `server/.env` file, and a `SERPAPI_API_KEY`
  variable that doesn't exist in the code (the real variable is `SERPER_API_KEY`). This has since
  been corrected.
- **The Vercel image-search endpoint has no access control**, functioning as an open proxy for
  whatever Serper key it's configured with (see [Section 16](#16-security)).
- **API keys persist in plaintext client storage**, with a CSP that doesn't fully mitigate the
  exposure (see [Section 16](#16-security)).
- **`ignore-certificate-errors` is applied unconditionally in the Electron main process**, beyond
  its apparent intended scope of the local dev server.
- **No offline/degraded mode for the core conversation feature** — the app has no fallback if
  Gemini Live is unreachable.
- **The Android build always loads live production**, with no configuration path for pointing it
  at a local or staging environment.

None of the above are currently blocking functionality; they're worth addressing in roughly the
order listed if this project moves toward wider distribution or a security review.

## 21. Troubleshooting

**Connection never starts / "API key missing."** Check the Settings menu for a Gemini key, or
`GEMINI_API_KEY`/`VITE_GEMINI_API_KEY`/`VITE_API_KEY` in `.env.local`. There is no `server/.env` —
no code in this repository reads environment variables from a `server/` directory, despite what an
older version of the README said.

**Image search always falls back to low-quality Wikipedia results.** Check the Serper key in
Settings, or `SERPER_API_KEY`/`VITE_SERPER_API_KEY`. The variable name is `SERPER_API_KEY`
(Serper.dev), not `SERPAPI_API_KEY` — an easy mix-up with a different, unrelated service. If no key
is configured anywhere, this is expected behavior, not a bug — see [Section 5](#5-application-flow).

**Browser warns about an insecure certificate on `npm run dev`.** Expected — the dev server runs
over HTTPS via a self-signed cert (`@vitejs/plugin-basic-ssl`), required for microphone access.
Accept the warning to proceed.

**`npm run electron:start` shows a blank window.** That script only launches Electron pointed at
`https://localhost:3000` — it doesn't start the Vite dev server itself. Use `npm run electron:dev`,
which starts both.

**Changes don't show up in the Android app.** The Capacitor build loads the deployed Vercel site,
not the local `dist/` output. Deploy to Vercel before rebuilding the APK to see local changes
reflected.

**`git commit` gets blocked.** The pre-commit hook runs ESLint (with autofix) and Prettier on
staged files. Prettier issues autofix silently; an ESLint error that can't be autofixed blocks the
commit — run `npm run lint` directly to see it.

**New code fails `npx tsc --noEmit` after a change.** `strict: true` is enabled. Common
first-time hits: an untyped function parameter (`noImplicitAny`), or accessing a property on
something that could be `null`/`undefined` (`strictNullChecks`) — often a ref's `.current` used
immediately after declaration. Narrow with an `if` or `?.` rather than reaching for `as`/`!`.

## 22. Maintenance Notes

**Fragile area: the Gemini session lifecycle in `App.tsx`.** `startSession`, `endSession`, and
`scheduleReconnect` are interdependent, closure-heavy, and rely on refs to avoid stale state in
long-lived WebSocket callbacks. Changes here should be tested against the actual reconnect path
(kill the network mid-conversation, confirm it recovers or shows the "tap to retry" state at the
attempt limit) — this isn't something `tsc`/`eslint` can verify.

**Fragile area: the audio pipeline.** Sample rate assumptions (`AUDIO_SAMPLE_RATE_INPUT = 16000`,
`AUDIO_SAMPLE_RATE_OUTPUT = 24000` in `constants.tsx`) are hardcoded to match what the Gemini Live
model expects. Changing the model or its audio format requirements would require touching
`downsampleBuffer`, `createPCMBlob`, and `decodeAudioBuffer` together.

**External dependency to watch: the Gemini Live model name** (`gemini-3.1-flash-live-preview`,
hardcoded in `App.tsx`). Preview models get deprecated; the commit history already shows multiple
past model-name changes made in response to breakage. Check Google's model availability before
assuming this string is stable.

**Configuration dependency: the Android build's Vercel URL.** `capacitor.config.ts` hardcodes
`https://aica-2.vercel.app`. If that deployment is ever moved or renamed, the Android app breaks
until the config is updated and the APK rebuilt — there's no environment-driven override for this
particular value.

**Before deleting `client/`/`server/`:** confirmed dead as of this writing (see
[Section 4](#4-application-structure)), but re-verify with a repository-wide import search first,
in case something changed since.

## 23. Change History

| Version | Date       | Change                                       |
| ------- | ---------- | -------------------------------------------- |
| 1.0     | 2026-08-13 | Initial consolidated technical documentation |
