import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NearbyForm } from "./NearbyForm";

afterEach(() => vi.unstubAllGlobals());

function stubGeolocation(result: { coords?: { latitude: number; longitude: number }; error?: boolean }) {
  vi.stubGlobal("navigator", {
    ...navigator,
    geolocation: {
      getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) =>
        result.error ? fail({ code: 1 } as GeolocationPositionError) : ok({ coords: result.coords } as GeolocationPosition),
    },
  });
}

describe("NearbyForm", () => {
  it("asks for a place, a radius and the usual filters", () => {
    render(<NearbyForm onSearch={vi.fn()} busy={false} />);
    expect(screen.getByLabelText("Near")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Within" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "5 km" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "2 km" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "10 km" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "4.0 and up" })).toBeChecked();
    expect(screen.getByLabelText("Open now")).toBeInTheDocument();
  });

  it("disables search until a place is entered", async () => {
    render(<NearbyForm onSearch={vi.fn()} busy={false} />);
    const button = screen.getByRole("button", { name: "Find food" });
    expect(button).toBeDisabled();
    await userEvent.setup().type(screen.getByLabelText("Near"), "Example Market");
    expect(button).toBeEnabled();
  });

  it("submits the trimmed place, radius and filters", async () => {
    const onSearch = vi.fn();
    render(<NearbyForm onSearch={onSearch} busy={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Near"), "  Example Market  ");
    await user.click(screen.getByRole("radio", { name: "2 km" }));
    await user.click(screen.getByRole("radio", { name: "4.5 and up" }));
    await user.click(screen.getByLabelText("Open now"));
    await user.click(screen.getByRole("button", { name: "Find food" }));
    expect(onSearch).toHaveBeenCalledWith({
      location: "Example Market",
      radius_km: 2,
      filters: { min_rating: 4.5, open_now: true },
    });
  });

  it("fills in the current location", async () => {
    stubGeolocation({ coords: { latitude: 12.971598, longitude: 77.594566 } });
    render(<NearbyForm onSearch={vi.fn()} busy={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByLabelText("Near")).toHaveValue("12.97160,77.59457");
  });

  it("explains when location access is refused", async () => {
    stubGeolocation({ error: true });
    render(<NearbyForm onSearch={vi.fn()} busy={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Location is not available. Type a place instead.");
  });
});
