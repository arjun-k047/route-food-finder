import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadGoogleMaps, resetGoogleMapsLoader } from "./mapsLoader";

function script(): HTMLScriptElement | null {
  return document.head.querySelector("script[data-google-maps]");
}

beforeEach(() => resetGoogleMapsLoader());
afterEach(() => {
  script()?.remove();
  delete (window as { google?: unknown }).google;
});

describe("loadGoogleMaps", () => {
  it("adds one HTTPS script tag with the key and async loading", () => {
    void loadGoogleMaps("browser key&x");
    const tag = script()!;
    const url = new URL(tag.src);
    expect(url.origin).toBe("https://maps.googleapis.com");
    expect(url.pathname).toBe("/maps/api/js");
    expect(url.searchParams.get("key")).toBe("browser key&x");
    expect(url.searchParams.get("loading")).toBe("async");
    expect(url.searchParams.get("callback")).toBeTruthy();
    expect(tag.async).toBe(true);
  });

  it("resolves with google.maps once the callback fires", async () => {
    const promise = loadGoogleMaps("k");
    const fake = { Map: class {} };
    (window as { google?: unknown }).google = { maps: fake };
    const callback = new URL(script()!.src).searchParams.get("callback")!;
    (window as unknown as Record<string, () => void>)[callback]();
    await expect(promise).resolves.toBe(fake);
  });

  it("reuses the same promise and script on later calls", () => {
    const first = loadGoogleMaps("k");
    const second = loadGoogleMaps("k");
    expect(second).toBe(first);
    expect(document.head.querySelectorAll("script[data-google-maps]")).toHaveLength(1);
  });

  it("rejects when the script fails to load", async () => {
    const promise = loadGoogleMaps("k");
    script()!.dispatchEvent(new Event("error"));
    await expect(promise).rejects.toThrow("Google Maps failed to load");
  });

  it("rejects when Google reports an authentication failure", async () => {
    const promise = loadGoogleMaps("k");
    (window as unknown as Record<string, () => void>).gm_authFailure();
    await expect(promise).rejects.toThrow("Google Maps rejected the key");
  });
});
