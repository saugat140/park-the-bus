const STORAGE_KEY = "ptb-player-stats";

export type PlayerStats = {
  currentStreak: number;
  bestStreak: number;
  gamesPlayed: number;
  totalPoints: number;
  averagePoints: number;
  lastPlayedDate: string | null;
};

export type StatsStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export const emptyStats = (): PlayerStats => ({
  currentStreak: 0,
  bestStreak: 0,
  gamesPlayed: 0,
  totalPoints: 0,
  averagePoints: 0,
  lastPlayedDate: null,
});

export function previousUtcDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function averagePoints(totalPoints: number, gamesPlayed: number): number {
  if (gamesPlayed <= 0) return 0;
  return Math.round((totalPoints / gamesPlayed) * 10) / 10;
}

function parseStats(raw: string | null): PlayerStats | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    const gamesPlayed = Number(parsed.gamesPlayed) || 0;
    const totalPoints = Number(parsed.totalPoints) || 0;
    return {
      currentStreak: Math.max(0, Number(parsed.currentStreak) || 0),
      bestStreak: Math.max(0, Number(parsed.bestStreak) || 0),
      gamesPlayed: Math.max(0, gamesPlayed),
      totalPoints: Math.max(0, totalPoints),
      averagePoints: averagePoints(totalPoints, gamesPlayed),
      lastPlayedDate:
        typeof parsed.lastPlayedDate === "string" ? parsed.lastPlayedDate : null,
    };
  } catch {
    return null;
  }
}

// If the last finish was before yesterday (UTC), the streak is broken.
export function withLiveStreak(stats: PlayerStats, today: string): PlayerStats {
  if (!stats.lastPlayedDate) {
    return { ...stats, currentStreak: 0 };
  }
  const yesterday = previousUtcDate(today);
  if (
    stats.lastPlayedDate === today ||
    stats.lastPlayedDate === yesterday
  ) {
    return stats;
  }
  return { ...stats, currentStreak: 0 };
}

export function applyCompletedGame(
  stats: PlayerStats,
  puzzleDate: string,
  points: number,
): PlayerStats {
  const live = withLiveStreak(stats, puzzleDate);
  if (live.lastPlayedDate === puzzleDate) {
    return live;
  }

  const continued = live.lastPlayedDate === previousUtcDate(puzzleDate);
  const currentStreak = continued ? live.currentStreak + 1 : 1;
  const gamesPlayed = live.gamesPlayed + 1;
  const totalPoints = live.totalPoints + Math.max(0, points);
  const bestStreak = Math.max(live.bestStreak, currentStreak);

  return {
    currentStreak,
    bestStreak,
    gamesPlayed,
    totalPoints,
    averagePoints: averagePoints(totalPoints, gamesPlayed),
    lastPlayedDate: puzzleDate,
  };
}

export function readBrowserStorage(): StatsStorage | null {
  if (typeof window === "undefined") return null;
  try {
    const probe = "__ptb_stats_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadStats(
  storage: StatsStorage | null,
  today: string,
): PlayerStats {
  if (!storage) return emptyStats();
  try {
    const parsed = parseStats(storage.getItem(STORAGE_KEY));
    return withLiveStreak(parsed ?? emptyStats(), today);
  } catch {
    return emptyStats();
  }
}

export function recordCompletedGame(
  puzzleDate: string,
  points: number,
  storage: StatsStorage | null = readBrowserStorage(),
): PlayerStats {
  const current = loadStats(storage, puzzleDate);
  const next = applyCompletedGame(current, puzzleDate, points);
  if (!storage) return next;

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked after the probe; still return in-memory stats.
  }
  return next;
}
