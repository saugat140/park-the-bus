// The short sequence that plays when a prompt is answered (issue #148). It only displays
// what the server already said: nothing here changes a score, a tier or a timer, and the
// answer list and points are on screen before and after it.
//
//   correct, under 100 points  the defender clears the ball; the rarer the answer, the further
//   correct, 100 points        the clearance ends in the far net (a counter-attack goal)
//   incorrect                  an opponent shoots and your defender blocks it
//   timed out                  an opponent shoots and it beats you (cosmetic: there is no
//                              scoreline, ADR 0008)
//
// Every frame is a pure function of the elapsed time, so the same time always gives the same
// picture. The animation never runs longer than about two seconds.

import type { AnswerPromptResponse } from "./api";
import { easeInOut, mixPose, POSES, type Pose } from "./figure";
import { PRESSERS, presserX, STAGE } from "./pressure";

export type SequenceKind = "clearance" | "goal" | "blocked" | "conceded";

export type SequencePlan = {
  kind: SequenceKind;
  points: number;
  // How far the opposition had closed in when the answer was sent (0 to 1).
  pressure: number;
};

export const GOAL_POINTS = 100;

// Your goal is on the left edge, the far goal on the right edge.
export const NET = {
  leftX: 3,
  rightX: 328,
  width: 44,
  height: 84,
} as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => easeInOut(clamp01(t));

// Phases of the strike, in milliseconds from the start.
const RUN_END = 350;
const WIND_END = 550;
const RELEASE = 700;
const HOLD = 300;

export function planFor(
  result: Pick<AnswerPromptResponse, "outcome" | "points">,
  pressure: number,
): SequencePlan {
  const base = { points: result.points, pressure: clamp01(pressure) };
  if (result.outcome === "correct") {
    return {
      ...base,
      kind: result.points >= GOAL_POINTS ? "goal" : "clearance",
    };
  }
  if (result.outcome === "timedOut") return { ...base, kind: "conceded", pressure: 1 };
  return { ...base, kind: "blocked" };
}

// Where a clearance lands. Strictly further for more points, and short of the net below
// 100 points.
export function clearanceLandingX(points: number): number {
  return STAGE.ballX + Math.min(Math.max(points, 0), GOAL_POINTS - 1) * 1.78;
}

const GOAL_X = NET.rightX + 16;

function flightMs(plan: SequencePlan): number {
  return plan.kind === "goal" ? 900 : 400 + Math.min(plan.points, GOAL_POINTS - 1) * 5;
}

export function sequenceDuration(plan: SequencePlan): number {
  if (plan.kind === "clearance" || plan.kind === "goal") {
    return RELEASE + flightMs(plan) + HOLD;
  }
  return 1700;
}

export type SceneFigure = { pose: Pose; x: number; ground: number };

export type Scene = {
  defender: SceneFigure;
  // The opposition, in the same order as PRESSERS; the first one is the shooter.
  pressers: SceneFigure[];
  // Height is above the ground line.
  ball: { x: number; height: number };
  net: { side: "left" | "right" | null; ripple: number };
  finished: boolean;
};

// Running: the two run frames, alternating about every 110 ms.
function runPose(t: number): Pose {
  const step = Math.floor(t / 110);
  const frac = (t % 110) / 110;
  const [now, next] = step % 2 === 0 ? [POSES.runA, POSES.runB] : [POSES.runB, POSES.runA];
  const cycle = mixPose(now, next, ease(frac));
  return mixPose(POSES.stand, cycle, t / 90);
}

// The kicking motion shared by the defender and the opposition's shooter.
function kickPose(t: number, wind: Pose, strike: Pose, follow: Pose): Pose {
  if (t < RUN_END) return runPose(t);
  if (t < WIND_END) return mixPose(POSES.runA, wind, ease((t - RUN_END) / (WIND_END - RUN_END)));
  if (t < RELEASE) return mixPose(wind, strike, ease((t - WIND_END) / (RELEASE - WIND_END)));
  return mixPose(strike, follow, ease((t - RELEASE) / 200));
}

function ripple(t: number, landedAt: number): number {
  if (t < landedAt) return 0;
  const dt = t - landedAt;
  return Math.exp(-dt / 180) * Math.cos(dt / 35);
}

export function sceneAt(plan: SequencePlan, elapsedMs: number): Scene {
  const total = sequenceDuration(plan);
  const t = Math.min(Math.max(elapsedMs, 0), total);
  const finished = elapsedMs >= total;
  return plan.kind === "clearance" || plan.kind === "goal"
    ? attackScene(plan, t, finished)
    : shotScene(plan, t, finished);
}

// The opposition keeps closing in while you wind up, so there is always someone to beat.
function closing(plan: SequencePlan, t: number): number {
  const target = Math.max(plan.pressure, 0.5);
  return lerp(plan.pressure, target, ease(t / RUN_END));
}

