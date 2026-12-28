import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTEXT_RESTORE_GRACE } from "../../../src/common/map/base-layer";
import {
  circleBoundsPoints,
  distanceMeters,
  pointEastOf,
} from "../../../src/common/map/map-engine";
import {
  CLUSTER_REBUILD_DELAY,
  MapLibreMapEngine,
} from "../../../src/common/map/engines/maplibre-map-engine";
import type {
  MapEngineEvents,
  MapLatLng,
  MapMarkerHandle,
} from "../../../src/common/map/map-engine";

// The MapLibre engine cannot run in jsdom (no WebGL2), so maplibre-gl is
// replaced by a fake map that models the parts the engine depends on: the
// style lifecycle (a swap leaves the style unloaded until it loads), sources
// and layers, screen projection for clustering, and WebGL context events.

type Listener = (ev?: any) => void;

const fakes = vi.hoisted(() => {
  const baseStyle = (): StyleSpecification => ({
    version: 8,
    sources: {},
    layers: [
      { id: "land", type: "background" },
      { id: "labels", type: "symbol", source: "osm", "source-layer": "place" },
    ],
  });

  class FakeMarker {
    static all: FakeMarker[] = [];

    lngLat?: [number, number];

    options: any;

    onMap = false;

    handlers: Record<string, Listener[]> = {};

    constructor(options: any) {
      this.options = options;
    }

    fire(type: string) {
      (this.handlers[type] ?? []).forEach((handler) => handler());
    }

    setLngLat(lngLat: [number, number]) {
      this.lngLat = lngLat;
      return this;
    }

    getLngLat() {
      return { lng: this.lngLat![0], lat: this.lngLat![1] };
    }

    addTo() {
      this.onMap = true;
      FakeMarker.all.push(this);
      const element = this.options.element as HTMLElement;
      element.classList.add(
        "maplibregl-marker",
        "maplibregl-marker-anchor-center"
      );
      element.style.transform = "translate(10px, 10px)";
      document.body.appendChild(element);
      return this;
    }

    remove() {
      this.onMap = false;
      const index = FakeMarker.all.indexOf(this);
      if (index !== -1) {
        FakeMarker.all.splice(index, 1);
      }
      (this.options.element as HTMLElement).remove();
      return this;
    }

    getElement() {
      return this.options.element as HTMLElement;
    }

    on(type: string, handler: Listener) {
      (this.handlers[type] ??= []).push(handler);
      return this;
    }
  }

  class FakePopup {
    setLngLat() {
      return this;
    }

    setHTML() {
      return this;
    }

    addTo() {
      return this;
    }

    remove() {
      return this;
    }
  }

  class FakeAttributionControl {
    static all: FakeAttributionControl[] = [];

    element?: HTMLElement;

    constructor(public options: { compact?: boolean }) {
      FakeAttributionControl.all.push(this);
    }

    onAdd() {
      const element = document.createElement("details");
      element.className = "maplibregl-ctrl maplibregl-ctrl-attrib";
      const button = document.createElement("summary");
      button.className = "maplibregl-ctrl-attrib-button";
      button.addEventListener("click", () =>
        element.classList.toggle("maplibregl-compact-show")
      );
      element.append(button);
      if (this.options.compact) {
        element.classList.add("maplibregl-compact", "maplibregl-compact-show");
      }
      this.element = element;
      return element;
    }

    onRemove() {
      this.element?.remove();
    }
  }

  class FakeMap {
    static instances: FakeMap[] = [];

    /** Whether new maps start with their style loaded */
    static startLoaded = true;

    /** Makes the next setStyle call throw, like an invalid style would */
    static failNextSetStyle = false;

    style: StyleSpecification;

    styleLoaded: boolean;

    listeners: Record<string, { layer?: string; handler: Listener }[]> = {};

    fitBounds = vi.fn();

    // A fit towards the members lands at the maximum zoom
    cameraForBounds = vi.fn(() => ({ zoom: this.getMaxZoom() }));

    easeTo = vi.fn();

    flyTo = vi.fn();

    jumpTo = vi.fn();

    resize = vi.fn(() => {
      this.fire("movestart");
      this.fire("move");
      this.fire("moveend");
    });

    remove = vi.fn();

    addControl = vi.fn((control: { onAdd?: () => HTMLElement }) => {
      const element = control.onAdd?.();
      if (element) {
        this._container.append(element);
      }
    });

    removeControl = vi.fn((control: { onRemove?: () => void }) =>
      control.onRemove?.()
    );

    setStyle = vi.fn(
      (
        style: StyleSpecification,
        options?: {
          transformStyle?: (
            previous: StyleSpecification | undefined,
            next: StyleSpecification
          ) => StyleSpecification;
        }
      ) => {
        if (FakeMap.failNextSetStyle) {
          FakeMap.failNextSetStyle = false;
          throw new Error("Invalid style");
        }
        // MapLibre hands over the current style only once it has loaded
        this.style = options?.transformStyle
          ? options.transformStyle(
              this.styleLoaded ? this.style : undefined,
              style
            )
          : style;
        // A rebuilt style is unloaded until the next frame
        this.styleLoaded = false;
      }
    );

    touchZoomRotate = { disableRotation: vi.fn() };

    keyboard = { disableRotation: vi.fn() };

    scrollZoom = { setWheelZoomRate: vi.fn() };

    private _container: HTMLElement;

    constructor(options: {
      container: HTMLElement;
      style: StyleSpecification;
    }) {
      this._container = options.container;
      this.style = options.style;
      this.styleLoaded = FakeMap.startLoaded;
      FakeMap.instances.push(this);
    }

    /** The style finished loading, as MapLibre reports a frame later */
    loadStyle() {
      this.styleLoaded = true;
      this.fire("style.load");
      this.fire("styledata");
    }

    on(type: string, layerOrHandler: string | Listener, handler?: Listener) {
      const entry =
        typeof layerOrHandler === "string"
          ? { layer: layerOrHandler, handler: handler! }
          : { handler: layerOrHandler };
      (this.listeners[type] ??= []).push(entry);
      return this;
    }

    once(type: string, handler: Listener) {
      const wrapped: Listener = (ev) => {
        this.off(type, wrapped);
        handler(ev);
      };
      return this.on(type, wrapped);
    }

    off(type: string, layerOrHandler: string | Listener, handler?: Listener) {
      const target =
        typeof layerOrHandler === "string" ? handler : layerOrHandler;
      this.listeners[type] = (this.listeners[type] ?? []).filter(
        (entry) => entry.handler !== target
      );
      return this;
    }

    fire(type: string, ev: any = {}) {
      [...(this.listeners[type] ?? [])].forEach((entry) => entry.handler(ev));
    }

    isStyleLoaded() {
      return this.styleLoaded;
    }

    // Like MapLibre: Style.serialize() returns undefined until the style has
    // loaded, and getStyle() is that serialization
    getStyle() {
      return this.styleLoaded ? this.style : undefined;
    }

    private _assertLoaded() {
      if (!this.styleLoaded) {
        throw new Error("Style is not done loading");
      }
    }

    addSource(id: string, source: any) {
      this._assertLoaded();
      this.style.sources[id] = source;
    }

    // A live source updates the spec it was created from, as MapLibre's does
    getSource(id: string) {
      const spec = this.style.sources[id] as { data?: unknown } | undefined;
      return spec
        ? {
            ...spec,
            setData: (data: unknown) => {
              spec.data = data;
            },
          }
        : undefined;
    }

    removeSource(id: string) {
      this._assertLoaded();
      delete this.style.sources[id];
    }

    addLayer(layer: LayerSpecification, beforeId?: string) {
      this._assertLoaded();
      const index = beforeId
        ? this.style.layers.findIndex((candidate) => candidate.id === beforeId)
        : -1;
      this.style.layers.splice(
        index === -1 ? this.style.layers.length : index,
        0,
        layer
      );
    }

    getLayer(id: string) {
      return this.style.layers.find((layer) => layer.id === id);
    }

    removeLayer(id: string) {
      this._assertLoaded();
      this.style.layers = this.style.layers.filter((layer) => layer.id !== id);
    }

    // 0.001 degrees is 10 screen pixels
    project([lng, lat]: [number, number]) {
      return { x: lng * 10000, y: -lat * 10000 };
    }

    zoom = 12;

    getZoom() {
      return this.zoom;
    }

    getMaxZoom() {
      return 19;
    }

    getContainer() {
      return this._container;
    }

    getCanvas() {
      return { style: {} as CSSStyleDeclaration };
    }

    getBounds() {
      return {
        contains: (_lngLat: [number, number]) => true,
        getCenter: () => ({ lng: 4, lat: 52 }),
      };
    }

    getCenter() {
      return { lng: 4, lat: 52 };
    }

    queryRenderedFeatures() {
      return [];
    }
  }

  return { baseStyle, FakeMap, FakeMarker, FakePopup, FakeAttributionControl };
});

