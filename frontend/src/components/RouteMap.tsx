import { useEffect, useRef, useState } from "react";
import { formatDistance, formatDuration } from "../format";
import { loadGoogleMaps } from "../mapsLoader";
import { decodePolyline, type LatLng } from "../polyline";
import type { Area, Place, Route } from "../types";

interface Props {
  browserKey: string;
  /** Map ID from Cloud console; required by Advanced Markers. */
  mapId?: string;
  route: Route | null;
  /** The circle searched in single-place mode. */
  area?: Area | null;
  places: Place[];
  /** Injected in tests; defaults to the real script loader. */
  loader?: (key: string) => Promise<typeof google.maps>;
}

interface Loaded {
  ns: typeof google.maps;
  map: google.maps.Map;
}

const INITIAL_VIEW = { center: { lat: 20.6, lng: 78.9 }, zoom: 5 };

/** Google's shared map ID for development. Set GOOGLE_MAPS_MAP_ID in production. */
const DEMO_MAP_ID = "DEMO_MAP_ID";

/** Start ring and destination dot, matching the From and To markers in the form. */
function endContent(kind: "start" | "finish" | "centre"): HTMLElement {
  const dot = document.createElement("div");
  dot.className = `route-end route-end--${kind}`;
  return dot;
}

/** A highway milestone: the same marker as the number beside each list entry. */
function pinContent(number: number): HTMLElement {
  const pin = document.createElement("div");
  pin.className = "milestone milestone--map";
  pin.textContent = String(number);
  return pin;
}

/**
 * Google map with the route and a pin per result. Google's terms require
 * Places results to be shown on a Google map; the map draws its own logo
 * and data attributions.
 */
export function RouteMap({
  browserKey,
  mapId = "",
  route,
  area = null,
  places,
  loader = loadGoogleMaps,
}: Props) {
  const canvas = useRef<HTMLDivElement>(null);
  const overlays = useRef<(() => void)[]>([]);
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
          mapId: mapId || DEMO_MAP_ID,
          colorScheme: "DARK" as google.maps.ColorScheme,
          mapTypeControl: false,
          streetViewControl: false,
        });
        setLoaded({ ns, map });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [browserKey, mapId, loader]);

  useEffect(() => {
    if (!loaded) return;
    overlays.current.forEach((remove) => remove());
    overlays.current = [];
    if (!route && !area) return;

    const { ns, map } = loaded;
    const path = route ? decodePolyline(route.encoded_polyline) : [];
    const bounds = new ns.LatLngBounds();
    path.forEach((point) => bounds.extend(point));
    if (route) {
      const line = new ns.Polyline({
        path,
        map,
        strokeColor: "#F2B630",
        strokeOpacity: 0.95,
        strokeWeight: 5,
      });
      overlays.current.push(() => line.setMap(null));
    }

    if (area) {
      const center = { lat: area.center.latitude, lng: area.center.longitude };
      const circle = new ns.Circle({
        map,
        center,
        radius: area.radius_km * 1000,
        strokeColor: "#F2B630",
        strokeOpacity: 0.8,
        strokeWeight: 2,
        fillColor: "#F2B630",
        fillOpacity: 0.06,
        clickable: false,
      });
      overlays.current.push(() => circle.setMap(null));
      const centre = new ns.marker.AdvancedMarkerElement({
        map,
        position: center,
        title: "Search centre",
        content: endContent("centre"),
      });
      overlays.current.push(() => {
        centre.map = null;
      });
      // Fit the whole circle: its north, south, east and west edges.
      const dLat = area.radius_km / 111.32;
      const dLng = dLat / Math.max(Math.cos((center.lat * Math.PI) / 180), 0.01);
      bounds.extend({ lat: center.lat + dLat, lng: center.lng });
      bounds.extend({ lat: center.lat - dLat, lng: center.lng });
      bounds.extend({ lat: center.lat, lng: center.lng + dLng });
      bounds.extend({ lat: center.lat, lng: center.lng - dLng });
    }

    if (path.length > 0) {
      const ends: [LatLng, "start" | "finish", string][] = [
        [path[0], "start", "Start"],
        [path[path.length - 1], "finish", "Destination"],
      ];
      for (const [position, kind, title] of ends) {
        const end = new ns.marker.AdvancedMarkerElement({
          map,
          position,
          title,
          content: endContent(kind),
        });
        overlays.current.push(() => {
          end.map = null;
        });
      }
    }

    places.forEach((place, i) => {
      if (place.latitude == null || place.longitude == null) return;
      const position = { lat: place.latitude, lng: place.longitude };
      bounds.extend(position);
      // Numbered by list position so each pin matches its entry in the results list.
      const marker = new ns.marker.AdvancedMarkerElement({
        map,
        position,
        title: place.name,
        content: pinContent(i + 1),
      });
      overlays.current.push(() => {
        marker.map = null;
      });
    });

    if (path.length > 0 || area) map.fitBounds(bounds, { top: 72, right: 40, bottom: 40, left: 40 });
  }, [loaded, route, area, places]);

  return (
    <section className="map" role="region" aria-label="Map">
      <div ref={canvas} className="map-canvas" />
      {(!browserKey || failed || route || area) && (
        <div className="map-overlay">
          {!browserKey && <p>The map is not configured on this server.</p>}
          {failed && <p>The map could not be loaded.</p>}
          {route && (
            <dl className="route-summary">
              <div>
                <dt>Distance</dt>
                <dd>{formatDistance(route.distance_meters)}</dd>
              </div>
              <div>
                <dt>Drive time</dt>
                <dd>{formatDuration(route.duration_seconds)}</dd>
              </div>
            </dl>
          )}
          {!route && area && (
            <dl className="route-summary">
              <div>
                <dt>Within</dt>
                <dd>{area.radius_km} km</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </section>
  );
}
