# SWASTIK

[![CI](https://github.com/AtharvGhnadat/SWASTIK/actions/workflows/ci.yml/badge.svg)](https://github.com/AtharvGhnadat/SWASTIK/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/v/tag/AtharvGhnadat/SWASTIK?label=version)](https://github.com/AtharvGhnadat/SWASTIK/tags)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

SWASTIK is a real-time voice tutor for Marathi and English. It uses Gemini Live for conversation and can display a diagram while explaining a topic. The React app runs in the browser and also powers the Electron kiosk and Android shell.

## Features

- Low-latency microphone streaming, spoken replies, and interruption support.
- A Gemini model picker that loads the models available to the configured key and identifies Live voice models.
- A PIN-protected system prompt editor with a restore-to-default option.
- Optional Google Search for current answers. If Search hits a quota limit, the app reconnects with the same voice model and image lookup.
- Ask for a diagram while talking. Images load from Wikimedia Commons or Serper while the voice reply plays.

## Quick start

Requires Node.js 22.22.1 or newer. Node.js 24 LTS is the CI version. You also need a microphone and a [Gemini API key](https://aistudio.google.com/api-keys).

```bash
git clone https://github.com/AtharvGhnadat/SWASTIK.git
cd SWASTIK
npm ci
npm run dev
```

Open **https://localhost:3000**, open **Settings**, enter your Gemini API key, choose a Live voice model, and select **Save & Connect**. Allow microphone access when prompted. A Serper key is optional.

The development server uses a self-signed certificate. For public hosting, serve the production build over HTTPS and provide keys through app Settings. The [environment guide](docs/ENVIRONMENT_VARIABLES.md) covers local development overrides and the optional image-search endpoint.

## Build and verify

| Command                        | Purpose                                                               |
| ------------------------------ | --------------------------------------------------------------------- |
| `npm run lint`                 | Check source code with ESLint                                         |
| `npm run format:check`         | Check formatting with Prettier                                        |
| `npm run typecheck`            | Check TypeScript                                                      |
| `npm test`                     | Test model discovery and microphone frame handling                    |
| `npm run build`                | Build the web app into `dist/`                                        |
| `npm run electron:dev`         | Run the desktop shell with Vite                                       |
| `npm run electron:build:arm64` | Package the Raspberry Pi Electron app on a supported Linux build host |
| `npm run build:android`        | Build the web app and sync Android assets with Capacitor              |

See [deployment](docs/DEPLOYMENT.md) for platform prerequisites and the Android shell’s hosted URL.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) and [API reference](docs/API_DOCUMENTATION.md)
- [Development setup](docs/DEVELOPMENT_SETUP.md) and [testing](docs/TESTING.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md) and [security](docs/SECURITY.md)
- [Contributing and releases](CONTRIBUTING.md) and [changelog](CHANGELOG.md)

## License

[MIT](LICENSE).
