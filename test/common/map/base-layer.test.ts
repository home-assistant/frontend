import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LeafletModuleType } from "../../../src/common/map/base-layer";

// The token module is driven directly here, so a stale token and the one that
// replaces it can be played out without a WebSocket.
// Stands in for the instance the proxy runs on, which on Cast is not the host
// serving the page.
const INSTANCE_URL = vi.hoisted(() => "https://instance.local");
const tokenListeners = vi.hoisted(() => new Set<(token: string) => void>());
const refreshMapTilesToken = vi.hoisted(() => vi.fn());
vi.mock("../../../src/data/map_tiles", () => ({
  MAP_TILES_PATH: "/api/map_tiles",
  mapTilesUrl: (path: string) => `${INSTANCE_URL}${path}`,
  refreshMapTilesToken,
  subscribeMapTilesToken: (listener: (token: string) => void) => {
    tokenListeners.add(listener);
    return () => tokenListeners.delete(listener);
  },
}));
const emitToken = (token: string) =>
  tokenListeners.forEach((listener) => listener(token));

// What the build wrote out, which loadStyle fetches instead of building.
const COLORFUL = { palette: "colorful", shipped: "light" } as const;

const STYLE = {
  version: 8,
  sources: {},
  layers: [],
  sprite: [{ id: "base", url: "/static/map/sprites/base?v=abc12345" }],
};

const rasterHandlers: Record<string, () => void> = {};
const rasterLayer = {
  // Leaflet returns the layer from addTo, and the source chains off it.
  addTo: vi.fn(() => rasterLayer),
  redraw: vi.fn(),
  on: vi.fn((event: string, handler: () => void) => {
    rasterHandlers[event] = handler;
  }),
  options: {} as Record<string, unknown>,
};
const leaflet = {
  tileLayer: vi.fn(() => rasterLayer),
} as unknown as LeafletModuleType;

const TOKEN = "test-token";

const map = { on: vi.fn() } as any;

// Fresh per test: the WebGL2 probe and the worker URL are set once per module.
const baseLayer = () => import("../../../src/common/map/base-layer");

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  tokenListeners.clear();
  for (const event of Object.keys(rasterHandlers)) {
    delete rasterHandlers[event];
  }
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ text: async () => JSON.stringify(STYLE) }))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Picks the engine for every map, and jsdom has no WebGL2 to probe.
describe("supportsVectorMaps", () => {
  it("is true with a WebGL2 context, and releases the probe's context", async () => {
    const loseContext = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => ({ getExtension: () => ({ loseContext }) }) as any
    );

    expect((await baseLayer()).supportsVectorMaps()).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it("is false without a WebGL2 context", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

    expect((await baseLayer()).supportsVectorMaps()).toBe(false);
  });

  it("is false when creating the context throws", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => {
        throw new Error("blocked");
      }
    );

    expect((await baseLayer()).supportsVectorMaps()).toBe(false);
  });
});

describe("loadStyle", () => {
  const load = async () => (await baseLayer()).loadStyle(COLORFUL);

  it("makes the bundled sprite URL absolute against this page", async () => {
    const style = await load();

    expect(style.sprite).toEqual([
      {
        id: "base",
        url: `${location.origin}/static/map/sprites/base?v=abc12345`,
      },
    ]);
  });

  // A dashboard of maps asks for the same style at once. Each still needs its
  // own copy, because MapLibre mutates the style it is handed.
  it("fetches a style once while in flight, but hands out separate copies", async () => {
    let respond!: (value: unknown) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          respond = resolve;
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    const { loadStyle } = await baseLayer();
    const first = loadStyle(COLORFUL);
    const second = loadStyle(COLORFUL);
    respond({ text: async () => JSON.stringify(STYLE) });
    const [a, b] = await Promise.all([first, second]);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
  });

  it("keeps the bundled sprites in the demo, with tiles and glyphs upstream", async () => {
    vi.stubGlobal("__DEMO__", true);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        text: async () =>
          JSON.stringify({
            ...STYLE,
            glyphs: "/api/map_tiles/fonts/{fontstack}/{range}.pbf",
            sources: {
              osm: { type: "vector", url: "/api/map_tiles/tilejson.json" },
            },
          }),
      }))
    );

    const style = await load();

    expect(style.sprite).toEqual([
      {
        id: "base",
        url: `${location.origin}/static/map/sprites/base?v=abc12345`,
      },
    ]);
    expect(style.glyphs).toMatch(/^https:\/\/tiles\.versatiles\.org\//);
    expect((style.sources.osm as { url: string }).url).toMatch(
      /^https:\/\/vector\.openstreetmap\.org\//
    );
  });
});

