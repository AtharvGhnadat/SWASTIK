# Project Structure

There is no `src/` directory. The app is a flat Vite project — entry point, components, and
services all live at the repo root.

```text
.
├── App.tsx                    # entire application logic and top-level UI
├── index.tsx                  # ReactDOM root, renders <App /> in <StrictMode>
├── index.html                 # Vite entry HTML, CSP meta tag, font links
├── index.css                  # Tailwind import + a handful of global rules
├── types.ts                   # shared TS types (Settings, DeviceStatus, VisualContext, ...)
├── constants.tsx               # DEFAULT_SETTINGS, audio sample rates, eye color presets
├── global.d.ts                 # ambient types for window.electronAPI, navigator.app, etc.
│
├── components/
│   ├── EyeDisplay.tsx          # animated eyes (blink, saccades, mouth/speaking animation)
│   ├── RobotFacePanel.tsx      # left panel: face + status pill + error message
│   ├── SplitRobotLayout.tsx    # cross-fades between face panel and visual context panel
│   ├── VisualContextPanel.tsx  # right panel: shows the image Gemini asked for
│   ├── SettingsMenu.tsx        # device name / API keys / eye color / voice / reboot
│   ├── StatusBadge.tsx         # small loading/success/error pill used in VisualContextPanel
│   └── TouchScrollArea.tsx     # scroll container with hidden scrollbars, touch-tuned
│
├── services/
│   └── visualContextService.ts # image search: Serper → Vercel fallback → Wikimedia Commons
│
├── public/
│   ├── mic-processor.js        # AudioWorkletProcessor — NOT bundled by Vite, loaded at runtime
│   ├── manifest.webmanifest    # PWA manifest
│   └── icon.png
│
├── api/
│   └── image-search.js         # Vercel serverless function, the one real backend endpoint
│
├── electron/
│   ├── main.cjs                 # BrowserWindow setup, mic permission grant, window IPC
│   └── preload.cjs              # contextBridge → window.electronAPI
│
├── android/                     # Capacitor-generated native Android project (generated, not hand-edited)
├── icons/                       # PWA icon set (multiple sizes)
├── assets/                      # icon/logo/splash source images
│
├── vite.config.ts               # dev server, env var injection, path alias, Tailwind + basicSsl plugins
├── tsconfig.json                # root TS config (strict mode) — covers App.tsx, components/, services/
├── eslint.config.js             # flat ESLint config
├── .prettierrc.json / .prettierignore
├── .husky/pre-commit             # runs `npx lint-staged`
├── capacitor.config.ts           # Android shell config
├── setup-pi.sh / launch.sh       # Raspberry Pi kiosk install + boot script
└── emo-ai-companion.desktop      # Linux desktop entry for manual launch
```

## `client/` and `server/` — not used

```text
client/src/App.tsx
client/src/components/ImagePanel/ImagePanel.tsx
client/src/components/MicButton/MicButton.tsx
client/src/components/RobotFace/RobotFace.tsx
client/src/lib/audioCapture.ts
client/src/lib/audioPlayback.ts
client/src/lib/geminiLiveClient.ts
client/src/lib/serperClient.ts
client/src/state/robotStore.ts
server/routes/image-search.ts
```

Every one of these files contains exactly one line: `export {};`. They're empty stubs — no logic,
no exports, nothing imported from them anywhere in the codebase. `client/tsconfig.app.json` and
`server/tsconfig.json` exist alongside them but aren't referenced by the root build. Nothing in
`package.json` scripts touches either directory.

Read as: an earlier restructuring (probably toward a `client/`+`server/` split, matching the
`server/.env` mentioned in the old README) was started and abandoned before any code was written
into it. **Don't build on top of these directories assuming they're real** — the working
implementation is the root-level `App.tsx` + `components/` + `services/` structure described in
[ARCHITECTURE.md](ARCHITECTURE.md). If you're cleaning this up, deleting `client/` and
`server/routes/image-search.ts` should be a no-op for the running app — confirm with `git grep` for
imports first.

## Where new code belongs

| Adding...                            | Goes in                                                                                                                                              |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new visible UI piece               | `components/`, wired into `App.tsx`                                                                                                                  |
| New Gemini tool (like `show_visual`) | Tool declaration in `App.tsx` (`startSession` config), handling in the `onmessage` callback's `toolCall` branch                                      |
| New external API call                | `services/`, following the pattern in `visualContextService.ts` (try/catch per strategy, no throw to caller)                                         |
| New persisted setting                | `types.ts` (`Settings`), `constants.tsx` (`DEFAULT_SETTINGS`), and a `STORAGE_KEY_*` + load/persist pair in `App.tsx` if it needs to survive reloads |
| New Electron-only capability         | `electron/preload.cjs` (expose via `contextBridge`), `electron/main.cjs` (IPC handler), type it in `global.d.ts`                                     |
