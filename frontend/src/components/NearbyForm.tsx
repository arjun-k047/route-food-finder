import { useId, useState, type FormEvent } from "react";
import type { NearbyRequest, RadiusKm } from "../types";
import { useMyLocation } from "../geolocation";
import { Filters } from "./Filters";
import { LocateButton } from "./LocateButton";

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
  const { locate, locating, error: locateError } = useMyLocation(setLocation);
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
        <LocateButton onClick={locate} busy={locating} />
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
