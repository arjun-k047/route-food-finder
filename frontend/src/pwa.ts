/** Registers the service worker that lets the app be installed and open offline. */
export function registerServiceWorker(
  nav: Navigator = navigator,
  win: Pick<Window, "addEventListener"> = window,
): boolean {
  if (!("serviceWorker" in nav)) return false;
  win.addEventListener("load", () => {
    nav.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // The app works without it; only installing and offline start need it.
    });
  });
  return true;
}
