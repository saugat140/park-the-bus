import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnswerPromptResponse, TodayPuzzle } from "@/lib/api";
import { GameScreen } from "./GameScreen";

const api = vi.hoisted(() => ({
  fetchTodayPuzzle: vi.fn(),
  startPrompt: vi.fn(),
  answerPrompt: vi.fn(),
}));

vi.mock("@/lib/api", () => api);

const puzzle: TodayPuzzle = {
  puzzleDate: "2026-12-03",
  prompts: [
    { position: 1, promptId: 11, text: "First prompt text" },
    { position: 2, promptId: 22, text: "Second prompt text" },
  ],
};

const correct: AnswerPromptResponse = {
  outcome: "correct",
  points: 10,
  matched: { name: "Alex Common", disambiguation: null },
  matchedTier: "Sunday League",
  matchedSharePercent: null,
  sampleSize: 1,
  choices: null,
  answers: [],
};

beforeEach(() => {
  window.localStorage.clear();
  api.fetchTodayPuzzle.mockResolvedValue(puzzle);
  api.startPrompt.mockImplementation(async () => ({
    startedAt: new Date().toISOString(),
    endsAt: new Date(Date.now() + 25_000).toISOString(),
    durationSeconds: 25,
  }));
  api.answerPrompt.mockResolvedValue(correct);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("GameScreen flow", () => {
  it("waits for the kick off before the first timer starts and before the prompt is readable", async () => {
    render(<GameScreen />);

    expect(await screen.findByRole("button", { name: "Kick off" })).toBeInTheDocument();
    expect(screen.getByText("Attack 1 of 2")).toBeInTheDocument();
    expect(screen.queryByText("First prompt text")).not.toBeInTheDocument();
    expect(api.startPrompt).not.toHaveBeenCalled();
  });

  it("draws the opposition closing in below the prompt, and stops it when an answer is sent", async () => {
    const user = userEvent.setup();
    let release: (value: AnswerPromptResponse) => void = () => {};
    api.answerPrompt.mockImplementation(
      () => new Promise<AnswerPromptResponse>((resolve) => (release = resolve)),
    );
    const { container } = render(<GameScreen />);

    await user.click(await screen.findByRole("button", { name: "Kick off" }));
    await screen.findByText("First prompt text");

    // The pressure picture sits in the stage band, after the prompt and the answer field.
    const stage = container.querySelector("[data-stage]");
    const pressure = stage?.querySelector("svg[data-pressure]");
    expect(pressure).not.toBeNull();
    await waitFor(() => expect(pressure).toHaveAttribute("data-stopped", "false"));
    const form = container.querySelector("form");
    expect(form?.compareDocumentPosition(stage as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await user.type(screen.getByLabelText("Your answer"), "Alex Common");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(container.querySelector("svg[data-pressure]")).toHaveAttribute(
        "data-stopped",
        "true",
      ),
    );

    release(correct);
    expect(await screen.findByRole("button", { name: "Next attack" })).toBeInTheDocument();

    // The answer is on screen as text, and the clearance plays in the same stage band.
    expect(screen.getByRole("heading", { level: 2, name: "Correct" })).toBeInTheDocument();
    expect(container.querySelector("[data-stage] svg[data-sequence='clearance']")).not.toBeNull();
  });

  it("starts the next prompt straight from the reveal, with no screen in between", async () => {
    const user = userEvent.setup();
    render(<GameScreen />);

    await user.click(await screen.findByRole("button", { name: "Kick off" }));
    expect(await screen.findByText("First prompt text")).toBeInTheDocument();
    expect(api.startPrompt).toHaveBeenCalledTimes(1);
    expect(api.startPrompt.mock.calls[0][0]).toBe(11);

    await user.type(screen.getByLabelText("Your answer"), "Alex Common");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await user.click(await screen.findByRole("button", { name: "Next attack" }));

    // The second prompt is on screen and its server timer has been asked to start.
    expect(await screen.findByText("Second prompt text")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kick off" })).not.toBeInTheDocument();
    await waitFor(() => expect(api.startPrompt).toHaveBeenCalledTimes(2));
    expect(api.startPrompt.mock.calls[1][0]).toBe(22);
  });

  it("shows the points results after the last prompt", async () => {
    const user = userEvent.setup();
    render(<GameScreen />);

    await user.click(await screen.findByRole("button", { name: "Kick off" }));
    for (const label of ["Next attack", "Full time"]) {
      await user.type(await screen.findByLabelText("Your answer"), "Alex Common");
      await user.click(screen.getByRole("button", { name: "Submit" }));
      await user.click(await screen.findByRole("button", { name: label }));
    }

    expect(await screen.findByRole("heading", { level: 1, name: "20 points" })).toBeInTheDocument();
  });
});