function attackScene(plan: SequencePlan, t: number, finished: boolean): Scene {
  const goal = plan.kind === "goal";
  const landX = goal ? GOAL_X : clearanceLandingX(plan.points);
  const flight = flightMs(plan);
  const landedAt = RELEASE + flight;

  // The ball.
  let ballX: number = STAGE.ballX;
  let height = 0;
  if (t >= RELEASE) {
    const s = clamp01((t - RELEASE) / flight);
    ballX = lerp(STAGE.ballX, landX, s);
    // High enough to clear the heads of the opposition.
    const peak = goal ? 78 : 22 + Math.min(plan.points, GOAL_POINTS - 1) * 0.58;
    height = peak * 4 * s * (1 - s);
  }

  // Your defender.
  let pose = kickPose(t, POSES.windUp, POSES.strike, POSES.followThrough);
  if (t >= RELEASE + 200) {
    pose = mixPose(POSES.followThrough, POSES.stand, ease((t - RELEASE - 200) / 250));
  }
  if (goal && t >= landedAt) {
    pose = mixPose(POSES.stand, POSES.celebrate, ease((t - landedAt) / 200));
  }
  const defenderX = STAGE.defenderX + 6 * ease(t / RUN_END);

  // The opposition: closing in, then beaten once the ball is past.
  const q = closing(plan, t);
  const moving = t < RUN_END && q !== plan.pressure;
  const pressers = PRESSERS.map((presser) => {
    const x = presserX(presser, q);
    const beaten = t >= RELEASE && ballX >= x - 14;
    return {
      pose: beaten ? POSES.beaten : moving ? runPose(t) : POSES.stand,
      x,
      ground: presser.ground,
    };
  });

  return {
    defender: { pose, x: defenderX, ground: STAGE.ground },
    pressers,
    ball: { x: ballX, height },
    net: goal ? { side: "right", ripple: ripple(t, landedAt) } : { side: null, ripple: 0 },
    finished,
  };
}

const SHOOTER_X = 195;
const BLOCK_X = 114;
const CONCEDED_X = 24;

function shotScene(plan: SequencePlan, t: number, finished: boolean): Scene {
  const conceded = plan.kind === "conceded";
  const shooter = PRESSERS[0];
  const shooterStart = presserX(shooter, plan.pressure);
  const shooterEnd = Math.min(shooterStart, SHOOTER_X);
  const shooterX = lerp(shooterStart, shooterEnd, ease(t / RUN_END));
  const landedAt = RELEASE + 400;

  // The ball: struck at the release, then blocked and bounced away, or into the net.
  let ballX: number = STAGE.ballX;
  let height = 0;
  if (conceded) {
    if (t >= RELEASE) {
      const s = clamp01((t - RELEASE) / 400);
      ballX = lerp(STAGE.ballX, CONCEDED_X, s);
      height = 5 * Math.sin(s * Math.PI);
    }
  } else if (t >= RELEASE) {
    const toBlock = clamp01((t - RELEASE) / 280);
    if (t < RELEASE + 280) {
      ballX = lerp(STAGE.ballX, BLOCK_X, toBlock);
      height = 4;
    } else {
      const s = clamp01((t - RELEASE - 280) / 500);
      ballX = lerp(BLOCK_X, STAGE.ballX + 26, s);
      height = lerp(4, 0, s) + 38 * 4 * s * (1 - s);
    }
  }

  // Your defender: caught out when it is conceded, throws himself across when blocked.
  let defender: Pose = POSES.stand;
  if (conceded) {
    defender = mixPose(POSES.stand, POSES.beaten, ease((t - 760) / 200));
  } else {
    defender = mixPose(POSES.stand, POSES.block, ease((t - 450) / 250));
  }

  // The shooter runs onto the ball and strikes; the rest keep closing in.
  const shooterMoving = t < RUN_END && shooterStart !== shooterEnd;
  let shooterPose: Pose = shooterMoving ? runPose(t) : POSES.stand;
  if (t >= RUN_END) {
    shooterPose = kickPose(t, POSES.windUp, POSES.shoot, POSES.stand);
    if (shooterStart === shooterEnd && t < WIND_END) {
      shooterPose = mixPose(POSES.stand, POSES.windUp, ease((t - RUN_END) / (WIND_END - RUN_END)));
    }
  }
  if (conceded && t >= landedAt) {
    shooterPose = mixPose(POSES.stand, POSES.celebrate, ease((t - landedAt) / 200));
  }

  const q = closing(plan, t);
  const others = PRESSERS.slice(1).map((presser) => ({
    pose: t < RUN_END && q !== plan.pressure ? runPose(t) : POSES.stand,
    x: presserX(presser, q),
    ground: presser.ground,
  }));

  return {
    defender: { pose: defender, x: STAGE.defenderX, ground: STAGE.ground },
    pressers: [{ pose: shooterPose, x: shooterX, ground: shooter.ground }, ...others],
    ball: { x: ballX, height },
    net: conceded ? { side: "left", ripple: ripple(t, landedAt) } : { side: null, ripple: 0 },
    finished,
  };
}
