import { ContextProvider } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configContext,
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
} from "../../../../src/data/context";
import { EntityStatesHub } from "../../../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "../../../state/mock-entity-states-store";
import "../../../../src/panels/lovelace/cards/hui-map-card";
import type { MapCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../../src/types";

vi.hoisted(() => {
  Object.assign(globalThis, {
    __STATIC_PATH__: "/",
    __HASS_URL__: "",
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  });
});

vi.mock("../../../../src/components/map/ha-map", () => ({}));
vi.mock("../../../../src/components/ha-icon-button", () => ({}));

const entity = (
  entityId: string,
  state: string,
  attributes: Record<string, unknown> = {}
): HassEntityState =>
  ({ entity_id: entityId, state, attributes }) as unknown as HassEntityState;

const located = (entityId: string, latitude: number) =>
  entity(entityId, "not_home", { latitude, longitude: 4.9 });

const STATES = {
  "device_tracker.phone": located("device_tracker.phone", 52.1),
  "device_tracker.tablet": located("device_tracker.tablet", 52.2),
  "person.anne": entity("person.anne", "home", { user_id: "anne" }),
  "person.bob": entity("person.bob", "home", { user_id: "bob" }),
  "sensor.temperature": entity("sensor.temperature", "20"),
  "sensor.boat": located("sensor.boat", 52.3),
  "zone.home": entity("zone.home", "0", { latitude: 52, longitude: 4.9 }),
};

let hosts: HTMLElement[] = [];

const mount = async (config: Omit<MapCardConfig, "type">) => {
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: {
      language: "en",
      locale: { language: "en" },
      localize: (key: string) => key,
      translationMetadata: { translations: {} },
    } as unknown as HomeAssistantInternationalization,
  });
  new ContextProvider(host, {
    context: formattersContext,
    initialValue: {
      formatEntityName: (stateObj: HassEntityState) => stateObj.entity_id,
    } as unknown as HomeAssistantFormatters,
  });
  new ContextProvider(host, {
    context: configContext,
    initialValue: {
      config: { components: [] },
      user: { id: "anne" },
    } as unknown as HomeAssistantConfig,
  });
  const store = createMockEntityStatesStore(STATES);
  new ContextProvider(host, {
    context: entityStatesHubContext,
    initialValue: new EntityStatesHub(store),
  });

  const element = document.createElement("hui-map-card") as HTMLElement & {
    setConfig(config: MapCardConfig): void;
    updateComplete: Promise<boolean>;
  };
  element.setConfig({ type: "map", ...config });
  host.appendChild(element);
  document.body.appendChild(host);
  hosts.push(host);
  await element.updateComplete;

  const update = vi.spyOn(
    element as unknown as { update: () => void },
    "update"
  );
  const settle = async () => {
    await element.updateComplete;
    const calls = update.mock.calls.length;
    update.mockClear();
    return calls;
  };
  const mapEntities = () =>
    (
      element.shadowRoot!.querySelector("ha-map") as unknown as {
        entities: { entity_id: string }[];
      }
    ).entities.map((mapEntity) => mapEntity.entity_id);

  // firstUpdated rebuilds the markers in a second update
  await settle();
  return { store, settle, mapEntities };
};

afterEach(() => {
  hosts.forEach((host) => host.remove());
  hosts = [];
});

describe("hui-map-card", () => {
  it("only follows its configured entities", async () => {
    const { store, settle } = await mount({
      entities: ["device_tracker.phone"],
    });

    store.set(located("device_tracker.tablet", 53));
    store.set(entity("sensor.temperature", "21"));
    store.set(entity("person.anne", "away", { user_id: "anne" }));
    expect(await settle()).toBe(0);

    store.set(located("device_tracker.phone", 53));
    expect(await settle()).toBe(1);
  });

  it("follows located entities, people and zones with show_all", async () => {
    const { store, settle, mapEntities } = await mount({ show_all: true });
    expect(mapEntities()).toEqual([
      "device_tracker.phone",
      "device_tracker.tablet",
      "sensor.boat",
      "zone.home",
    ]);

    store.set(entity("sensor.temperature", "21"));
    expect(await settle()).toBe(0);

    store.set(located("sensor.boat", 53));
    expect(await settle()).toBe(1);
    store.set(entity("person.bob", "away", { user_id: "bob" }));
    expect(await settle()).toBe(1);
    store.set(entity("zone.home", "1", { latitude: 52, longitude: 4.9 }));
    expect(await settle()).toBe(1);
  });

  it("follows the user's person and zones for location conditions", async () => {
    const { store, settle, mapEntities } = await mount({
      entities: ["device_tracker.phone"],
      conditions: [{ condition: "location", locations: ["home"] }],
    });
    expect(mapEntities()).toEqual(["device_tracker.phone"]);

    store.set(entity("person.bob", "away", { user_id: "bob" }));
    expect(await settle()).toBe(0);

    store.set(entity("person.anne", "away", { user_id: "anne" }));
    expect(await settle()).toBe(1);
    expect(mapEntities()).toEqual([]);
  });
});
