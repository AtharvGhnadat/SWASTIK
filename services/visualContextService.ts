import type { VisualContext } from '../types';

const searchCache = new Map<string, Partial<VisualContext>>();

interface ImageResult {
  imageUrl?: string;
  thumbnailUrl?: string;
}

interface CommonsResult {
  query?: {
    pages?: {
      index?: number;
      imageinfo?: { mime?: string; url?: string; thumburl?: string; descriptionurl?: string }[];
    }[];
  };
}

interface ImageSearchOptions {
  apiKey?: string;
  endpoint?: string;
  signal?: AbortSignal;
}

async function fetchJson<T>(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal,
  options?: RequestInit,
): Promise<T | null> {
  if (signal?.aborted) return null;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, timeoutMs);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

function isImageUrl(url?: string): url is string {
  return !!url?.startsWith('https://') && !url.includes('fbsbx.com') && !url.includes('lookaside');
}

export const visualContextService = {
  async searchImage(
    question: string,
    { apiKey, endpoint, signal }: ImageSearchOptions = {},
  ): Promise<Partial<VisualContext> | null> {
    const topic = question.trim();
    if (!topic || signal?.aborted) return null;

    const cached = searchCache.get(topic);
    if (cached) return cached;

    const serperKey = apiKey?.trim() || process.env.SERPER_API_KEY;
    let image: ImageResult | undefined;
    let sourceUrl: string | undefined;
    let imageSource: VisualContext['imageSource'] = 'serpapi';

    if (serperKey) {
      const result = await fetchJson<{ images?: ImageResult[] }>(
        'https://google.serper.dev/images',
        3500,
        signal,
        {
          method: 'POST',
          headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: topic, gl: 'in', hl: 'en', num: 5 }),
        },
      );
      if (Array.isArray(result?.images)) {
        image = result.images.find(
          ({ imageUrl, thumbnailUrl }) => isImageUrl(imageUrl) || isImageUrl(thumbnailUrl),
        );
      }
    }

    if (!image && endpoint && !signal?.aborted) {
      const result = await fetchJson<ImageResult & { success?: boolean }>(endpoint, 3500, signal, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: topic, serperApiKey: serperKey }),
      });
      if (result?.success && (isImageUrl(result.imageUrl) || isImageUrl(result.thumbnailUrl))) {
        image = result;
      }
    }

    if (!image && !signal?.aborted) {
      const url = new URL('https://commons.wikimedia.org/w/api.php');
      url.search = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: topic,
        gsrnamespace: '6',
        gsrlimit: '5',
        prop: 'imageinfo',
        iiprop: 'url|mime',
        iiurlwidth: '960',
        format: 'json',
        formatversion: '2',
        origin: '*',
      }).toString();
      const result = await fetchJson<CommonsResult>(url.href, 5000, signal);
      const pages = Array.isArray(result?.query?.pages) ? result.query.pages : [];
      const firstImage = [...pages]
        .sort((left, right) => (left.index ?? Infinity) - (right.index ?? Infinity))
        .flatMap(({ imageinfo }) => imageinfo ?? [])
        .find(
          (entry) =>
            entry.mime?.startsWith('image/') &&
            (isImageUrl(entry.thumburl) || isImageUrl(entry.url)),
        );
      if (firstImage) {
        image = { imageUrl: firstImage.thumburl, thumbnailUrl: firstImage.url };
        sourceUrl = isImageUrl(firstImage.descriptionurl) ? firstImage.descriptionurl : undefined;
        imageSource = 'fallback';
      }
    }

    if (!image || signal?.aborted) return null;
    const result: Partial<VisualContext> = {
      title: topic,
      explanation: '',
      imageUrl: isImageUrl(image.imageUrl) ? image.imageUrl : image.thumbnailUrl,
      thumbnailUrl: isImageUrl(image.thumbnailUrl) ? image.thumbnailUrl : undefined,
      imageSource,
      sourceUrl,
      searchQuery: topic,
      active: true,
    };
    if (searchCache.size >= 10) {
      const firstKey = searchCache.keys().next().value;
      if (firstKey) searchCache.delete(firstKey);
    }
    searchCache.set(topic, result);
    return result;
  },
};
