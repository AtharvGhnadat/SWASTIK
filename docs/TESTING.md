# Testing

Run the checks used by CI from the repository root.

```bash
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

The Node.js tests cover model-list pagination, Live capability filtering, API error handling, and microphone frame order at 16, 44.1, and 48 kHz. They use fixtures and require no provider credentials.

## Manual checks

1. Start the app with `npm run dev` and verify it displays a clear error if the Gemini key is missing.
2. Enter a key in Settings and verify the model picker loads. Select a conversational Live model and use **Save & Connect**.
3. Allow microphone access and verify the app changes from Connecting to Listening, speaks a reply, and resumes listening. Interrupt a reply and verify the previous audio stops.
4. Ask for an explanation that uses a diagram and confirm that image fetching does not block the spoken reply.
5. Use **Pause Microphone** and resume it. Reopen Settings to verify the model selection and web-search preference were saved.
6. With Live web search off, confirm ordinary voice chat works on the test project. If Search is enabled and Google rejects the session, verify that the app shows the quota message and stops retrying.
7. Perform the same microphone and settings checks on the device when producing an Electron or Android package.
