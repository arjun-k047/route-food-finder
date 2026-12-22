import { useEffect, useRef, useState } from "react";
import { formatDistance, formatDuration } from "../format";
import { loadGoogleMaps } from "../mapsLoader";
import { decodePolyline } from "../polyline";
import type { Place, Route } from "../types";

interface Props {
  browserKey: string;
  route: Route | null;
  places: Place[];
  /** Injected in tests; defaults to the real script loader. */
  loader?: (key: string) => Promise<typeof google.maps>;
}

interface Loaded {
  ns: typeof google.maps;
  map: google.maps.Map;
}

const INITIAL_VIEW = { center: { lat: 20.6, lng: 78.9 }, zoom: 5 };

/**
 * Google map with the route and a pin per result. Google's terms require
 * Places results to be shown on a Google map; the map draws its own logo
 * and data attributions.
 */
export function RouteMap({ browserKey, route, places, loader = loadGoogleMaps }: Props) {
  const canvas = useRef<HTMLDivElement>(null);
  const overlays = useRef<{ setMap(map: null): void }[]>([]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!browserKey || !canvas.current) return;
    let cancelled = false;
    loader(browserKey)
      .then((ns) => {
        if (cancelled || !canvas.current) return;
        const map = new ns.Map(canvas.current, {
          ...INITIAL_VIEW,
          mapTypeControl: false,
          streetViewControl: false,
        });
        setLoaded({ ns, map });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [browserKey, loader]);

  useEffect(() => {
    if (!loaded) return;
    overlays.current.forEach((overlay) => overlay.setMap(null));
    overlays.current = [];
    if (!route) return;

    const { ns, map } = loaded;
    const path = decodePolyline(route.encoded_polyline);
    const bounds = new ns.LatLngBounds();
    path.forEach((point) => bounds.extend(point));
    overlays.current.push(
      new ns.Polyline({ path, map, strokeColor: "#1a73e8", strokeOpacity: 0.85, strokeWeight: 5 }),
    );

    places
      .filter((p) => p.latitude != null && p.longitude != null)
      .forEach((place, i) => {
        const position = { lat: place.latitude!, lng: place.longitude! };
        bounds.extend(position);
        overlays.current.push(
          new ns.Marker({ position, map, title: place.name, label: String(i + 1) }),
        );
      });

    if (path.length > 0) map.fitBounds(bounds, { top: 72, right: 40, bottom: 40, left: 40 });
  }, [loaded, route, places]);

  return (
    <section className="map" role="region" aria-label="Map">
      <div ref={canvas} className="map-canvas" />
      {(!browserKey || failed || route) && (
        <div className="map-overlay">
          {!browserKey && <p>The map is not configured on this server.</p>}
          {failed && <p>The map could not be loaded.</p>}
          {route && (
            <p className="route-summary">
              {formatDistance(route.distance_meters)} · {formatDuration(route.duration_seconds)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
