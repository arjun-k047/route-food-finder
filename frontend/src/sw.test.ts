import { beforeEach, describe, expect, it, vi } from "vitest";
import swSource from "../public/sw.js?raw";

const ORIGIN = "https://app.example";

/** Runs public/sw.js against fake service worker globals. */
function loadWorker(network: (url: string) => Promise<Response>) {
  const listeners: Record<string, (event: any) => void> = {};
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      addAll: async (urls: string[]) => {
        for (const url of urls) store.set(url, await network(url));
      },
      put: async (key: string, res: Response) => void store.set(key, res),
      match: async (key: string) => store.get(key)?.clone(),
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (name: string, fn: (event: any) => void) => (listeners[name] = fn),
    skipWaiting: vi.fn(() => Promise.resolve()),
    clients: { claim: vi.fn(() => Promise.resolve()) },
  };
  const fetchFn = vi.fn((req: { url: string } | string) =>
    network(typeof req === "string" ? req : new URL(req.url).pathname),
  );
  new Function("self", "caches", "fetch", swSource)(self, caches, fetchFn);

  async function lifecycle(name: string) {
    let done: Promise<unknown> = Promise.resolve();
    listeners[name]({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  }

  async function request(path: string, init: { method?: string; mode?: string } = {}) {
    const url = path.startsWith("http") ? path : ORIGIN + path;
    let responded: Promise<Response> | undefined;
    listeners.fetch({
      request: { url, method: init.method ?? "GET", mode: init.mode ?? "cors" },
      respondWith: (p: Promise<Response>) => (responded = p),
    });
    return responded;
  }

  return { stores, fetchFn, lifecycle, request, self };
}


describe("service worker", () => {
  let net: (url: string) => Promise<Response>;
  beforeEach(() => {
    net = vi.fn(async (url: string) => new Response(`network ${url}`, { status: 200 }));
  });

  it("caches the app shell on install, and nothing else", async () => {
    const sw = loadWorker(net);
    await sw.lifecycle("install");
    const [name] = [...sw.stores.keys()];
    expect(name).toMatch(/^rff-shell-/);
    expect([...sw.stores.get(name)!.keys()].sort()).toEqual(
      ["/", "/icons/icon-192.png", "/icons/icon-512.png", "/manifest.webmanifest"].sort(),
    );
    expect(sw.self.skipWaiting).toHaveBeenCalled();
  });

  it.each([
    ["the API", "/api/search", "GET"],
    ["API config", "/api/config", "GET"],
    ["a POST", "/", "POST"],
    ["Google Maps", "https://maps.googleapis.com/maps/api/js?key=k", "GET"],
    ["map tiles", "https://maps.gstatic.com/tile.png", "GET"],
  ])("never handles %s", async (_label, path, method) => {
    const sw = loadWorker(net);
    expect(await sw.request(path, { method })).toBeUndefined();
  });

  it("serves fingerprinted assets from the cache after the first load", async () => {
    const sw = loadWorker(net);
    const first = await sw.request("/assets/index-abc123.js");
    expect(await first!.text()).toBe("network /assets/index-abc123.js");
    const second = await sw.request("/assets/index-abc123.js");
    expect(await second!.text()).toBe("network /assets/index-abc123.js");
    expect(sw.fetchFn).toHaveBeenCalledTimes(1);
  });

  it("loads pages from the network first and falls back to the cached shell offline", async () => {
    let online = true;
    const sw = loadWorker(async (url) => {
      if (!online) throw new TypeError("offline");
      return new Response(`page ${url}`, { status: 200 });
    });
    await sw.lifecycle("install");
    const fresh = await sw.request("/", { mode: "navigate" });
    expect(await fresh!.text()).toBe("page /");
    online = false;
    const offline = await sw.request("/?from=home", { mode: "navigate" });
    expect(await offline!.text()).toBe("page /");
  });

  it("removes caches from older versions on activate", async () => {
    const sw = loadWorker(net);
    sw.stores.set("rff-shell-old", new Map());
    sw.stores.set("someone-else", new Map());
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    const names = [...sw.stores.keys()];
    expect(names).not.toContain("rff-shell-old");
    expect(names).toContain("someone-else");
    expect(names.some((n) => n.startsWith("rff-shell-"))).toBe(true);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it("does not cache failed responses", async () => {
    const sw = loadWorker(async () => new Response("nope", { status: 404 }));
    await sw.request("/assets/missing.js");
    const again = await sw.request("/assets/missing.js");
    expect(again!.status).toBe(404);
    expect(sw.fetchFn).toHaveBeenCalledTimes(2);
  });
});
