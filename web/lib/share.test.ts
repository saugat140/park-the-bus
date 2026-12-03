import { describe, expect, it } from "vitest";
import {
  buildShareText,
  correctCount,
  totalPoints,
  type StopResult,
} from "./share";

const sample: StopResult[] = [
  { position: 1, outcome: "correct", points: 20, tier: "Championship" },
  { position: 2, outcome: "incorrect", points: 0, tier: null },
  { position: 3, outcome: "timedOut", points: 0, tier: null },
  { position: 4, outcome: "correct", points: 60, tier: "Premier League" },
];

describe("share helpers", () => {
  it("sums distance and correct stops", () => {
    expect(totalPoints(sample)).toBe(80);
    expect(correctCount(sample)).toBe(2);
  });

  it("builds a spoiler-free share card", () => {
    const text = buildShareText("2026-12-03", sample);

    expect(text).toContain("Park the Bus — 2026-12-03");
    expect(text).toContain("Distance: 80 pts");
    expect(text).toContain("🟢 Championship");
    expect(text).toContain("⬛ Missed");
    expect(text).toContain("⚪ Timed out");
    expect(text).toContain("🟢 Premier League");

    expect(text).not.toMatch(/Harry|Kane|Ronaldo|forward|prompt/i);
    expect(text).not.toContain("(");
  });
});
