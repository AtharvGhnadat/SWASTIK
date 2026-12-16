# Changelog

## [1.2.0] - 2026-12-16

- Edit the complete Gemini system prompt in Settings. A device-local PIN unlocks the editor, and Save & Connect applies the saved prompt or the restored default.

## [1.1.2] - 2026-12-16

- Move the Google Search pause notice into a header icon with details on demand.

## [1.1.1] - 2026-12-16

- Reconnect with the selected Gemini Live model when Google rejects optional web grounding. Voice and image lookup remain available after reconnecting.
- Use Wikimedia Commons directly for keyless diagram lookup. Failed image providers now fall through to Commons even after a timeout.

## [1.1.0] - 2026-12-16

- Added a configurable Gemini Live model picker with automatic model discovery and a saved selection.
- Wait for Gemini session setup and microphone initialization before showing Listening. Surface failed connections without cycling through the startup screens.
- Stream 40 ms microphone frames, reduce end-of-speech silence to 500 ms, and play voice replies while diagrams load.
- Make Live web search opt-in so Google Search access limits do not interrupt default voice chat.
- Keep developer-provided API keys out of production bundles. Keys for packaged and hosted apps are entered in Settings.
- Added CI, tests, deployment documentation, and a tagged release workflow.

[1.2.0]: https://github.com/AtharvGhnadat/SWASTIK/tree/v1.2.0
[1.1.2]: https://github.com/AtharvGhnadat/SWASTIK/tree/v1.1.2
[1.1.1]: https://github.com/AtharvGhnadat/SWASTIK/tree/v1.1.1
[1.1.0]: https://github.com/AtharvGhnadat/SWASTIK/tree/v1.1.0
