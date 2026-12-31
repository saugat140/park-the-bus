import { describe, expect, it } from "vitest";
import {
  haloStrength,
  PRESSERS,
  presserOpacity,
  presserPose,
  presserX,
  pressureProgress,
  REDUCED_STEPS,
  stepProgress,
} from "./pressure";

const TOTAL = 25_000;

describe("pressureProgress", () => {
  it("is 0 at the start and 1 at zero seconds", () => {
    expect(pressureProgress(TOTAL, TOTAL)).toBe(0);
    expect(pressureProgress(0, TOTAL)).toBe(1);
  });

  it("clamps outside the countdown", () => {
    expect(pressureProgress(TOTAL * 3, TOTAL)).toBe(0);
    expect(pressureProgress(-5_000, TOTAL)).toBe(1);
  });

  it("depends only on the time left", () => {
    expect(pressureProgress(12_345, TOTAL)).toBe(pressureProgress(12_345, TOTAL));
  });

  it("never goes backwards as time runs down", () => {
    let last = -1;
    for (let remaining = TOTAL; remaining >= 0; remaining -= 250) {
      const now = pressureProgress(remaining, TOTAL);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });

  it("closes in faster in the last second than in the first", () => {
    const first = pressureProgress(TOTAL - 1_000, TOTAL) - pressureProgress(TOTAL, TOTAL);
    const last = pressureProgress(0, TOTAL) - pressureProgress(1_000, TOTAL);
    expect(last).toBeGreaterThan(first * 5);
  });

  it("treats a zero-length countdown as already over", () => {
    expect(pressureProgress(0, 0)).toBe(1);
  });
});

describe("the opponents", () => {
  it("start away from the ball and end on it", () => {
    for (const presser of PRESSERS) {
      expect(presserX(presser, 0)).toBe(presser.startX);
      expect(presserX(presser, 1)).toBe(presser.endX);
    }
  });

  it("only ever move toward the ball", () => {
    for (const presser of PRESSERS) {
      let last = Infinity;
      for (let p = 0; p <= 1; p += 0.05) {
        const x = presserX(presser, p);
        expect(x).toBeLessThanOrEqual(last);
        last = x;
      }
    }
  });

  it("run while closing in and stand once they arrive or before they start", () => {
    const first = PRESSERS[0];
    expect(presserPose(first, 0)).toBe("stand");
    expect(["runA", "runB"]).toContain(presserPose(first, 0.5));
    expect(presserPose(first, 1)).toBe("stand");
  });

  it("get more solid and bring a ring around the ball as time runs out", () => {
    expect(presserOpacity(1)).toBeGreaterThan(presserOpacity(0));
    expect(haloStrength(0)).toBe(0);
    expect(haloStrength(1)).toBe(1);
    expect(haloStrength(0.3)).toBeLessThan(0.05);
  });
});

describe("stepProgress (reduced motion)", () => {
  it("only gives a few fixed steps, from 0 to 1", () => {
    const steps = new Set<number>();
    for (let p = 0; p <= 1; p += 0.01) steps.add(stepProgress(p));
    steps.add(stepProgress(1));
    expect([...steps].sort()).toEqual(
      Array.from({ length: REDUCED_STEPS + 1 }, (_, i) => i / REDUCED_STEPS),
    );
  });
});
