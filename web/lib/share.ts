import { PRODUCT_NAME } from "./site";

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

// Placeholder until the product name and domain are decided (#60).
export const DEFAULT_SITE_URL = "https://parkthebus.example";

// NEXT_PUBLIC_SITE_URL is read when the web app is built, so it is fixed in the image.
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return (configured || DEFAULT_SITE_URL).replace(/\/+$/, "");
}

// Spoiler-free: date, total distance, outcome marks, tier names, and the site link.
// No prompt text and no player/club names.
export function buildShareText(
  puzzleDate: string,
  stops: readonly StopResult[],
  url: string = siteUrl(),
): string {
  const distance = totalPoints(stops);
  const lines = [
    `${PRODUCT_NAME} — ${puzzleDate}`,
    `Distance: ${distance} pts`,
    "",
    ...stops.map(stopLine),
    "",
    url,
  ];
  return lines.join("\n");
}
