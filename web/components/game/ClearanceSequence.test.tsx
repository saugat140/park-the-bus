import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sequenceDuration, type SequencePlan } from "@/lib/sequence";
import { ClearanceSequence } from "./ClearanceSequence";

const plan: SequencePlan = { kind: "clearance", points: 60, pressure: 0.4 };
const goal: SequencePlan = { kind: "goal", points: 100, pressure: 0.4 };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function svgOf(container: HTMLElement) {
  return container.querySelector("svg") as SVGElement;
}

describe("ClearanceSequence", () => {
  it("is hidden from assistive technology and cannot take clicks or focus", () => {
    const { container } = render(<ClearanceSequence plan={plan} skipped={false} />);
    const svg = svgOf(container);

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg.getAttribute("class")).toContain("pointer-events-none");
    expect(container.querySelectorAll("button, a, input, [tabindex]")).toHaveLength(0);
  });

  it("plays from the kick to the landing and then reports it is finished once", () => {
    const onFinished = vi.fn();
    const { container } = render(
      <ClearanceSequence plan={plan} skipped={false} onFinished={onFinished} />,
    );
    expect(svgOf(container)).toHaveAttribute("data-finished", "false");
    expect(Number(svgOf(container).getAttribute("data-ball-x"))).toBe(150);

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    const midFlight = Number(svgOf(container).getAttribute("data-ball-x"));
    expect(midFlight).toBeGreaterThan(150);
    expect(onFinished).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(sequenceDuration(plan));
    });
    expect(svgOf(container)).toHaveAttribute("data-finished", "true");
    expect(Number(svgOf(container).getAttribute("data-ball-x"))).toBeGreaterThan(midFlight);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("shows the final picture straight away when skipped or with reduced motion", () => {
    const { container } = render(<ClearanceSequence plan={goal} skipped />);
    expect(svgOf(container)).toHaveAttribute("data-finished", "true");
    expect(Number(svgOf(container).getAttribute("data-ball-x"))).toBeGreaterThan(338);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("jumps to the end when it is skipped part way", () => {
    const { container, rerender } = render(<ClearanceSequence plan={goal} skipped={false} />);
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(svgOf(container)).toHaveAttribute("data-finished", "false");

    rerender(<ClearanceSequence plan={goal} skipped />);
    expect(svgOf(container)).toHaveAttribute("data-finished", "true");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops its timer when it is removed", () => {
    const { unmount } = render(<ClearanceSequence plan={plan} skipped={false} />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("draws a different sequence for each kind", () => {
    const kinds: SequencePlan["kind"][] = ["clearance", "goal", "blocked", "conceded"];
    const seen = kinds.map((kind) => {
      const view = render(
        <ClearanceSequence plan={{ kind, points: kind === "goal" ? 100 : 60, pressure: 0.4 }} skipped />,
      );
      const html = view.container.innerHTML;
      expect(svgOf(view.container)).toHaveAttribute("data-sequence", kind);
      view.unmount();
      return html;
    });
    expect(new Set(seen).size).toBe(kinds.length);
  });
});
