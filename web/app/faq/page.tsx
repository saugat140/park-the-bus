import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "FAQ · Park the Bus",
  description:
    "Answers about daily prompts, free-text matching, rarity tiers, share cards, and local streaks.",
};

const faqs = [
  {
    q: "What is Park the Bus?",
    a: "A free daily soccer trivia game. Everyone gets the same prompts for the UTC day. Correct answers always score; rarer correct answers score more.",
  },
  {
    q: "When does the daily route reset?",
    a: "Today's puzzle is the daily_puzzles row for the current UTC date. A new route becomes available after that UTC date change.",
  },
  {
    q: "Why is there no autocomplete?",
    a: "MVP play is free text only so the curated answer list is not hinted while the timer is running. If your text is ambiguous, you get a Did you mean step with name and disambiguation only.",
  },
  {
    q: "How does scoring work?",
    a: "Each correct match scores by rarity tier: Sunday League 10, Championship 20, FA Cup 40, Premier League 60, Champions League 80, World Cup 100. Incorrect and timed-out stops score 0.",
  },
  {
    q: "What is Distance on the results screen?",
    a: "Distance is your total points for the finished route. The share card includes that total plus spoiler-free outcome marks and tier labels, without answer names or prompt text.",
  },
  {
    q: "Where are streak and stats stored?",
    a: "In your browser only (localStorage). Current streak, best streak, games played, and average points update when you finish a route. If storage is blocked, the game still works and shows session stats when it can.",
  },
  {
    q: "Do I need an account?",
    a: "No. Play is anonymous. A browser session id is used for the timer and submissions for the day.",
  },
];

export default function FaqPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-12 sm:px-8 sm:py-16">
      <p className="font-mono text-xs uppercase tracking-[0.28em] text-signal">
        Support stop
      </p>
      <h1 className="mt-4 font-display text-5xl uppercase tracking-[0.04em] text-ink sm:text-6xl">
        FAQ
      </h1>
      <p className="mt-5 max-w-3xl text-fog">
        Scoring, tiers, and how the daily route works. Keep this page useful for
        search and for first-time players.
      </p>

      <div className="mt-10 space-y-6">
        {faqs.map((item) => (
          <section key={item.q} className="border-l-2 border-route pl-4">
            <h2 className="text-xl font-medium text-ink">{item.q}</h2>
            <p className="mt-2 text-fog">{item.a}</p>
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap gap-4">
        <Link
          href="/how-to-play"
          className="inline-flex items-center border border-curb px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-ink transition hover:border-signal"
        >
          How to play
        </Link>
        <Link
          href="/play"
          className="inline-flex items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
        >
          Today's route
        </Link>
      </div>
    </main>
  );
}
