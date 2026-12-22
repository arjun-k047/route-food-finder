import { useState, type FormEvent } from "react";
import type { SearchRequest } from "../types";

interface Props {
  onSearch: (request: SearchRequest) => void;
  busy: boolean;
}

const RATINGS = [3.5, 4, 4.5];

export function SearchForm({ onSearch, busy }: Props) {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [minRating, setMinRating] = useState(4);
  const [openNow, setOpenNow] = useState(false);

  const ready = origin.trim() !== "" && destination.trim() !== "" && !busy;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    onSearch({
      origin: origin.trim(),
      destination: destination.trim(),
      filters: { min_rating: minRating, open_now: openNow },
    });
  }

  function swap() {
    setOrigin(destination);
    setDestination(origin);
  }

  return (
    <form className="search" onSubmit={submit} aria-label="Route search">
      <div className="route-fields">
        <div className="route-stops">
          <label className="field field--start">
            <span className="field-label">From</span>
            <input
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Town, address or lat,lng"
              maxLength={200}
              autoComplete="off"
            />
          </label>
          <label className="field field--end">
            <span className="field-label">To</span>
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Where you're headed"
              maxLength={200}
              autoComplete="off"
            />
          </label>
        </div>
        <button type="button" className="swap" onClick={swap} aria-label="Swap start and destination">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M7 4v14m0 0-3-3m3 3 3-3M17 20V6m0 0-3 3m3-3 3 3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div className="filters">
        <div className="rating" role="radiogroup" aria-labelledby="rating-label">
          <span id="rating-label" className="field-label">
            Minimum rating
          </span>
          <div className="chips">
            {RATINGS.map((r) => (
              <label key={r} className="chip">
                <input
                  type="radio"
                  name="min-rating"
                  value={r}
                  checked={minRating === r}
                  onChange={() => setMinRating(r)}
                  aria-label={`${r.toFixed(1)} and up`}
                />
                <span aria-hidden="true">{r.toFixed(1)}+</span>
              </label>
            ))}
          </div>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={openNow} onChange={(e) => setOpenNow(e.target.checked)} />
          <span>Open now</span>
        </label>
      </div>

      <button type="submit" className="primary" disabled={!ready}>
        {busy ? "Searching…" : "Find food"}
      </button>
    </form>
  );
}
