# ADR-001: Connect to Gemini Live directly from the browser, no backend relay

## Status

Accepted (current implementation).

## Context

The app needs a low-latency, bidirectional audio stream with Gemini for a natural voice
conversation. The commit history shows this wasn't the first approach: commit `72e4954`
("redesign architecture to HTTP streaming via Vercel Edge function to bypass WebSocket 1008
errors") shows a period where the app routed through a Vercel Edge function using HTTP streaming
instead of a direct WebSocket, apparently to work around `1008` WebSocket close codes. Commit
`596c116` ("completely restore original WebSocket Realtime Live API with stable
gemini-live-2.5-flash-native-audio model") reverts that, going back to a direct WebSocket
connection. Commit `a67df76` ("fix: resolve Live API connection loop and audio streaming issues")
then stabilizes the direct-connection approach: fixing the model name, switching to
`sendRealtimeInput`, and — notably — removing client-side voice activity detection in favor of the
Live API's own server-side VAD, since the server "needs continuous audio to detect speech
boundaries."

## Decision

`App.tsx` opens a WebSocket session directly from the browser via `ai.live.connect(...)`
(`@google/genai`), using an API key that's either typed into Settings (stored in `localStorage`)
or supplied via env var at build time. No backend process sits between the browser and Gemini for
the conversation itself.

## Alternatives considered

- **HTTP streaming through a Vercel Edge function** — tried (commit `72e4954`) and reverted
  (`596c116`). The commit messages don't record why beyond the revert itself; the WebSocket
  approach was restored as "stable."
- **A dedicated backend WebSocket relay** (hiding the Gemini API key server-side) — not attempted
  as far as the visible history shows. Would solve the plaintext-client-key exposure documented in
  [SECURITY.md](../SECURITY.md), at the cost of an extra network hop and a server to run/scale for
  a real-time audio stream.

## Consequences

- **No extra hop** — the API key trip is direct, which matters for a live voice conversation.
- **The Gemini API key is exposed client-side** (typed by the user, or baked into the client
  bundle via `VITE_`-prefixed env vars). Anyone with the browser's dev tools or `localStorage`
  access can read it. Documented in [SECURITY.md](../SECURITY.md), not mitigated.
- **No server-side moderation, logging, or rate limiting is possible** on conversation content —
  there's no process in the loop to add it to later without re-introducing the relay this ADR
  moved away from.
- Server-side VAD (the current model) means the app must stream continuous audio rather than
  gating on local speech detection — see the audio pipeline notes in
  [ARCHITECTURE.md](../ARCHITECTURE.md#audio-pipeline).

The repository confirms the current implementation and the sequence of changes; the specific
reasoning behind reverting the Edge-function approach isn't recorded beyond "restore...stable" in
the commit message — implementation needs verification with whoever made that change if the exact
tradeoff matters for a future decision.
