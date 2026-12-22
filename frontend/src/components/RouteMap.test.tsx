import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { RouteMap } from "./RouteMap";
import type { Place, Route } from "../types";

// Passed as a prop so each test controls loading.
const loader = { loadGoogleMaps: vi.fn() };

const route: Route = {
  encoded_polyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@",
  distance_meters: 142000,
  duration_seconds: 9000,
};

const pins = (markers: any[]) => markers.filter((m) => m.content.classList.contains("milestone"));

const place = (id: string, lat: number | null, lng: number | null): Place => ({
  id,
  name: `Example ${id}`,
  rating: 4.5,
  user_rating_count: 10,
  address: null,
  latitude: lat,
  longitude: lng,
  google_maps_uri: null,
  open_now: null,
  price_level: null,
  score: null,
  along_route_km: null,
  distance_km: null,
  reason: null,
});

function fakeMaps() {
  const made = { maps: [] as any[], polylines: [] as any[], markers: [] as any[], circles: [] as any[] };
  class FakeMap {
    fitBounds = vi.fn();
    constructor(public el: HTMLElement, public opts: unknown) {
      made.maps.push(this);
    }
  }
  class FakeOverlay {
    setMap = vi.fn();
    constructor(public opts: any) {}
  }
  class FakePolyline extends FakeOverlay {
    constructor(opts: any) {
      super(opts);
      made.polylines.push(this);
    }
  }
  class FakeCircle extends FakeOverlay {
    constructor(opts: any) {
      super(opts);
      made.circles.push(this);
    }
  }
  class FakeAdvancedMarker {
    map: unknown;
    position: unknown;
    title: string;
    content: HTMLElement;
    constructor(public opts: any) {
      this.map = opts.map;
      this.position = opts.position;
      this.title = opts.title;
      this.content = opts.content;
      made.markers.push(this);
    }
  }
  class FakeBounds {
    points: unknown[] = [];
    extend(p: unknown) {
      this.points.push(p);
      return this;
    }
  }
  const ns = {
    Map: FakeMap,
    Polyline: FakePolyline,
    Circle: FakeCircle,
    LatLngBounds: FakeBounds,
    marker: { AdvancedMarkerElement: FakeAdvancedMarker },
  };
  return { ns, made };
}

beforeEach(() => loader.loadGoogleMaps.mockReset());

