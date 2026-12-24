import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POSE_NAMES, POSES, solveFigure } from "@/lib/figure";
import { AnimatedFigure, Figure } from "./Figure";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function renderInSvg(node: React.ReactNode) {
  return render(<svg>{node}</svg>);
}

describe("Figure", () => {
  it.each(POSE_NAMES)("draws the %s pose with its foot on the ground line", (name) => {
    const { container } = renderInSvg(<Figure pose={name} x={100} ground={200} />);
    const group = container.querySelector("[data-figure]");

    expect(group).not.toBeNull();
    const low = solveFigure(POSES[name]).low;
    expect(group?.getAttribute("transform")).toContain(`translate(100.0 ${(200 - low).toFixed(1)})`);
  });

  it("is hidden from assistive technology", () => {
    const { container } = renderInSvg(<Figure pose="stand" x={0} ground={100} />);
    expect(container.querySelector("[data-figure]")).toHaveAttribute("aria-hidden", "true");
  });

  it("faces left when asked", () => {
    const { container } = renderInSvg(<Figure pose="stand" x={0} ground={100} facing={-1} />);
    expect(container.querySelector("[data-figure]")?.getAttribute("transform")).toContain(
      "scale(-1 1)",
    );
  });

  it("colors the two teams differently", () => {
    const own = renderInSvg(<Figure pose="stand" team="own" x={0} ground={100} />);
    const ownShirt = own.container.innerHTML;
    own.unmount();
    const opposition = renderInSvg(<Figure pose="stand" team="opposition" x={0} ground={100} />);

    expect(ownShirt).toContain("stroke-lime");
    expect(opposition.container.innerHTML).toContain("stroke-press");
    expect(opposition.container.innerHTML).not.toContain("stroke-lime");
  });
});

describe("AnimatedFigure", () => {
  function stubReducedMotion(reduced: boolean) {
    vi.stubGlobal(
      "matchMedia",
      (query: string) => ({
        matches: reduced && query.includes("reduce"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    );
  }

  it("shows the new pose straight away with reduced motion", () => {
    stubReducedMotion(true);
    const first = renderInSvg(<AnimatedFigure pose="stand" x={0} ground={100} />);
    const standShape = first.container.innerHTML;
    first.rerender(
      <svg>
        <AnimatedFigure pose="strike" x={0} ground={100} />
      </svg>,
    );

    const strike = renderInSvg(<AnimatedFigure pose="strike" x={0} ground={100} />);
    expect(first.container.innerHTML).toBe(strike.container.innerHTML);
    expect(first.container.innerHTML).not.toBe(standShape);
  });

  it("moves through the poses in between and ends on the target", () => {
    stubReducedMotion(false);
    vi.useFakeTimers();
    let now = 0;
    vi.stubGlobal("performance", { now: () => now });
    // A fake frame queue that honours cancelAnimationFrame, like a browser.
    const frames = new Map<number, FrameRequestCallback>();
    let nextId = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      nextId += 1;
      frames.set(nextId, cb);
      return nextId;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      frames.delete(id);
    });

    const view = renderInSvg(<AnimatedFigure pose="stand" durationMs={200} x={0} ground={100} />);
    view.rerender(
      <svg>
        <AnimatedFigure pose="strike" durationMs={200} x={0} ground={100} />
      </svg>,
    );

    const run = (time: number) => {
      now = time;
      act(() => {
        const [id, cb] = [...frames.entries()][0] ?? [];
        if (id !== undefined) frames.delete(id);
        cb?.(time);
      });
    };

    run(100);
    const middle = view.container.innerHTML;
    run(200);
    run(400);

    const stand = renderInSvg(<Figure pose="stand" x={0} ground={100} />).container.innerHTML;
    const strike = renderInSvg(<Figure pose="strike" x={0} ground={100} />).container.innerHTML;
    expect(middle).not.toBe(stand);
    expect(middle).not.toBe(strike);
    expect(view.container.innerHTML).toBe(strike);
  });
});
