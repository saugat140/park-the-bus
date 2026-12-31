"use client";

import { useEffect, useState } from "react";
import { NET, sceneAt, sequenceDuration, type SequencePlan } from "@/lib/sequence";
import { STAGE } from "@/lib/pressure";
import { Figure } from "./Figure";

type ClearanceSequenceProps = {
  plan: SequencePlan;
  // True for reduced motion or when the player skips: show the final picture straight away.
  skipped: boolean;
  onFinished?: () => void;
};

const TICK_MS = 33;

// A net: posts and a few cords that shake when the ball arrives.
function Net({ side, ripple }: { side: "left" | "right"; ripple: number }) {
  const x0 = side === "left" ? NET.leftX : NET.rightX;
  const top = STAGE.ground - NET.height;
  const sway = ripple * 7;
  const cords = [0.25, 0.5, 0.75].map((f) => x0 + NET.width * f);
  const back = side === "left" ? x0 : x0 + NET.width;
  return (
    <g className="stroke-chalk/70" fill="none" strokeWidth={2} strokeLinecap="round">
      <path d={`M${back} ${STAGE.ground} V${top} H${side === "left" ? x0 + NET.width : x0}`} />
      {cords.map((cx) => (
        <path
          key={cx}
          className="stroke-chalk/35"
          strokeWidth={1.5}
          d={`M${cx} ${top} Q${cx + sway} ${top + NET.height / 2} ${cx} ${STAGE.ground}`}
        />
      ))}
      <path
        className="stroke-chalk/35"
        strokeWidth={1.5}
        d={`M${x0} ${top + NET.height / 2} Q${x0 + NET.width / 2 + sway} ${top + NET.height / 2 + 2} ${x0 + NET.width} ${top + NET.height / 2}`}
      />
    </g>
  );
}

// Plays the answer's sequence in the stage band: a clearance as far as the answer is rare,
// a goal for 100 points, a blocked or conceded shot for a miss. It only draws; the points,
// tier and answers are on screen as text before it starts and after it ends.
export function ClearanceSequence({ plan, skipped, onFinished }: ClearanceSequenceProps) {
  const duration = sequenceDuration(plan);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (skipped) return;
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      const next = Date.now() - startedAt;
      setElapsed(next);
      if (next >= duration) {
        window.clearInterval(id);
        onFinished?.();
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [skipped, duration, onFinished]);

  const scene = sceneAt(plan, skipped ? duration : elapsed);
  const ground = STAGE.ground;
  const lift = scene.ball.height;
  const shadowScale = 1 - Math.min(lift, 80) / 160;

  return (
    <svg
      viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
      data-sequence={plan.kind}
      data-finished={scene.finished ? "true" : "false"}
      data-ball-x={scene.ball.x.toFixed(1)}
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <line
        x1="0"
        x2={STAGE.width}
        y1={ground}
        y2={ground}
        className="stroke-chalk/30"
        strokeWidth={2}
      />
      {scene.net.side ? <Net side={scene.net.side} ripple={scene.net.ripple} /> : null}
      <ellipse
        cx={scene.ball.x}
        cy={ground + 1}
        rx={STAGE.ballRadius * shadowScale + 2}
        ry={1.6}
        className="fill-chalk"
        opacity={0.3 * shadowScale}
      />
      <Figure
        pose={scene.defender.pose}
        team="own"
        x={scene.defender.x}
        ground={scene.defender.ground}
        scale={STAGE.figureScale}
      />
      {scene.pressers.map((figure, i) => (
        <Figure
          key={i}
          pose={figure.pose}
          team="opposition"
          facing={-1}
          x={figure.x}
          ground={figure.ground}
          scale={STAGE.figureScale}
        />
      ))}
      <circle
        cx={scene.ball.x}
        cy={ground - STAGE.ballRadius - lift}
        r={STAGE.ballRadius}
        className="fill-chalk"
      />
    </svg>
  );
}
