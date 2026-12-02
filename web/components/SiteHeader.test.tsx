import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "./SiteHeader";

describe("SiteHeader", () => {
  it("shows the Park the Bus brand", () => {
    render(<SiteHeader />);
    expect(
      screen.getByRole("link", { name: "Park the Bus" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Route PTB/i })).toHaveAttribute(
      "href",
      "/play",
    );
  });
});
