import type { Map as LeafletMap, TileLayerOptions } from "leaflet";
import type { setWorkerUrl, StyleSpecification } from "maplibre-gl";
import type { ResolvedMapStyle } from "./map-styles";
import {
  MAP_TILES_PATH,
  mapTilesUrl,
  refreshMapTilesToken,
  subscribeMapTilesToken,
} from "../../data/map_tiles";

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
export type LeafletModuleType = typeof import("leaflet");

// The default style, written out by build-scripts/gulp/map-assets.js; every
// other one is built in the browser. The attribution comes from the TileJSON,
// deliberately: it follows whoever serves the tiles.
const SHIPPED_STYLES = {
  light: `${__STATIC_PATH__}map/light.json`,
  dark: `${__STATIC_PATH__}map/dark.json`,
} as const;

// MapLibre needs WebGL2 even for raster, so the fallback stays a Leaflet layer.
// OSM serves no @2x variant.
const RASTER_TILE_URL = `${MAP_TILES_PATH}/raster/{z}/{x}/{y}.png?token={token}`;
// The demo has no proxy to go through. Upstream serves raster to a browser that
// identifies itself with a referrer, which the demo page's `same-origin` meta
// policy strips again unless the tiles ask for it back.
const DEMO_RASTER_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

// Browsers keep about 16 live WebGL contexts and drop the oldest, which a
// dashboard full of map cards hits. A transient loss is restored, hence a grace.
export const CONTEXT_RESTORE_GRACE = 2000;
export const RECOVERY_THROTTLE = 30000;

// On the map, not the layer: marker clustering throws without a maximum.
export const MAP_MIN_ZOOM = 1;
export const MAP_MAX_ZOOM = 20;
// OSM's raster stops at 19 and the proxy refuses higher, so Leaflet scales the
// last level up rather than asking for tiles that are not there.
const RASTER_MAX_NATIVE_ZOOM = 19;

// Leaflet substitutes any option into the URL template; its types do not.
type TokenTileLayerOptions = TileLayerOptions & { token?: string };

let webGL2Supported: boolean | undefined;

// Rules out older Android tablets, blocklisted drivers, and browsers without
// WebGL2 (Chrome before 56, Safari before 15).
export const supportsWebGL2 = (): boolean => {
  if (webGL2Supported === undefined) {
    try {
      const context = document.createElement("canvas").getContext("webgl2");
      webGL2Supported = Boolean(context);
      // Contexts are scarce; the probe must not keep one.
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webGL2Supported = false;
    }
  }
  return webGL2Supported;
};

// The one gate for MapLibre. Its worker is bundled per build target
// like the rest of it, so wherever the page runs, the worker runs too: the
// legacy floor (Chrome 67 / Safari 15.4) guarantees the BigInt literals MapLibre
// uses, which Babel cannot transpile.
export const supportsVectorMaps = (): boolean => supportsWebGL2();

// The demo has no core to proxy through. OSM sets CORS on its tiles but not on
// its glyphs, which is why those come from VersaTiles.
const DEMO_UPSTREAM = {
  tilejson: "https://vector.openstreetmap.org/shortbread_v1/tilejson.json",
  glyphs: "https://tiles.versatiles.org/assets/glyphs/{fontstack}/{range}.pbf",
};

const useDemoUpstream = (style: StyleSpecification): StyleSpecification => {
  style.glyphs = DEMO_UPSTREAM.glyphs;
  Object.values(style.sources).forEach((source) => {
    if ("url" in source) {
      source.url = DEMO_UPSTREAM.tilejson;
    }
  });
  return style;
};

// The origin that serves the frontend's files: the page, except for the demo
// embed on another site
const filesBase = () => new URL(__STATIC_PATH__, location.href);

// MapLibre rejects a relative sprite URL
const absoluteSprite = (url: string) => new URL(url, filesBase()).href;

// Shared only while in flight, or a style that failed once would never be
// fetched again. Text rather than a parsed style: MapLibre mutates what it
// is handed.
const pendingStyles = new Map<string, Promise<string>>();

const fetchStyle = (url: string): Promise<string> => {
  let pending = pendingStyles.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => response.text())
      .finally(() => pendingStyles.delete(url));
    pendingStyles.set(url, pending);
  }
  return pending;
};

export const loadStyle = async (
  mapStyle: ResolvedMapStyle
): Promise<StyleSpecification> => {
  const shipped = mapStyle.shipped && SHIPPED_STYLES[mapStyle.shipped];

  // Anything that does not ship is built here, from the same builder: its own
  // chunk, so a map on the default style never downloads it.
  const style: StyleSpecification = shipped
    ? JSON.parse(await fetchStyle(shipped))
    : await (
        await import("./build-map-style")
      ).buildMapStyle(
        mapStyle.palette,
        mapStyle.options ?? {},
        mapStyle.styleOptions
      );

  if (typeof style.sprite === "string") {
    style.sprite = absoluteSprite(style.sprite);
  } else if (Array.isArray(style.sprite)) {
    style.sprite = style.sprite.map((sprite) => ({
      ...sprite,
      url: absoluteSprite(sprite.url),
    }));
  }
  return __DEMO__ ? useDemoUpstream(style) : style;
};

// Global to MapLibre; set once before the first map is created. Absolute,
// because on Cast the page is not served from the instance. The URL comes
// from the build: the worker is an entry of its own, next to the app. MapLibre
// starts a worker from another origin itself.
let workerUrlSet = false;
export const ensureWorkerUrl = (setUrl: typeof setWorkerUrl) => {
  if (workerUrlSet) {
    return;
  }
  workerUrlSet = true;
  setUrl(new URL(__MAPLIBRE_WORKER_URL__, filesBase()).href);
};

// The Leaflet engine's base layer, for browsers without WebGL2 and after
// MapLibre fails
export const createRasterLayer = (
  leaflet: LeafletModuleType,
  map: LeafletMap,
  token: string | undefined
): void => {
  const layer = leaflet
    .tileLayer(__DEMO__ ? DEMO_RASTER_TILE_URL : mapTilesUrl(RASTER_TILE_URL), {
      attribution: OSM_ATTRIBUTION,
      maxZoom: MAP_MAX_ZOOM,
      maxNativeZoom: RASTER_MAX_NATIVE_ZOOM,
      referrerPolicy: __DEMO__ ? "origin" : undefined,
      // Leaflet throws on an undefined template variable, so no token means an
      // empty one: the tiles 403 and the markers still draw.
      token: token ?? "",
    } as TokenTileLayerOptions)
    .addTo(map);

  // The only sign this path gets that its token is stale. Throttled, or a
  // tile missing for another reason asks on every pan.
  let refused = false;
  let lastRecovery = 0;
  layer.on("tileerror", () => {
    refused = true;
    if (Date.now() - lastRecovery < RECOVERY_THROTTLE) {
      return;
    }
    lastRecovery = Date.now();
    refreshMapTilesToken();
  });

  // Substituted per request, so later tiles pick up a new token by
  // themselves. Only the ones already cached as failures need a redraw.
  const unsubscribe = subscribeMapTilesToken((newToken) => {
    (layer.options as TokenTileLayerOptions).token = newToken;
    if (refused) {
      refused = false;
      layer.redraw();
    }
  });
  map.on("unload", unsubscribe);
};
