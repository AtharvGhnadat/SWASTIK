# Architecture

## What this is

EMO is a touchscreen kiosk UI for a voice-driven AI tutor. It runs the same React build in three
shells — a browser tab, an Electron window (Raspberry Pi kiosk), and a Capacitor WebView (Android
tablet) — and talks directly to Google's Gemini Live API from the client. There is no application
backend in the traditional sense: no server process handles chat turns, no database stores
conversation history, no accounts exist.

The one piece of server-side code that runs in production is a single Vercel serverless function
(`api/image-search.js`) used as a fallback when a direct, client-side image search call is blocked
or unconfigured.

## High-level shape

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

`Shell` uses the same React source across all three environments. Packaged Electron loads
`dist/`, Electron development loads Vite, and the Android shell loads the URL in
`capacitor.config.ts`.

## Frontend structure

Everything lives at the repo root, not under `src/` — see [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md).

- **`App.tsx`** — the entire application. Owns all state, the Gemini Live session lifecycle, the
  audio pipeline, and the tool-call handling. This is intentionally a single large component rather
  than split into hooks/context; there's only one screen.
- **`components/`** — presentational pieces (`EyeDisplay`, `RobotFacePanel`, `SettingsMenu`,
  `VisualContextPanel`, `SplitRobotLayout`, `StatusBadge`, `TouchScrollArea`). These receive props
  and callbacks from `App.tsx`; none of them talk to Gemini or the network directly except
  `VisualContextPanel`, which only renders whatever `App.tsx` hands it.
- **`services/visualContextService.ts`** — the only module that owns a fetch chain of its own
  (image search fallback logic, described below).
- **`types.ts`** / **`constants.tsx`** / **`global.d.ts`** — shared types, default settings, and
  ambient type declarations for `window.electronAPI` / `navigator.app`.

State management is plain `useState` + `useRef` in `App.tsx`. There is no Redux/Zustand/Context —
refs are used specifically to give async callbacks (WebSocket handlers, `setTimeout`s) access to
current values without stale-closure bugs, since those callbacks are created once per Gemini
session and outlive individual renders.

## Audio pipeline

```mermaid
flowchart LR
    Mic[getUserMedia] --> Worklet["AudioWorklet<br/>(public/mic-processor.js)"]
    Worklet -- 40 ms Float32 frames --> Downsample["downsample to 16kHz"]
    Downsample --> PCM["PCM16 → base64"]
    PCM -- sendRealtimeInput --> Gemini[Gemini Live]
    Gemini -- inlineData audio --> Decode["decode PCM16 (24kHz)"]
    Decode --> WebAudio["AudioBufferSourceNode"]
    WebAudio --> Speakers
```

- Input runs at the device's native sample rate, downsampled to 16kHz PCM16 before being sent
  (`downsampleBuffer` / `createPCMBlob` in `App.tsx`).
- Output audio from Gemini arrives as 24kHz PCM16 (`AUDIO_SAMPLE_RATE_OUTPUT` in `constants.tsx`)
  and is decoded and scheduled through `AudioBufferSourceNode`, queued via `nextStartTimeRef` so
  consecutive chunks play back-to-back without gaps.
- The worklet (`public/mic-processor.js`) is a plain `.js` file loaded via
  `audioWorklet.addModule('./mic-processor.js')` at runtime — it is **not** part of the Vite/TS
  build, because `AudioWorkletProcessor` code runs in a separate global scope the bundler doesn't
  touch. It transfers one 40 ms microphone frame at a time to the main thread.
- Voice activity detection (VAD) is **not** done client-side. An earlier version tracked
  `speech_start`/`speech_end` locally; that was removed (see
  [ADR-001](adr/001-direct-browser-to-gemini-live-connection.md)) in favor of streaming continuous
  audio and letting Gemini Live detect turns with a 500 ms silence threshold.

## Gemini Live connection and tool calls

The app opens one WebSocket session per conversation via `ai.live.connect(...)` in `App.tsx`
(`startSession`), using the model saved in Settings. The model picker uses the Gemini model
catalog and its Live capability metadata. Google Search is optional and off by default. Settings
lets the user edit the full Gemini system prompt after unlocking its local PIN. The app expands
`{{deviceName}}` and `{{webSearchInstructions}}` when it connects, including when it reconnects
without Google Search. The built-in template lives in `services/systemPrompt.ts`. See
[API_DOCUMENTATION.md](API_DOCUMENTATION.md) for the declared tools.

