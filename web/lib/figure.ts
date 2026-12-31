// The maths behind the player figure (issue #147). A pose is nine joint angles in degrees,
// so the drawing is only a function of the numbers: the same pose always gives the same
// shape, and a different art style could replace the drawing without touching this file or
// any animation that moves between poses.
//
// Angles are measured from "straight down"; forward (the way the figure faces) is positive.
// "F" is the front side of the body (nearer the viewer), "B" the back side.

export type Pose = {
  lean: number; // torso lean, forward is positive
  armF: number; // upper arm
  elbowF: number; // forearm, added to the upper arm angle
  armB: number;
  elbowB: number;
  thighF: number; // thigh
  kneeF: number; // knee bend, subtracted from the thigh angle for the shin
  thighB: number;
  kneeB: number;
};

export const POSE_NAMES = [
  "stand",
  "runA",
  "runB",
  "windUp",
  "strike",
  "followThrough",
  "beaten",
  "shoot",
  "celebrate",
  "block",
] as const;

export type PoseName = (typeof POSE_NAMES)[number];

const p = (
  lean: number,
  armF: number,
  elbowF: number,
  armB: number,
  elbowB: number,
  thighF: number,
  kneeF: number,
  thighB: number,
  kneeB: number,
): Pose => ({ lean, armF, elbowF, armB, elbowB, thighF, kneeF, thighB, kneeB });

// The front leg (F) is the kicking leg in windUp, strike, followThrough and shoot.
export const POSES: Record<PoseName, Pose> = {
  stand: p(3, 8, 18, -8, 18, 4, 6, -4, 6),
  runA: p(14, -45, 85, 50, 80, 42, 45, -38, 75),
  runB: p(14, 50, 80, -45, 85, -38, 75, 42, 45),
  windUp: p(-4, 45, 25, -35, 40, -62, 100, 6, 10),
  strike: p(14, 55, 20, -60, 30, 74, 6, 4, 8),
  followThrough: p(24, 70, 15, -80, 35, 100, 14, 2, 4),
  // A beaten or stopped opponent: leaning back, arms out, knees soft.
  beaten: p(-16, 70, 10, -50, 20, 14, 30, -16, 36),
  // An opponent's shot: the same shape as a strike, a little more upright.
  shoot: p(8, 50, 20, -55, 30, 70, 8, 4, 8),
  // Arms raised, feet planted (the figure always keeps a foot on the ground line).
  celebrate: p(-6, 155, 12, 120, 25, 14, 12, -14, 12),
  // Throwing yourself in front of a shot: crouched, arms wide.
  block: p(18, 60, 20, -50, 25, 38, 50, -22, 40),
};

const rad = (degrees: number) => (degrees * Math.PI) / 180;

// Segment lengths in the figure's own units (the hip is the origin, y grows downward).
export const BODY = {
  torso: 46,
  upperArm: 24,
  forearm: 24,
  thigh: 34,
  shin: 34,
  foot: 15,
  head: 11,
} as const;

export type Point = [number, number];

export type Skeleton = {
  hip: Point;
  shoulder: Point;
  head: Point;
  armF: [Point, Point, Point];
  armB: [Point, Point, Point];
  legF: [Point, Point, Point, Point]; // hip, knee, ankle, toe
  legB: [Point, Point, Point, Point];
  // The lowest point of either foot. Drawing the figure `low` units higher puts it on the
  // ground line.
  low: number;
};

const fromDown = (angle: number, length: number): Point => [
  Math.sin(rad(angle)) * length,
  Math.cos(rad(angle)) * length,
];

function solveArm(shoulder: Point, upper: number, elbow: number): [Point, Point, Point] {
  const u = fromDown(upper, BODY.upperArm);
  const el: Point = [shoulder[0] + u[0], shoulder[1] + u[1]];
  const f = fromDown(upper + elbow, BODY.forearm);
  return [shoulder, el, [el[0] + f[0], el[1] + f[1]]];
}

function solveLeg(
  hip: Point,
  thigh: number,
  knee: number,
): [Point, Point, Point, Point] {
  const k = fromDown(thigh, BODY.thigh);
  const knee1: Point = [hip[0] + k[0], hip[1] + k[1]];
  const s = fromDown(thigh - knee, BODY.shin);
  const ankle: Point = [knee1[0] + s[0], knee1[1] + s[1]];
  const footAngle = Math.min(25, Math.max(-10, thigh - knee - 70));
  const toe: Point = [
    ankle[0] + Math.cos(rad(footAngle)) * BODY.foot,
    ankle[1] + Math.sin(rad(footAngle)) * BODY.foot * 0.6 + 2,
  ];
  return [hip, knee1, ankle, toe];
}

export function solveFigure(pose: Pose): Skeleton {
  const hip: Point = [0, 0];
  const shoulder: Point = [
    Math.sin(rad(pose.lean)) * BODY.torso,
    -Math.cos(rad(pose.lean)) * BODY.torso,
  ];
  const headReach = BODY.head + 6;
  const head: Point = [
    shoulder[0] + Math.sin(rad(pose.lean)) * headReach,
    shoulder[1] - Math.cos(rad(pose.lean)) * headReach,
  ];
  const legF = solveLeg(hip, pose.thighF, pose.kneeF);
  const legB = solveLeg(hip, pose.thighB, pose.kneeB);
  const low = Math.max(...legF.map((pt) => pt[1]), ...legB.map((pt) => pt[1]));
  return {
    hip,
    shoulder,
    head,
    armF: solveArm(shoulder, pose.armF, pose.elbowF),
    armB: solveArm(shoulder, pose.armB, pose.elbowB),
    legF,
    legB,
    low,
  };
}

const KEYS = Object.keys(POSES.stand) as (keyof Pose)[];

// Blend two poses. t is clamped to 0..1, so the ends are exactly the two poses.
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const k = Math.min(1, Math.max(0, t));
  const out = { ...a };
  for (const key of KEYS) {
    out[key] = k >= 1 ? b[key] : a[key] + (b[key] - a[key]) * k;
  }
  return out;
}

export function easeInOut(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
}

// Where the figure is between two poses after `elapsedMs`. A pure function of its inputs,
// so the same input always gives the same picture.
export function poseAt(from: Pose, to: Pose, elapsedMs: number, durationMs: number): Pose {
  if (durationMs <= 0) return { ...to };
  return mixPose(from, to, easeInOut(elapsedMs / durationMs));
}
