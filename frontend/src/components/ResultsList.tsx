import type { Place } from "../types";

interface Props {
  places: Place[];
  attribution: string;
  minRating: number;
  openNow: boolean;
  /** Where the search looked, e.g. "along this route" or "within 5 km". */
  scope?: string;
  /** Suggestion when the filters are already as loose as they go. */
  widen?: string;
}

function hint(minRating: number, openNow: boolean, widen: string): string {
  if (minRating > 3.5) return openNow ? "Try 3.5 and up, or turn off Open now." : "Try 3.5 and up.";
  if (openNow) return "Try turning off Open now.";
  return widen;
}

export function ResultsList({
  places,
  attribution,
  minRating,
  openNow,
  scope = "along this route",
  widen = "Try a different destination or a longer stretch of road.",
}: Props) {
  if (places.length === 0) {
    return (
      <div className="notice">
        <p className="notice-title">
          No restaurants rated {minRating.toFixed(1)} or higher {scope}.
        </p>
        <p>{hint(minRating, openNow, widen)}</p>
      </div>
    );
  }
  return (
    <section className="results">
      <ul aria-label="Restaurants">
        {places.map((place, i) => (
          <li key={place.id} className="place">
            <span className="milestone">{i + 1}</span>
            <div className="place-body">
              <h3>{place.name}</h3>
              <p className="place-meta">
                {place.rating != null && (
                  <span className="stars">
                    <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
                      <path
                        d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"
                        fill="currentColor"
                      />
                    </svg>
                    {place.rating.toFixed(1)}
                  </span>
                )}
                {place.user_rating_count != null && (
                  <span>{place.user_rating_count.toLocaleString("en-US")} reviews</span>
                )}
                {place.open_now != null && (
                  <span className={place.open_now ? "is-open" : "is-closed"}>
                    {place.open_now ? "Open now" : "Closed"}
                  </span>
                )}
              </p>
              {place.reason && <p className="reason">{place.reason}</p>}
              {place.address && <p className="address">{place.address}</p>}
              {place.google_maps_uri && (
                <a href={place.google_maps_uri} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="attribution">Results from {attribution}</p>
    </section>
  );
}
