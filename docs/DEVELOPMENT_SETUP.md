# Development Setup

## Requirements

- Node.js 22.22.1 or newer. CI uses Node.js 24 LTS from [.nvmrc](../.nvmrc).
- npm (the repo has a `package-lock.json`, not a yarn/pnpm lockfile)
- For Android builds: Android Studio + SDK (Capacitor requirement)
- For Pi/Linux builds: a Linux or WSL environment for `electron-builder`'s `--linux` targets

## Install

```bash
npm ci
```

This also runs `npm run prepare` (`husky`), which installs the git pre-commit hook. See
[CODING_STANDARDS.md](CODING_STANDARDS.md).

## API keys

Enter keys in Settings using the gear icon. The app saves them in `localStorage`. For a local
development server, you can also copy [.env.example](../.env.example) to `.env.local` and set
development defaults. Production bundles use the keys entered in Settings. See
[ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).

```bash
# .env.local, repo root
GEMINI_API_KEY=your_key_here
SERPER_API_KEY=your_key_here
```

## Running in a browser

```bash
npm run dev
```

Starts the Vite dev server on `https://localhost:3000` (HTTPS via the `@vitejs/plugin-basic-ssl`
plugin — your browser will warn about the self-signed cert on first load; accept it to continue).
Microphone access requires a secure context, which is why dev also runs over HTTPS.

## Running in Electron (Pi kiosk mode, local)

```bash
npm run electron:dev
```

Runs `concurrently`: starts the Vite dev server, waits for port 3000, then launches Electron
pointed at `https://localhost:3000`. Frameless window, mic permission auto-granted — see
[ARCHITECTURE.md](ARCHITECTURE.md#native-shells).

## Building

```bash
npm run build          # vite build → dist/
npm run preview        # serve dist/ locally to sanity-check a production build
```

## Android (Capacitor)

```bash
npm run build:android  # vite build, then `npx cap sync android`
```

Then open `android/` in Android Studio to build/run the APK. Note: the shipped app doesn't load
the local `dist/` bundle at runtime — `capacitor.config.ts` points `server.url` at the deployed
Vercel site. See [ARCHITECTURE.md](ARCHITECTURE.md#native-shells) if you're changing this.

## Linting, formatting, type-checking

```bash
npm run lint            # eslint .
npm run lint:fix        # eslint . --fix
npm run format           # prettier --write .
npm run format:check     # prettier --check .
npm run typecheck
```

## Tests

Run `npm test` for the model catalog and audio frame tests. See [TESTING.md](TESTING.md) for the
manual device checklist.
