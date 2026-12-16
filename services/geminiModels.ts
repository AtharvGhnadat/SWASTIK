export const GEMINI_API_VERSION = 'v1beta';
export const GEMINI_4_LIVE = 'gemini-4-live';
export const GEMINI_3_8_LIVE = 'gemini-3.8-live';
export const GEMINI_3_8_EXTENDED_THINKING = 'gemini-3.8-live-extended-thinking';

export interface GeminiModel {
  id: string;
  displayName: string;
  supportsVoiceChat: boolean;
}

interface ModelsPage {
  models?: {
    name: string;
    displayName?: string;
    supportedGenerationMethods?: string[];
  }[];
  nextPageToken?: string;
}

export function resolveGeminiApiKey(savedKey?: string): string {
  return (savedKey?.trim() || process.env.API_KEY || '').trim();
}

export async function listGeminiModels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<GeminiModel[]> {
  const models = new Map<string, GeminiModel>();
  const url = new URL(`https://generativelanguage.googleapis.com/${GEMINI_API_VERSION}/models`);
  url.searchParams.set('pageSize', '100');
  let pageToken: string | undefined;

  do {
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const response = await fetch(url, { headers: { 'x-goog-api-key': apiKey }, signal });
    if (!response.ok) {
      if ([400, 401, 403].includes(response.status)) {
        throw new Error(
          'Google rejected the API key or its access to Gemini. Check the key in Settings.',
        );
      }
      if (response.status === 429) {
        throw new Error('Gemini model discovery is rate-limited. Try again shortly.');
      }
      throw new Error(`Gemini model discovery failed (HTTP ${response.status}).`);
    }

    const page: ModelsPage = await response.json();
    for (const model of page.models ?? []) {
      const id = model.name.replace(/^models\//, '');
      if (!id.startsWith('gemini-')) continue;

      models.set(id, {
        id,
        displayName: model.displayName || id,
        supportsVoiceChat:
          (model.supportedGenerationMethods?.includes('bidiGenerateContent') ?? false) &&
          !/transcrib|translat/.test(id),
      });
    }

    pageToken = page.nextPageToken;
  } while (pageToken);

  return [...models.values()].sort((left, right) =>
    left.id.localeCompare(right.id, undefined, {
      numeric: true,
    }),
  );
}
