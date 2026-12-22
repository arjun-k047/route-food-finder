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

  return (
    <form className="search-form" onSubmit={submit} aria-label="Route search">
      <label>
        From
        <input
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
          placeholder="Starting point or lat,lng"
          maxLength={200}
          autoComplete="off"
        />
      </label>
      <label>
        To
        <input
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="Destination"
          maxLength={200}
          autoComplete="off"
        />
      </label>
      <label>
        Minimum rating
        <select value={minRating} onChange={(e) => setMinRating(Number(e.target.value))}>
          {RATINGS.map((r) => (
            <option key={r} value={r}>
              {r.toFixed(1)}+
            </option>
          ))}
        </select>
      </label>
      <label className="checkbox">
        <input type="checkbox" checked={openNow} onChange={(e) => setOpenNow(e.target.checked)} />
        Open now
      </label>
      <button type="submit" disabled={!ready}>
        {busy ? "Searching…" : "Find food"}
      </button>
    </form>
  );
}