vi.mock("maplibre-gl", () => ({
  Map: fakes.FakeMap,
  Marker: fakes.FakeMarker,
  Popup: fakes.FakePopup,
  AttributionControl: fakes.FakeAttributionControl,
  NavigationControl: vi.fn(),
  ScaleControl: vi.fn(),
  setWorkerUrl: vi.fn(),
}));

const loadStyle = vi.hoisted(() => vi.fn());
vi.mock("../../../src/common/map/base-layer", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadStyle,
  ensureWorkerUrl: vi.fn(),
}));

const tokenListeners = vi.hoisted(() => new Set<(token: string) => void>());
const refreshMapTilesToken = vi.hoisted(() => vi.fn());
vi.mock("../../../src/data/map_tiles", () => ({
  MAP_TILES_PATH: "/api/map_tiles",
  mapTilesUrl: (path: string) => path,
  withMapTilesToken: (url: string) => ({ url }),
  refreshMapTilesToken,
  subscribeMapTilesToken: (listener: (token: string) => void) => {
    tokenListeners.add(listener);
    return () => tokenListeners.delete(listener);
  },
}));

const fakeMap = fakes.FakeMap;
const fakeMarker = fakes.FakeMarker;
const { baseStyle } = fakes;

const flush = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

const fakeAttribution = fakes.FakeAttributionControl;

const viewport = {
  matches: false,
  listeners: new Set<Listener>(),
  addEventListener: (_type: string, listener: Listener) => {
    viewport.listeners.add(listener);
  },
  removeEventListener: (_type: string, listener: Listener) => {
    viewport.listeners.delete(listener);
  },
};

const createEngine = async (events: Partial<MapEngineEvents> = {}) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const engine = new MapLibreMapEngine();
  const ready = engine.init(container, {
    center: [52, 4],
    zoom: 13,
    mapStyle: { palette: "colorful" as const },
    zoomControlPosition: "topleft",
    events,
  });
  await vi.waitUntil(() => fakeMap.instances.length > 0);
  const map = fakeMap.instances[fakeMap.instances.length - 1];
  return { engine, map, ready };
};

const customSourceIds = (map: InstanceType<typeof fakeMap>) =>
  Object.keys(map.style.sources).filter((id) => id.startsWith("ha-"));

const layerIds = (map: InstanceType<typeof fakeMap>) =>
  map.style.layers.map((layer) => layer.id);

