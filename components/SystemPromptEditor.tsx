import { useState, type FormEvent } from 'react';
import { DEFAULT_SYSTEM_PROMPT, hasPromptPin, unlockPromptEditor } from '../services/systemPrompt';

interface SystemPromptEditorProps {
  prompt: string | null;
  onChange: (prompt: string | null) => void;
}

const fieldClass =
  'w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50';

export function SystemPromptEditor({ prompt, onChange }: SystemPromptEditorProps) {
  const [needsSetup, setNeedsSetup] = useState(() => {
    try {
      return !hasPromptPin();
    } catch {
      return true;
    }
  });
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const unlock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifying) return;
    if (needsSetup && pin !== confirmation) {
      setError('The PINs must match.');
      return;
    }

    setError('');
    setVerifying(true);
    try {
      if (await unlockPromptEditor(pin, needsSetup ? confirmation : undefined)) {
        setUnlocked(true);
      } else {
        setNeedsSetup(!hasPromptPin());
        setError('The PIN could not be verified. Try again.');
      }
    } catch {
      setError('The prompt editor requires a secure page and browser storage.');
    } finally {
      setPin('');
      setConfirmation('');
      setVerifying(false);
    }
  };

  return (
    <section
      aria-labelledby="system-prompt-heading"
      className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-5"
    >
      <h3 id="system-prompt-heading" className="text-sm font-semibold text-zinc-100">
        System prompt
      </h3>
      {unlocked ? (
        <div className="space-y-2">
          <label htmlFor="system-prompt" className="sr-only">
            System prompt text
          </label>
          <textarea
            id="system-prompt"
            rows={7}
            spellCheck={false}
            value={prompt ?? DEFAULT_SYSTEM_PROMPT}
            onChange={(event) => onChange(event.target.value)}
            aria-describedby="system-prompt-help"
            className={`${fieldClass} resize-y font-mono leading-relaxed`}
          />
          <p id="system-prompt-help" className="text-xs text-zinc-400">
            Use <code>{'{{deviceName}}'}</code> for the device name and{' '}
            <code>{'{{webSearchInstructions}}'}</code> for instructions based on web search
            availability. Save &amp; Connect applies your changes.
          </p>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-md px-2 py-1 text-xs font-semibold text-blue-300 hover:bg-blue-500/10 hover:text-blue-100"
          >
            Restore default
          </button>
        </div>
      ) : (
        <form onSubmit={(event) => void unlock(event)} className="space-y-3">
          <p className="text-xs text-zinc-400">
            {needsSetup
              ? 'Set a four-digit PIN for the prompt editor on this device.'
              : 'Enter your four-digit PIN to edit the instructions sent to Gemini.'}
          </p>
          <fieldset disabled={verifying} className="space-y-3 disabled:opacity-60">
            <div>
              <label htmlFor="system-prompt-pin" className="mb-1 block text-xs text-zinc-300">
                {needsSetup ? 'New PIN' : 'Prompt editor PIN'}
              </label>
              <input
                id="system-prompt-pin"
                type="password"
                inputMode="numeric"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                pattern="[0-9]{4}"
                maxLength={4}
                required
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                className={fieldClass}
              />
            </div>
            {needsSetup && (
              <div>
                <label
                  htmlFor="system-prompt-pin-confirmation"
                  className="mb-1 block text-xs text-zinc-300"
                >
                  Confirm PIN
                </label>
                <input
                  id="system-prompt-pin-confirmation"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  required
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  className={fieldClass}
                />
              </div>
            )}
            <button
              type="submit"
              className="rounded-lg border border-blue-500/30 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/10"
            >
              {verifying ? 'Checking PIN…' : needsSetup ? 'Set PIN and unlock' : 'Unlock prompt'}
            </button>
          </fieldset>
          {error && (
            <p role="alert" className="text-xs text-red-300">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
