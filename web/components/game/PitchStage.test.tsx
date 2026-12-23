import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { buildPitchPaths, PitchStage } from "./PitchStage";

afterEach(() => {
  cleanup();
});

describe("PitchStage", () => {
  it("is hidden from assistive technology and cannot take clicks", () => {
    const { container } = render(<PitchStage />);
    const svg = container.querySelector("svg");

    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg?.getAttribute("class")).toContain("pointer-events-none");
  });

  it("draws the same pitch every time", () => {
    expect(buildPitchPaths()).toEqual(buildPitchPaths());
    expect(buildPitchPaths().lines.length).toBeGreaterThan(0);
  });

  it("adds the pass line only on the home variant", () => {
    const play = render(<PitchStage variant="play" />);
    expect(play.container.querySelector(".pass-line")).toBeNull();
    play.unmount();

    const home = render(<PitchStage variant="home" />);
    expect(home.container.querySelector(".pass-line")).not.toBeNull();
    expect(home.container.querySelector("svg")).toHaveAttribute("data-variant", "home");
  });
});
