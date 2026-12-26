import { ContextProvider } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeEntityNameDisplayWithoutContext } from "../../../src/common/entity/compute_entity_name_display";
import "../../../src/components/map/ha-map";
import type { HaMap } from "../../../src/components/map/ha-map";
import { entityStatesHubContext } from "../../../src/data/context";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "../../state/mock-entity-states-store";

type ROCallback = (
  entries: ResizeObserverEntry[],
  observer: ResizeObserver
) => void;

const resizeCallbacks: ROCallback[] = [];

class MockResizeObserver {
  constructor(cb: ROCallback) {
    resizeCallbacks.push(cb);
  }

  observe = vi.fn();

  unobserve = vi.fn();

  disconnect = vi.fn();
}

const STATES = {
  "device_tracker.paulus": {
    entity_id: "device_tracker.paulus",
    state: "not_home",
    attributes: {
      friendly_name: "Paulus",
      latitude: 52.372,
      longitude: 4.89,
    },
    context: { id: "1", user_id: null, parent_id: null },
    last_changed: "2026-01-01T00:00:00Z",
    last_updated: "2026-01-01T00:00:00Z",
  },
  "device_tracker.anne_therese": {
    entity_id: "device_tracker.anne_therese",
    state: "not_home",
    attributes: {
      friendly_name: "Anne Therese",
      latitude: 52.377,
      longitude: 4.895,
    },
    context: { id: "2", user_id: null, parent_id: null },
    last_changed: "2026-01-01T00:00:00Z",
    last_updated: "2026-01-01T00:00:00Z",
  },
} as unknown as HassEntityStates;

// jsdom has no WebGL2, so ha-map runs its Leaflet fallback engine here; the
// Leaflet map underneath is what the fit assertions read.
const leafletMap = (el: HaMap) => (el as any)._engine?.leafletMap;

let store: ReturnType<typeof createMockEntityStatesStore>;

const createMap = async (
  options: {
    clusterMarkers?: boolean;
    states?: HassEntityStates;
    entities?: string[];
  } = {}
): Promise<HaMap> => {
  const el = document.createElement("ha-map");
  el.entities = options.entities ?? [
    "device_tracker.paulus",
    "device_tracker.anne_therese",
  ];
  el.clusterMarkers = options.clusterMarkers ?? false;
  const host = document.createElement("div");
  store = createMockEntityStatesStore(options.states ?? STATES);
  new ContextProvider(host, {
    context: entityStatesHubContext,
    initialValue: new EntityStatesHub(store),
  });
  (el as any)._formatters = {
    formatEntityName: computeEntityNameDisplayWithoutContext,
  };
  (el as any)._config = {
    config: { latitude: 52.3731339, longitude: 4.8903147 },
  };
  host.appendChild(el);
  document.body.appendChild(host);
  await vi.waitUntil(() => leafletMap(el) !== undefined && (el as any)._loaded);
  await el.updateComplete;
  return el;
};

const setMapSize = (el: HaMap, width: number, height: number) => {
  const mapDiv = el.shadowRoot!.getElementById("map")!;
  Object.defineProperty(mapDiv, "clientWidth", {
    value: width,
    configurable: true,
  });
  Object.defineProperty(mapDiv, "clientHeight", {
    value: height,
    configurable: true,
  });
};

const fireResizeObservers = () => {
  resizeCallbacks.forEach((cb) => cb([], {} as ResizeObserver));
};

