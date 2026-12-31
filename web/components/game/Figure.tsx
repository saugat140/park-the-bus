"use client";

import { useEffect, useRef, useState } from "react";
import {
  BODY,
  POSES,
  poseAt,
  solveFigure,
  type Point,
  type Pose,
  type PoseName,
} from "@/lib/figure";
import { usePrefersReducedMotion } from "@/lib/motion";

export type Team = "own" | "opposition";

type FigureProps = {
  pose: PoseName | Pose;
  team?: Team;
  // 1 faces right, -1 faces left.
  facing?: 1 | -1;
  // Where the hip would be on the x axis, and the y of the ground line the foot stands on.
  x: number;
  ground: number;
  // 1 is the size of the pose sheet; the stage draws players smaller.
  scale?: number;
};

const SHIRT: Record<Team, string> = {
  own: "stroke-lime",
  opposition: "stroke-press",
};

const path = (points: Point[]) =>
  "M" + points.map((pt) => `${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(" L");

function resolve(pose: PoseName | Pose): Pose {
  return typeof pose === "string" ? POSES[pose] : pose;
}

// One generic, faceless player (no kit, crest, face or likeness). It draws a single pose;
// AnimatedFigure moves it between poses. This is the only place the drawing lives, so an
// artist's figures could replace it later.
export function Figure({ pose, team = "own", facing = 1, x, ground, scale = 1 }: FigureProps) {
  const joints = solveFigure(resolve(pose));
  const shirt = SHIRT[team];
  const limb = "fill-none [stroke-linecap:round] [stroke-linejoin:round]";

  return (
    <g
      data-figure={team}
      transform={`translate(${x.toFixed(1)} ${(ground - joints.low * scale).toFixed(1)}) scale(${facing * scale} ${scale})`}
      aria-hidden="true"
    >
      {/* the side away from the viewer, drawn first and dimmer */}
      <path d={path(joints.armB)} strokeWidth={9} className={`${limb} stroke-dim`} />
      <path d={path(joints.legB.slice(0, 3))} strokeWidth={11} className={`${limb} stroke-dim`} />
      <path d={path(joints.legB.slice(2))} strokeWidth={8} className={`${limb} stroke-dim`} />
      <path d={path([joints.hip, joints.shoulder])} strokeWidth={24} className={`${limb} ${shirt}`} />
      <path
        d={path([
          joints.hip,
          [joints.hip[0] + joints.legF[1][0] * 0.35, joints.hip[1] + joints.legF[1][1] * 0.35],
        ])}
        strokeWidth={17}
        className={`${limb} stroke-rule`}
      />
      <circle cx={joints.head[0]} cy={joints.head[1]} r={BODY.head} className="fill-chalk" />
      <path d={path(joints.legF.slice(0, 3))} strokeWidth={11} className={`${limb} stroke-chalk`} />
      <path d={path(joints.legF.slice(2))} strokeWidth={8} className={`${limb} stroke-chalk`} />
      <path d={path(joints.armF)} strokeWidth={9} className={`${limb} stroke-chalk`} />
    </g>
  );
}

type AnimatedFigureProps = Omit<FigureProps, "pose"> & {
  pose: PoseName;
  // How long the move to a new pose takes.
  durationMs?: number;
};

// A figure that moves smoothly to whichever pose it is given. With reduced motion it shows
// the pose straight away and never moves in between.
export function AnimatedFigure({ pose, durationMs = 220, ...rest }: AnimatedFigureProps) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState<Pose>(POSES[pose]);
  const shownRef = useRef<Pose>(shown);

  useEffect(() => {
    if (reduced) return;
    const from = shownRef.current;
    const to = POSES[pose];
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const next = poseAt(from, to, now - startedAt, durationMs);
      shownRef.current = next;
      setShown(next);
      if (now - startedAt < durationMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pose, durationMs, reduced]);

  return <Figure pose={reduced ? POSES[pose] : shown} {...rest} />;
}
