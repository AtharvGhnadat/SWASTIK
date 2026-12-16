import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SYSTEM_PROMPT,
  buildSystemPrompt,
  hasPromptPin,
  loadSystemPrompt,
  saveSystemPrompt,
  unlockPromptEditor,
} from '../services/systemPrompt.ts';

function createStorage() {
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
  return { entries, storage };
}

test('renders the default prompt and replaces supported placeholders in custom prompts', () => {
  const builtIn = buildSystemPrompt(null, 'Swastik', false);
  assert.ok(builtIn.startsWith('You are Swastik,'));
  assert.ok(builtIn.includes('Always call show_visual'));
  assert.ok(builtIn.includes('cannot verify'));
  assert.equal(buildSystemPrompt('   ', 'Swastik', false), builtIn);
  assert.equal(
    buildSystemPrompt('Custom tutor: {{deviceName}}. {{unknown}}', 'Aica $&', true),
    'Custom tutor: Aica $&. {{unknown}}',
  );
  assert.ok(
    buildSystemPrompt(DEFAULT_SYSTEM_PROMPT, 'Swastik', true).includes('Use Google Search'),
  );
});

test('stores the whole custom prompt and removes it when the default is restored', () => {
  const { storage } = createStorage();
  const custom = 'Use simple English.\nGive a practical example.';
  assert.equal(loadSystemPrompt(storage), null);
  saveSystemPrompt(custom, storage);
  assert.equal(loadSystemPrompt(storage), custom);
  saveSystemPrompt(null, storage);
  assert.equal(loadSystemPrompt(storage), null);
});

test('requires confirmation for setup and verifies the stored editor PIN', async () => {
  const { entries, storage } = createStorage();
  const pin = '2468';
  assert.equal(hasPromptPin(storage), false);
  assert.equal(await unlockPromptEditor(pin, undefined, storage), false);
  assert.equal(await unlockPromptEditor(pin, '1357', storage), false);
  assert.equal(await unlockPromptEditor(pin, pin, storage), true);
  assert.equal(hasPromptPin(storage), true);
  assert.match([...entries.values()][0], /^v1:[^:]+:[^:]+$/);
  assert.notEqual([...entries.values()][0], pin);
  assert.equal(await unlockPromptEditor('1357', '1357', storage), false);
  assert.equal(await unlockPromptEditor(pin, undefined, storage), true);
});
