# Security

This is a single-user kiosk device app — there's no concept of separate user accounts, so most of
this document is about what _isn't_ here rather than an access control model.

## Authentication / authorization

Settings are device-local. The system prompt editor uses a four-digit PIN set on first use.
The browser stores a salted PBKDF2 verifier and relocks the editor when Settings closes.
The custom prompt is stored in browser storage and sent to Gemini when a session connects.
This lock guards the editor against casual changes. Someone with access to browser developer
tools or the device's storage can change or remove the local settings. The rest of Settings
is accessible from the app header.

The prompt editor uses Web Crypto in a secure browser context. See the
[Web Crypto documentation](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveBits).

## Implemented controls

- **Electron process isolation**: `electron/main.cjs` creates the `BrowserWindow` with
  `nodeIntegration: false` and `contextIsolation: true`, and exposes only three narrow IPC calls
  (`minimize`, `close`, `maximizeToggle`) through `contextBridge` in `preload.cjs`. The renderer
  has no direct Node.js or filesystem access.
- **CSP** (`index.html` meta tag): restricts `default-src` to `'self' file:`, restricts
  `script-src` to `'self' 'unsafe-inline'` (see gap below), allows `connect-src *` (needed for the
  Gemini WebSocket and multiple image APIs with unpredictable hosts).
- **`referrer` meta set to `no-referrer`**: outbound requests (e.g. image loads) don't leak the
  app's URL to third parties. Images also use `referrerPolicy="no-referrer"` explicitly where
  rendered (`VisualContextPanel.tsx`).
- **Vercel function CORS headers are set explicitly** (not just permissive by omission) — see gap
  below for what the actual policy is.

## Gaps

**API keys are stored in `localStorage` as plaintext.** Both the Gemini and Serper keys, once
entered in Settings, sit in unencrypted `localStorage` (`emo_robot_gemini_api_key_swastik` /
`emo_robot_serper_api_key_swastik`). Any script that executes in the page's origin can read them.
Combined with `script-src 'self' 'unsafe-inline'` in the CSP (below), this is a real exposure
path, not just a theoretical one.

**CSP allows `'unsafe-inline'` scripts.** `script-src 'self' 'unsafe-inline'` permits inline
`<script>` execution, which defeats most of the XSS mitigation a CSP is normally there for. If an
injection point ever exists, this CSP won't stop it.

**Electron certificate handling.** The development shell accepts the Vite self-signed certificate.
Packaged builds use normal TLS validation.

**Dev-server credentials.** Vite’s Gemini and Serper key fallbacks are available only during
development. Production builds load user keys from Settings.

**The Vercel `image-search` endpoint has no auth and no rate limiting**, and its own
`SERPER_API_KEY` env var lets any caller on the internet use the deployment's configured Serper
quota — there's nothing that ties requests to this app specifically. `Access-Control-Allow-Origin`
is `*`.

**No input validation beyond presence checks.** Neither `api/image-search.js` nor
`visualContextService.ts` validate length, type, or content of the search query beyond "is it
non-empty" — see [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

**Dependency review.** Run `npm audit --omit=dev` for the production dependency graph and
`npm audit` for development and packaging dependencies.

**No rate limiting anywhere** — not on the Vercel function, not on the Gemini connection retry
logic beyond the fixed `MAX_RECONNECT_ATTEMPTS = 5` backoff (which exists for connection stability,
not abuse prevention).

**Microphone permission is auto-granted in Electron** (`session.defaultSession.setPermissionRequestHandler`
allows `media`, `audioCapture`, `mediaKeySystem` unconditionally). Reasonable for a dedicated kiosk
device where physical possession is the trust boundary; would not be appropriate if this shell were
ever repurposed for a general-audience Electron app.
