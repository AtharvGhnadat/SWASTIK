import { useId, useState } from 'react';

export function WebSearchStatus() {
  const messageId = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label="Google Search paused"
        aria-expanded={isOpen}
        aria-controls={messageId}
        aria-describedby={messageId}
        title="Google Search paused"
        onClick={(event) => {
          event.stopPropagation();
          event.currentTarget.focus();
          setIsOpen((open) => !open);
        }}
        onBlur={() => setIsOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isOpen) {
            event.stopPropagation();
            setIsOpen(false);
          }
        }}
        className="grid size-8 shrink-0 place-items-center rounded-xl border-2 border-amber-500/40 bg-zinc-800 text-amber-300 transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:size-10"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-[18px]"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 4.5 4.5M8.5 8.5v4m4-4v4" />
        </svg>
      </button>
      <p
        id={messageId}
        hidden={!isOpen}
        className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-amber-500/30 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-200 shadow-lg"
      >
        Google Search is paused for this session. Voice and image lookup are available.
      </p>
    </>
  );
}
