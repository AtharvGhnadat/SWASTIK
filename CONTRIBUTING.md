# Contributing

Use the Node.js version in [.nvmrc](.nvmrc) and install dependencies with `npm ci`. Branch from `main`, keep changes focused, and open a pull request with the verification steps you ran. Use commit subjects such as `fix: handle Gemini session errors` or `docs: update kiosk setup`.

Before opening a pull request, run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, and `npm run build`. GitHub Actions runs the same checks. Use the [manual test checklist](docs/TESTING.md) for changes to voice, playback, microphone access, or device packaging.

## Releases

1. Update the version in `package.json` and `package-lock.json`, update Android’s `versionName`, increment its `versionCode`, and add a changelog entry.
2. Run the verification commands. For a native release, build and test the target package on the relevant platform.
3. Tag the verified `main` commit with an annotated SemVer tag such as `v1.1.0` and push the tag.

Keep real API keys and local configuration out of commits. See the [environment guide](docs/ENVIRONMENT_VARIABLES.md).
