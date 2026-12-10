"use client";

import { useEffect, useState } from "react";

type PromptTimerProps = {
  endsAt: string;
  onExpire: () => void;
};

function remainingSeconds(endsAt: string, nowMs: number): number {
  return Math.max(0, Math.ceil((Date.parse(endsAt) - nowMs) / 1000));
}

export function PromptTimer({ endsAt, onExpire }: PromptTimerProps) {
  const [seconds, setSeconds] = useState(() => remainingSeconds(endsAt, Date.now()));

  useEffect(() => {
    setSeconds(remainingSeconds(endsAt, Date.now()));
    const id = window.setInterval(() => {
      const next = remainingSeconds(endsAt, Date.now());
      setSeconds(next);
      if (next <= 0) {
        window.clearInterval(id);
        onExpire();
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [endsAt, onExpire]);

  const urgent = seconds <= 5;

  return (
    <p
      role="timer"
      className={`font-mono text-sm uppercase tracking-[0.22em] ${
        urgent ? "text-ink" : "text-route"
      }`}
      aria-label={`Time remaining: ${seconds} seconds`}
      aria-live="polite"
    >
      {seconds}s
    </p>
  );
}
