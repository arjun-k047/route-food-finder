import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchForm } from "./SearchForm";

describe("SearchForm", () => {
  it("renders origin, destination and filter fields", () => {
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    expect(screen.getByLabelText("From")).toBeInTheDocument();
    expect(screen.getByLabelText("To")).toBeInTheDocument();
    expect(screen.getByLabelText("Minimum rating")).toBeInTheDocument();
    expect(screen.getByLabelText("Open now")).toBeInTheDocument();
  });

  it("disables search until both places are filled in", async () => {
    const user = userEvent.setup();
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    const button = screen.getByRole("button", { name: "Find food" });
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText("From"), "Exampletown");
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText("To"), "   ");
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText("To"), "Sampleville");
    expect(button).toBeEnabled();
  });

  it("submits trimmed places and chosen filters", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchForm onSearch={onSearch} busy={false} />);
    await user.type(screen.getByLabelText("From"), "  Exampletown ");
    await user.type(screen.getByLabelText("To"), "Sampleville");
    await user.selectOptions(screen.getByLabelText("Minimum rating"), "4.5");
    await user.click(screen.getByLabelText("Open now"));
    await user.click(screen.getByRole("button", { name: "Find food" }));
    expect(onSearch).toHaveBeenCalledWith({
      origin: "Exampletown",
      destination: "Sampleville",
      filters: { min_rating: 4.5, open_now: true },
    });
  });

  it("defaults to a 4.0 minimum rating", () => {
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    expect(screen.getByLabelText("Minimum rating")).toHaveValue("4");
  });

  it("disables the button while a search is running", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SearchForm onSearch={vi.fn()} busy={false} />);
    await user.type(screen.getByLabelText("From"), "Exampletown");
    await user.type(screen.getByLabelText("To"), "Sampleville");
    rerender(<SearchForm onSearch={vi.fn()} busy={true} />);
    expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
  });
});
