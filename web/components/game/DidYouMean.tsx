"use client";

import type { AnswerChoice } from "@/lib/api";

type DidYouMeanProps = {
  choices: AnswerChoice[];
  disabled?: boolean;
  onChoose: (choice: AnswerChoice) => void;
};

export function DidYouMean({ choices, disabled, onChoose }: DidYouMeanProps) {
  return (
    <div className="mt-6 space-y-3" role="group" aria-label="Did you mean">
      <p className="font-mono text-xs uppercase tracking-[0.22em] text-signal">
        Did you mean …?
      </p>
      <ul className="space-y-2">
        {choices.map((choice) => {
          const label = choice.disambiguation
            ? `${choice.name} (${choice.disambiguation})`
            : choice.name;
          return (
            <li key={`${choice.name}:${choice.disambiguation ?? ""}`}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChoose(choice)}
                className="w-full border border-curb bg-lane px-4 py-3 text-left text-ink transition hover:border-route focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:opacity-50"
              >
                <span className="font-medium">{choice.name}</span>
                {choice.disambiguation ? (
                  <span className="mt-1 block font-mono text-xs text-fog">
                    {choice.disambiguation}
                  </span>
                ) : null}
                <span className="sr-only">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
