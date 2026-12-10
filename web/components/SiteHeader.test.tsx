import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "./SiteHeader";

describe("SiteHeader", () => {
  it("shows the Park the Bus brand and primary nav", () => {
    render(<SiteHeader />);
    expect(
      screen.getByRole("link", { name: "Park the Bus" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "How to play" })).toHaveAttribute(
      "href",
      "/how-to-play",
    );
    expect(screen.getByRole("link", { name: "FAQ" })).toHaveAttribute(
      "href",
      "/faq",
    );
    expect(screen.getByRole("link", { name: "Play" })).toHaveAttribute(
      "href",
      "/play",
    );
  });
});
