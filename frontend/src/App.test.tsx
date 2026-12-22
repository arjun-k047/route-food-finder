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
});
