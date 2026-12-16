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

The Node.js tests cover model-list pagination, Live capability filtering, API error handling, microphone frame order at 16, 44.1, and 48 kHz, and prompt and PIN handling. They use fixtures and require no provider credentials.

## Manual checks

1. Start the app with `npm run dev` and verify it displays a clear error if the Gemini key is missing.
2. Enter a key in Settings and verify the model picker loads. Select a conversational Live model and use **Save & Connect**.
3. Allow microphone access and verify the app changes from Connecting to Listening, speaks a reply, and resumes listening. Interrupt a reply and verify the previous audio stops.
4. Ask for an explanation that uses a diagram and confirm that image fetching does not block the spoken reply.
5. Use **Pause Microphone** and resume it. Reopen Settings to verify the model selection and web-search preference were saved.
6. Ask to see a diagram during voice chat with the Serper key field empty. Verify Wikimedia Commons supplies an image and audio can start while the image loads.
7. Enable Google Search for web answers on a project where Google rejects that tool. Verify SWASTIK retries once using the same model, shows the paused Search icon in the header, and keeps voice and diagrams available. Activate the icon to see the explanation. Verify a second quota rejection becomes an error.
8. Set a prompt editor PIN in a fresh browser profile. Edit the full prompt and use **Save & Connect**. Reopen Settings, verify that a wrong PIN keeps the prompt locked, and check that the correct PIN unlocks the saved draft after a reload. Use **Restore default** and reconnect.
9. Perform the same microphone and settings checks on the device when producing an Electron or Android package.
