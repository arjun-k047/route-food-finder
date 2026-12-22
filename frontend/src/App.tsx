import { useEffect, useState } from "react";
import { ApiError, fetchConfig, searchRoute } from "./api";
import { ResultsList } from "./components/ResultsList";
import { RouteMap } from "./components/RouteMap";
import { SearchForm } from "./components/SearchForm";
import type { Place, SearchRequest, SearchResponse } from "./types";

type Order = "route" | "best";

function ordered(places: Place[], order: Order): Place[] {
  if (order === "best") return places;
  return [...places].sort(
    (a, b) => (a.along_route_km ?? Infinity) - (b.along_route_km ?? Infinity),
  );
}

export default function App() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<SearchRequest | null>(null);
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

  async function handleSearch(request: SearchRequest) {
    setBusy(true);
    setError(null);
    setLastRequest(request);
    try {
      setResult(await searchRoute(request));
    } catch (e) {
      setResult(null);
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const places = result ? ordered(result.places, order) : [];

  return (
    <div className="app">
      <header className="masthead">
        <h1>Route Food Finder</h1>
        <p>Well-rated places to eat along the road ahead.</p>
      </header>
      <main>
        <aside className="panel">
          <SearchForm onSearch={handleSearch} busy={busy} />
          <div className="panel-output">
            {!busy && !result && !error && (
              <p className="intro">
                Enter where you are starting and where you are headed. Restaurants rated well by
                other travellers along that drive will appear here and on the map.
              </p>
            )}
            {busy && (
              <p className="status" role="status">
                Finding restaurants along your route…
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {!busy && result && places.length > 1 && (
              <div className="order" role="radiogroup" aria-label="Order">
                {(
                  [
                    ["route", "Along the route"],
                    ["best", "Best rated"],
                  ] as const
                ).map(([value, label]) => (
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
            {!busy && result && lastRequest && (
              <ResultsList
                places={places}
                attribution={result.attribution}
                minRating={lastRequest.filters.min_rating}
                openNow={lastRequest.filters.open_now}
              />
            )}
          </div>
        </aside>
        <RouteMap
          browserKey={browserKey}
          mapId={mapId}
          route={result?.route ?? null}
          places={places}
        />
      </main>
    </div>
  );
}