describe("MapLibreMapEngine", () => {
  beforeEach(() => {
    fakeMap.instances.length = 0;
    fakeMap.startLoaded = true;
    fakeMap.failNextSetStyle = false;
    fakeMarker.all.length = 0;
    fakeAttribution.all.length = 0;
    viewport.matches = false;
    viewport.listeners.clear();
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => viewport)
    );
    tokenListeners.clear();
    refreshMapTilesToken.mockClear();
    loadStyle.mockReset();
    loadStyle.mockImplementation(async () => baseStyle());
  });

  describe("attribution", () => {
    const attribution = (map: InstanceType<typeof fakeMap>) =>
      map.getContainer().querySelector(".maplibregl-ctrl-attrib")!;
    const shown = (map: InstanceType<typeof fakeMap>) =>
      attribution(map).classList.contains("maplibregl-compact-show");

    const narrowWithFakeTimers = async () => {
      const created = await createEngine();
      await created.ready;
      vi.useFakeTimers();
      viewport.matches = true;
      viewport.listeners.forEach((listener) => listener());
      return created.map;
    };

    it("collapses the opened compact attribution by itself", async () => {
      const map = await narrowWithFakeTimers();
      expect(shown(map)).toBe(true);

      vi.advanceTimersByTime(4999);
      expect(shown(map)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(shown(map)).toBe(false);
    });

    it("leaves an attribution the user opened alone", async () => {
      const map = await narrowWithFakeTimers();
      vi.advanceTimersByTime(5000);
      expect(shown(map)).toBe(false);

      attribution(map)
        .querySelector<HTMLElement>(".maplibregl-ctrl-attrib-button")!
        .click();
      await Promise.resolve();
      expect(shown(map)).toBe(true);
      vi.advanceTimersByTime(5000);
      expect(shown(map)).toBe(true);
    });

    it("forces a compact attribution on a narrow viewport only", async () => {
      const { map, ready } = await createEngine();
      await ready;
      expect(fakeAttribution.all).toHaveLength(1);
      expect(fakeAttribution.all[0].options.compact).toBeUndefined();

      viewport.matches = true;
      viewport.listeners.forEach((listener) => listener());
      expect(map.removeControl).toHaveBeenCalledWith(fakeAttribution.all[0]);
      expect(fakeAttribution.all).toHaveLength(2);
      expect(fakeAttribution.all[1].options.compact).toBe(true);
      expect(attribution(map)).toBe(fakeAttribution.all[1].element);
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("style lifecycle", () => {
    it("waits for the initial style before resolving init", async () => {
      fakeMap.startLoaded = false;
      const { map, ready } = await createEngine();
      let resolved = false;
      ready.then(() => {
        resolved = true;
      });

      await flush();
      expect(resolved).toBe(false);
      map.loadStyle();
      await ready;
      expect(resolved).toBe(true);
    });

    it("settles a pending init when destroyed", async () => {
      fakeMap.startLoaded = false;
      const { engine, ready } = await createEngine();
      let resolved = false;
      ready.then(() => {
        resolved = true;
      });

      await flush();
      expect(resolved).toBe(false);
      engine.destroy();
      await ready;
      expect(resolved).toBe(true);
    });

    it("queues sources and layers while a swapped style is loading", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      expect(map.setStyle).toHaveBeenCalledOnce();
      expect(map.isStyleLoaded()).toBe(false);

      // Adding to an unloaded style would throw; the engine must hold it
      const circle = engine.addCircle([52, 4], { radius: 100, color: "red" });
      expect(customSourceIds(map)).toHaveLength(0);

      map.loadStyle();
      expect(customSourceIds(map)).toHaveLength(1);
      expect(layerIds(map)).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/-fill$/),
          expect.stringMatching(/-line$/),
        ])
      );

      circle.remove();
      expect(customSourceIds(map)).toHaveLength(0);
    });

    it("carries its own sources and layers over a style swap, under the labels", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      engine.addCircle([52, 4], { radius: 100, color: "red" });
      const customLayers = layerIds(map).filter((id) => id.startsWith("ha-"));
      expect(customLayers).toHaveLength(2);

      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      map.loadStyle();

      // The new style is a fresh copy from loadStyle; the circle survived it
      expect(customSourceIds(map)).toHaveLength(1);
      const ids = layerIds(map);
      for (const id of customLayers) {
        expect(ids.indexOf(id)).toBeGreaterThan(ids.indexOf("land"));
        expect(ids.indexOf(id)).toBeLessThan(ids.indexOf("labels"));
      }
    });

    it("keeps its sources and layers when a swap arrives while another is loading", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      engine.addCircle([52, 4], { radius: 100, color: "red" });

      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      // The dark style has not loaded, so this swap sees no previous style
      engine.setMapStyle({ palette: "colorful" });
      await flush();
      expect(map.setStyle).toHaveBeenCalledTimes(2);

      map.loadStyle();
      expect(customSourceIds(map)).toHaveLength(1);
      expect(layerIds(map).filter((id) => id.startsWith("ha-"))).toHaveLength(
        2
      );
    });

    it("does not swap twice for the same mode, and retries after a failed swap", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      expect(loadStyle).toHaveBeenCalledTimes(1);

      engine.setMapStyle({ palette: "colorful" });
      await flush();
      expect(loadStyle).toHaveBeenCalledTimes(1);

      // The dark style fails to fetch: the map stays light and dark can be
      // requested again
      loadStyle.mockRejectedValueOnce(new Error("offline"));
      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      expect(map.setStyle).not.toHaveBeenCalled();

      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      expect(loadStyle).toHaveBeenCalledTimes(3);
      expect(map.setStyle).toHaveBeenCalledOnce();
    });

    it("does not record a mode whose style could not be applied", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      fakeMap.failNextSetStyle = true;
      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      expect(map.setStyle).toHaveBeenCalledOnce();
      expect(map.isStyleLoaded()).toBe(true);

      // Dark was not applied, so asking for it again applies it
      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      expect(map.setStyle).toHaveBeenCalledTimes(2);
      expect(map.isStyleLoaded()).toBe(false);
    });

    it("applies the style again once a refused token is replaced", async () => {
      const { map, ready } = await createEngine();
      await ready;

      map.fire("error", { error: { status: 403 } });
      expect(refreshMapTilesToken).toHaveBeenCalledOnce();
      expect(loadStyle).toHaveBeenCalledTimes(1);

      tokenListeners.forEach((listener) => listener("new-token"));
      await flush();
      expect(loadStyle).toHaveBeenCalledTimes(2);
      expect(map.setStyle).toHaveBeenCalledOnce();
    });
  });

  describe("WebGL context loss", () => {
    it("reports a fatal failure when a lost context is not restored in time", async () => {
      vi.useFakeTimers();
      const fatal = vi.fn();
      const { map, ready } = await createEngine({ fatal });
      await ready;

      map.fire("webglcontextlost");
      vi.advanceTimersByTime(CONTEXT_RESTORE_GRACE - 1);
      expect(fatal).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(fatal).toHaveBeenCalledOnce();
    });

    it("stays on the engine when the context comes back within the grace period", async () => {
      vi.useFakeTimers();
      const fatal = vi.fn();
      const { map, ready } = await createEngine({ fatal });
      await ready;

      map.fire("webglcontextlost");
      vi.advanceTimersByTime(CONTEXT_RESTORE_GRACE / 2);
      map.fire("webglcontextrestored");
      vi.advanceTimersByTime(CONTEXT_RESTORE_GRACE);
      expect(fatal).not.toHaveBeenCalled();
    });

    it("does not report a failure after being destroyed", async () => {
      vi.useFakeTimers();
      const fatal = vi.fn();
      const { engine, map, ready } = await createEngine({ fatal });
      await ready;

      map.fire("webglcontextlost");
      engine.destroy();
      vi.advanceTimersByTime(CONTEXT_RESTORE_GRACE);
      expect(fatal).not.toHaveBeenCalled();
      expect(map.remove).toHaveBeenCalledOnce();
    });
  });

  describe("camera events", () => {
    it("does not report a resize as the map moving", async () => {
      const moveStart = vi.fn();
      const { engine, map, ready } = await createEngine({ moveStart });
      await ready;

      engine.invalidateSize();
      expect(map.resize).toHaveBeenCalledOnce();
      expect(moveStart).not.toHaveBeenCalled();

      map.fire("movestart");
      expect(moveStart).toHaveBeenCalledOnce();
    });

    it("reports the map drawn on its first load only", async () => {
      const drawn = vi.fn();
      const { map, ready } = await createEngine({ drawn });
      await ready;
      expect(drawn).not.toHaveBeenCalled();

      map.fire("load");
      map.fire("load");
      expect(drawn).toHaveBeenCalledOnce();
    });
  });

  describe("containsLocation", () => {
    // MapLibre's LngLatBounds compares longitudes literally
    const literalBounds = (
      west: number,
      east: number,
      south: number,
      north: number
    ) => ({
      contains: ([lng, lat]: [number, number]) =>
        lng >= west && lng <= east && lat >= south && lat <= north,
      getCenter: () => ({ lng: (west + east) / 2, lat: (south + north) / 2 }),
    });

    it("finds a location across the antimeridian on the world copy in view", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      // A view fitted across ±180°: MapLibre reports its bounds unwrapped and
      // compares longitudes literally
      map.getCenter = () => ({ lng: 176.6, lat: 60 });
      map.getBounds = () => literalBounds(150, 203, 45, 75);

      expect(engine.containsLocation([64.5, -165.4])).toBe(true);
      expect(engine.containsLocation([53, 158.65])).toBe(true);
      expect(engine.containsLocation([64.5, 0])).toBe(false);
    });

    it("finds a location in a globe view whose bounds span the whole world", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      // With a pole on screen, the globe reports -180 to 180 whatever its center
      map.getCenter = () => ({ lng: 176.6, lat: 60 });
      map.getBounds = () => literalBounds(-180, 180, 30, 90);

      expect(engine.containsLocation([64.5, -165.4])).toBe(true);
      expect(engine.containsLocation([53, 158.65])).toBe(true);
    });
  });

  describe("fitting", () => {
    it("keeps overlays clear of the fitted bounds", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      engine.fitBounds(
        [
          [52, 4],
          [53, 5],
        ],
        { maxZoom: 15, padding: { bottom: 200 } }
      );
      expect(map.fitBounds).toHaveBeenCalledOnce();
      const [, options] = map.fitBounds.mock.calls[0];
      expect(options.maxZoom).toBe(14);
      expect(options.padding).toEqual({
        top: 0,
        right: 0,
        bottom: 200,
        left: 0,
      });
    });

    it("centers on a single point instead of fitting it", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      // Centered, not fitted; padding becomes a transient offset
      engine.fitBounds([[52, 4]], { maxZoom: 15, padding: { bottom: 200 } });
      expect(map.fitBounds).not.toHaveBeenCalled();
      expect(map.easeTo).toHaveBeenCalledWith(
        expect.objectContaining({
          center: [4, 52],
          zoom: 14,
          offset: [0, -100],
        })
      );
    });

    it("flies to a single point when the fit asked to fly", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      engine.fitBounds([[52, 4]], { maxZoom: 15, fly: true, animate: true });
      expect(map.fitBounds).not.toHaveBeenCalled();
      expect(map.easeTo).not.toHaveBeenCalled();
      expect(map.flyTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [4, 52], zoom: 14, animate: true })
      );
    });

    it("eases to a fly fit under reduced motion to keep the offset", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      // flyTo jumps and drops the offset under reduced motion, so ease instead
      viewport.matches = true;
      engine.fitBounds([[52, 4]], {
        maxZoom: 15,
        fly: true,
        animate: true,
        padding: { bottom: 200 },
      });
      expect(map.flyTo).not.toHaveBeenCalled();
      expect(map.easeTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [4, 52], offset: [0, -100] })
      );
    });

    it("keeps padded bounds within the poles", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      // Points 150 degrees apart; half of that as padding would overshoot
      engine.fitBounds(
        [
          [-75, -20],
          [75, 20],
        ],
        { pad: 0.5 }
      );
      const [bounds] = map.fitBounds.mock.calls[0];
      expect(bounds[0][1]).toBe(-90);
      expect(bounds[1][1]).toBe(90);
      expect(bounds[0][0]).toBe(-40);
      expect(bounds[1][0]).toBe(40);
    });

    it("keeps longitudes beyond 180 that fit across the antimeridian", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      // ha-map unwraps Nome's -165.4 to 194.6 for the shorter arc
      engine.fitBounds(
        [
          [64.5, 194.6],
          [53, 158.65],
        ],
        { pad: 0 }
      );
      const [bounds] = map.fitBounds.mock.calls[0];
      expect(bounds[0][0]).toBe(158.65);
      expect(bounds[1][0]).toBeCloseTo(194.6);
    });
  });

  describe("markers", () => {
    it("hands a removed element back without MapLibre's positioning", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const element = document.createElement("div");
      const handle = engine.addMarker(element, [52, 4], { size: [36, 36] });
      expect(element.classList.contains("maplibregl-marker")).toBe(true);

      handle.remove();
      expect(element.className).toBe("");
      expect(element.style.transform).toBe("");
    });

    it("resets every element it placed when destroyed", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const element = document.createElement("div");
      engine.addMarker(element, [52, 4], { size: [36, 36] });
      const center = document.createElement("div");
      engine.editing.addEditableCircle([52, 4], {
        radius: 100,
        color: "red",
        centerElement: center,
      });

      engine.destroy();
      expect(element.className).toBe("");
      expect(center.className).toBe("");
      expect(center.style.transform).toBe("");
    });

    it("shows a move cursor only on elements it made draggable", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const plain = document.createElement("div");
      engine.addMarker(plain, [52, 4], { size: [36, 36] });
      const draggable = document.createElement("div");
      const handle = engine.editing.addDraggableMarker(draggable, [52, 4], {
        size: [36, 36],
      });
      const center = document.createElement("div");
      engine.editing.addEditableCircle([52, 4], {
        radius: 100,
        color: "red",
        centerElement: center,
        moveable: true,
      });

      // Interactive by default, so it shows the pointer, but never move
      expect(plain.style.cursor).not.toBe("move");
      expect(draggable.style.cursor).toBe("move");
      expect(center.style.cursor).toBe("move");
      handle.remove();
      expect(draggable.style.cursor).toBe("");
    });

    it("relabels a reused element and leaves the caller's own attributes alone", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const element = document.createElement("div");
      engine
        .addMarker(element, [52, 4], { size: [36, 36], title: "Thuis" })
        .remove();
      expect(element.hasAttribute("aria-label")).toBe(false);
      expect(element.tabIndex).toBe(-1);

      engine.addMarker(element, [52, 4], {
        size: [36, 36],
        title: "Home",
        focusable: false,
      });
      expect(element.getAttribute("aria-label")).toBe("Home");
      expect(element.getAttribute("role")).toBe("img");

      const named = document.createElement("div");
      named.setAttribute("aria-label", "Mine");
      engine.addMarker(named, [52, 4], { size: [36, 36], title: "Engine" });
      expect(named.getAttribute("aria-label")).toBe("Mine");
    });

    it("gives button semantics only to focusable markers", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const element = document.createElement("div");
      engine.addMarker(element, [52, 4], {
        size: [36, 36],
        title: "Pin",
        focusable: false,
      });

      expect(element.tabIndex).toBe(-1);
      expect(element.getAttribute("role")).toBe("img");
      expect(element.style.pointerEvents).toBe("");
    });

    it("lets input through non-interactive markers", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      const interactive = document.createElement("div");
      engine.addMarker(interactive, [52, 4], { size: [36, 36] });
      const passive = document.createElement("div");
      engine.addMarker(passive, [52, 4], {
        size: [36, 36],
        interactive: false,
      });

      expect(interactive.tabIndex).toBe(0);
      expect(interactive.style.pointerEvents).toBe("");
      expect(passive.style.pointerEvents).toBe("none");
    });

    it("shows a pointer only on markers that take a click", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      const interactive = document.createElement("div");
      const handle = engine.addMarker(interactive, [52, 4], { size: [36, 36] });
      const passive = document.createElement("div");
      engine.addMarker(passive, [52, 4], {
        size: [36, 36],
        interactive: false,
      });

      expect(interactive.style.cursor).toBe("pointer");
      expect(passive.style.cursor).toBe("");
      handle.remove();
      expect(interactive.style.cursor).toBe("");
    });

    it("shows a pointer on a circle center that takes a click", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const addCenter = (options: {
        onClick?: () => void;
        moveable?: boolean;
      }) => {
        const center = document.createElement("div");
        const handle = engine.editing.addEditableCircle([52, 4], {
          radius: 100,
          color: "red",
          centerElement: center,
          ...options,
        });
        return { center, handle };
      };

      const clickable = addCenter({ onClick: () => undefined });
      const plain = addCenter({});
      const moveable = addCenter({ onClick: () => undefined, moveable: true });

      expect(clickable.center.style.cursor).toBe("pointer");
      expect(plain.center.style.cursor).toBe("");
      // Dragging is what a press on it does first
      expect(moveable.center.style.cursor).toBe("move");
      clickable.handle.remove();
      expect(clickable.center.style.cursor).toBe("");
    });
  });

  describe("clustering", () => {
    const addMarker = (
      engine: MapLibreMapEngine,
      location: MapLatLng,
      clusterData?: unknown
    ) =>
      engine.addMarker(document.createElement("div"), location, {
        size: [48, 48],
        cluster: true,
        clusterData,
      });

    const iconBuilder = vi.fn(
      (
        members: MapMarkerHandle[],
        _location: MapLatLng,
        _key?: string,
        expanded?: boolean
      ) => {
        const element = document.createElement("div");
        element.textContent = String(members.length);
        if (expanded) {
          // Like ha-map's expanded bubble: each avatar is a button
          members.forEach(() =>
            element.appendChild(
              Object.assign(document.createElement("button"), { tabIndex: 0 })
            )
          );
        }
        return { element, size: [40, 40] as [number, number] };
      }
    );

    beforeEach(() => {
      iconBuilder.mockClear();
    });

    it("shows clusterable markers only once clustering is configured", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4]);
      expect(fakeMarker.all).toHaveLength(0);

      engine.setClustering(null);
      expect(fakeMarker.all).toHaveLength(1);
    });

    it("groups markers within the radius on screen and leaves the rest alone", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      // 20px apart, then 100px further
      addMarker(engine, [52, 4.0]);
      addMarker(engine, [52, 4.002]);
      addMarker(engine, [52, 4.012]);
      engine.setClustering({ radius: 40, iconBuilder });

      expect(iconBuilder).toHaveBeenCalledOnce();
      expect(iconBuilder.mock.calls[0][0]).toHaveLength(2);
      // One cluster icon and one lone marker
      expect(fakeMarker.all).toHaveLength(2);
    });

    // Two markers either side of ±180°, side by side on screen as the globe
    // shows them, so they group
    const groupAcrossAntimeridian = async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      map.project = ([lng, lat]) => ({
        x: (lng < 0 ? lng + 360 : lng) * 10000,
        y: -lat * 10000,
      });
      addMarker(engine, [0, 179.999]);
      addMarker(engine, [0, -179.999]);
      engine.setClustering({ radius: 40, iconBuilder });
      expect(iconBuilder).toHaveBeenCalledOnce();
      expect(iconBuilder.mock.calls[0][0]).toHaveLength(2);
      return map;
    };

    it("centers a group across the antimeridian on it, not on the other side of the world", async () => {
      await groupAcrossAntimeridian();

      const [, location] = iconBuilder.mock.calls[0];
      expect(Math.abs(location[1])).toBeCloseTo(180, 6);
    });

    // A group can span more than half the world, as at a very low zoom where
    // members chain within the radius of one another. Its center must not
    // depend on which member comes first
    it.each([[[-100, 0, 100]], [[100, -100, 0]], [[0, 100, -100]]])(
      "centers a group wider than half the world on it with members at %j",
      async (lngs) => {
        const { engine, map, ready } = await createEngine();
        await ready;
        // 15px per 100°, so the three group in any order
        map.project = ([lng, lat]) => ({ x: lng * 0.15, y: -lat * 0.15 });
        lngs.forEach((lng) => addMarker(engine, [0, lng]));
        engine.setClustering({ radius: 40, iconBuilder });

        expect(iconBuilder).toHaveBeenCalledOnce();
        expect(iconBuilder.mock.calls[0][0]).toHaveLength(3);
        const [, location] = iconBuilder.mock.calls[0];
        expect(location[0]).toBeCloseTo(0, 6);
        expect(location[1]).toBeCloseTo(0, 6);
      }
    );

    it("zooms to a group across the antimeridian the short way", async () => {
      const map = await groupAcrossAntimeridian();

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      const [bounds] = map.fitBounds.mock.calls[0];
      // Both members, -179.999 as its 180.001 copy, in a fit under 1° wide
      expect(bounds[0][0]).toBeLessThanOrEqual(179.999);
      expect(bounds[1][0]).toBeGreaterThanOrEqual(180.001);
      expect(bounds[1][0] - bounds[0][0]).toBeLessThan(1);
    });

    it("groups markers sharing a key while they fit the group radius", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      // 100px apart: too far for proximity, close enough for the zone group
      addMarker(engine, [52, 4.0], { zone: "home" });
      addMarker(engine, [52, 4.01], { zone: "home" });
      // Same distance, no key: clusters by proximity, so stays alone
      addMarker(engine, [52.01, 4.0]);
      engine.setClustering({
        radius: 40,
        groupRadius: 160,
        groupKey: (marker) =>
          (marker.clusterData as { zone?: string } | undefined)?.zone,
        iconBuilder,
      });

      expect(iconBuilder).toHaveBeenCalledOnce();
      expect(iconBuilder.mock.calls[0][0]).toHaveLength(2);
      expect(fakeMarker.all).toHaveLength(2);
    });

    it("falls back to proximity when a keyed group is spread too wide", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4.0], { zone: "home" });
      addMarker(engine, [52, 4.05], { zone: "home" });
      engine.setClustering({
        radius: 40,
        groupRadius: 160,
        groupKey: (marker) =>
          (marker.clusterData as { zone?: string } | undefined)?.zone,
        iconBuilder,
      });

      expect(iconBuilder).not.toHaveBeenCalled();
      expect(fakeMarker.all).toHaveLength(2);
    });

    it("hands the icon builder the key of a zone group only", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4.0], { zone: "home" });
      addMarker(engine, [52, 4.01], { zone: "home" });
      // Two keyless markers 20px apart cluster by proximity
      addMarker(engine, [52.01, 4.0]);
      addMarker(engine, [52.01, 4.002]);
      engine.setClustering({
        radius: 40,
        groupRadius: 160,
        groupKey: (marker) =>
          (marker.clusterData as { zone?: string } | undefined)?.zone,
        iconBuilder,
      });

      expect(iconBuilder).toHaveBeenCalledTimes(2);
      expect(iconBuilder.mock.calls[0][2]).toBe("home");
      expect(iconBuilder.mock.calls[1][2]).toBeUndefined();
    });

    it("merges bubbles that would overlap on screen into one", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      // Two zone groups whose 40px icons sit 30px apart
      addMarker(engine, [52, 4.0], { zone: "home" });
      addMarker(engine, [52, 4.001], { zone: "home" });
      addMarker(engine, [52, 4.003], { zone: "work" });
      addMarker(engine, [52, 4.004], { zone: "work" });
      engine.setClustering({
        radius: 40,
        groupRadius: 160,
        groupKey: (marker) =>
          (marker.clusterData as { zone?: string } | undefined)?.zone,
        iconBuilder,
      });

      expect(fakeMarker.all).toHaveLength(1);
      const [members, , key] = iconBuilder.mock.lastCall!;
      expect(members).toHaveLength(4);
      expect(key).toBeUndefined();
    });

    it("keeps a zone's key when its bubble absorbs an overlapping plain one", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4.0], { zone: "home" });
      addMarker(engine, [52, 4.001], { zone: "home" });
      addMarker(engine, [52, 4.003]);
      addMarker(engine, [52, 4.004]);
      engine.setClustering({
        radius: 40,
        groupRadius: 160,
        groupKey: (marker) =>
          (marker.clusterData as { zone?: string } | undefined)?.zone,
        iconBuilder,
      });

      expect(fakeMarker.all).toHaveLength(1);
      expect(iconBuilder.mock.lastCall![2]).toBe("home");
    });

    it("drops removed markers from their cluster on refresh", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4.0]);
      const second = addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      expect(iconBuilder.mock.calls[0][0]).toHaveLength(2);

      second.remove();
      engine.refreshClusters();
      // A cluster of one is the marker itself
      expect(iconBuilder).toHaveBeenCalledOnce();
      expect(fakeMarker.all).toHaveLength(1);
    });

    // The zoom towards the members has settled; the delayed regroup runs
    const settle = (map: { fire: (type: string) => void }) => {
      map.fire("moveend");
      vi.advanceTimersByTime(CLUSTER_REBUILD_DELAY);
    };

    // The one marker on the map is the bubble built expanded, with every member
    const openBubble = () => {
      expect(fakeMarker.all).toHaveLength(1);
      const call = iconBuilder.mock.calls[iconBuilder.mock.calls.length - 1];
      expect(call[3]).toBe(true);
      expect(fakeMarker.all[0].options.element).toBe(
        iconBuilder.mock.results[iconBuilder.mock.results.length - 1].value
          .element
      );
      return call[0];
    };

    it("opens a bubble right away when zooming could not pull it apart", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      const elements = [
        addMarker(engine, [52, 4]),
        addMarker(engine, [52, 4]),
        // 0.1px away now, under the radius even at the maximum zoom
        addMarker(engine, [52, 4.00001]),
      ];
      engine.setClustering({ radius: 40, iconBuilder });
      expect(fakeMarker.all).toHaveLength(1);

      // Opens at once and still zooms in on the spot
      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      expect(map.fitBounds).toHaveBeenCalledOnce();
      expect(openBubble()).toHaveLength(elements.length);

      // Landing at maximum zoom keeps it open through the regroup
      map.zoom = map.getMaxZoom();
      settle(map);
      expect(openBubble()).toHaveLength(elements.length);

      // A refresh keeps it open; regrouping after zooming back out closes it
      engine.refreshClusters();
      expect(openBubble()).toHaveLength(elements.length);
      map.zoom = 12;
      engine.setClustering({ radius: 40, iconBuilder });
      expect(iconBuilder).toHaveBeenCalledTimes(5);
      expect(iconBuilder.mock.calls[iconBuilder.mock.calls.length - 1][3]).toBe(
        false
      );
      expect(fakeMarker.all).toHaveLength(1);
    });

    it("shows a pointer on a closed bubble but not around an open one's avatars", async () => {
      vi.useFakeTimers();
      const { engine, ready } = await createEngine();
      await ready;

      // On one spot, so the bubble opens at once when clicked
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      engine.setClustering({ radius: 40, iconBuilder });
      const closed = iconBuilder.mock.results[0].value.element as HTMLElement;
      expect(closed.style.cursor).toBe("pointer");

      closed.click();
      openBubble();
      const open = iconBuilder.mock.results[iconBuilder.mock.results.length - 1]
        .value.element as HTMLElement;
      expect(open.style.cursor).toBe("");
    });

    it("keeps focus on the same avatar when an open bubble is rebuilt", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      map.zoom = map.getMaxZoom();

      // Like ha-map, the builder hands out the same avatar element per member
      const avatars = new Map<MapMarkerHandle, HTMLButtonElement>();
      const reusing = (members: MapMarkerHandle[]) => {
        const element = document.createElement("div");
        members.forEach((member) => {
          let avatar = avatars.get(member);
          if (!avatar) {
            avatar = Object.assign(document.createElement("button"), {
              tabIndex: 0,
            });
            avatars.set(member, avatar);
          }
          element.appendChild(avatar);
        });
        return { element, size: [40, 40] as [number, number] };
      };
      iconBuilder.mockImplementationOnce(reusing);
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      engine.setClustering({ radius: 40, iconBuilder });

      const [, second] = avatars.values();
      second.focus();
      iconBuilder.mockImplementationOnce(reusing);
      engine.refreshClusters();
      expect(fakeMarker.all[0].options.element.contains(second)).toBe(true);
      expect(document.activeElement).toBe(second);
    });

    it("moves keyboard focus off a member the split hides", async () => {
      vi.useFakeTimers();
      const { engine, ready } = await createEngine();
      await ready;

      // The first member parts on its own and starts hidden
      const first = document.createElement("div");
      engine.addMarker(first, [52, 4.002], { size: [48, 48], cluster: true });
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      engine.setClustering({ radius: 40, iconBuilder });
      const icon = iconBuilder.mock.results[0].value.element as HTMLElement;

      icon.focus();
      icon.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      expect(first.style.visibility).toBe("hidden");
      const staying = fakeMarker.all.find(
        (marker) => marker.options.element !== first
      )!.options.element as HTMLElement;
      expect(staying.style.visibility).toBe("");
      expect(staying.contains(document.activeElement)).toBe(true);
    });

    it("opens a chain of members each within the radius of the next", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      // 38px apart at the maximum zoom, so 77px end to end: one chained
      // cluster there, further apart than the radius as a whole
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4.00003]);
      addMarker(engine, [52, 4.00006]);
      engine.setClustering({ radius: 40, iconBuilder });
      expect(fakeMarker.all).toHaveLength(1);

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      expect(map.fitBounds).toHaveBeenCalledOnce();
      expect(openBubble()).toHaveLength(3);
    });

    it("splits off the members a zoom will part and opens the rest at once", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      // Leaves the bubble at the maximum zoom; the other two do not
      const leaving = addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      expect(fakeMarker.all).toHaveLength(1);

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      expect(map.fitBounds).toHaveBeenCalledOnce();
      // Its own marker already, next to the opened bubble of the other two
      expect(fakeMarker.all).toHaveLength(2);
      const call = iconBuilder.mock.calls[iconBuilder.mock.calls.length - 1];
      expect(call[3]).toBe(true);
      expect(call[0]).toHaveLength(2);
      expect(call[0]).not.toContain(leaving);

      // Hidden while still under the bubble on screen: 20px between centres,
      // under half the 40px bubble plus half the 48px marker
      const element = fakeMarker.all.find(
        (marker) =>
          marker.options.element !== call[0] && marker.lngLat?.[0] === 4.002
      )!.options.element as HTMLElement;
      expect(element.style.visibility).toBe("hidden");
      map.fire("move");
      expect(element.style.visibility).toBe("hidden");
      // 40px apart: past the marker's own half size but still under the bubble
      map.project = ([lng, lat]) => ({ x: lng * 20000, y: -lat * 20000 });
      map.fire("move");
      expect(element.style.visibility).toBe("hidden");
      // 200px apart: clear of it
      map.project = ([lng, lat]) => ({ x: lng * 100000, y: -lat * 100000 });
      map.fire("move");
      expect(element.style.visibility).toBe("");
    });

    it("hides a second bubble that opens away from the activated one", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      // Two pairs the zoom parts, neither of which can be split further
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4.002]);
      addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      expect(fakeMarker.all).toHaveLength(1);

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      expect(fakeMarker.all).toHaveLength(2);
      const expanded = iconBuilder.mock.calls.slice(1);
      expect(expanded.map((call) => call[3])).toEqual([true, true]);
      const visibilities = fakeMarker.all
        .map(
          (marker) => (marker.options.element as HTMLElement).style.visibility
        )
        .sort();
      expect(visibilities).toEqual(["", "hidden"]);
      // The parted bubble shows once the zoom has carried it clear
      map.project = ([lng, lat]) => ({ x: lng * 100000, y: -lat * 100000 });
      map.fire("move");
      expect(
        fakeMarker.all.every(
          (marker) =>
            (marker.options.element as HTMLElement).style.visibility === ""
        )
      ).toBe(true);
    });

    it("regroups clusters elsewhere on the map too when one is activated", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4.002]);
      // Far away, and internally 20px apart just like the activated one
      addMarker(engine, [52, 5]);
      addMarker(engine, [52, 5.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      expect(fakeMarker.all).toHaveLength(2);
      const other = fakeMarker.all[1];

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      expect(map.fitBounds).toHaveBeenCalledOnce();
      // Both pairs part: the fit regroups everything for the landing zoom
      expect(fakeMarker.all).toHaveLength(4);
      expect(fakeMarker.all).not.toContain(other);
      const far = fakeMarker.all.filter((marker) => marker.lngLat![0] >= 5);
      expect(far).toHaveLength(2);
      far.forEach((marker) => {
        expect(marker.onMap).toBe(true);
        expect((marker.options.element as HTMLElement).style.visibility).toBe(
          ""
        );
      });
      expect(iconBuilder).toHaveBeenCalledTimes(2);
    });

    it("hands a marker removed while hidden back visible", async () => {
      vi.useFakeTimers();
      const { engine, ready } = await createEngine();
      await ready;

      const element = document.createElement("div");
      engine.addMarker(element, [52, 4], { size: [48, 48], cluster: true });
      engine.addMarker(element, [52, 4], { size: [48, 48], cluster: true });
      const leaving = engine.addMarker(
        document.createElement("div"),
        [52, 4.002],
        { size: [48, 48], cluster: true }
      );
      engine.setClustering({ radius: 40, iconBuilder });

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      const parted = fakeMarker.all.find(
        (marker) => marker.lngLat?.[0] === 4.002
      )!.options.element as HTMLElement;
      expect(parted.style.visibility).toBe("hidden");
      leaving.remove();
      expect(parted.style.visibility).toBe("");
    });

    it("keeps a bubble that stays closed after the split visible", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      // 5px apart: one bubble at the zoom the fit lands on, parted further in
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4.0005]);
      const leaving = addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      map.cameraForBounds = vi.fn(() => ({ zoom: 15 }));

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      expect(fakeMarker.all).toHaveLength(2);
      const bubble = fakeMarker.all.find(
        (marker) => marker.lngLat?.[0] !== 4.002
      )!;
      const single = fakeMarker.all.find(
        (marker) => marker.lngLat?.[0] === 4.002
      )!;
      const call = iconBuilder.mock.calls[iconBuilder.mock.calls.length - 1];
      expect(call[3]).toBe(false);
      expect(call[0]).not.toContain(leaving);
      expect((bubble.options.element as HTMLElement).style.visibility).toBe("");
      expect((single.options.element as HTMLElement).style.visibility).toBe(
        "hidden"
      );
    });

    it("merges expanded bubbles that would overlap at the maximum zoom", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      map.zoom = map.getMaxZoom();

      // Two pairs 30px apart: past the radius, but 40px bubbles centred on
      // them overlap, so they share one expanded bubble
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4.003]);
      addMarker(engine, [52, 4.003]);
      engine.setClustering({ radius: 20, iconBuilder });

      expect(openBubble()).toHaveLength(4);
      expect(fakeMarker.all).toHaveLength(1);
    });

    it("opens every bubble at the maximum zoom without being activated", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      map.zoom = map.getMaxZoom();

      addMarker(engine, [52, 4.0]);
      addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });

      expect(openBubble()).toHaveLength(2);
    });

    it("opens a bubble once a zoom towards it lands at maximum zoom", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      // 20px apart: as far as the engine can tell before the zoom, zooming
      // in would pull them apart
      addMarker(engine, [52, 4.0]);
      addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      const icon = iconBuilder.mock.results[0].value.element as HTMLElement;

      icon.click();
      expect(map.fitBounds).toHaveBeenCalledOnce();
      // Regrouped as parted already
      expect(fakeMarker.all).toHaveLength(2);

      // The zoom landed at maximum zoom with them still together after all
      map.zoom = map.getMaxZoom();
      settle(map);
      expect(openBubble()).toHaveLength(2);
    });

    it("keeps a bubble closed when the zoom stops short of maximum zoom", async () => {
      vi.useFakeTimers();
      const { engine, map, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4.0]);
      addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });

      (iconBuilder.mock.results[0].value.element as HTMLElement).click();
      settle(map);
      // Rebuilt as a bubble, not opened
      expect(iconBuilder).toHaveBeenCalledTimes(2);
      expect(fakeMarker.all).toHaveLength(1);
      expect(fakeMarker.all[0].options.element).toBe(
        iconBuilder.mock.results[1].value.element
      );
    });

    it("moves keyboard focus into an opened cluster and back to its icon", async () => {
      const { engine, ready } = await createEngine();
      await ready;

      const first = document.createElement("div");
      engine.addMarker(first, [52, 4], { size: [48, 48], cluster: true });
      addMarker(engine, [52, 4]);
      engine.setClustering({ radius: 40, iconBuilder });
      const icon = iconBuilder.mock.results[0].value.element as HTMLElement;

      icon.focus();
      icon.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      // Regrouped for the maximum zoom the fit lands on, so opened at once,
      // with focus on its first member
      const opened = iconBuilder.mock.results[1].value.element as HTMLElement;
      expect(opened.getAttribute("role")).toBe("group");
      expect(document.activeElement).toBe(opened.firstElementChild);

      // The regroup after the zoom keeps it open, focus on a member again
      engine.setClustering({ radius: 40, iconBuilder });
      const reopened = iconBuilder.mock.results[2].value.element as HTMLElement;
      expect(document.activeElement).toBe(reopened.firstElementChild);

      // A later regroup closes it; focus lands on the closed icon
      engine.setClustering({ radius: 40, iconBuilder });
      const closed = iconBuilder.mock.results[3].value.element as HTMLElement;
      expect(closed.getAttribute("role")).toBe("button");
      expect(document.activeElement).toBe(closed);
    });

    it("places an opened bubble where its builder puts it, like a closed one", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      map.zoom = map.getMaxZoom();

      addMarker(engine, [52, 4]);
      addMarker(engine, [52, 4]);
      // At maximum zoom the one build is the expanded bubble
      iconBuilder.mockImplementationOnce((members) => ({
        element: Object.assign(document.createElement("div"), {
          textContent: String(members.length),
        }),
        size: [40, 40] as [number, number],
        location: [52.001, 4.001] as MapLatLng,
        anchor: [20, 60] as [number, number],
      }));
      engine.setClustering({ radius: 40, iconBuilder });

      expect(iconBuilder).toHaveBeenCalledOnce();
      const [bubble] = fakeMarker.all;
      expect(bubble.lngLat).toEqual([4.001, 52.001]);
      expect(bubble.options.anchor).toBe("top-left");
      expect(bubble.options.offset).toEqual([-20, -60]);
    });

    it("zooms in on a cluster's members when it is activated", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;

      addMarker(engine, [52, 4.0]);
      addMarker(engine, [52, 4.002]);
      engine.setClustering({ radius: 40, iconBuilder });
      const icon = iconBuilder.mock.results[0].value.element as HTMLElement;

      icon.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
      expect(map.fitBounds).toHaveBeenCalledOnce();
      icon.click();
      expect(map.fitBounds).toHaveBeenCalledTimes(2);
    });
  });

  describe("editing", () => {
    const circleSource = (map: InstanceType<typeof fakeMap>) =>
      Object.entries(map.style.sources).find(([id]) =>
        id.startsWith("ha-map-editable")
      )?.[1] as { data: unknown } | undefined;

    const addCircle = (
      engine: MapLibreMapEngine,
      overrides: Partial<
        Parameters<typeof engine.editing.addEditableCircle>[1]
      > = {}
    ) => {
      const callbacks = {
        onMove: vi.fn(),
        onResize: vi.fn(),
        onClick: vi.fn(),
      };
      const handle = engine.editing.addEditableCircle([52, 4], {
        radius: 100,
        color: "red",
        moveable: true,
        resizable: true,
        title: "Home",
        ...callbacks,
        ...overrides,
      });
      const [center, resize] = fakeMarker.all;
      return { handle, center, resize, ...callbacks };
    };

    beforeEach(() => {
      // The circle redraws once per frame; run frames synchronously
      // Returning a frame id here would land in the engine's pending frame
      // after the callback already cleared it, suppressing later redraws
      vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
        callback();
        return undefined;
      });
      vi.stubGlobal("cancelAnimationFrame", () => undefined);
    });

    it("draws a circle with a draggable center and a resize handle", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      const { center, resize } = addCircle(engine);

      expect(fakeMarker.all).toHaveLength(2);
      expect(center.options.draggable).toBe(true);
      expect(center.options.element.getAttribute("role")).toBe("button");
      expect(resize.options.draggable).toBe(true);
      expect(resize.options.element.getAttribute("role")).toBe("slider");
      expect(resize.options.element.getAttribute("aria-valuenow")).toBe("100");
      expect(circleSource(map)).toBeDefined();
      expect(
        layerIds(map).filter((id) => id.startsWith("ha-map-editable"))
      ).toHaveLength(2);
    });

    it("moves with its center and reports the drop", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      const { handle, center, resize, onMove } = addCircle(engine);
      const before = circleSource(map)!.data;

      center.lngLat = [4.01, 52];
      center.fire("dragstart");
      center.fire("drag");
      expect(onMove).not.toHaveBeenCalled();
      // The circle and the handle follow while dragging
      expect(circleSource(map)!.data).not.toBe(before);
      expect(resize.lngLat![0]).toBeCloseTo(pointEastOf([52, 4.01], 100)[1], 6);

      center.fire("dragend");
      expect(onMove).toHaveBeenCalledWith([52, 4.01]);
      expect(handle.center).toEqual([52, 4.01]);
    });

    it("resizes from the handle and snaps it back onto the edge", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { handle, resize, onResize } = addCircle(engine);

      const east = pointEastOf([52, 4], 250);
      resize.lngLat = [east[1], east[0]];
      resize.fire("dragstart");
      resize.fire("drag");
      resize.fire("dragend");

      expect(onResize).toHaveBeenCalledOnce();
      expect(onResize.mock.calls[0][0]).toBeCloseTo(250, 0);
      expect(handle.radius).toBeCloseTo(250, 0);
      expect(resize.options.element.getAttribute("aria-valuenow")).toBe("250");
    });

    it("resizes in steps with the arrow keys, committing on key release", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { handle, resize, onResize } = addCircle(engine);
      const element = resize.options.element as HTMLElement;

      element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
      element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
      expect(handle.radius).toBeCloseTo(121, 5);
      expect(onResize).not.toHaveBeenCalled();

      element.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowUp" }));
      expect(onResize).toHaveBeenCalledOnce();
      expect(onResize.mock.calls[0][0]).toBeCloseTo(121, 5);
    });

    it("holds a keyboard resize against host updates like a drag", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { handle, resize } = addCircle(engine);
      const element = resize.options.element as HTMLElement;

      element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
      // A re-render with the old radius while the key is held changes nothing
      handle.update([52, 4], 100);
      expect(handle.radius).toBeCloseTo(110, 5);

      element.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowUp" }));
      // Once committed, the host is the truth again
      handle.update([52, 4], 100);
      expect(handle.radius).toBe(100);
    });

    it("keeps arrow keys on the resize handle from reaching the map", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { handle, resize } = addCircle(engine);
      const reachedMap = vi.fn();
      document.body.addEventListener("keydown", reachedMap);

      (resize.options.element as HTMLElement).dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true })
      );
      expect(handle.radius).toBeCloseTo(110, 5);
      expect(reachedMap).not.toHaveBeenCalled();
      document.body.removeEventListener("keydown", reachedMap);
    });

    it("places the handle on the drawn circle at any latitude", () => {
      for (const [latitude, radius] of [
        [0, 1000],
        [52, 1000],
        [89.9, 1000],
        [89.9, 100000],
      ]) {
        const center: [number, number] = [latitude, 4];
        const east = pointEastOf(center, radius);
        expect(distanceMeters(center, east)).toBeCloseTo(radius, 0);
        const [southWest, northEast] = circleBoundsPoints(center, radius);
        // Valid bounds that contain the handle
        expect(southWest[0]).toBeGreaterThanOrEqual(-90);
        expect(northEast[0]).toBeLessThanOrEqual(90);
        expect(east[1]).toBeGreaterThanOrEqual(southWest[1] - 1e-9);
        expect(east[1]).toBeLessThanOrEqual(northEast[1] + 1e-9);
      }
      // A circle over the pole covers every longitude
      expect(circleBoundsPoints([89.9, 4], 100000)[1]).toEqual([90, 180]);
    });

    it("keeps a click on the resize handle from reaching the map", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { resize } = addCircle(engine);
      const reachedMap = vi.fn();
      document.body.addEventListener("click", reachedMap);

      (resize.options.element as HTMLElement).dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      );
      expect(reachedMap).not.toHaveBeenCalled();
      document.body.removeEventListener("click", reachedMap);
    });

    it("raises the advertised maximum above a larger radius", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { handle, resize } = addCircle(engine);
      const element = resize.options.element as HTMLElement;
      expect(element.getAttribute("aria-valuemax")).toBe("100000");

      handle.update([52, 4], 150000);
      expect(element.getAttribute("aria-valuemax")).toBe("150000");
      expect(element.getAttribute("aria-valuenow")).toBe("150000");
    });

    it("ignores host updates only while a drag is in progress", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { handle, center } = addCircle(engine);

      center.lngLat = [4.01, 52];
      center.fire("dragstart");
      // The user's hand wins while dragging
      handle.update([53, 5], 500);
      expect(handle.center).toEqual([52, 4]);
      center.fire("drag");
      center.fire("dragend");
      expect(handle.center).toEqual([52, 4.01]);

      // Afterwards the host is the truth, even when it moves the circle back
      handle.update([52, 4], 100);
      expect(handle.center).toEqual([52, 4]);
      expect(handle.radius).toBe(100);
    });

    it("activates the center by click, Enter and Space, but not after a drag", async () => {
      const { engine, ready } = await createEngine();
      await ready;
      const { center, onClick } = addCircle(engine);
      const element = center.options.element as HTMLElement;

      element.dispatchEvent(new MouseEvent("pointerdown"));
      element.click();
      element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      element.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
      expect(onClick).toHaveBeenCalledTimes(3);

      // A drag ends with a click on the element; that one is not an activation
      element.dispatchEvent(new MouseEvent("pointerdown"));
      center.fire("dragstart");
      center.fire("dragend");
      element.click();
      expect(onClick).toHaveBeenCalledTimes(3);
    });

    it("keeps a circle moved while a swapped style was loading", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      engine.setMapStyle({ palette: "colorful-dark" });
      await flush();
      expect(map.isStyleLoaded()).toBe(false);

      const handle = engine.editing.addEditableCircle([52, 4], {
        radius: 100,
        color: "red",
      });
      handle.update([53, 5], 200);
      map.loadStyle();

      const source = circleSource(map)!;
      const ring = (source.data as { geometry: { coordinates: number[][][] } })
        .geometry.coordinates[0];
      // The polygon sits around the moved center, not the original one
      expect(ring[0][1]).toBeCloseTo(53, 1);
      expect(ring[0][0]).toBeCloseTo(5, 1);
    });

    it("removes its markers, layers, and listeners", async () => {
      const { engine, map, ready } = await createEngine();
      await ready;
      const { handle, center, onClick } = addCircle(engine);
      const element = center.options.element as HTMLElement;

      handle.remove();
      expect(fakeMarker.all).toHaveLength(0);
      expect(circleSource(map)).toBeUndefined();
      expect(
        layerIds(map).filter((id) => id.startsWith("ha-map-editable"))
      ).toHaveLength(0);
      element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      expect(onClick).not.toHaveBeenCalled();
    });
  });
});