describe("ha-map", () => {
  beforeEach(() => {
    resizeCallbacks.length = 0;
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
    // jsdom has no Web Animations API, which markercluster animates with.
    // getAnimations is left out, like on Chrome 67-83: the Leaflet engine adds
    // its own fallback.
    Element.prototype.animate = vi.fn();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, "getAnimations");
    Reflect.deleteProperty(Element.prototype, "animate");
  });

  it("fits the map to its entities once the container is laid out", async () => {
    // While the container still has a 0x0 size (before browser layout),
    // Leaflet cannot compute a fit zoom.
    const el = await createMap();

    // Container gets its size and the resize observer fires, as happens
    // when the browser completes layout after the map loaded.
    setMapSize(el, 800, 500);
    fireResizeObservers();
    await el.updateComplete;

    const map = leafletMap(el)!;
    // The map should be fitted to the markers, not zoomed out to the world.
    expect(map.getZoom()).toBeGreaterThanOrEqual(10);
    expect(map.getCenter().lat).toBeCloseTo(52.3745, 2);
    expect(map.getCenter().lng).toBeCloseTo(4.8925, 2);
  });

  it("fits to the zones when they are all the map shows", async () => {
    const el = await createMap({
      states: {
        "zone.work": {
          entity_id: "zone.work",
          state: "0",
          attributes: {
            friendly_name: "Work",
            latitude: 52.3,
            longitude: 4.8,
            radius: 100,
          },
          context: { id: "3", user_id: null, parent_id: null },
          last_changed: "2026-01-01T00:00:00Z",
          last_updated: "2026-01-01T00:00:00Z",
        },
      } as unknown as HassEntityStates,
      entities: ["zone.work"],
    });
    setMapSize(el, 800, 500);
    fireResizeObservers();
    await el.updateComplete;

    const map = leafletMap(el)!;
    // Centred on the zone, not jumped to the home coordinates
    expect(map.getCenter().lat).toBeCloseTo(52.3, 2);
    expect(map.getCenter().lng).toBeCloseTo(4.8, 2);
  });

  it("does not defer fitting when the container already has a size", async () => {
    const originalWidth = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "clientWidth"
    );
    const originalHeight = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "clientHeight"
    );
    Object.defineProperty(Element.prototype, "clientWidth", {
      get: () => 800,
      configurable: true,
    });
    Object.defineProperty(Element.prototype, "clientHeight", {
      get: () => 500,
      configurable: true,
    });

    try {
      const el = await createMap();
      const map = leafletMap(el)!;
      expect(map.getZoom()).toBeGreaterThanOrEqual(10);
      expect(map.getCenter().lat).toBeCloseTo(52.3745, 2);
      expect(map.getCenter().lng).toBeCloseTo(4.8925, 2);
    } finally {
      Object.defineProperty(Element.prototype, "clientWidth", originalWidth!);
      Object.defineProperty(Element.prototype, "clientHeight", originalHeight!);
    }
  });

  it("redraws only for its entities and the zones they are in", async () => {
    const zone = (entityId: string, latitude: number) => ({
      entity_id: entityId,
      state: "0",
      attributes: { latitude, longitude: 4.8, radius: 100 },
    });
    const person = {
      entity_id: "person.anne",
      state: "Work",
      attributes: { in_zones: ["zone.work"] },
    };
    const el = await createMap({
      states: {
        "person.anne": person,
        "zone.work": zone("zone.work", 52.3),
        "zone.gym": zone("zone.gym", 52.4),
        "light.kitchen": { entity_id: "light.kitchen", attributes: {} },
      } as unknown as HassEntityStates,
      entities: ["person.anne"],
    });
    const draw = vi.spyOn(el as any, "_drawEntities");
    const change = async (stateObj: object) => {
      store.set(stateObj as any);
      await el.updateComplete;
      return draw.mock.calls.length;
    };

    expect(await change({ entity_id: "light.kitchen", attributes: {} })).toBe(
      0
    );
    expect(await change(zone("zone.gym", 52.5))).toBe(0);
    expect(await change(zone("zone.work", 52.31))).toBe(1);

    // Moving to another zone tracks that zone instead
    expect(
      await change({ ...person, attributes: { in_zones: ["zone.gym"] } })
    ).toBe(2);
    expect(await change(zone("zone.work", 52.32))).toBe(2);
    expect(await change(zone("zone.gym", 52.6))).toBe(3);
  });

  describe("marker reuse", () => {
    // Two trackers close enough to share one cluster bubble
    const NEARBY = {
      ...STATES,
      "device_tracker.anne_therese": {
        ...STATES["device_tracker.anne_therese"],
        attributes: {
          friendly_name: "Anne Therese",
          latitude: 52.3722,
          longitude: 4.8902,
        },
      },
    } as unknown as HassEntityStates;

    const withSize = async (create: () => Promise<HaMap>) => {
      const originalWidth = Object.getOwnPropertyDescriptor(
        Element.prototype,
        "clientWidth"
      );
      const originalHeight = Object.getOwnPropertyDescriptor(
        Element.prototype,
        "clientHeight"
      );
      Object.defineProperty(Element.prototype, "clientWidth", {
        get: () => 800,
        configurable: true,
      });
      Object.defineProperty(Element.prototype, "clientHeight", {
        get: () => 500,
        configurable: true,
      });
      try {
        return await create();
      } finally {
        Object.defineProperty(Element.prototype, "clientWidth", originalWidth!);
        Object.defineProperty(
          Element.prototype,
          "clientHeight",
          originalHeight!
        );
      }
    };

    const marker = (el: HaMap, entityId: string) =>
      el.shadowRoot!.querySelector<HTMLElement>(
        `ha-entity-marker[entity-id="${entityId}"]`
      );

    const shownBubbles = (el: HaMap) =>
      [...el.shadowRoot!.querySelectorAll(".cluster-bubble")].filter(
        (bubble) => bubble.isConnected
      );

    // markercluster keeps the outgoing bubble until its animation ends
    const settledBubble = async (el: HaMap, previous?: Element) => {
      let bubble: Element | undefined;
      await vi.waitFor(() => {
        const bubbles = shownBubbles(el);
        expect(bubbles).toHaveLength(1);
        expect(bubbles[0]).not.toBe(previous);
        bubble = bubbles[0];
      });
      return bubble!;
    };

    it("keeps an entity's marker element across redraws", async () => {
      const el = await createMap();
      const before = marker(el, "device_tracker.paulus")!;
      expect(before.getAttribute("exportparts")).toContain(
        "marker: marker-device_tracker-paulus"
      );

      store.sync({
        ...STATES,
        "device_tracker.paulus": {
          ...STATES["device_tracker.paulus"],
          attributes: {
            ...STATES["device_tracker.paulus"].attributes,
            friendly_name: "Paulus Moved",
            latitude: 52.4,
          },
        },
      } as unknown as HassEntityStates);
      await el.updateComplete;

      const after = marker(el, "device_tracker.paulus")!;
      expect(after).toBe(before);
      expect(after.isConnected).toBe(true);
      expect((after as any).entityName).toBe("PM");
    });

    it("shows up to four avatars, and three with a count beyond that", async () => {
      const el = await createMap({ clusterMarkers: true, states: NEARBY });
      const build = (count: number) =>
        (el as any)._createClusterBubble(
          Array.from({ length: count }, (_, i) => ({
            clusterData: {
              entityId: `person.p${i}`,
              title: `P${i}`,
              label: "P",
            },
          })),
          [52.372, 4.89]
        ).element as HTMLElement;

      const four = build(4);
      expect(four.querySelectorAll("ha-entity-marker")).toHaveLength(4);
      expect(four.querySelector(".more")).toBeNull();

      const five = build(5);
      expect(five.querySelectorAll("ha-entity-marker")).toHaveLength(3);
      expect(five.querySelector(".more")?.textContent).toBe("+2");
    });

    it("reuses a detached avatar and drops its stale trail color", async () => {
      const el = await createMap({ clusterMarkers: true, states: NEARBY });
      const build = () =>
        (el as any)._createClusterBubble(
          [{ clusterData: { entityId: "device_tracker.paulus", label: "P" } }],
          [52.372, 4.89]
        ).element as HTMLElement;

      el.paths = [{ points: [], color: "#ff0000" }];
      const avatar = build().querySelector<HTMLElement>("ha-entity-marker")!;
      expect(avatar.style.getPropertyValue("--ha-marker-border-width")).toBe(
        "2px"
      );

      el.paths = [];
      const rebuilt = build();
      expect(rebuilt.querySelector("ha-entity-marker")).toBe(avatar);
      expect(avatar.style.getPropertyValue("--ha-marker-border-width")).toBe(
        ""
      );

      // An avatar still on screen stays where it is
      document.body.appendChild(rebuilt);
      expect(build().querySelector("ha-entity-marker")).not.toBe(avatar);
    });

    it("makes the avatars of an expanded bubble buttons that open the entity", async () => {
      const el = await createMap({ clusterMarkers: true, states: NEARBY });
      const members = [
        {
          clusterData: {
            entityId: "device_tracker.paulus",
            title: "Paulus",
            label: "P",
          },
        },
      ];
      const build = (expanded: boolean) =>
        (el as any)._createClusterBubble(
          members,
          [52.372, 4.89],
          undefined,
          expanded
        ).element as HTMLElement;

      const expanded = build(true);
      // On the map, where the avatar's own keyboard handling is live
      document.body.appendChild(expanded);
      const avatar = expanded.querySelector<HTMLElement>("ha-entity-marker")!;
      expect(avatar.getAttribute("role")).toBe("button");
      expect(avatar.tabIndex).toBe(0);
      expect(avatar.getAttribute("aria-label")).toBe("Paulus");

      const moreInfo = vi.fn();
      expanded.addEventListener("hass-more-info", moreInfo);
      avatar.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      );
      expect(moreInfo).toHaveBeenCalledOnce();
      expanded.remove();

      // Back in a closed bubble the same avatar is no longer a button
      expect(build(false).querySelector("ha-entity-marker")).toBe(avatar);
      expect(avatar.hasAttribute("role")).toBe(false);
      expect(avatar.hasAttribute("tabindex")).toBe(false);
    });

    it("keeps avatars in a bubble Leaflet shows again after zooming out", async () => {
      const el = await withSize(() =>
        createMap({ clusterMarkers: true, states: NEARBY })
      );
      const map = leafletMap(el)!;
      map.setView([52.3721, 4.8901], 12, { animate: false });
      const zoomedOut = await settledBubble(el);
      expect(zoomedOut.querySelectorAll("ha-entity-marker")).toHaveLength(2);

      map.setZoom(13, { animate: false });
      const zoomedIn = await settledBubble(el, zoomedOut);
      expect(zoomedIn.querySelectorAll("ha-entity-marker")).toHaveLength(2);

      map.setZoom(12, { animate: false });
      const shownAgain = await settledBubble(el, zoomedIn);
      expect(shownAgain.querySelectorAll("ha-entity-marker")).toHaveLength(2);

      // Without a native getAnimations, clusters must not start animations
      // that a later zoom couldn't cancel
      expect(Element.prototype.animate).not.toHaveBeenCalled();
    });
  });

  describe("text labels", () => {
    // jsdom has no layout: a label is 6px per character
    beforeEach(() => {
      vi.spyOn(
        HTMLSpanElement.prototype,
        "getBoundingClientRect"
      ).mockImplementation(function (this: HTMLSpanElement) {
        return { width: (this.textContent?.length ?? 0) * 6 } as DOMRect;
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const fuelPrices = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        clusterData: {
          entityId: `sensor.fuel_${i}`,
          title: `Fuel ${i}`,
          label: "2.109 €",
        },
      }));

    it("widens avatars and their bubble to fit the labels", async () => {
      const el = await createMap({ clusterMarkers: true });
      const { element, size } = (el as any)._createClusterBubble(
        [
          ...fuelPrices(2),
          { clusterData: { entityId: "person.p", title: "P", label: "P" } },
        ],
        [52.372, 4.89]
      );
      const avatars = element.querySelectorAll("ha-entity-marker");
      // 42px of text, 4px padding and a 1px border on each side
      expect(avatars[0].style.getPropertyValue("--ha-marker-width")).toBe(
        "52px"
      );
      expect(avatars[2].style.getPropertyValue("--ha-marker-width")).toBe("");
      expect(size[0]).toBe(52 + 52 + 32 + 2 * 4 + 2 * 6);
    });

    it("wraps an expanded bubble by the widths of its avatars", async () => {
      const el = await createMap({ clusterMarkers: true });
      // Two 52px avatars and a gap fit next to the margins and padding
      Object.defineProperty(el, "offsetWidth", {
        value: 2 * 12 + 2 * 6 + 52 + 4 + 52,
      });
      const { size } = (el as any)._createClusterBubble(
        fuelPrices(3),
        [52.372, 4.89],
        undefined,
        true
      );
      expect(size[0]).toBe(52 + 4 + 52 + 2 * 6);
      const oneRow = (el as any)._createClusterBubble(
        fuelPrices(2),
        [52.372, 4.89],
        undefined,
        true
      );
      expect(size[1] - oneRow.size[1]).toBe(32 + 4);
    });

    it("wraps a closed bubble that is wider than the map", async () => {
      const el = await createMap({ clusterMarkers: true });
      Object.defineProperty(el, "offsetWidth", {
        value: 2 * 12 + 2 * 6 + 52 + 4 + 52,
      });
      const { size } = (el as any)._createClusterBubble(
        fuelPrices(5),
        [52.372, 4.89]
      );
      // Three avatars and the count, two to a row
      expect(size[0]).toBe(52 + 4 + 52 + 2 * 6);
      const twoRows = (el as any)._createClusterBubble(
        fuelPrices(2),
        [52.372, 4.89]
      );
      expect(size[1] - twoRows.size[1]).toBe(32 + 4);
    });

    it("measures labels again once a hidden map is shown", async () => {
      const el = await createMap({ clusterMarkers: true });
      vi.mocked(
        HTMLSpanElement.prototype.getBoundingClientRect
      ).mockReturnValueOnce({
        width: 0,
      } as DOMRect);
      const hidden = (el as any)._createClusterBubble(
        fuelPrices(1),
        [52.372, 4.89]
      );
      expect(hidden.size[0]).toBe(32 + 2 * 6);

      const draw = vi.spyOn(el as any, "_drawEntities");
      fireResizeObservers();
      expect(draw).toHaveBeenCalledOnce();
      const shown = (el as any)._createClusterBubble(
        fuelPrices(1),
        [52.372, 4.89]
      );
      expect(shown.size[0]).toBe(52 + 2 * 6);
    });

    it("measures again in a new engine container", async () => {
      const el = await createMap({ clusterMarkers: true });
      const build = () =>
        (el as any)._createClusterBubble(fuelPrices(1), [52.372, 4.89]).size[0];
      expect(build()).toBe(52 + 2 * 6);

      vi.mocked(
        HTMLSpanElement.prototype.getBoundingClientRect
      ).mockReturnValueOnce({ width: 60 } as DOMRect);
      const container = el.shadowRoot!.getElementById("map")!;
      container.replaceWith(container.cloneNode());
      expect(build()).toBe(60 + 2 * 4 + 2 + 2 * 6);
    });

    it("rebuilds bubbles when the map width changes", async () => {
      const el = await createMap({ clusterMarkers: true });
      (el as any)._createClusterBubble(fuelPrices(2), [52.372, 4.89]);
      const refresh = vi.spyOn((el as any)._engine, "refreshClusters");
      fireResizeObservers();
      expect(refresh).not.toHaveBeenCalled();

      Object.defineProperty(el, "offsetWidth", { value: 320 });
      fireResizeObservers();
      expect(refresh).toHaveBeenCalledOnce();
    });

    it("caps a long label at three times the marker size", async () => {
      const el = await createMap({ clusterMarkers: true });
      const { element } = (el as any)._createClusterBubble(
        [
          {
            clusterData: {
              entityId: "sensor.weather",
              title: "Weather",
              label: "Partly cloudy with a chance of rain",
            },
          },
        ],
        [52.372, 4.89]
      );
      expect(
        element
          .querySelector("ha-entity-marker")
          .style.getPropertyValue("--ha-marker-width")
      ).toBe("96px");
    });
  });
});
