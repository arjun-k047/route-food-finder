import type { Place } from "../types";

interface Props {
  places: Place[];
  attribution: string;
}

export function ResultsList({ places, attribution }: Props) {
  if (places.length === 0) {
    return <p className="empty">No restaurants matched these filters along this route.</p>;
  }
  return (
    <section className="results">
      <ul aria-label="Restaurants">
        {places.map((place, i) => (
          <li key={place.id}>
            <h3>
              <span className="pin" aria-hidden="true">{i + 1}</span> {place.name}
            </h3>
            <p className="rating">
              {place.rating?.toFixed(1)} ★
              {place.user_rating_count != null && (
                <> · {place.user_rating_count.toLocaleString("en-US")} reviews</>
              )}
              {place.open_now != null && <> · {place.open_now ? "Open now" : "Closed"}</>}
            </p>
            {place.address && <p className="address">{place.address}</p>}
            {place.google_maps_uri && (
              <a href={place.google_maps_uri} target="_blank" rel="noopener noreferrer">
                Open in Google Maps
              </a>
            )}
          </li>
        ))}
      </ul>
      <p className="attribution">Results from {attribution}</p>
    </section>
  );
}
