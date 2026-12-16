import assert from 'node:assert/strict';
import test from 'node:test';
import { listGeminiModels } from '../services/geminiModels.ts';

test('reads each catalog page and enables only conversational Live models', async (context) => {
  const pages = [
    {
      models: [
        { name: 'models/gemini-4-live', supportedGenerationMethods: ['bidiGenerateContent'] },
        {
          name: 'models/gemini-4-live-translate',
          supportedGenerationMethods: ['bidiGenerateContent'],
        },
      ],
      nextPageToken: 'page 2',
    },
    {
      models: [
        {
          name: 'models/gemini-4-live',
          displayName: 'Gemini 4 Live',
          supportedGenerationMethods: ['bidiGenerateContent'],
        },
        { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
      ],
    },
  ];
  const request = context.mock.method(globalThis, 'fetch', async (url, { headers }) => {
    assert.equal(url.origin, 'https://generativelanguage.googleapis.com');
    assert.deepEqual(headers, { 'x-goog-api-key': 'test-key' });
    assert.equal(url.searchParams.get('pageToken'), pages.length === 2 ? null : 'page 2');
    return Response.json(pages.shift());
  });
  const models = await listGeminiModels('test-key');
  assert.equal(request.mock.callCount(), 2);
  assert.equal(models.length, 3);
  assert.deepEqual(
    models.filter(({ supportsVoiceChat }) => supportsVoiceChat),
    [{ id: 'gemini-4-live', displayName: 'Gemini 4 Live', supportsVoiceChat: true }],
  );
});

test('reports rejected keys and catalog rate limits', async (context) => {
  const responses = [403, 429];
  context.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: responses.shift() }),
  );
  await assert.rejects(listGeminiModels('test-key'), /rejected the API key/);
  await assert.rejects(listGeminiModels('test-key'), /rate-limited/);
});
