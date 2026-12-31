// How the opposition closes in on the ball while the prompt timer runs (issue #149).
// Everything here is a pure function of the time left, so the picture and the number on
// the timer always agree: the same time gives the same positions, whether the tab was in
// the background or not. Nothing here is read by the server.

// The stage band is drawn in a 375 x 170 box (see `.stage-band`).
export const STAGE = {
  width: 375,
  height: 170,
  // The ground line the figures stand on.
  ground: 150,
  // Where your defender and the ball are.
  defenderX: 95,
  ballX: 150,
  // The players are drawn at this share of their pose-sheet size, so the goals, the ball
  // and a few of them fit in the band.
  figureScale: 0.6,
  ballRadius: 5,
} as const;

export type Presser = {
  id: string;
  // Where the opponent starts (an x beyond the box is off screen) and where they end up,
  // right on the ball.
  startX: number;
  endX: number;
  // A little offset on the ground line, so the three do not stand in one line.
  ground: number;
  // Fraction of the countdown the opponent waits before closing in.
  lag: number;
};

export const PRESSERS: readonly Presser[] = [
  { id: "a", startX: 350, endX: 196, ground: 152, lag: 0 },
  { id: "b", startX: 400, endX: 226, ground: 148, lag: 0.12 },
  { id: "c", startX: 440, endX: 256, ground: 144, lag: 0.22 },
];

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

// 0 when the timer starts, 1 when it reaches zero. The exponent makes the closing faster
// toward the end, so the last seconds are the tensest.
export function pressureProgress(remainingMs: number, totalMs: number): number {
  if (totalMs <= 0) return 1;
  const elapsed = 1 - clamp01(remainingMs / totalMs);
  return Math.pow(elapsed, 1.6);
}

// With reduced motion the picture changes in a few steps (0, 0.25, ... 1), not smoothly.
export const REDUCED_STEPS = 4;

export function stepProgress(progress: number): number {
  const p = clamp01(progress);
  return Math.floor(p * REDUCED_STEPS) / REDUCED_STEPS;
}

export function presserX(presser: Presser, progress: number): number {
  const local = clamp01((progress - presser.lag) / (1 - presser.lag));
  return presser.startX + (presser.endX - presser.startX) * local;
}

// Alternates the two run frames by distance covered, so the feet match the movement.
export function presserPose(presser: Presser, progress: number): "runA" | "runB" | "stand" {
  const x = presserX(presser, progress);
  if (x <= presser.endX) return "stand";
  if (x >= presser.startX) return "stand";
  const travelled = presser.startX - x;
  return Math.floor(travelled / 12) % 2 === 0 ? "runA" : "runB";
}

// Opponents get more solid as the clock runs out.
export function presserOpacity(progress: number): number {
  return 0.55 + 0.45 * clamp01(progress);
}

// A ring around the ball that only shows in the last stretch.
export function haloStrength(progress: number): number {
  return Math.pow(clamp01(progress), 3);
}
