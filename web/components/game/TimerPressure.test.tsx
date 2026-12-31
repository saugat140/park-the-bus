import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRESSERS } from "@/lib/pressure";
import { TimerPressure } from "./TimerPressure";

const TOTAL = 25_000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const endsIn = (ms: number) => new Date(Date.now() + ms).toISOString();

function progressOf(container: HTMLElement): number {
  return Number(container.querySelector("svg")?.getAttribute("data-pressure"));
}

// The x of the first opposition figure, read from its transform.
function firstPresserX(container: HTMLElement): number {
  const transform = container
    .querySelector('[data-figure="opposition"]')
    ?.getAttribute("transform");
  return Number(/translate\(([-\d.]+) /.exec(transform ?? "")?.[1]);
}

function stubReducedMotion() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe("TimerPressure", () => {
  it("is hidden from assistive technology, cannot be focused or clicked", () => {
    const { container } = render(<TimerPressure endsAt={endsIn(TOTAL)} durationMs={TOTAL} />);
    const svg = container.querySelector("svg");

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg?.getAttribute("class")).toContain("pointer-events-none");
    expect(container.querySelectorAll("[tabindex], a, button, input")).toHaveLength(0);
  });

  it("starts with the opponents away and closes them in as the clock runs down", () => {
    const { container } = render(<TimerPressure endsAt={endsIn(TOTAL)} durationMs={TOTAL} />);
    expect(progressOf(container)).toBe(0);
    expect(firstPresserX(container)).toBe(PRESSERS[0].startX);
    expect(container.querySelectorAll('[data-figure="opposition"]')).toHaveLength(PRESSERS.length);

    act(() => {
      vi.advanceTimersByTime(12_500);
    });
    const middle = firstPresserX(container);
    expect(progressOf(container)).toBeGreaterThan(0);
    expect(middle).toBeLessThan(PRESSERS[0].startX);
    expect(middle).toBeGreaterThan(PRESSERS[0].endX);

    act(() => {
      vi.advanceTimersByTime(12_500);
    });
    expect(progressOf(container)).toBe(1);
    expect(firstPresserX(container)).toBe(PRESSERS[0].endX);
  });

  it("matches the clock after the tab was in the background", () => {
    const { container } = render(<TimerPressure endsAt={endsIn(TOTAL)} durationMs={TOTAL} />);

    // The page did not run for 20 seconds; the next tick catches up from the clock.
    act(() => {
      vi.setSystemTime(Date.now() + 20_000);
      vi.advanceTimersByTime(50);
    });
    expect(progressOf(container)).toBeCloseTo(Math.pow(20_000 / TOTAL, 1.6), 2);
  });

  it("shows the opponents on the ball when the time is already up", () => {
    const { container } = render(<TimerPressure endsAt={endsIn(-1_000)} durationMs={TOTAL} />);
    expect(progressOf(container)).toBe(1);
    expect(firstPresserX(container)).toBe(PRESSERS[0].endX);
  });

  it("stops where it is while an answer is being sent, and carries on if it is not over", () => {
    const endsAt = endsIn(TOTAL);
    const { container, rerender } = render(
      <TimerPressure endsAt={endsAt} durationMs={TOTAL} />,
    );
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    const before = progressOf(container);
    expect(before).toBeGreaterThan(0);

    rerender(<TimerPressure endsAt={endsAt} durationMs={TOTAL} stopped />);
    expect(container.querySelector("svg")).toHaveAttribute("data-stopped", "true");
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(progressOf(container)).toBe(before);

    rerender(<TimerPressure endsAt={endsAt} durationMs={TOTAL} />);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(progressOf(container)).toBeGreaterThan(before);
  });

  it("does not run a timer after it is removed", () => {
    const { unmount } = render(<TimerPressure endsAt={endsIn(TOTAL)} durationMs={TOTAL} />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("with reduced motion shows only a few still pictures, never a run", () => {
    stubReducedMotion();
    const { container } = render(<TimerPressure endsAt={endsIn(TOTAL)} durationMs={TOTAL} />);
    const seen = new Set<number>();
    for (let i = 0; i < 25; i += 1) {
      act(() => {
        vi.advanceTimersByTime(1_000);
      });
      seen.add(progressOf(container));
    }

    expect([...seen].every((p) => [0, 0.25, 0.5, 0.75, 1].includes(p))).toBe(true);
    expect(seen.size).toBeGreaterThan(1);
    expect(seen.size).toBeLessThanOrEqual(5);
  });
});
