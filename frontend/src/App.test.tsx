import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

vi.mock("./mapsLoader", () => ({ loadGoogleMaps: vi.fn(() => new Promise(() => {})) }));

afterEach(() => vi.unstubAllGlobals());

const result = {
  route: { encoded_polyline: "abc", distance_meters: 142000, duration_seconds: 9000 },
  places: [
    {
      id: "place-001",
      name: "Example Highway Kitchen",
      rating: 4.6,
      user_rating_count: 1200,
      address: "12 Sample Road, Exampletown",
      latitude: 12.9,
      longitude: 77.6,
      google_maps_uri: "https://maps.google.com/?cid=1",
      open_now: true,
      price_level: null,
      score: 4.55,
      along_route_km: 12.4,
      distance_km: null,
      reason: "4.6 from 1,200 reviews, 12 km into the drive",
    },
  ],
  attribution: "Google Maps",
};

const twoStops = {
  ...result,
  places: [
    { ...result.places[0], id: "best", name: "Best Rated Far Along", score: 4.6, along_route_km: 30 },
    { ...result.places[0], id: "near", name: "Good Near Start", score: 4.3, along_route_km: 2 },
  ],
};

const around = {
  center: { latitude: 12.97, longitude: 77.59 },
  radius_km: 5,
  places: [
    { ...result.places[0], id: "top", name: "Top Pick Nearby", score: 4.5, along_route_km: null, distance_km: 0.8, reason: "4.6 from 1,200 reviews, 0.8 km away" },
    { ...result.places[0], id: "next", name: "Runner Up Nearby", score: 4.2, along_route_km: null, distance_km: 0.2, reason: "4.3 from 400 reviews, 0.2 km away" },
  ],
  attribution: "Google Maps",
};

async function searchAround(place = "Example Market") {
  const user = userEvent.setup();
  await user.click(screen.getByRole("radio", { name: "Around a place" }));
  await user.type(screen.getByLabelText("Near"), place);
  await user.click(screen.getByRole("button", { name: "Find food" }));
}

function mockFetch(status: number, body: unknown, browserKey = "") {
  const fn = vi.fn((url: string) =>
    Promise.resolve(
      url === "/api/config"
        ? new Response(JSON.stringify({ maps_browser_key: browserKey, maps_map_id: "" }), { status: 200 })
        : new Response(JSON.stringify(body), { status }),
    ),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

async function search() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("From"), "Exampletown");
  await user.type(screen.getByLabelText("To"), "Sampleville");
  await user.click(screen.getByRole("button", { name: "Find food" }));
}

