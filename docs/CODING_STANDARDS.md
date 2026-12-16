# Coding Standards

## Enforced (tooling will block or auto-fix these)

**TypeScript** — `tsconfig.json` has `strict: true`, plus `noFallthroughCasesInSwitch` and
`noImplicitReturns`. `npm run typecheck` runs locally and in CI. It
runs clean and should stay that way. `any` is not banned by `tsconfig` itself, but ESLint's
`no-explicit-any` (from `tseslint.configs.recommended`) flags it as an error.

**ESLint** (`eslint.config.js`, flat config) — three scopes:

- `**/*.{ts,tsx}` (excluding `server/`, `api/`, `electron/`): browser globals,
  `eslint-plugin-react-hooks` recommended rules (including the newer `set-state-in-effect` /
  `immutability` checks), `react-refresh/only-export-components`.
- `server/**/*.{ts,tsx}`, `api/**/*.{ts,tsx}`: Node globals, no React rules.
- `api/**/*.js`, `electron/**/*.{js,cjs}`, `*.config.js`: plain JS recommended rules, Node globals.
  `electron/**/*.cjs` is explicitly marked CommonJS (the rest of the project is `"type": "module"`).

`eslint-config-prettier` is applied last in every scope, so ESLint never fights Prettier on
formatting — if you see a formatting-looking ESLint error, it's not from this config.

`@typescript-eslint/no-unused-vars` is a **warning**, not an error, and ignores identifiers (args,
vars, and — in the browser scope — caught errors) prefixed with `_`. This is the project's
convention for "intentionally unused": `catch (_) { /* reason */ }`, not `catch (e) {}`. An empty
catch block with no comment is still a hard error (`no-empty`) — always say why the error is
swallowed.

**Prettier** (`.prettierrc.json`) — single quotes, semicolons, trailing commas everywhere
(`"all"`), 100-char print width, 2-space indent, LF line endings. Run `npm run format` or let the
pre-commit hook do it.

**Pre-commit** (`.husky/pre-commit` → `lint-staged`, config in `package.json`):
`*.{ts,tsx,js,cjs}` gets `eslint --fix` then `prettier --write`; `*.{json,css,md,html}` gets
`prettier --write`. Staged files only. A commit is blocked if ESLint can't auto-fix an error.

## Convention (not enforced by tooling — followed in existing code)

- **Components**: `PascalCase` file and export name, one component per file, `React.FC<Props>`
  with a colocated `interface <Name>Props`. Default export for page-level components
  (`SettingsMenu`), named export for the rest.
- **Hooks/callbacks inside `App.tsx`**: `useCallback` for anything referenced in a `useEffect`
  dependency array or passed down as a prop; refs (`xxxRef`) mirror state that async
  callbacks (WebSocket handlers, timers) need to read without going stale — see the
  `statusRef`/`isConnectedRef`/etc. pattern in `App.tsx`.
- **Constants**: `SCREAMING_SNAKE_CASE`, grouped near top of file or in `constants.tsx`.
- **Comments**: sparse, and used to explain _why_, not _what_ — e.g. the note above
  `startSessionRef` in `App.tsx` explaining the circular-dependency workaround. Section dividers
  (`// ─── Name ──────`) are used in `App.tsx` and `visualContextService.ts` to break up long
  files; not applied elsewhere.
- **Error handling**: network/storage calls that can reasonably fail are wrapped in `try/catch`
  and degrade gracefully (fall back, show a message, or silently no-op with a comment) rather than
  throwing. There's no central error boundary or reporting service — see
  [ARCHITECTURE.md](ARCHITECTURE.md#error-handling).

## Commit messages

No `CONTRIBUTING.md`, commit template, or enforced convention exists. In practice, commits loosely
follow a `type: description` shape (`fix:`, `feat:`, `refactor:`, `chore:` — see `git log`), but
this isn't checked by any tool (no commitlint, no husky `commit-msg` hook).

## Branching / review

There's no documented branch strategy. History shows a single `main` branch with at least one
merged pull request. If you need a defined process (required reviewers, branch naming, merge vs.
squash), it hasn't been decided yet — don't assume one.
