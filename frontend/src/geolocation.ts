import { useState } from "react";

const UNAVAILABLE = "Location is not available. Type a place instead.";

/**
 * Reads the device location only when the person taps the button, and hands
 * it back as "lat,lng" text the API accepts.
 */
export function useMyLocation(onLocated: (latLng: string) => void) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function locate() {
    setError(null);
    const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    if (!geo) {
      setError(UNAVAILABLE);
      return;
    }
    setLocating(true);
    geo.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        onLocated(`${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`);
      },
      () => {
        setLocating(false);
        setError(UNAVAILABLE);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  return { locate, locating, error };
}