```mermaid
sequenceDiagram
    participant User
    participant App as App.tsx
    participant Gemini as Gemini Live
    participant Search as visualContextService

    User->>App: speaks
    App->>Gemini: streamed PCM16 audio
    Gemini->>App: toolCall: show_visual({ topic })
    App->>Search: start searchImage(topic)
    App->>Gemini: sendToolResponse(image queued)
    Gemini->>App: audio (spoken explanation)
    App->>User: play audio
    Search-->>App: image result (or null)
    App->>User: render VisualContextPanel
```

Connection lifecycle (`startSession` / `endSession` / `scheduleReconnect` in `App.tsx`):

- Listening begins after the audio graph is running and Google acknowledges setup. Startup and quota
  errors are visible in the UI. Established sessions can retry after normal expiry or a transient
  close, with linear backoff and a five-attempt cap.
- `scheduleReconnect` and `startSession` reference each other (reconnect needs to call
  start, start needs to call scheduleReconnect on failure). This is resolved with a
  `startSessionRef` indirection rather than a shared dependency cycle — see the comment above
  `startSessionRef` in `App.tsx`.
- A `status === 'speaking'` watchdog (`setInterval`, 1.5s) forces a transition back to `listening`
  if audio playback appears to have silently stalled — a defensive measure, not a normal path.

Device status is a single `DeviceStatus` type (`types.ts`): `idle | connecting | listening | thinking |
speaking | error`, driving both UI (`RobotFacePanel`, `EyeDisplay`) and connection logic.

## Visual context / image search

```mermaid
flowchart TD
    Start[show_visual tool call] --> Direct{Serper key configured?}
    Direct -- yes --> D[Direct call to google.serper.dev/images]
    Direct -- no --> Configured{Image endpoint configured?}
    D -- fails --> Configured
    Configured -- yes --> V[POST to configured image endpoint]
    Configured -- no --> W[Wikimedia Commons search API]
    V -- fails --> W
    D -- ok --> Cache[LRU cache, 10 entries]
    V -- ok --> Cache
    W -- ok --> Cache
    Cache --> Render[VisualContextPanel]
```

`services/visualContextService.ts` tries three strategies in order, returning on the first
success:

1. **Direct Serper call** from the browser, if a Serper API key is available (user-entered in
   Settings, or `VITE_SERPER_API_KEY`/`SERPER_API_KEY` env var). Fastest — one network hop.
2. **Configured image endpoint** — when `VITE_VERCEL_API_URL` is set, the app tries that URL
   if direct Serper is unavailable. The default setup connects directly to Wikimedia Commons.
3. **Wikimedia Commons search API** — no key required, last resort, lower image quality/relevance.

Results are cached in an in-memory `Map` (10-entry LRU) keyed by the trimmed search question, to
avoid re-querying for repeated topics in the same session. There's no persistence across page
reloads.

## Settings and persistence

`Settings` (device name, volume, mic sensitivity, eye color, voice, API keys) lives in React state
in `App.tsx`, edited through `SettingsMenu`. The device name, selected model, web-search
preference, custom system prompt, and both API keys are persisted to
`localStorage` under fixed keys (`emo_robot_name_swastik`, `emo_robot_gemini_api_key_swastik`,
`emo_robot_serper_api_key_swastik` — see the `STORAGE_KEY_*` constants). Everything else
(volume, sensitivity, eye color, voice) is **not** persisted and resets to `DEFAULT_SETTINGS`
(`constants.tsx`) on reload.

There is no database. There is no server-side persistence of any kind.

## Error handling

Errors surface through a single `errorMessage` string in `App.tsx`, shown in `RobotFacePanel`.
There's no structured logging or error reporting service — failures go to `console.error`/`console.warn`
and, where relevant, to `errorMessage`. Network/API failures in `visualContextService` are caught
per-strategy and fall through to the next one rather than surfacing to the user directly.

## Native shells

- **Electron** (`electron/main.cjs`, `electron/preload.cjs`): frameless `BrowserWindow`, custom
  window controls exposed via `contextBridge` as `window.electronAPI` (`minimize`, `close`,
  `maximizeToggle`). Grants mic permission automatically via
  `session.defaultSession.setPermissionRequestHandler`. In dev, loads `https://localhost:3000`
  (the Vite dev server, HTTPS via the `basicSsl` plugin); in production, loads
  `dist/index.html` directly from disk.
- **Capacitor** (`capacitor.config.ts`): configured with `server.url` pointing at the deployed
  Vercel site (`https://aica-2.vercel.app`) rather than bundling `dist/` into the APK — the Android
  app is effectively a WebView pointed at the live production site, not an offline bundle.
