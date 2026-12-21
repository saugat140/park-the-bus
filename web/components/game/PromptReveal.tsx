"use client";

import type { AnswerPromptResponse, RevealedAnswer } from "@/lib/api";

const RAREST_COUNT = 3;
// Below this many correct answers a percentage says nothing (one player is "100%").
export const MIN_SAMPLE_FOR_SHARE = 30;

type PromptRevealProps = {
  result: AnswerPromptResponse;
};

function formatAnswer(answer: Pick<RevealedAnswer, "name" | "disambiguation">): string {
  return answer.disambiguation
    ? `${answer.name} (${answer.disambiguation})`
    : answer.name;
}

function formatShare(sharePercent: number | null | undefined): string | null {
  if (sharePercent == null) return null;
  const rounded =
    Number.isInteger(sharePercent) ? String(sharePercent) : sharePercent.toFixed(1);
  return `${rounded}% of correct answers`;
}

export function PromptReveal({ result }: PromptRevealProps) {
  const rarest = (result.answers ?? []).slice(0, RAREST_COUNT);
  const showShare = result.sampleSize >= MIN_SAMPLE_FOR_SHARE;

  return (
    <div className="mt-6 space-y-6 rise-in">
      <div>
        {result.matched ? (
          <p className="text-lg text-ink">
            <span className="font-medium">{formatAnswer(result.matched)}</span>
            <span className="text-fog">
              {" "}
              · {result.points} pts
              {result.matchedTier ? ` · ${result.matchedTier}` : ""}
            </span>
          </p>
        ) : (
          <p className="text-lg text-fog">{result.points} pts</p>
        )}
        {result.matched && showShare && formatShare(result.matchedSharePercent) ? (
          <p className="mt-2 font-mono text-xs uppercase tracking-[0.18em] text-signal">
            {formatShare(result.matchedSharePercent)}
          </p>
        ) : null}
        {result.matched && !showShare ? (
          <p className="mt-2 text-sm text-fog">Not enough players yet to compare</p>
        ) : null}
      </div>

      {rarest.length > 0 ? (
        <div className="rise-in-delay">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-signal">
            Rarest answers
          </p>
          <ol className="mt-3 space-y-2">
            {rarest.map((answer) => (
              <li
                key={`${answer.name}:${answer.disambiguation ?? ""}`}
                className="border-l-2 border-route pl-3"
              >
                <p className="text-ink">
                  <span className="font-medium">{formatAnswer(answer)}</span>
                  <span className="text-fog">
                    {" "}
                    · {answer.points} pts
                    {answer.tier ? ` · ${answer.tier}` : ""}
                  </span>
                </p>
                {showShare && formatShare(answer.sharePercent) ? (
                  <p className="mt-1 font-mono text-xs text-fog">
                    {formatShare(answer.sharePercent)}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
