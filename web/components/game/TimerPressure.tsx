"use client";

import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/motion";
import {
  haloStrength,
  PRESSERS,
  presserOpacity,
  presserPose,
  presserX,
  pressureProgress,
  STAGE,
  stepProgress,
} from "@/lib/pressure";
import { Figure } from "./Figure";

type TimerPressureProps = {
  // The same end time the timer counts down to, so the picture and the number agree.
  endsAt: string;
  durationMs: number;
  // True while an answer is being sent: the pressure stops where it is.
  stopped?: boolean;
};

const TICK_MS = 50;

function progressNow(endsAt: string, durationMs: number): number {
  const remaining = Date.parse(endsAt) - Date.now();
  // Three decimals is far finer than a pixel, and skips re-drawing when nothing changed.
  return Math.round(pressureProgress(remaining, durationMs) * 1000) / 1000;
}

// Fills the stage band with your defender, the ball and the opposition closing in. It reads
// the clock (never its own timer), draws at about 20 frames a second, and never takes focus
// or clicks.
export function TimerPressure({ endsAt, durationMs, stopped = false }: TimerPressureProps) {
  const reduced = usePrefersReducedMotion();
  const [live, setLive] = useState(() => progressNow(endsAt, durationMs));

  useEffect(() => {
    if (stopped) return;
    const id = window.setInterval(() => {
      setLive(progressNow(endsAt, durationMs));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [endsAt, durationMs, stopped]);

  const progress = reduced ? stepProgress(live) : live;
  const halo = haloStrength(progress);

  return (
    <svg
      viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
      data-pressure={progress.toFixed(3)}
      data-stopped={stopped ? "true" : "false"}
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <line
        x1="0"
        x2={STAGE.width}
        y1={STAGE.ground}
        y2={STAGE.ground}
        className="stroke-chalk/30"
        strokeWidth={2}
      />
      <circle
        cx={STAGE.ballX}
        cy={STAGE.ground - STAGE.ballRadius}
        r={8 + progress * 6}
        className="fill-none stroke-press"
        strokeWidth={2}
        opacity={halo * 0.9}
      />
      <circle
        cx={STAGE.ballX}
        cy={STAGE.ground - STAGE.ballRadius}
        r={STAGE.ballRadius}
        className="fill-chalk"
      />
      <Figure
        pose="stand"
        team="own"
        x={STAGE.defenderX}
        ground={STAGE.ground}
        scale={STAGE.figureScale}
      />
      <g opacity={presserOpacity(progress)}>
        {PRESSERS.map((presser) => (
          <Figure
            key={presser.id}
            pose={reduced ? "stand" : presserPose(presser, progress)}
            team="opposition"
            facing={-1}
            x={presserX(presser, progress)}
            ground={presser.ground}
            scale={STAGE.figureScale}
          />
        ))}
      </g>
    </svg>
  );
}
