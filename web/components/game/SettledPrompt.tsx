"use client";

import { useCallback, useState } from "react";
import type { AnswerPromptResponse } from "@/lib/api";
import { usePrefersReducedMotion } from "@/lib/motion";
import { planFor } from "@/lib/sequence";
import { ClearanceSequence } from "./ClearanceSequence";
import { GameFrame } from "./GameFrame";
import { PromptReveal } from "./PromptReveal";

type SettledPromptProps = {
  label: string;
  result: AnswerPromptResponse;
  // How far the opposition had closed in when the answer was sent (0 to 1).
  pressure: number;
  nextLabel: string;
  onNext: () => void;
};

const HEADINGS: Record<AnswerPromptResponse["outcome"], string> = {
  correct: "Correct",
  timedOut: "Timed out",
  incorrect: "Incorrect",
  ambiguous: "Incorrect",
};

// The reveal for one answered prompt. The heading, points, tier and answer list are all
// text, there from the first frame; the sequence in the stage band below only decorates
// them, can be skipped, and is a still picture with reduced motion.
export function SettledPrompt({ label, result, pressure, nextLabel, onNext }: SettledPromptProps) {
  const reduced = usePrefersReducedMotion();
  const [skipped, setSkipped] = useState(false);
  const [finished, setFinished] = useState(false);
  const onFinished = useCallback(() => setFinished(true), []);
  const still = reduced || skipped;

  return (
    <GameFrame
      stage={
        <ClearanceSequence
          plan={planFor(result, pressure)}
          skipped={still}
          onFinished={onFinished}
        />
      }
    >
      <p className="text-sm text-lime font-semibold">{label}</p>
      <h2 className="mt-4 text-4xl text-chalk font-extrabold tracking-tight">
        {HEADINGS[result.outcome]}
      </h2>
      <PromptReveal result={result} />
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-primary tap-target w-fit" onClick={onNext}>
          {nextLabel}
        </button>
        {!still && !finished ? (
          <button
            type="button"
            className="btn btn-secondary tap-target w-fit"
            onClick={() => setSkipped(true)}
          >
            Skip animation
          </button>
        ) : null}
      </div>
    </GameFrame>
  );
}
