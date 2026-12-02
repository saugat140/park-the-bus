import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DidYouMean } from "./DidYouMean";

describe("DidYouMean", () => {
  it("lists name and disambiguation only, then reports the choice", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    render(
      <DidYouMean
        choices={[
          { name: "Cristiano Ronaldo", disambiguation: "Portugal" },
          { name: "Ronaldo", disambiguation: "Brazil, born 1976" },
        ]}
        onChoose={onChoose}
      />,
    );

    expect(screen.getByText("Did you mean …?")).toBeInTheDocument();
    expect(screen.getByText("Portugal")).toBeInTheDocument();
    expect(screen.queryByText(/entityId/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Cristiano Ronaldo/i }));
    expect(onChoose).toHaveBeenCalledWith({
      name: "Cristiano Ronaldo",
      disambiguation: "Portugal",
    });
  });
});
