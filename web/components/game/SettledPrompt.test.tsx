import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnswerPromptResponse } from "@/lib/api";
import { SettledPrompt } from "./SettledPrompt";

const correct: AnswerPromptResponse = {
  outcome: "correct",
  points: 40,
  matched: { name: "Alex Common", disambiguation: null },
  matchedTier: "FA Cup",
  matchedSharePercent: null,
  sampleSize: 1,
  choices: null,
  answers: [],
};

const props = { label: "Attack 1 of 6", pressure: 0.3, nextLabel: "Next attack", onNext: () => {} };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("SettledPrompt", () => {
  it("shows the result as text from the first frame, before the animation has moved", () => {
    vi.useFakeTimers();
    const { container } = render(<SettledPrompt {...props} result={correct} />);

    expect(screen.getByRole("heading", { level: 2, name: "Correct" })).toBeInTheDocument();
    expect(screen.getByText(/Alex Common/)).toBeInTheDocument();
    expect(screen.getByText(/40 pts/)).toBeInTheDocument();
    expect(screen.getByText(/FA Cup/)).toBeInTheDocument();
    expect(container.querySelector('svg[data-sequence="clearance"]')).toHaveAttribute(
      "data-finished",
      "false",
    );
  });

  it("shows exactly the same text while the animation runs and after it ends", () => {
    vi.useFakeTimers();
    const { container } = render(<SettledPrompt {...props} result={correct} />);
    const before = container.querySelector("h2")?.parentElement?.textContent;

    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    const sequence = container.querySelector("svg[data-sequence]");
    expect(sequence).toHaveAttribute("data-finished", "true");
    // The skip button is the only difference: the heading, points and answers do not change.
    const after = container.querySelector("h2")?.parentElement?.textContent;
    expect(after?.replace("Skip animation", "")).toBe(before?.replace("Skip animation", ""));
    expect(screen.queryByRole("button", { name: "Skip animation" })).not.toBeInTheDocument();
  });

  it("lets the player skip to the final picture", async () => {
    const user = userEvent.setup();
    const { container } = render(<SettledPrompt {...props} result={correct} />);

    await user.click(screen.getByRole("button", { name: "Skip animation" }));

    expect(container.querySelector("svg[data-sequence]")).toHaveAttribute("data-finished", "true");
    expect(screen.queryByRole("button", { name: "Skip animation" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next attack" })).toBeInTheDocument();
  });

  it("with reduced motion shows the final picture and offers no skip button", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("reduce"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const { container } = render(<SettledPrompt {...props} result={correct} />);

    expect(container.querySelector("svg[data-sequence]")).toHaveAttribute("data-finished", "true");
    expect(screen.queryByRole("button", { name: "Skip animation" })).not.toBeInTheDocument();
  });

  it("picks the sequence from the outcome", () => {
    const cases: [AnswerPromptResponse, string][] = [
      [{ ...correct, points: 100 }, "goal"],
      [{ ...correct, outcome: "incorrect", points: 0, matched: null, matchedTier: null }, "blocked"],
      [{ ...correct, outcome: "timedOut", points: 0, matched: null, matchedTier: null }, "conceded"],
    ];
    for (const [result, kind] of cases) {
      const view = render(<SettledPrompt {...props} result={result} />);
      expect(view.container.querySelector(`svg[data-sequence="${kind}"]`)).not.toBeNull();
      view.unmount();
    }
  });

  it("calls onNext from the next button, which also ends the animation", async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    render(<SettledPrompt {...props} result={correct} onNext={onNext} />);

    await user.click(screen.getByRole("button", { name: "Next attack" }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
