import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, searchNearby, searchRoute } from "./api";

afterEach(() => vi.unstubAllGlobals());

const request = {
  origin: "Exampletown",
  destination: "Sampleville",
  filters: { min_rating: 4, open_now: false },
};

describe("searchRoute", () => {
  it("posts JSON to /api/search and returns the body", async () => {
    const body = { route: { encoded_polyline: "x", distance_meters: 1, duration_seconds: 1 }, places: [], attribution: "Google Maps" };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchRoute(request)).resolves.toEqual(body);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/search");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual(request);
  });

  it("throws ApiError with the server's detail message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Too many searches. Please wait a moment." }), { status: 429 }),
    ));
    const error = await searchRoute(request).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(429);
    expect(error.message).toBe("Too many searches. Please wait a moment.");
  });

  it("falls back to a generic message for non-JSON errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 500 })));
    const error = await searchRoute(request).catch((e) => e);
    expect(error.message).toBe("Something went wrong. Please try again.");
  });

  it("uses a generic message for validation errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: [{ loc: ["body"], msg: "bad" }] }), { status: 422 }),
    ));
    const error = await searchRoute(request).catch((e) => e);
    expect(error.message).toBe("Please check the origin and destination.");
  });

  it("reports network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await searchRoute(request).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
  });
});

describe("searchNearby", () => {
  const nearby = { location: "Example Market", radius_km: 5 as const, filters: { min_rating: 4, open_now: false } };

  it("posts JSON to /api/nearby and returns the body", async () => {
    const body = { center: { latitude: 1, longitude: 2 }, radius_km: 5, places: [], attribution: "Google Maps" };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(searchNearby(nearby)).resolves.toEqual(body);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/nearby");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(nearby);
  });

  it("asks to check the place on validation errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 422 })));
    const error = await searchNearby(nearby).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("Please check the place.");
  });
});
