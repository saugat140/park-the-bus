import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PromptTimer } from "./PromptTimer";

describe("PromptTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts down and fires onExpire at zero", () => {
    const onExpire = vi.fn();
    const endsAt = new Date(Date.now() + 2_500).toISOString();
    render(<PromptTimer endsAt={endsAt} onExpire={onExpire} />);

    expect(screen.getByText("3s")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2_600);
    });

    expect(screen.getByText("0s")).toBeInTheDocument();
    expect(onExpire).toHaveBeenCalled();
  });
});
