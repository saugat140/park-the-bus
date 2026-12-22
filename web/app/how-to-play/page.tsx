import Link from "next/link";
import type { Metadata } from "next";
import { PRODUCT_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `How to play · ${PRODUCT_NAME}`,
  description:
    "Learn the daily soccer trivia game: free text answers, a 25-second timer, rarity tiers, the reveal, and a spoiler-free share card.",
};

const steps = [
  {
    title: "Kick off today's match",
    body: "Each day has the same prompts, in the same order, for everyone. The clock starts when you kick off.",
  },
  {
    title: "Type one free-text answer",
    body: "No autocomplete in play. If your text could match multiple entities, pick from Did you mean before scoring.",
  },
  {
    title: "Beat the 25-second timer",
    body: "Timed-out or incorrect answers score zero for that attack. You still play the rest of the match.",
  },
  {
    title: "Score by rarity tier",
    body: "Correct answers score by tier: Sunday League 10, Championship 20, FA Cup 40, Premier League 60, Champions League 80, World Cup 100.",
  },
  {
    title: "Review the reveal and finish",
    body: "After each attack, see your points, tier, same-answer share, and the rarest valid answers. At full time you get your total points and a spoiler-free share card.",
  },
];

export default function HowToPlayPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-12 sm:px-8 sm:py-16">
      <p className="font-mono text-xs uppercase tracking-[0.28em] text-signal">
        Match guide
      </p>
      <h1 className="mt-4 font-display text-5xl uppercase tracking-[0.04em] text-ink sm:text-6xl">
        How to play
      </h1>
      <p className="mt-5 max-w-3xl text-fog">
        {PRODUCT_NAME} is a free daily soccer trivia game. Everyone gets the same
        prompts for the day, so scores and share cards are comparable.
      </p>

      <ol className="mt-10 space-y-4">
        {steps.map((step, index) => (
          <li key={step.title} className="border-l-2 border-route pl-4">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-signal">
              Step {index + 1}
            </p>
            <h2 className="mt-1 text-xl font-medium text-ink">{step.title}</h2>
            <p className="mt-2 text-fog">{step.body}</p>
          </li>
        ))}
      </ol>

      <div className="mt-12 flex flex-wrap gap-4">
        <Link
          href="/play"
          className="inline-flex items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
        >
          Play today&apos;s match
        </Link>
        <Link
          href="/faq"
          className="inline-flex items-center border border-curb px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-ink transition hover:border-signal"
        >
          Read FAQ
        </Link>
      </div>
    </main>
  );
}
