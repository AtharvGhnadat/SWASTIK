# Troubleshooting

## "API key missing" / connection never starts

**Check**: Settings menu (double-tap the screen) has a Gemini key entered, or `GEMINI_API_KEY` /
`VITE_GEMINI_API_KEY` / `VITE_API_KEY` is set in `.env.local` at the repo root.

There is no `server/.env` — despite what older versions of the root README said, no code in this
repo reads env vars from a `server/` directory. See [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).

## Image search never returns anything / always falls back to Wikipedia results

**Check**: Serper key in Settings, or `SERPER_API_KEY` / `VITE_SERPER_API_KEY`. The variable is
`SERPER_API_KEY` (Serper.dev), not `SERPAPI_API_KEY` — an easy typo, and the two are different
services.

With no Serper key and no configured image endpoint, the app uses Wikimedia Commons. Ask for a
specific image, such as a labeled photosynthesis diagram. See [architecture](ARCHITECTURE.md#visual-context--image-search).

## Live API reports a quota error with low voice usage

Google Search has a separate allowance. If Google rejects a session that includes Search, SWASTIK
reconnects once using the same model for voice and diagrams. If both attempts return a quota error,
check the project's Live API limits in Google AI Studio. **Google Search for web answers** in
Settings controls the optional Search tool.

## Browser warns about an insecure/self-signed certificate on `npm run dev`

Expected. The dev server runs over HTTPS via `@vitejs/plugin-basic-ssl` (a secure context is
required for microphone access). Accept the browser's warning to proceed; there's no real
certificate involved in local dev.

## `npm run electron:start` shows a blank/failed-to-load window

`electron:start` alone just launches Electron pointed at `https://localhost:3000` — it doesn't
start the Vite dev server. Use `npm run electron:dev` instead, which starts both (`concurrently`

- `wait-on tcp:3000`).

## Changes aren't showing up in the Android app

The Capacitor build (`capacitor.config.ts`) points `server.url` at the deployed Vercel site
(`https://aica-2.vercel.app`), not the local `dist/` bundle. Rebuilding the APK without deploying
your changes to Vercel first will not show them. See [DEPLOYMENT.md](DEPLOYMENT.md#android-apk-capacitor).

## `git commit` gets blocked

The pre-commit hook runs `eslint --fix` and `prettier --write` on staged files
(`.husky/pre-commit` → `lint-staged`). Prettier issues auto-fix silently; an ESLint **error** that
can't be auto-fixed blocks the commit. Run `npm run lint` directly to see the actual error before
retrying.

## New code fails `npx tsc --noEmit` after enabling strict mode

`tsconfig.json` has `strict: true`. Common first-time hits: a function parameter with no inferred
type (`noImplicitAny`), or accessing a property on something that could be `null`/`undefined`
(`strictNullChecks`) — e.g. a ref's `.current` right after declaring it. Narrow with an `if` check
or a `?.` rather than reaching for `as`/`!`.

## Touch scrolling doesn't work in dev tools

`TouchScrollArea` hides scrollbars deliberately (`no-scrollbar` class in `index.css`) and relies on
touch gestures (`touch-action: pan-y`). In desktop Chrome DevTools, enable device emulation/touch
simulation, or just trust it on a real touchscreen — the scroll container works, it's just not
mouse-wheel-first.

## Low-RAM devices (1GB Pi / budget Android tablets) feel sluggish or crash

The image cache is capped at 10 entries. Close the diagram when you are finished and avoid running
other heavy processes on the same device.
