import { useId, useState, type FormEvent } from "react";
import type { NearbyRequest, RadiusKm } from "../types";
import { Filters } from "./Filters";

interface Props {
  onSearch: (request: NearbyRequest) => void;
  busy: boolean;
}

const RADII: RadiusKm[] = [2, 5, 10];

export function NearbyForm({ onSearch, busy }: Props) {
  const [location, setLocation] = useState("");
  const [radius, setRadius] = useState<RadiusKm>(5);
  const [minRating, setMinRating] = useState(4);
  const [openNow, setOpenNow] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const radiusLabel = useId();

  const ready = location.trim() !== "" && !busy;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    onSearch({
      location: location.trim(),
      radius_km: radius,
      filters: { min_rating: minRating, open_now: openNow },
    });
  }

  function useMyLocation() {
    setLocateError(null);
    const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    const unavailable = () => {
      setLocating(false);
      setLocateError("Location is not available. Type a place instead.");
    };
    if (!geo) return unavailable();
    setLocating(true);
    geo.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setLocation(`${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`);
      },
      unavailable,
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <form className="search" onSubmit={submit} aria-label="Search around a place">
      <div className="place-field">
        <label className="field">
          <span className="field-label">Near</span>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Town, address or lat,lng"
            maxLength={200}
            autoComplete="off"
          />
        </label>
        <button
          type="button"
          className="swap locate"
          onClick={useMyLocation}
          disabled={locating}
          aria-label="Use my location"
          title="Use my location"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="12" cy="12" r="6.5" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
              <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
            </g>
          </svg>
        </button>
      </div>
      {locateError && (
        <p className="field-error" role="alert">
          {locateError}
        </p>
      )}

      <div className="rating" role="radiogroup" aria-labelledby={radiusLabel}>
        <span id={radiusLabel} className="field-label">
          Within
        </span>
        <div className="chips">
          {RADII.map((r) => (
            <label key={r} className="chip">
              <input
                type="radio"
                name="radius"
                value={r}
                checked={radius === r}
                onChange={() => setRadius(r)}
              />
              <span>{r} km</span>
            </label>
          ))}
        </div>
      </div>

      <Filters
        minRating={minRating}
        onMinRating={setMinRating}
        openNow={openNow}
        onOpenNow={setOpenNow}
      />

      <button type="submit" className="primary" disabled={!ready}>
        {busy ? "Searching…" : "Find food"}
      </button>
    </form>
  );
}
