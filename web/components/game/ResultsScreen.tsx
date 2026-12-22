"use client";

import { useMemo, useState } from "react";
import {
  buildShareText,
  correctCount,
  totalPoints,
  type StopResult,
} from "@/lib/share";
import { recordCompletedGame } from "@/lib/stats";

type ResultsScreenProps = {
  puzzleDate: string;
  stops: StopResult[];
};

function outcomeLabel(outcome: StopResult["outcome"]): string {
  if (outcome === "correct") return "Correct";
  if (outcome === "timedOut") return "Timed out";
  return "Missed";
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand path.
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } finally {
    document.body.removeChild(area);
  }
  return ok;
}

function canShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

// The phone's share sheet. "cancelled" is the player closing it, which is not an error.
async function shareViaSheet(text: string): Promise<"shared" | "cancelled" | "failed"> {
  try {
    await navigator.share({ text });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    return "failed";
  }
}

function formatAverage(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function ResultsScreen({ puzzleDate, stops }: ResultsScreenProps) {
  const distance = totalPoints(stops);
  const hit = correctCount(stops);
  const shareText = buildShareText(puzzleDate, stops);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const stats = useMemo(
    () => recordCompletedGame(puzzleDate, distance),
    [puzzleDate, distance],
  );

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-12 sm:px-8">
      <p className="font-mono text-xs uppercase tracking-[0.28em] text-signal rise-in">
        Route complete · {puzzleDate}
      </p>
      <h1 className="mt-4 font-display text-4xl uppercase tracking-[0.04em] text-ink sm:text-5xl rise-in">
        Distance {distance}
      </h1>
      <p className="mt-3 text-fog rise-in-delay">
        {hit} of {stops.length} stops scored · {distance} pts total
      </p>

      <dl className="mt-8 grid grid-cols-2 gap-4 rise-in-delay sm:grid-cols-4">
        <div>
          <dt className="font-mono text-xs uppercase tracking-[0.18em] text-fog">
            Streak
          </dt>
          <dd className="mt-1 font-display text-2xl uppercase text-ink">
            {stats.currentStreak}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-xs uppercase tracking-[0.18em] text-fog">
            Best
          </dt>
          <dd className="mt-1 font-display text-2xl uppercase text-ink">
            {stats.bestStreak}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-xs uppercase tracking-[0.18em] text-fog">
            Games
          </dt>
          <dd className="mt-1 font-display text-2xl uppercase text-ink">
            {stats.gamesPlayed}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-xs uppercase tracking-[0.18em] text-fog">
            Avg pts
          </dt>
          <dd className="mt-1 font-display text-2xl uppercase text-ink">
            {formatAverage(stats.averagePoints)}
          </dd>
        </div>
      </dl>

      <ol className="mt-8 space-y-3 rise-in-delay">
        {stops.map((stop) => (
          <li
            key={stop.position}
            className="flex items-baseline justify-between gap-4 border-l-2 border-route pl-3"
          >
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-fog">
                Stop {String(stop.position).padStart(2, "0")}
              </p>
              <p className="mt-1 text-ink">
                {outcomeLabel(stop.outcome)}
                {stop.outcome === "correct" && stop.tier
                  ? ` · ${stop.tier}`
                  : ""}
              </p>
            </div>
            <p className="font-mono text-sm text-signal">{stop.points} pts</p>
          </li>
        ))}
      </ol>

      <div className="mt-10 rise-in-later">
        <p className="font-mono text-xs uppercase tracking-[0.22em] text-signal">
          Share card
        </p>
        <pre className="mt-3 overflow-x-auto border border-curb bg-lane px-4 py-3 font-mono text-sm leading-relaxed whitespace-pre-wrap text-ink">
          {shareText}
        </pre>
        {canShare() ? (
          <button
            type="button"
            className="tap-target mt-4 mr-3 inline-flex items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
            onClick={() => {
              void (async () => {
                const result = await shareViaSheet(shareText);
                if (result === "cancelled") return;
                if (result === "failed") {
                  // The share sheet is unavailable or refused: copy instead.
                  setCopyState((await copyText(shareText)) ? "copied" : "failed");
                }
              })();
            }}
          >
            Share result
          </button>
        ) : null}
        <button
          type="button"
          className="tap-target mt-4 inline-flex items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
          onClick={() => {
            void (async () => {
              const ok = await copyText(shareText);
              setCopyState(ok ? "copied" : "failed");
            })();
          }}
        >
          {copyState === "copied"
            ? "Copied"
            : copyState === "failed"
              ? "Copy failed"
              : "Copy result"}
        </button>
        <p aria-live="polite" className="mt-2 font-mono text-xs uppercase tracking-[0.18em] text-signal">
          {copyState === "copied"
            ? "Copied to clipboard"
            : copyState === "failed"
              ? "Copy failed"
              : ""}
        </p>
        <p className="mt-3 text-sm text-fog">
          Spoiler-free text with a link, for WhatsApp, X, or Reddit. No answer names.
        </p>
      </div>
    </section>
  );
}
