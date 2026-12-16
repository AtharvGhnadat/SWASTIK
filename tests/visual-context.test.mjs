import assert from 'node:assert/strict';
import test from 'node:test';
import { visualContextService } from '../services/visualContextService.ts';

const commonsImage = {
  mime: 'image/svg+xml',
  thumburl: 'https://thumb.wikimedia.org/diagram.png',
  url: 'https://upload.wikimedia.org/diagram.svg',
  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Diagram.svg',
};

test('uses Commons directly when no image endpoint is configured', async (context) => {
  const request = context.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://commons.wikimedia.org');
    assert.equal(url.searchParams.get('origin'), '*');
    assert.equal(url.searchParams.get('gsrsearch'), 'photosynthesis diagram');
    return Response.json({
      query: {
        pages: [
          { index: 2, imageinfo: [{ ...commonsImage, thumburl: 'https://example.com/other.png' }] },
          { index: 1, imageinfo: [commonsImage] },
        ],
      },
    });
  });

  const result = await visualContextService.searchImage('photosynthesis diagram');
  assert.equal(request.mock.callCount(), 1);
  assert.equal(result.imageUrl, commonsImage.thumburl);
  assert.equal(result.sourceUrl, commonsImage.descriptionurl);
});

test('tries Commons after a Serper timeout and a failed image endpoint', async (context) => {
  const hosts = [];
  context.mock.method(globalThis, 'fetch', async (input) => {
    const host = new URL(input).hostname;
    hosts.push(host);
    if (host === 'google.serper.dev') throw new DOMException('Timed out', 'AbortError');
    if (host === 'example.com') return new Response(null, { status: 503 });
    return Response.json({ query: { pages: [{ index: 1, imageinfo: [commonsImage] }] } });
  });

  const result = await visualContextService.searchImage('human heart diagram', {
    apiKey: 'fixture-key',
    endpoint: 'https://example.com/api/image-search',
  });
  assert.deepEqual(hosts, ['google.serper.dev', 'example.com', 'commons.wikimedia.org']);
  assert.equal(result.imageUrl, commonsImage.thumburl);
});

test('a cancelled diagram search does not start a fallback provider', async (context) => {
  const controller = new AbortController();
  const request = context.mock.method(globalThis, 'fetch', async () => {
    controller.abort();
    throw new DOMException('Cancelled', 'AbortError');
  });

  const result = await visualContextService.searchImage('water cycle diagram', {
    apiKey: 'fixture-key',
    endpoint: 'https://example.com/api/image-search',
    signal: controller.signal,
  });
  assert.equal(result, null);
  assert.equal(request.mock.callCount(), 1);
});
