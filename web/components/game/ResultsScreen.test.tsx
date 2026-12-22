import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StopResult } from "@/lib/share";
import { ResultsScreen } from "./ResultsScreen";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const stops: StopResult[] = [
  { position: 1, outcome: "correct", points: 10, tier: "Sunday League" },
  { position: 2, outcome: "incorrect", points: 0, tier: null },
];

describe("ResultsScreen", () => {
  it("shows distance summary, stats, and spoiler-free share preview", async () => {
    render(<ResultsScreen puzzleDate="2026-12-03" stops={stops} />);

    expect(screen.getByRole("heading", { level: 1, name: "10 points" })).toBeInTheDocument();
    expect(screen.getByText(/1 of 2 cleared/)).toBeInTheDocument();
    expect(screen.getByText("Attack 2")).toBeInTheDocument();
    expect(screen.getAllByText(/Sunday League/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Park the Bus — 2026-12-03/)).toBeInTheDocument();
    expect(screen.getByText(/Distance: 10 pts/)).toBeInTheDocument();
    expect(screen.queryByText(/Harry|Kane|Ronaldo/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Streak").parentElement).toHaveTextContent("1");
      expect(screen.getByText("Games").parentElement).toHaveTextContent("1");
      expect(screen.getByText("Avg pts").parentElement).toHaveTextContent("10");
    });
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
    expect(await screen.findByText("Copied to clipboard")).toBeInTheDocument();
  });

  it("offers the share sheet when the browser has one, and no button when it does not", async () => {
    const user = userEvent.setup();
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });

    const { unmount } = render(<ResultsScreen puzzleDate="2026-12-03" stops={stops} />);
    await user.click(screen.getByRole("button", { name: /Share result/i }));

    expect(share).toHaveBeenCalledTimes(1);
    const payload = (share.mock.calls[0][0] as { text: string }).text;
    expect(payload).toContain("Park the Bus — 2026-12-03");
    expect(payload).toMatch(/https?:\/\/\S+$/);
    unmount();

    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    render(<ResultsScreen puzzleDate="2026-12-03" stops={stops} />);
    expect(screen.queryByRole("button", { name: /Share result/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy result/i })).toBeInTheDocument();
  });

  it("does nothing when the player closes the share sheet, and copies when it fails", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    const share = vi.fn().mockRejectedValueOnce(new DOMException("closed", "AbortError"));
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    render(<ResultsScreen puzzleDate="2026-12-03" stops={stops} />);

    await user.click(screen.getByRole("button", { name: /Share result/i }));
    expect(writeText).not.toHaveBeenCalled();

    share.mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"));
    await user.click(screen.getByRole("button", { name: /Share result/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Copied to clipboard")).toBeInTheDocument();

    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
});
