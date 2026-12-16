# Environment variables

Configure the Gemini key and optional Serper key in **Settings** for hosted, Electron, and Android builds. Production web assets do not contain keys from the build environment.

## Local development

Copy [.env.example](../.env.example) to `.env.local` for a local Vite server. Settings entries take precedence over these values.

| Variable              | Purpose                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GEMINI_API_KEY`      | Optional development fallback for the Gemini API key                                                         |
| `SERPER_API_KEY`      | Optional development fallback for Serper image search                                                        |
| `VITE_VERCEL_API_URL` | Public URL for the optional image-search endpoint. Defaults to `https://aica-2.vercel.app/api/image-search`. |

For legacy local configurations, Vite also reads `VITE_GEMINI_API_KEY`, `VITE_API_KEY`, and `VITE_SERPER_API_KEY` on the development server. The `VITE_PUBLIC_` prefix is reserved for public client configuration.

## Serverless image search

The optional endpoint accepts a caller-provided Serper key or the server-side `SERPER_API_KEY`. Configure access controls before assigning a shared key to an internet-accessible endpoint. Keep server environment changes separate from local development credentials.

See [security](SECURITY.md) for the app’s trust boundaries.
