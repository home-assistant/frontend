import { ContextProvider } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configContext,
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
} from "../../../../src/data/context";
import { EntityStatesHub } from "../../../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "../../../state/mock-entity-states-store";
import "../../../../src/panels/lovelace/cards/hui-area-card";
import type { HuiAreaCard } from "../../../../src/panels/lovelace/cards/hui-area-card";
import type { AreaCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../src/types";

// Bundler-defined globals the card's import graph reads at eval time.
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

const temperature = (entityId: string, state: string): HassEntityState =>
  ({
    entity_id: entityId,
    state,
    attributes: { device_class: "temperature", unit_of_measurement: "°C" },
  }) as unknown as HassEntityState;

const registries = {
  areas: {
    kitchen: {
      area_id: "kitchen",
      name: "Kitchen",
      temperature_entity_id: null,
    },
    hall: {
      area_id: "hall",
      name: "Hall",
      temperature_entity_id: "sensor.hall_reference",
    },
  },
  devices: {},
  floors: {},
  entities: {
    "sensor.kitchen_a": { entity_id: "sensor.kitchen_a", area_id: "kitchen" },
    "sensor.kitchen_b": { entity_id: "sensor.kitchen_b", area_id: "kitchen" },
    "sensor.kitchen_config": {
      entity_id: "sensor.kitchen_config",
      area_id: "kitchen",
      entity_category: "config",
    },
    "sensor.hall_reference": {
      entity_id: "sensor.hall_reference",
      area_id: "outside",
    },
    "sensor.outside": { entity_id: "sensor.outside", area_id: "outside" },
  },
} as unknown as HomeAssistantRegistries;

let hosts: HTMLElement[] = [];

const mount = async (area: string) => {
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: {
      locale: { language: "en", number_format: "language" },
      localize: (key: string) => key,
    } as unknown as HomeAssistantInternationalization,
  });
  new ContextProvider(host, {
    context: formattersContext,
    initialValue: {
      formatEntityState: (stateObj: HassEntityState) => `${stateObj.state} °C`,
    } as unknown as HomeAssistantFormatters,
  });
  new ContextProvider(host, {
    context: configContext,
    initialValue: {
      config: { unit_system: { temperature: "°C" } },
    } as unknown as HomeAssistantConfig,
  });
  new ContextProvider(host, {
    context: registriesContext,
    initialValue: registries,
  });
  const store = createMockEntityStatesStore({
    "sensor.kitchen_a": temperature("sensor.kitchen_a", "20"),
    "sensor.kitchen_b": temperature("sensor.kitchen_b", "22"),
    "sensor.kitchen_config": temperature("sensor.kitchen_config", "90"),
    "sensor.hall_reference": temperature("sensor.hall_reference", "18"),
    "sensor.outside": temperature("sensor.outside", "5"),
  });
  new ContextProvider(host, {
    context: entityStatesHubContext,
    initialValue: new EntityStatesHub(store),
  });

  const element = document.createElement("hui-area-card") as HuiAreaCard;
  element.setConfig({
    type: "area",
    area,
    display_type: "compact",
    sensor_classes: ["temperature"],
  } as AreaCardConfig);
  host.appendChild(element);
  document.body.appendChild(host);
  hosts.push(host);
  await element.updateComplete;

  const secondary = () =>
    (
      element.shadowRoot!.querySelector("ha-tile-info") as unknown as {
        secondary?: string;
      }
    ).secondary?.replace(/\s/gu, " ");

  return { element, store, secondary };
};

afterEach(() => {
  hosts.forEach((host) => host.remove());
  hosts = [];
});

describe("hui-area-card", () => {
  it("only shows and follows the entities in its area", async () => {
    const { element, store, secondary } = await mount("kitchen");
    expect(secondary()).toBe("21 °C");

    const update = vi.spyOn(
      element as unknown as { update: () => void },
      "update"
    );
    store.set(temperature("sensor.outside", "6"));
    store.set(temperature("sensor.kitchen_config", "91"));
    await element.updateComplete;
    expect(update).not.toHaveBeenCalled();

    store.set(temperature("sensor.kitchen_b", "24"));
    await element.updateComplete;
    expect(update).toHaveBeenCalledTimes(1);
    expect(secondary()).toBe("22 °C");
  });

  it("follows the area temperature sensor outside the area", async () => {
    const { element, store, secondary } = await mount("hall");
    expect(secondary()).toBe("18 °C");

    store.set(temperature("sensor.hall_reference", "19"));
    await element.updateComplete;
    expect(secondary()).toBe("19 °C");
  });
});
