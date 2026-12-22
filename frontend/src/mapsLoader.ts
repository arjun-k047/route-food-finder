/**
 * Loads the Maps JavaScript API once, over HTTPS, with the runtime browser key.
 * The key comes from /api/config, so it is never part of the build or the repo.
 */

const CALLBACK = "__routeFoodFinderMapsReady";

type MapsWindow = Window & {
  google?: { maps: typeof google.maps };
  gm_authFailure?: () => void;
  [CALLBACK]?: () => void;
};

let pending: Promise<typeof google.maps> | null = null;

export function resetGoogleMapsLoader(): void {
  pending = null;
}

export function loadGoogleMaps(key: string): Promise<typeof google.maps> {
  if (pending) return pending;
  const w = window as MapsWindow;

  pending = new Promise((resolve, reject) => {
    w[CALLBACK] = () => {
      const maps = w.google!.maps;
      if (typeof maps.importLibrary !== "function") return resolve(maps);
      Promise.all([maps.importLibrary("maps"), maps.importLibrary("marker")])
        .then(() => resolve(maps))
        .catch(() => reject(new Error("Google Maps failed to load")));
    };
    w.gm_authFailure = () => reject(new Error("Google Maps rejected the key"));

    const url = new URL("https://maps.googleapis.com/maps/api/js");
    url.searchParams.set("key", key);
    url.searchParams.set("v", "weekly");
    url.searchParams.set("loading", "async");
    url.searchParams.set("callback", CALLBACK);

    const script = document.createElement("script");
    script.src = url.toString();
    script.async = true;
    script.dataset.googleMaps = "true";
    script.onerror = () => {
      pending = null;
      script.remove();
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(script);
  });
  return pending;
}
