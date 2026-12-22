import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchForm } from "./SearchForm";

async function fill(from: string, to: string) {
  const user = userEvent.setup();
  if (from) await user.type(screen.getByLabelText("From"), from);
  if (to) await user.type(screen.getByLabelText("To"), to);
  return user;
}

afterEach(() => vi.unstubAllGlobals());

function stubGeolocation(coords: { latitude: number; longitude: number } | null) {
  const getCurrentPosition = vi.fn((ok: PositionCallback, fail: PositionErrorCallback) =>
    coords ? ok({ coords } as GeolocationPosition) : fail({ code: 1 } as GeolocationPositionError),
  );
  vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition } });
  return getCurrentPosition;
}

describe("SearchForm", () => {
  it("fills From with the current location only when asked", async () => {
    const getCurrentPosition = stubGeolocation({ latitude: 9.931233, longitude: 76.267304 });
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByLabelText("From")).toHaveValue("9.93123,76.26730");
  });

  it("explains when the location is not available", async () => {
    stubGeolocation(null);
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Location is not available. Type a place instead.");
  });

  it("renders origin, destination and filter controls", () => {
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    expect(screen.getByLabelText("From")).toBeInTheDocument();
    expect(screen.getByLabelText("To")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Minimum rating" })).toBeInTheDocument();
    expect(screen.getByLabelText("Open now")).toBeInTheDocument();
  });

  it("offers 3.5, 4.0 and 4.5 minimum ratings with 4.0 selected", () => {
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    const options = screen.getAllByRole("radio").map((r) => r.getAttribute("aria-label") ?? r.textContent);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(options.join(" ")).toMatch(/3\.5/);
    expect(screen.getByRole("radio", { name: "4.0 and up" })).toBeChecked();
  });

  it("disables search until both places are filled in", async () => {
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    const button = screen.getByRole("button", { name: "Find food" });
    expect(button).toBeDisabled();
    const user = await fill("Exampletown", "   ");
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText("To"), "Sampleville");
    expect(button).toBeEnabled();
  });

  it("submits trimmed places and chosen filters", async () => {
    const onSearch = vi.fn();
    render(<SearchForm onSearch={onSearch} busy={false} />);
    const user = await fill("  Exampletown ", "Sampleville");
    await user.click(screen.getByRole("radio", { name: "4.5 and up" }));
    await user.click(screen.getByLabelText("Open now"));
    await user.click(screen.getByRole("button", { name: "Find food" }));
    expect(onSearch).toHaveBeenCalledWith({
      origin: "Exampletown",
      destination: "Sampleville",
      filters: { min_rating: 4.5, open_now: true },
    });
  });

  it("swaps origin and destination", async () => {
    render(<SearchForm onSearch={vi.fn()} busy={false} />);
    const user = await fill("Exampletown", "Sampleville");
    await user.click(screen.getByRole("button", { name: "Swap start and destination" }));
    expect(screen.getByLabelText("From")).toHaveValue("Sampleville");
    expect(screen.getByLabelText("To")).toHaveValue("Exampletown");
  });

  it("disables the button while a search is running", async () => {
    const { rerender } = render(<SearchForm onSearch={vi.fn()} busy={false} />);
    await fill("Exampletown", "Sampleville");
    rerender(<SearchForm onSearch={vi.fn()} busy={true} />);
    expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
  });
});
