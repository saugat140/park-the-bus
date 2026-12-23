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
      <p className="text-sm text-lime rise-in font-semibold">
        Full time · {puzzleDate}
      </p>
      <h1 className="mt-4 text-4xl text-chalk sm:text-5xl rise-in font-extrabold tracking-tight">
        {distance} points
      </h1>
      <p className="mt-3 text-dim rise-in-delay">
        {hit} of {stops.length} cleared · {distance} points
      </p>

      <dl className="mt-8 grid grid-cols-2 gap-4 rise-in-delay sm:grid-cols-4">
        <div>
          <dt className="text-sm text-dim font-semibold">
            Streak
          </dt>
          <dd className="mt-1 text-2xl text-chalk font-extrabold tracking-tight">
            {stats.currentStreak}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-dim font-semibold">
            Best
          </dt>
          <dd className="mt-1 text-2xl text-chalk font-extrabold tracking-tight">
            {stats.bestStreak}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-dim font-semibold">
            Games
          </dt>
          <dd className="mt-1 text-2xl text-chalk font-extrabold tracking-tight">
            {stats.gamesPlayed}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-dim font-semibold">
            Avg pts
          </dt>
          <dd className="mt-1 text-2xl text-chalk font-extrabold tracking-tight">
            {formatAverage(stats.averagePoints)}
          </dd>
        </div>
      </dl>

      <ol className="mt-8 space-y-3 rise-in-delay">
        {stops.map((stop) => (
          <li
            key={stop.position}
            className="flex items-baseline justify-between gap-4 border-l-2 border-lime pl-3"
          >
            <div>
              <p className="text-sm text-dim font-semibold">
                Attack {stop.position}
              </p>
              <p className="mt-1 text-chalk">
                {outcomeLabel(stop.outcome)}
                {stop.outcome === "correct" && stop.tier
                  ? ` · ${stop.tier}`
                  : ""}
              </p>
            </div>
            <p className="text-sm text-lime">{stop.points} pts</p>
          </li>
        ))}
      </ol>

      <div className="mt-10 rise-in-later">
        <p className="text-sm text-lime font-semibold">
          Share card
        </p>
        <pre className="mt-3 overflow-x-auto border border-rule bg-raised px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-chalk">
          {shareText}
        </pre>
        {canShare() ? (
          <button
            type="button"
            className="btn btn-primary tap-target mt-4 mr-3"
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
          className="btn btn-primary tap-target mt-4"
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
        <p aria-live="polite" className="mt-2 text-sm text-lime font-semibold">
          {copyState === "copied"
            ? "Copied to clipboard"
            : copyState === "failed"
              ? "Copy failed"
              : ""}
        </p>
        <p className="mt-3 text-sm text-dim">
          Spoiler-free text with a link, for WhatsApp, X, or Reddit. No answer names.
        </p>
      </div>
    </section>
  );
}