describe("App", () => {
  it("shows the heading, form and map area on load", () => {
    mockFetch(200, result);
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Route Food Finder" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Map" })).toBeInTheDocument();
  });

  it("lists restaurants after a search", async () => {
    mockFetch(200, result);
    render(<App />);
    await search();
    const list = await screen.findByRole("list", { name: "Restaurants" });
    const item = within(list).getByRole("listitem");
    expect(item).toHaveTextContent("Example Highway Kitchen");
    expect(item).toHaveTextContent("4.6");
    expect(item).toHaveTextContent("1,200 reviews");
    const link = within(item).getByRole("link", { name: /open in google maps/i });
    expect(link).toHaveAttribute("href", "https://maps.google.com/?cid=1");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows the route summary in the map area", async () => {
    mockFetch(200, result);
    render(<App />);
    await search();
    const map = screen.getByRole("region", { name: "Map" });
    expect(await within(map).findByText("142 km")).toBeInTheDocument();
    expect(within(map).getByText("2 h 30 min")).toBeInTheDocument();
  });

  it("shows Google attribution with results", async () => {
    mockFetch(200, result);
    render(<App />);
    await search();
    expect(await screen.findByText("Results from Google Maps")).toBeInTheDocument();
  });

  it("explains when nothing matched", async () => {
    mockFetch(200, { ...result, places: [] });
    render(<App />);
    await search();
    expect(await screen.findByText("No restaurants rated 4.0 or higher along this route.")).toBeInTheDocument();
    expect(screen.getByText(/try 3\.5 and up/i)).toBeInTheDocument();
  });

  it("shows the server's error message", async () => {
    mockFetch(429, { detail: "Too many searches. Please wait a moment." });
    render(<App />);
    await search();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many searches. Please wait a moment.");
  });

  it("explains what to enter before the first search", () => {
    mockFetch(200, result);
    render(<App />);
    expect(screen.getByText(/enter where you are starting and where you are headed/i)).toBeInTheDocument();
  });

  it("announces that a search is in progress", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) =>
      url === "/api/config"
        ? Promise.resolve(new Response(JSON.stringify({ maps_browser_key: "", maps_map_id: "" })))
        : new Promise(() => {}),
    ));
    render(<App />);
    await search();
    expect(await screen.findByRole("status")).toHaveTextContent("Finding restaurants along your route…");
  });

  it("marks restaurants that are open now", async () => {
    mockFetch(200, result);
    render(<App />);
    await search();
    const item = within(await screen.findByRole("list", { name: "Restaurants" })).getByRole("listitem");
    expect(item).toHaveTextContent("Open now");
    expect(within(item).getByText("1")).toHaveClass("milestone");
  });

  it("numbers results from the start of the route by default", async () => {
    mockFetch(200, twoStops);
    render(<App />);
    await search();
    const items = within(await screen.findByRole("list", { name: "Restaurants" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Good Near Start");
    expect(items[1]).toHaveTextContent("Best Rated Far Along");
    expect(screen.getByRole("radio", { name: "Along the route" })).toBeChecked();
  });

  it("can order results by best rated instead", async () => {
    mockFetch(200, twoStops);
    render(<App />);
    await search();
    await userEvent.setup().click(await screen.findByRole("radio", { name: "Best rated" }));
    const items = within(screen.getByRole("list", { name: "Restaurants" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Best Rated Far Along");
  });

  it("shows why each place is ranked where it is", async () => {
    mockFetch(200, result);
    render(<App />);
    await search();
    expect(await screen.findByText("4.6 from 1,200 reviews, 12 km into the drive")).toBeInTheDocument();
  });

  it("fetches the runtime map config on load", async () => {
    const fetchMock = mockFetch(200, result);
    render(<App />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/config"));
  });

  it("still works when the config request fails", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) =>
      url === "/api/config"
        ? Promise.reject(new TypeError("offline"))
        : Promise.resolve(new Response(JSON.stringify(result), { status: 200 })),
    ));
    render(<App />);
    expect(await screen.findByText(/map is not configured/i)).toBeInTheDocument();
    await search();
    expect(await screen.findByText("Example Highway Kitchen")).toBeInTheDocument();
  });

  it("starts in route mode and can switch to a single place", async () => {
    mockFetch(200, around);
    render(<App />);
    expect(screen.getByRole("radio", { name: "Along a route" })).toBeChecked();
    expect(screen.queryByLabelText("Near")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("radio", { name: "Around a place" }));
    expect(screen.getByLabelText("Near")).toBeInTheDocument();
    expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
    expect(screen.getByText(/enter a town, an address or your location/i)).toBeInTheDocument();
  });

  it("ranks restaurants around a place in the server's order", async () => {
    const fetchMock = mockFetch(200, around);
    render(<App />);
    await searchAround();
    const items = within(await screen.findByRole("list", { name: "Restaurants" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Top Pick Nearby");
    expect(items[0]).toHaveTextContent("4.6 from 1,200 reviews, 0.8 km away");
    expect(items[1]).toHaveTextContent("Runner Up Nearby");
    expect(screen.queryByRole("radio", { name: "Along the route" })).not.toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => url === "/api/nearby");
    expect(JSON.parse((call as any)[1].body)).toEqual({
      location: "Example Market",
      radius_km: 5,
      filters: { min_rating: 4, open_now: false },
    });
  });

  it("shows the search area in the map", async () => {
    mockFetch(200, around);
    render(<App />);
    await searchAround();
    const map = screen.getByRole("region", { name: "Map" });
    expect(await within(map).findByText("Within")).toBeInTheDocument();
    expect(within(map).getByText("5 km")).toBeInTheDocument();
  });

  it("explains when nothing matched around a place", async () => {
    mockFetch(200, { ...around, places: [] });
    render(<App />);
    await searchAround();
    expect(await screen.findByText("No restaurants rated 4.0 or higher within 5 km.")).toBeInTheDocument();
  });

  it("clears route results when switching mode", async () => {
    mockFetch(200, result);
    render(<App />);
    await search();
    await screen.findByRole("list", { name: "Restaurants" });
    await userEvent.setup().click(screen.getByRole("radio", { name: "Around a place" }));
    expect(screen.queryByRole("list", { name: "Restaurants" })).not.toBeInTheDocument();
  });
});
