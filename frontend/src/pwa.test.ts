import { describe, expect, it, vi } from "vitest";
import indexHtml from "../index.html?raw";
import manifestText from "../public/manifest.webmanifest?raw";
import { registerServiceWorker } from "./pwa";

const icons = import.meta.glob("../public/icons/*.png", { query: "?url", eager: true });
const manifest = JSON.parse(manifestText);

describe("web app manifest", () => {
  it("describes an installable standalone app in the dark theme", () => {
    expect(manifest.name).toBe("Route Food Finder");
    expect(manifest.short_name).toBe("Food Finder");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#23262B");
    expect(manifest.background_color).toBe("#23262B");
  });

  it("lists 192 and 512 pixel icons, including a maskable one, that exist", () => {
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      expect(icon.type).toBe("image/png");
      expect(Object.keys(icons)).toContain(`../public${icon.src}`);
    }
  });

  it("is linked from the page with a matching theme colour and touch icon", () => {
    expect(indexHtml).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(indexHtml).toContain('<meta name="theme-color" content="#23262B" />');
    expect(indexHtml).toMatch(/<link rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png" \/>/);
    expect(Object.keys(icons)).toContain("../public/icons/apple-touch-icon.png");
    expect(indexHtml).toContain("viewport-fit=cover");
  });
});

describe("registerServiceWorker", () => {
  it("registers /sw.js for the whole site once the page has loaded", () => {
    const register = vi.fn(() => Promise.resolve({}));
    const listeners: Record<string, () => void> = {};
    const win = { addEventListener: (name: string, fn: () => void) => (listeners[name] = fn) };
    expect(registerServiceWorker({ serviceWorker: { register } } as never, win as never)).toBe(true);
    expect(register).not.toHaveBeenCalled();
    listeners.load();
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
  });

  it("does nothing where service workers are not supported", () => {
    const win = { addEventListener: vi.fn() };
    expect(registerServiceWorker({} as never, win as never)).toBe(false);
    expect(win.addEventListener).not.toHaveBeenCalled();
  });
});
