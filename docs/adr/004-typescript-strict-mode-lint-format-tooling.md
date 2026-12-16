# ADR-004: Strict TypeScript, flat ESLint config, Prettier, and a pre-commit hook

## Status

Accepted (current implementation).

## Context

The project had TypeScript everywhere (`.ts`/`.tsx`) but `tsconfig.json` never enabled `strict`
mode, so a meaningful amount of null-safety and implicit-`any` checking was effectively opted out
despite the codebase being nominally typed. ESLint existed (flat config, `eslint.config.js`) but
had no formatter integration, and there was no automated enforcement at commit time — a developer
could commit code that failed lint or formatting checks with nothing catching it before CI (and
there is no CI).

## Decision

- Enabled `strict: true` in `tsconfig.json`, plus `noFallthroughCasesInSwitch` and
  `noImplicitReturns`.
- Added `prettier` + `eslint-config-prettier`, wired the latter into every scope of
  `eslint.config.js` so ESLint's stylistic output never disagrees with Prettier's.
- Added `husky` + `lint-staged`, with a pre-commit hook that runs `eslint --fix` then
  `prettier --write` on staged `.ts`/`.tsx`/`.js`/`.cjs` files, and `prettier --write` on staged
  `.json`/`.css`/`.md`/`.html` files.
- Replaced every `any` type in the active codebase (`App.tsx`, `services/visualContextService.ts`,
  `components/SettingsMenu.tsx`) with real types — `Session` from `@google/genai`, DOM's
  `ErrorEvent`/`CloseEvent`, a local `MicWorkletMessage` interface for the AudioWorklet port
  messages, and `unknown` + `instanceof Error` narrowing in catch blocks.

## Alternatives considered

- **Type-aware ESLint rules** (`typescript-eslint`'s `recommendedTypeChecked`, which needs
  `parserOptions.project` wired up) — considered but not adopted. Would catch things like unsafe
  assignments and floating promises at lint time rather than build time, at the cost of requiring
  project-aware parsing (slower lint, more config surface). Left as a possible follow-up.
- **Leaving `strict` off** and only adding the linter/formatter tooling — rejected because a good
  chunk of the value of "TypeScript for type safety" specifically comes from `strict`; without it,
  implicit `any` and unchecked `null`/`undefined` access slip through silently regardless of how
  clean the lint output looks.

## Consequences

- `npx tsc --noEmit` passed with zero errors immediately after enabling `strict` — the codebase
  was already close to strict-clean once the explicit `any` usages were removed, so this had no
  build-breaking fallout.
- Any new `any`, unguarded nullable access, or implicit-any parameter now fails `tsc` rather than
  passing silently. There is still no CI to enforce this on pushed branches — it only runs when
  someone runs it locally, or implicitly via `npm run build` (which does not itself run `tsc`
  --noEmit; `vite build` type-checks incrementally but isn't equivalent to a full strict check).
- Formatting the entire existing codebase in one pass (`npm run format`) produced a large,
  whitespace-only diff across nearly every tracked file. No logic changed — verified by re-running
  lint, `tsc --noEmit`, and `npm run build` after the pass — but it means `git blame` on any line
  touched by that pass points to the formatting commit, not the line's real history.
- A commit can now be blocked by an ESLint error `lint-staged` can't auto-fix. There's no
  documented escape hatch (e.g. `--no-verify`) mentioned anywhere in project docs, and none should
  be needed for a properly-fixed issue — see [CODING_STANDARDS.md](../CODING_STANDARDS.md).
