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
      <p className="text-sm text-lime font-semibold">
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
                aria-label={label}
                onClick={() => onChoose(choice)}
                className="tap-target w-full border border-rule bg-raised px-4 py-3 text-left text-chalk transition hover:border-lime focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:opacity-50"
              >
                <span className="font-medium">{choice.name}</span>
                {choice.disambiguation ? (
                  <span className="mt-1 block text-xs text-dim">
                    {choice.disambiguation}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
