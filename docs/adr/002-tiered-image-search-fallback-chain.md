# ADR-002: Three-tier fallback chain for image search, not a single provider

## Status

Accepted (current implementation).

## Context

The tutor needs to show a relevant image when explaining a topic (`show_visual` tool call). A
single paid API (Serper.dev, a Google Images search wrapper) is the primary source, but the app
needs to keep working for users/devices that don't have a Serper key configured, and needs a path
that avoids CORS issues when called from arbitrary client origins (browser, Electron, Capacitor
WebView on a device with an unpredictable local IP).

## Decision

`services/visualContextService.ts` tries three strategies in order, returning on first success
(see [ARCHITECTURE.md](../ARCHITECTURE.md#visual-context--image-search) for the flow diagram):

1. Direct Serper API call from the client, if a key is available.
2. `POST` to a Vercel serverless function (`api/image-search.js`) that holds its own Serper key
   server-side — used when there's no client key, or the direct call fails.
3. Wikimedia Commons search API — no key required at all, used as the last resort.

Results are cached in-memory (10-entry LRU, keyed by search question) to avoid repeat calls for
the same topic within a session.

## Alternatives considered

Not recorded in commit history or code comments beyond the two-line rationale comments already in
`visualContextService.ts` ("no CORS issues" for the Wikimedia step, "single network hop" for the
direct-call step). No evidence of a single-provider approach having been tried and abandoned — this
looks like a from-the-start design rather than a reaction to an incident.

## Consequences

- The app degrades gracefully with zero configuration (Wikimedia tier needs no key), at the cost
  of noticeably lower image relevance/quality on that path.
- Three code paths to maintain instead of one; a bug in the "no key" default path is easy to miss
  if development always happens with a Serper key configured.
- The Vercel function's `SERPER_API_KEY` is usable by anyone who can reach the endpoint — see the
  CORS/rate-limiting gap in [SECURITY.md](../SECURITY.md). This ADR's fallback design is what makes
  that endpoint necessary in the first place.
- Caching is per-session only (in-memory `Map`, cleared on reload) — repeat visits to the same
  topic across sessions always re-query.
