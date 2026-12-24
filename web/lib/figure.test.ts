import { describe, expect, it } from "vitest";
import {
  easeInOut,
  mixPose,
  POSE_NAMES,
  POSES,
  poseAt,
  solveFigure,
} from "./figure";

describe("solveFigure", () => {
  it("gives the same shape for the same pose", () => {
    expect(solveFigure(POSES.strike)).toEqual(solveFigure(POSES.strike));
  });

  it.each(POSE_NAMES)("keeps a foot on the ground line in the %s pose", (name) => {
    const skeleton = solveFigure(POSES[name]);
    const points = [...skeleton.legF, ...skeleton.legB];
    // `low` is the lowest point, so nothing is below it and something is exactly on it.
    expect(Math.max(...points.map((pt) => pt[1]))).toBeCloseTo(skeleton.low, 10);
    expect(skeleton.low).toBeGreaterThan(0);
  });

  it("keeps the head above the hip in every pose", () => {
    for (const name of POSE_NAMES) {
      const skeleton = solveFigure(POSES[name]);
      expect(skeleton.head[1]).toBeLessThan(skeleton.hip[1]);
    }
  });

  it("raises the hands above the head when celebrating", () => {
    const skeleton = solveFigure(POSES.celebrate);
    expect(skeleton.armF[2][1]).toBeLessThan(skeleton.head[1]);
  });

  it("swings the kicking leg forward on the strike and back on the wind-up", () => {
    expect(solveFigure(POSES.strike).legF[2][0]).toBeGreaterThan(0);
    expect(solveFigure(POSES.windUp).legF[2][0]).toBeLessThan(0);
  });
});

describe("mixPose", () => {
  it("equals the two poses at its ends", () => {
    expect(mixPose(POSES.stand, POSES.strike, 0)).toEqual(POSES.stand);
    expect(mixPose(POSES.stand, POSES.strike, 1)).toEqual(POSES.strike);
  });

  it("clamps outside 0 to 1", () => {
    expect(mixPose(POSES.stand, POSES.strike, -3)).toEqual(POSES.stand);
    expect(mixPose(POSES.stand, POSES.strike, 4)).toEqual(POSES.strike);
  });

  it("is halfway at 0.5", () => {
    const mid = mixPose(POSES.stand, POSES.runA, 0.5);
    expect(mid.lean).toBeCloseTo((POSES.stand.lean + POSES.runA.lean) / 2, 10);
    expect(mid.thighF).toBeCloseTo((POSES.stand.thighF + POSES.runA.thighF) / 2, 10);
  });

  it("does not change its inputs", () => {
    const before = { ...POSES.stand };
    mixPose(POSES.stand, POSES.runA, 0.3);
    expect(POSES.stand).toEqual(before);
  });

  it("moves smoothly between every pair of poses with a foot always down", () => {
    for (const a of POSE_NAMES) {
      for (const b of POSE_NAMES) {
        for (let i = 0; i <= 10; i += 1) {
          const skeleton = solveFigure(mixPose(POSES[a], POSES[b], i / 10));
          expect(Number.isFinite(skeleton.low)).toBe(true);
          expect(skeleton.low).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("poseAt", () => {
  it("starts at the first pose and ends at the second", () => {
    expect(poseAt(POSES.stand, POSES.strike, 0, 200)).toEqual(POSES.stand);
    expect(poseAt(POSES.stand, POSES.strike, 200, 200)).toEqual(POSES.strike);
    expect(poseAt(POSES.stand, POSES.strike, 999, 200)).toEqual(POSES.strike);
  });

  it("gives the same pose for the same time", () => {
    expect(poseAt(POSES.runA, POSES.runB, 80, 200)).toEqual(
      poseAt(POSES.runA, POSES.runB, 80, 200),
    );
  });

  it("jumps straight to the end when the duration is zero", () => {
    expect(poseAt(POSES.stand, POSES.strike, 0, 0)).toEqual(POSES.strike);
  });

  it("eases in and out", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 10);
    expect(easeInOut(0.25)).toBeLessThan(0.25);
    expect(easeInOut(0.75)).toBeGreaterThan(0.75);
  });
});
