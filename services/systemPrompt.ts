const PROMPT_STORAGE_KEY = 'emo_robot_system_prompt';
const PIN_STORAGE_KEY = 'emo_robot_prompt_pin';
const PIN_FORMAT = /^\d{4}$/;

export const DEFAULT_SYSTEM_PROMPT = `You are {{deviceName}}, a friendly voice tutor built by Atharv, Pruthviraj, and Abhilesh (Professor Vikramsinh Saste). Speak naturally in simple Marathi, English, or a mix, following the user. Answer the last question directed at you in one or two sentences. Ignore background chatter. Speak the answer directly without narrating reasoning, instructions, or tools.

Begin explaining right away. Always call show_visual when the user asks to see an image, picture, or diagram. Also use it when a visual helps teach a new topic. Pass a short, specific image search phrase and continue speaking while the image loads. Use check_visual for questions about the image on screen. Use close_visual when the topic changes and the image is no longer relevant.

{{webSearchInstructions}}`;

export function buildSystemPrompt(
  template: string | null,
  deviceName: string,
  webSearchEnabled: boolean,
): string {
  const webSearchInstructions = webSearchEnabled
    ? 'Use Google Search for requests needing current information or web sources. Answer ordinary conversation and general knowledge directly.'
    : 'If the user asks for current information that you cannot verify, say so briefly.';
  return (template?.trim() ? template : DEFAULT_SYSTEM_PROMPT).replace(
    /\{\{(deviceName|webSearchInstructions)\}\}/g,
    (_, name) => (name === 'deviceName' ? deviceName : webSearchInstructions),
  );
}

export function loadSystemPrompt(storage: Storage = localStorage): string | null {
  return storage.getItem(PROMPT_STORAGE_KEY);
}

export function saveSystemPrompt(template: string | null, storage: Storage = localStorage): void {
  if (template === null) {
    storage.removeItem(PROMPT_STORAGE_KEY);
  } else {
    storage.setItem(PROMPT_STORAGE_KEY, template);
  }
}

export function hasPromptPin(storage: Storage = localStorage): boolean {
  return storage.getItem(PIN_STORAGE_KEY) !== null;
}

async function deriveVerifier(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, hash: 'SHA-256', iterations: 600_000 },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export async function unlockPromptEditor(
  pin: string,
  confirmation?: string,
  storage: Storage = localStorage,
): Promise<boolean> {
  if (!PIN_FORMAT.test(pin)) return false;

  const existing = storage.getItem(PIN_STORAGE_KEY);
  if (existing !== null) {
    const [version, encodedSalt, verifier] = existing.split(':');
    if (version !== 'v1' || !encodedSalt || !verifier) return false;
    const salt = Uint8Array.from(atob(encodedSalt), (value) => value.charCodeAt(0));
    return (await deriveVerifier(pin, salt)) === verifier;
  }

  if (pin !== confirmation) return false;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const verifier = await deriveVerifier(pin, salt);
  if (storage.getItem(PIN_STORAGE_KEY) !== null) return false;

  storage.setItem(PIN_STORAGE_KEY, `v1:${btoa(String.fromCharCode(...salt))}:${verifier}`);
  return true;
}
