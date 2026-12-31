import { describe, expect, it } from "vitest";
import {
  clearanceLandingX,
  GOAL_POINTS,
  NET,
  planFor,
  sceneAt,
  sequenceDuration,
  type SequencePlan,
} from "./sequence";

const TIER_POINTS = [10, 20, 40, 60, 80];
const clearance = (points: number, pressure = 0.5): SequencePlan => ({
  kind: "clearance",
  points,
  pressure,
});
const goal: SequencePlan = { kind: "goal", points: 100, pressure: 0.5 };
const blocked: SequencePlan = { kind: "blocked", points: 0, pressure: 0.5 };
const conceded: SequencePlan = { kind: "conceded", points: 0, pressure: 1 };
const everyPlan = [...TIER_POINTS.map((p) => clearance(p)), goal, blocked, conceded];

function frames(plan: SequencePlan, stepMs = 25) {
  const out = [];
  for (let t = 0; t <= sequenceDuration(plan); t += stepMs) out.push(sceneAt(plan, t));
  return out;
}

describe("planFor", () => {
  it("picks the sequence from the outcome and the points", () => {
    expect(planFor({ outcome: "correct", points: 10 }, 0.2).kind).toBe("clearance");
    expect(planFor({ outcome: "correct", points: 80 }, 0.2).kind).toBe("clearance");
    expect(planFor({ outcome: "correct", points: GOAL_POINTS }, 0.2).kind).toBe("goal");
    expect(planFor({ outcome: "incorrect", points: 0 }, 0.2).kind).toBe("blocked");
    expect(planFor({ outcome: "timedOut", points: 0 }, 0.2).kind).toBe("conceded");
  });

  it("treats a timeout as the opposition fully on the ball", () => {
    expect(planFor({ outcome: "timedOut", points: 0 }, 0.1).pressure).toBe(1);
  });

  it("keeps the pressure within 0 to 1", () => {
    expect(planFor({ outcome: "correct", points: 10 }, -4).pressure).toBe(0);
    expect(planFor({ outcome: "correct", points: 10 }, 9).pressure).toBe(1);
  });
});

describe("the clearance distance", () => {
  it("travels further for every higher tier", () => {
    const landings = TIER_POINTS.map((points) =>
      sceneAt(clearance(points), sequenceDuration(clearance(points))).ball.x,
    );
    for (let i = 1; i < landings.length; i += 1) {
      expect(landings[i]).toBeGreaterThan(landings[i - 1]);
    }
  });

  it("is strictly further for every extra point up to 99, and short of the net", () => {
    for (let points = 1; points < GOAL_POINTS - 1; points += 1) {
      expect(clearanceLandingX(points + 1)).toBeGreaterThan(clearanceLandingX(points));
    }
    expect(clearanceLandingX(GOAL_POINTS - 1)).toBeLessThan(NET.rightX);
  });

  it("only 100 points ends in the net", () => {
    const end = sceneAt(goal, sequenceDuration(goal)).ball.x;
    expect(end).toBeGreaterThanOrEqual(NET.rightX);
    expect(end).toBeLessThanOrEqual(NET.rightX + NET.width);

    for (let points = 1; points < GOAL_POINTS; points += 1) {
      const plan = clearance(points);
      expect(sceneAt(plan, sequenceDuration(plan)).ball.x).toBeLessThan(NET.rightX);
    }
  });

  it("flies forward and never below the ground", () => {
    for (const plan of [clearance(10), clearance(80), goal]) {
      let last = -Infinity;
      for (const scene of frames(plan)) {
        expect(scene.ball.x).toBeGreaterThanOrEqual(last);
        expect(scene.ball.height).toBeGreaterThanOrEqual(0);
        last = scene.ball.x;
      }
    }
  });

  it("ripples the far net after a goal and nothing else", () => {
    const afterGoal = frames(goal).map((scene) => scene.net);
    expect(afterGoal.some((net) => net.side === "right" && Math.abs(net.ripple) > 0.1)).toBe(true);
    expect(sceneAt(goal, sequenceDuration(goal)).net.side).toBe("right");
    for (const plan of [clearance(80), blocked]) {
      expect(frames(plan).every((scene) => scene.net.side === null)).toBe(true);
    }
  });
});

describe("a miss", () => {
  it("is blocked before it reaches your goal", () => {
    for (const scene of frames(blocked)) {
      expect(scene.ball.x).toBeGreaterThan(NET.leftX + NET.width);
    }
  });

  it("ends in your net when it is a timeout, with the net shaking", () => {
    const end = sceneAt(conceded, sequenceDuration(conceded));
    expect(end.ball.x).toBeLessThanOrEqual(NET.leftX + NET.width);
    expect(end.net.side).toBe("left");
    expect(frames(conceded).some((s) => Math.abs(s.net.ripple) > 0.1)).toBe(true);
  });

  it("shows a different sequence for a wrong answer and a timeout", () => {
    expect(sceneAt(blocked, 1200)).not.toEqual(sceneAt(conceded, 1200));
  });
});

describe("timing and determinism", () => {
  it("keeps every sequence under about two seconds", () => {
    for (let points = 1; points <= GOAL_POINTS; points += 1) {
      expect(sequenceDuration(planFor({ outcome: "correct", points }, 0.5))).toBeLessThanOrEqual(2000);
    }
    expect(sequenceDuration(blocked)).toBeLessThanOrEqual(2000);
    expect(sequenceDuration(conceded)).toBeLessThanOrEqual(2000);
  });

  it("gives the same picture for the same time", () => {
    for (const plan of everyPlan) {
      expect(sceneAt(plan, 800)).toEqual(sceneAt(plan, 800));
    }
  });

  it("starts with the ball at rest and is only finished at the end", () => {
    for (const plan of everyPlan) {
      const start = sceneAt(plan, 0);
      expect(start.ball.height).toBe(0);
      expect(start.finished).toBe(false);
      const duration = sequenceDuration(plan);
      expect(sceneAt(plan, duration).finished).toBe(true);
      expect(sceneAt(plan, duration + 5_000)).toEqual(sceneAt(plan, duration));
      expect(sceneAt(plan, -50)).toEqual(sceneAt(plan, 0));
    }
  });

  it("always has your defender and the three opponents on the ground", () => {
    for (const plan of everyPlan) {
      for (const scene of frames(plan, 100)) {
        expect(scene.pressers).toHaveLength(3);
        for (const figure of [scene.defender, ...scene.pressers]) {
          expect(Number.isFinite(figure.x)).toBe(true);
          expect(figure.ground).toBeGreaterThan(100);
        }
      }
    }
  });

  it("beats the opposition once the ball is past them", () => {
    const end = sceneAt(goal, sequenceDuration(goal));
    const standing = sceneAt(goal, 0).pressers.map((p) => p.pose);
    expect(end.pressers.map((p) => p.pose)).not.toEqual(standing);
  });
});
