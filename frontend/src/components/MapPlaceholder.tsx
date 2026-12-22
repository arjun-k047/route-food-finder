import { formatDistance, formatDuration } from "../format";
import type { Route } from "../types";

interface Props {
  route: Route | null;
}

/**
 * Stands in for the Google map until a browser key is configured.
 * Google's terms require a Google map whenever Places results are shown,
 * so this is replaced by the Maps JavaScript API before launch.
 */
export function MapPlaceholder({ route }: Props) {
  return (
    <section className="map" role="region" aria-label="Map">
      <p className="map-note">The Google map will appear here once a Maps key is configured.</p>
      {route && (
        <p className="route-summary">
          {formatDistance(route.distance_meters)} · {formatDuration(route.duration_seconds)}
        </p>
      )}
    </section>
  );
}
