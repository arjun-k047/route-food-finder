import { useState } from "react";
import { ApiError, searchRoute } from "./api";
import { MapPlaceholder } from "./components/MapPlaceholder";
import { ResultsList } from "./components/ResultsList";
import { SearchForm } from "./components/SearchForm";
import type { SearchRequest, SearchResponse } from "./types";

export default function App() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch(request: SearchRequest) {
    setBusy(true);
    setError(null);
    try {
      setResult(await searchRoute(request));
    } catch (e) {
      setResult(null);
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      <header>
        <h1>Route Food Finder</h1>
        <p>Well-rated restaurants along the road ahead.</p>
      </header>
      <main>
        <aside className="panel">
          <SearchForm onSearch={handleSearch} busy={busy} />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {result && <ResultsList places={result.places} attribution={result.attribution} />}
        </aside>
        <MapPlaceholder route={result?.route ?? null} />
      </main>
    </div>
  );
}
