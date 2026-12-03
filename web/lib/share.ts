export type StopOutcome = "correct" | "incorrect" | "timedOut";

export type StopResult = {
  position: number;
  outcome: StopOutcome;
  points: number;
  tier: string | null;
};

export function totalPoints(stops: readonly StopResult[]): number {
  return stops.reduce((sum, stop) => sum + stop.points, 0);
}

export function correctCount(stops: readonly StopResult[]): number {
  return stops.filter((stop) => stop.outcome === "correct").length;
}

function stopLine(stop: StopResult): string {
  if (stop.outcome === "correct") {
    const tier = stop.tier?.trim() || "Correct";
    return `🟢 ${tier}`;
  }
  if (stop.outcome === "timedOut") return "⚪ Timed out";
  return "⬛ Missed";
}

// Spoiler-free: date, total distance, outcome marks, and tier names only.
// No prompt text and no player/club names.
export function buildShareText(
  puzzleDate: string,
  stops: readonly StopResult[],
): string {
  const distance = totalPoints(stops);
  const lines = [
    `Park the Bus — ${puzzleDate}`,
    `Distance: ${distance} pts`,
    "",
    ...stops.map(stopLine),
  ];
  return lines.join("\n");
}
