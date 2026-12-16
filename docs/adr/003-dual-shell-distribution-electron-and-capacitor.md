# ADR-003: One React build, shipped through both Electron and Capacitor

## Status

Accepted (current implementation).

## Context

The app targets two physically different pieces of hardware: a Raspberry Pi 5 driving a fixed 11"
touchscreen (kiosk mode, boots directly into the app, no window chrome), and a Lenovo Android
tablet. Both need the same conversational UI and behavior.

## Decision

The same `App.tsx` / `components/` / `services/` code builds once via Vite. Two thin native shells
wrap it:

- **Electron** (`electron/main.cjs`, `electron/preload.cjs`) for the Pi — loads `dist/index.html`
  from disk in production, exposes window controls (`minimize`/`close`/`maximizeToggle`) via
  `contextBridge`, auto-grants mic permission, and is launched/kept alive by a systemd user
  service (`setup-pi.sh`, `launch.sh`) rather than relying on desktop autostart.
- **Capacitor** (`capacitor.config.ts`) for Android — packaged as a native app, but configured
  with `server.url` pointing at the deployed Vercel site rather than the local `dist/` output, so
  the installed APK is effectively a WebView shell around the live production site.

## Alternatives considered

Not recorded. No evidence in history of a native-per-platform approach (e.g. a real native Android
UI) having been attempted.

## Consequences

- **One codebase, one set of bugs to fix**, rather than maintaining parallel UI implementations
  per platform.
- **The two shells behave differently at runtime**: Electron ships an offline-capable bundle;
  Capacitor does not (it needs network access to Vercel even to load the shell). A Vercel outage
  takes down the Android app but not the Pi kiosk (once already loaded).
- **Testing the Android build means testing production**, not a local branch — see
  [DEPLOYMENT.md](../DEPLOYMENT.md#android-apk-capacitor). There's currently no configuration path
  to point a Capacitor build at a local dev server or a staging deployment.
- Platform-specific native APIs are exposed through different mechanisms per shell:
  `window.electronAPI` (Electron, via `contextBridge`) vs. `@capacitor/app`'s `CapacitorApp`
  (Android). `App.tsx`'s close-button handler branches on whichever is present at runtime.
