# API Documentation

This project has exactly one HTTP endpoint it owns. The rest of its "API surface" is a set of
function tools declared to the Gemini Live model, which behave like an RPC contract between the
app and the model.

## HTTP: `POST /api/image-search`

Vercel serverless function, source at `api/image-search.js`. Fallback strategy #2 in the image
search chain — see [ARCHITECTURE.md](ARCHITECTURE.md#visual-context--image-search).

**Auth**: none. CORS is wide open (`Access-Control-Allow-Origin: *`). No rate limiting. See
[SECURITY.md](SECURITY.md).

### Request

```json
{
  "question": "photosynthesis diagram",
  "serperApiKey": "optional — overrides the server's own SERPER_API_KEY"
}
```

| Field          | Type   | Required |
| -------------- | ------ | -------- |
| `question`     | string | Yes      |
| `serperApiKey` | string | No       |

### Response — success (200)

```json
{
  "success": true,
  "imageUrl": "https://...",
  "thumbnailUrl": "https://...",
  "title": "Photosynthesis diagram",
  "explanation": "",
  "searchQuery": "photosynthesis diagram",
  "imageSource": "serper"
}
```

`explanation` is always an empty string in the current implementation — the field exists in the
response shape but nothing populates it.

### Response — errors

| Status | Body                                                                 | Cause                                                              |
| ------ | -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 400    | `{ "success": false, "error": "Question is required" }`              | Missing `question`                                                 |
| 400    | `{ "success": false, "error": "Serper API key not configured" }`     | No key in request body, `SERPER_API_KEY`, or `VITE_SERPER_API_KEY` |
| 404    | `{ "success": false, "error": "No image found" }`                    | Serper returned zero results                                       |
| 405    | `{ "success": false, "error": "Method not allowed" }`                | Non-`POST`, non-`OPTIONS` request                                  |
| 500    | `{ "success": false, "error": "Failed to fetch image from Serper" }` | Upstream Serper call threw                                         |

### Behavior notes

- Strips common question phrasing ("what is", "explain", "show me a picture of", etc.) from
  `question` before using it as the search query and as the returned `title`.
- Picks the first of the top 5 Serper results whose `imageUrl` doesn't contain `fbsbx.com` or
  `lookaside` (Facebook CDN URLs that tend to 403 when hotlinked), falling back to the very first
  result if all five are filtered out.
- No input validation beyond checking `question` is present — no length limit, no sanitization.

## Gemini Live tool-call contract

Declared in `App.tsx` inside `startSession`'s `ai.live.connect(...)` config
(`functionDeclarations`). The model decides when to call these based on the system
prompt; the app just implements the handler side in the `onmessage` callback's `toolCall` branch.

### `show_visual`

|                   |                                                                              |
| ----------------- | ---------------------------------------------------------------------------- |
| Called when       | Model wants to display an image for a new topic                              |
| Parameters        | `{ topic: string }` — required, becomes the image search query               |
| App behavior      | Shows the loading state and starts the image lookup in the background        |
| Response to model | Acknowledges the queued search immediately so the spoken answer can continue |

### `close_visual`

|                   |                                                           |
| ----------------- | --------------------------------------------------------- |
| Called when       | User changes topic and the image is no longer relevant    |
| Parameters        | none                                                      |
| App behavior      | Closes the panel and invalidates any pending image result |
| Response to model | `{ result: "Closed." }`                                   |

### `check_visual`

|                   |                                                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Called when       | Model needs to know what's currently on screen (e.g. user asks about a specific part of the image)                                |
| Parameters        | none                                                                                                                              |
| App behavior      | Reads `visualContextRef.current`, returns title/explanation/image URL as text so the model can treat it as visual input           |
| Response to model | `Image titled "<title>". URL: <url>. Background info: <explanation>. ...` or `No image currently on screen.` if nothing is active |

The app responds to an unrecognized function name with `{ result: "Unknown tool." }`.
