import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { AnswerPromptResponse } from "@/lib/api";
import { MIN_SAMPLE_FOR_SHARE, PromptReveal } from "./PromptReveal";

afterEach(() => {
  cleanup();
});

const sample: AnswerPromptResponse = {
  outcome: "correct",
  points: 60,
  matched: { name: "Ronaldo", disambiguation: "Brazil, born 1976" },
  matchedTier: "Premier League",
  matchedSharePercent: 50,
  sampleSize: MIN_SAMPLE_FOR_SHARE,
  choices: null,
  answers: [
    {
      name: "Ronaldo",
      disambiguation: "Brazil, born 1976",
      points: 60,
      tier: "Premier League",
      sharePercent: 50,
    },
    {
      name: "Cristiano Ronaldo",
      disambiguation: "Portugal",
      points: 10,
      tier: "Sunday League",
      sharePercent: 50,
    },
  ],
};

describe("PromptReveal", () => {
  it("shows matched tier, share, and rarest answers", () => {
    render(<PromptReveal result={sample} />);

    expect(screen.getAllByText(/Ronaldo \(Brazil, born 1976\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/60 pts · Premier League/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("50% of correct answers").length).toBeGreaterThan(0);
    expect(screen.getByText("Rarest answers")).toBeInTheDocument();
    expect(screen.getByText(/Cristiano Ronaldo \(Portugal\)/)).toBeInTheDocument();
  });

  it("shows the share at exactly the minimum sample", () => {
    render(<PromptReveal result={{ ...sample, sampleSize: MIN_SAMPLE_FOR_SHARE }} />);

    expect(screen.getAllByText("50% of correct answers").length).toBeGreaterThan(0);
    expect(screen.queryByText("Not enough players yet to compare")).not.toBeInTheDocument();
  });

  it("hides every share below the minimum sample and says why", () => {
    render(<PromptReveal result={{ ...sample, sampleSize: MIN_SAMPLE_FOR_SHARE - 1 }} />);

    expect(screen.queryByText(/of correct answers/)).not.toBeInTheDocument();
    expect(screen.getByText("Not enough players yet to compare")).toBeInTheDocument();
    // Points, tier and the rarest answers stay visible.
    expect(screen.getAllByText(/60 pts/).length).toBeGreaterThan(0);
    expect(screen.getByText("Rarest answers")).toBeInTheDocument();
    expect(screen.getByText(/Cristiano Ronaldo \(Portugal\)/)).toBeInTheDocument();
  });

  it("handles incorrect results without a match", () => {
    render(
      <PromptReveal
        result={{
          ...sample,
          outcome: "incorrect",
          points: 0,
          matched: null,
          matchedTier: null,
          matchedSharePercent: null,
          sampleSize: 0,
        }}
      />,
    );

    expect(screen.getByText("0 pts")).toBeInTheDocument();
    expect(screen.queryByText("Not enough players yet to compare")).not.toBeInTheDocument();
    expect(screen.getByText("Rarest answers")).toBeInTheDocument();
  });
});
