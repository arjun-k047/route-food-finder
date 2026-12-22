import { useEffect, useState } from "react";
import { ApiError, fetchConfig, searchNearby, searchRoute } from "./api";
import { NearbyForm } from "./components/NearbyForm";
import { ResultsList } from "./components/ResultsList";
import { RouteMap } from "./components/RouteMap";
import { SearchForm } from "./components/SearchForm";
import type {
  NearbyRequest,
  NearbyResponse,
  Place,
  SearchFilters,
  SearchRequest,
  SearchResponse,
} from "./types";

type Mode = "route" | "nearby";
type Order = "route" | "best";

type Result =
  | { mode: "route"; data: SearchResponse; filters: SearchFilters }
  | { mode: "nearby"; data: NearbyResponse; filters: SearchFilters };

const MODES: [Mode, string][] = [
  ["route", "Along a route"],
  ["nearby", "Around a place"],
];

const ORDERS: [Order, string][] = [
  ["route", "Along the route"],
  ["best", "Best rated"],
];

/** Route results arrive best first; "Along the route" numbers them in driving order. */
function ordered(places: Place[], order: Order): Place[] {
  if (order === "best") return places;
  return [...places].sort(
    (a, b) => (a.along_route_km ?? Infinity) - (b.along_route_km ?? Infinity),
  );
}

export default function App() {
  const [mode, setMode] = useState<Mode>("route");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order>("route");
  const [browserKey, setBrowserKey] = useState("");
  const [mapId, setMapId] = useState("");

  useEffect(() => {
    fetchConfig()
      .then((config) => {
        setBrowserKey(config.maps_browser_key);
        setMapId(config.maps_map_id);
      })
      .catch(() => setBrowserKey(""));
  }, []);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setResult(null);
    setError(null);
  }

  async function run(search: () => Promise<Result>) {
    setBusy(true);
    setError(null);
    try {
      setResult(await search());
    } catch (e) {
      setResult(null);
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const handleRoute = (request: SearchRequest) =>
    run(async () => ({ mode: "route", data: await searchRoute(request), filters: request.filters }));

  const handleNearby = (request: NearbyRequest) =>
    run(async () => ({ mode: "nearby", data: await searchNearby(request), filters: request.filters }));

  const places = !result
    ? []
    : result.mode === "route"
      ? ordered(result.data.places, order)
      : result.data.places;

  return (
    <div className="app">
      <header className="masthead">
        <h1>Route Food Finder</h1>
        <p>Well-rated places to eat on the road ahead, or right where you are.</p>
      </header>
      <main>
        <aside className="panel">
          <div className="mode" role="radiogroup" aria-label="Search mode">
            {MODES.map(([value, label]) => (
              <label key={value} className="mode-option">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === value}
                  onChange={() => switchMode(value)}
                  disabled={busy}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {mode === "route" ? (
            <SearchForm onSearch={handleRoute} busy={busy} />
          ) : (
            <NearbyForm onSearch={handleNearby} busy={busy} />
          )}
          <div className="panel-output">
            {!busy && !result && !error && (
              <p className="intro">
                {mode === "route"
                  ? "Enter where you are starting and where you are headed. Restaurants rated well by other travellers along that drive will appear here and on the map."
                  : "Enter a town, an address or your location. The best-reviewed restaurants nearby will appear here, with closer places preferred when ratings are close."}
              </p>
            )}
            {busy && (
              <p className="status" role="status">
                {mode === "route"
                  ? "Finding restaurants along your route…"
                  : "Finding restaurants around that place…"}
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {!busy && result?.mode === "route" && places.length > 1 && (
              <div className="order" role="radiogroup" aria-label="Order">
                {ORDERS.map(([value, label]) => (
                  <label key={value} className="order-option">
                    <input
                      type="radio"
                      name="order"
                      checked={order === value}
                      onChange={() => setOrder(value)}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            )}
            {!busy && result && (
              <ResultsList
                places={places}
                attribution={result.data.attribution}
                minRating={result.filters.min_rating}
                openNow={result.filters.open_now}
                {...(result.mode === "nearby" && {
                  scope: `within ${result.data.radius_km} km`,
                  widen: "Try a wider radius or a different place.",
                })}
              />
            )}
          </div>
        </aside>
        <RouteMap
          browserKey={browserKey}
          mapId={mapId}
          route={result?.mode === "route" ? result.data.route : null}
          area={result?.mode === "nearby" ? result.data : null}
          places={places}
        />
      </main>
    </div>
  );
}
