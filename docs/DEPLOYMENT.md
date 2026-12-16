# Deployment

The browser and Electron builds run from the built web assets. The Android shell loads the
configured web deployment.

## Vercel (web + serverless function)

The production web build is deployed to `https://aica-2.vercel.app`. No `vercel.json` exists in
the repo — deployment relies on Vercel's zero-config detection: a Vite app at the root, and
`api/image-search.js` auto-detected as a serverless function because it's under `api/`.

- Build command: `npm run build` (standard Vite output to `dist/`)
- Users enter their Gemini key and optional Serper key in Settings.
- If you operate a protected image-search endpoint, its optional `SERPER_API_KEY` belongs in the
  serverless environment. Review [security](SECURITY.md) before enabling a shared key.

This deployment also matters for the Android build: `capacitor.config.ts` points the APK's
`server.url` directly at this URL rather than bundling `dist/` into the app. Deploying a broken
build to Vercel breaks the Android app immediately, with no local fallback.

## Raspberry Pi kiosk (Electron)

Target: an 11" touchscreen Raspberry Pi running as a dedicated kiosk. Setup is via
`setup-pi.sh`, run once on the device:

```bash
./setup-pi.sh
```

What it does, in order:

1. Installs Node.js 22 if missing. For an existing Node installation, use 22.22.1 or newer.
2. Installs `unclutter` (hides the mouse cursor).
3. `npm ci` and `npm run build`.
4. Makes `launch.sh` and the built AppImage executable.
5. Writes a systemd **user** service (`~/.config/systemd/user/emo-ai-companion.service`) that runs
   `launch.sh` on boot, with `Restart=on-failure` and a 5-attempt/120s restart limit. Enables
   lingering (`loginctl enable-linger`) so the service starts without a desktop login.
6. Removes any old duplicate autostart entries (`~/.config/autostart/...`, LXDE autostart) —
   systemd is meant to be the single launcher.
7. Creates a desktop shortcut for manual launch (not autostart).

Building the actual AppImage/deb is a separate step, not part of `setup-pi.sh`:

```bash
npm run electron:build:arm64   # or npm run electron:build for armv7l
```

`launch.sh` (what systemd actually runs) takes a single-instance lock via `flock`, sets up
Wayland/X11 display env vars, disables screen blanking, hides the cursor, sets audio to 100%, then
execs the AppImage in `release/` matching the version in `package.json` and the host ARM architecture. If the AppImage isn't found,
it falls back to `npx electron .` directly.

electron-builder config (`package.json` → `"build"`): outputs to `release/`, targets `deb` and
`AppImage` for `arm64` and `armv7l`, bundles `dist/`, `electron/`, `public/`.

## Android APK (Capacitor)

```bash
npm run build:android   # vite build + npx cap sync android
```

Then build/sign the APK from Android Studio (`android/` directory — this is a generated Capacitor
project, not meant to be hand-edited outside `android/app/src/main/AndroidManifest.xml` and
similar config files). As noted above, the installed APK loads the live Vercel deployment rather
than a bundled copy — there is currently no fully offline Android build path.

## Rollback

Not defined anywhere in the repo. Vercel deployments can presumably be rolled back through
Vercel's own dashboard/history (standard Vercel behavior, not project-specific config); Pi and
Android rollback would mean re-running the build/install steps against an older commit — there's
no automated process for either.
