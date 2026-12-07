import { describe, expect, it } from "vitest";
import {
  applyCompletedGame,
  emptyStats,
  loadStats,
  previousUtcDate,
  recordCompletedGame,
  withLiveStreak,
  type StatsStorage,
} from "./stats";

function memoryStore(seed?: Record<string, string>): StatsStorage {
  const data = new Map<string, string>(Object.entries(seed ?? {}));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("stats helpers", () => {
  it("computes the previous UTC calendar day", () => {
    expect(previousUtcDate("2026-12-03")).toBe("2026-12-02");
    expect(previousUtcDate("2026-03-01")).toBe("2026-02-28");
  });

  it("starts a streak and raises the best", () => {
    const first = applyCompletedGame(emptyStats(), "2026-12-01", 40);
    expect(first).toMatchObject({
      currentStreak: 1,
      bestStreak: 1,
      gamesPlayed: 1,
      totalPoints: 40,
      averagePoints: 40,
      lastPlayedDate: "2026-12-01",
    });

    const second = applyCompletedGame(first, "2026-12-02", 20);
    expect(second.currentStreak).toBe(2);
    expect(second.bestStreak).toBe(2);
    expect(second.gamesPlayed).toBe(2);
    expect(second.averagePoints).toBe(30);
  });

  it("is idempotent for the same puzzle date", () => {
    const first = applyCompletedGame(emptyStats(), "2026-12-03", 50);
    const again = applyCompletedGame(first, "2026-12-03", 99);
    expect(again).toEqual(first);
  });

  it("resets the current streak after a missed day", () => {
    const streak = applyCompletedGame(
      applyCompletedGame(emptyStats(), "2026-12-01", 10),
      "2026-12-02",
      10,
    );
    const afterGap = applyCompletedGame(streak, "2026-12-04", 10);
    expect(afterGap.currentStreak).toBe(1);
    expect(afterGap.bestStreak).toBe(2);
    expect(afterGap.gamesPlayed).toBe(3);
  });

  it("decays a stale streak on read", () => {
    const stale = withLiveStreak(
      {
        ...emptyStats(),
        currentStreak: 4,
        bestStreak: 4,
        lastPlayedDate: "2026-11-20",
      },
      "2026-12-03",
    );
    expect(stale.currentStreak).toBe(0);
    expect(stale.bestStreak).toBe(4);
  });

  it("persists through storage and survives unavailable storage", () => {
    const store = memoryStore();
    const saved = recordCompletedGame("2026-12-03", 25, store);
    expect(saved.gamesPlayed).toBe(1);
    expect(loadStats(store, "2026-12-03").averagePoints).toBe(25);

    const blocked = recordCompletedGame("2026-12-03", 25, null);
    expect(blocked.gamesPlayed).toBe(1);
    expect(blocked.currentStreak).toBe(1);
  });
});