// The worker is an entry of the build, and the build hands over its URL.
// Absolute, because on Cast the page is not served from the instance.
describe("ensureWorkerUrl", () => {
  it("points MapLibre at the built worker once", async () => {
    const setWorkerUrl = vi.fn();
    const { ensureWorkerUrl } = await baseLayer();

    ensureWorkerUrl(setWorkerUrl);
    ensureWorkerUrl(setWorkerUrl);

    expect(setWorkerUrl).toHaveBeenCalledOnce();
    expect(setWorkerUrl).toHaveBeenCalledWith(
      `${location.origin}/frontend_latest/maplibre-gl-worker.test.js`
    );
  });
});

describe("createRasterLayer", () => {
  it("loads raster tiles through core's proxy", async () => {
    (await baseLayer()).createRasterLayer(leaflet, map, TOKEN);

    expect(rasterLayer.addTo).toHaveBeenCalledWith(map);
    const [url, options = {}] = vi.mocked(leaflet.tileLayer).mock.calls[0];
    // Through core's proxy, which is what identifies Home Assistant upstream -
    // a browser can set neither a User-Agent nor a Referer.
    // Absolute, because on Cast this page is not served by the instance.
    expect(url).toBe(
      `${INSTANCE_URL}/api/map_tiles/raster/{z}/{x}/{y}.png?token={token}`
    );
    // Leaflet substitutes options into the template on every tile request, so
    // the token can be refreshed without recreating the layer.
    expect(url).toContain("token={token}");
    expect(options).toMatchObject({ token: TOKEN });
    // OSM serves no raster past 19, so the last level is scaled up instead.
    expect(options.maxNativeZoom).toBe(19);
    expect(options.maxZoom).toBeGreaterThan(19);
    // MapLibre takes its credit from the style's source; raster carries its own.
    expect(options.attribution).toContain("openstreetmap.org/copyright");
  });

  // The demo ships without a backend, so there is no proxy to fall back to.
  it("loads upstream raster in the demo, with a referrer", async () => {
    vi.stubGlobal("__DEMO__", true);
    (await baseLayer()).createRasterLayer(leaflet, map, undefined);

    const [url, options = {}] = vi.mocked(leaflet.tileLayer).mock.calls[0];
    expect(url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    // OSM refuses a browser that sends neither, and the demo page's meta
    // policy strips the referrer unless the tiles ask for it back.
    expect(options.referrerPolicy).toBe("origin");
  });

  // Nothing else on the raster path asks for a new token.
  it("asks for a new token when a raster tile is refused", async () => {
    (await baseLayer()).createRasterLayer(leaflet, map, TOKEN);

    rasterHandlers.tileerror();

    expect(refreshMapTilesToken).toHaveBeenCalled();
  });

  it("redraws the raster layer so refused tiles are asked for again", async () => {
    (await baseLayer()).createRasterLayer(leaflet, map, TOKEN);

    rasterHandlers.tileerror();
    emitToken("fresh-token");

    expect(rasterLayer.options.token).toBe("fresh-token");
    expect(rasterLayer.redraw).toHaveBeenCalled();
  });

  // Rotation happens every half hour regardless, and a redraw refetches every
  // tile on screen.
  it("leaves a raster layer that never failed alone on rotation", async () => {
    (await baseLayer()).createRasterLayer(leaflet, map, TOKEN);

    emitToken("fresh-token");

    expect(rasterLayer.options.token).toBe("fresh-token");
    expect(rasterLayer.redraw).not.toHaveBeenCalled();
  });
});