describe("RouteMap", () => {
  it("shows a notice and loads nothing without a browser key", () => {
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="" route={null} places={[]} />);
    const region = screen.getByRole("region", { name: "Map" });
    expect(region).toHaveTextContent(/map is not configured/i);
    expect(loader.loadGoogleMaps).not.toHaveBeenCalled();
  });

  it("loads Google Maps with the key and creates a map", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="browser-key" route={null} places={[]} />);
    await waitFor(() => expect(made.maps).toHaveLength(1));
    expect(loader.loadGoogleMaps).toHaveBeenCalledWith("browser-key");
  });

  it("draws the decoded route and fits the map to it", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={route} places={[]} />);
    await waitFor(() => expect(made.polylines).toHaveLength(1));
    expect(made.polylines[0].opts.path).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
    expect(made.polylines[0].opts.map).toBe(made.maps[0]);
    expect(made.maps[0].fitBounds).toHaveBeenCalled();
  });

  it("adds a pin for each place with coordinates", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    const places = [place("a", 10, 76), place("b", null, null), place("c", 11, 77)];
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={route} places={places} />);
    await waitFor(() => expect(pins(made.markers)).toHaveLength(2));
    expect(pins(made.markers).map((m) => m.title)).toEqual(["Example a", "Example c"]);
    expect(pins(made.markers)[0].position).toEqual({ lat: 10, lng: 76 });
    expect(pins(made.markers)[0].map).toBe(made.maps[0]);
  });

  it("clears old overlays when new results arrive", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    const { rerender } = render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={route} places={[place("a", 10, 76)]} />);
    await waitFor(() => expect(pins(made.markers)).toHaveLength(1));
    rerender(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={route} places={[place("b", 11, 77)]} />);
    await waitFor(() => expect(pins(made.markers)).toHaveLength(2));
    expect(pins(made.markers)[0].map).toBeNull();
    expect(made.polylines[0].setMap).toHaveBeenCalledWith(null);
    expect(made.maps).toHaveLength(1);
  });

  it("numbers pins in list order, skipping places without coordinates", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    const places = [place("a", 10, 76), place("b", null, null), place("c", 11, 77)];
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={route} places={places} />);
    await waitFor(() => expect(pins(made.markers)).toHaveLength(2));
    expect(pins(made.markers).map((m) => m.content.textContent)).toEqual(["1", "3"]);
  });

  it("creates the map with the configured map ID", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" mapId="real-map-id" route={null} places={[]} />);
    await waitFor(() => expect(made.maps).toHaveLength(1));
    expect(made.maps[0].opts.mapId).toBe("real-map-id");
    expect(made.maps[0].opts.colorScheme).toBe("DARK");
  });

  it("falls back to Google's demo map ID when none is configured", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={null} places={[]} />);
    await waitFor(() => expect(made.maps).toHaveLength(1));
    expect(made.maps[0].opts.mapId).toBe("DEMO_MAP_ID");
  });

  it("marks the start and the end of the route", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={route} places={[]} />);
    await waitFor(() => expect(made.markers).toHaveLength(2));
    const [start, end] = made.markers;
    expect(start.content).toHaveClass("route-end", "route-end--start");
    expect(start.position).toEqual({ lat: 38.5, lng: -120.2 });
    expect(start.title).toBe("Start");
    expect(end.content).toHaveClass("route-end", "route-end--finish");
    expect(end.position).toEqual({ lat: 43.252, lng: -126.453 });
    expect(end.title).toBe("Destination");
  });

  it("shows the route summary", () => {
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="" route={route} places={[]} />);
    const map = within(screen.getByRole("region", { name: "Map" }));
    expect(map.getByText("142 km")).toBeInTheDocument();
    expect(map.getByText("2 h 30 min")).toBeInTheDocument();
  });

  it("shows an error when Google Maps fails to load", async () => {
    // A plain function, not vi.fn: Vitest 5 fails a test when a vi.fn returns a
    // rejected promise that the test itself does not await, even if handled.
    const failing = () => Promise.reject(new Error("Google Maps failed to load"));
    render(<RouteMap loader={failing} browserKey="k" route={null} places={[]} />);
    expect(await screen.findByText("The map could not be loaded.")).toBeInTheDocument();
  });

  it("draws the search area around a single place", async () => {
    const { ns, made } = fakeMaps();
    loader.loadGoogleMaps.mockResolvedValue(ns);
    const area = { center: { latitude: 12.97, longitude: 77.59 }, radius_km: 5 };
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="k" route={null} area={area} places={[place("a", 12.98, 77.6)]} />);
    await waitFor(() => expect(made.circles).toHaveLength(1));
    expect(made.circles[0].opts.center).toEqual({ lat: 12.97, lng: 77.59 });
    expect(made.circles[0].opts.radius).toBe(5000);
    const centre = made.markers.find((m) => m.content.classList.contains("route-end--centre"));
    expect(centre.position).toEqual({ lat: 12.97, lng: 77.59 });
    expect(centre.title).toBe("Search centre");
    expect(pins(made.markers).map((m) => m.content.textContent)).toEqual(["1"]);
    expect(made.polylines).toHaveLength(0);
    expect(made.maps[0].fitBounds).toHaveBeenCalled();
  });

  it("shows the search radius", () => {
    const area = { center: { latitude: 12.97, longitude: 77.59 }, radius_km: 10 };
    render(<RouteMap loader={loader.loadGoogleMaps} browserKey="" route={null} area={area} places={[]} />);
    const map = within(screen.getByRole("region", { name: "Map" }));
    expect(map.getByText("Within")).toBeInTheDocument();
    expect(map.getByText("10 km")).toBeInTheDocument();
  });
});
