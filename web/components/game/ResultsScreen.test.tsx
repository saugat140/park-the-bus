import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StopResult } from "@/lib/share";
import { ResultsScreen } from "./ResultsScreen";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const stops: StopResult[] = [
  { position: 1, outcome: "correct", points: 10, tier: "Sunday League" },
  { position: 2, outcome: "incorrect", points: 0, tier: null },
];

describe("ResultsScreen", () => {
  it("shows distance summary and spoiler-free share preview", () => {
    render(<ResultsScreen puzzleDate="2026-12-03" stops={stops} />);

    expect(screen.getByText(/Distance 10/)).toBeInTheDocument();
    expect(screen.getByText(/1 of 2 stops scored/)).toBeInTheDocument();
    expect(screen.getAllByText(/Sunday League/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Park the Bus — 2026-12-03/)).toBeInTheDocument();
    expect(screen.getByText(/Distance: 10 pts/)).toBeInTheDocument();
    expect(screen.queryByText(/Harry|Kane|Ronaldo/i)).not.toBeInTheDocument();
  });

  it("copies the share card to the clipboard", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<ResultsScreen puzzleDate="2026-12-03" stops={stops} />);
    await user.click(screen.getByRole("button", { name: /Copy result/i }));

    expect(writeText).toHaveBeenCalled();
    const payload = writeText.mock.calls[0][0] as string;
    expect(payload).toContain("Park the Bus — 2026-12-03");
    expect(payload).toContain("🟢 Sunday League");
    expect(payload).toContain("⬛ Missed");
    expect(await screen.findByRole("button", { name: /Copied/i })).toBeInTheDocument();
  });
});
