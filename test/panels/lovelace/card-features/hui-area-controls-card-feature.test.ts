import { ContextProvider } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { LitElement } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiContext,
  entityStatesHubContext,
  internationalizationContext,
  registriesContext,
} from "../../../../src/data/context";
import { EntityStatesHub } from "../../../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "../../../state/mock-entity-states-store";
import "../../../../src/panels/lovelace/card-features/hui-area-controls-card-feature";
import type { AreaControlsCardFeatureConfig } from "../../../../src/panels/lovelace/card-features/types";
import type { LovelaceCardFeature } from "../../../../src/panels/lovelace/types";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../src/types";

// Bundler-defined globals the feature's import graph reads at eval time.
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

const entity = (entityId: string, state: string): HassEntityState =>
  ({ entity_id: entityId, state, attributes: {} }) as HassEntityState;

const registries = {
  areas: { kitchen: { area_id: "kitchen", name: "Kitchen" } },
  devices: {},
  floors: {},
  entities: {
    "light.kitchen": { entity_id: "light.kitchen", area_id: "kitchen" },
    "sensor.kitchen": { entity_id: "sensor.kitchen", area_id: "kitchen" },
    "light.hall": { entity_id: "light.hall", area_id: "hall" },
    "switch.hall": { entity_id: "switch.hall", area_id: "hall" },
  },
} as unknown as HomeAssistantRegistries;

let hosts: HTMLElement[] = [];

const mount = async (config: Partial<AreaControlsCardFeatureConfig> = {}) => {
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: {
      localize: (key: string) => key,
    } as unknown as HomeAssistantInternationalization,
  });
  new ContextProvider(host, {
    context: apiContext,
    initialValue: {} as HomeAssistantApi,
  });
  new ContextProvider(host, {
    context: registriesContext,
    initialValue: registries,
  });
  const store = createMockEntityStatesStore({
    "light.kitchen": entity("light.kitchen", "off"),
    "sensor.kitchen": entity("sensor.kitchen", "1"),
    "light.hall": entity("light.hall", "off"),
    "switch.hall": entity("switch.hall", "off"),
  });
  new ContextProvider(host, {
    context: entityStatesHubContext,
    initialValue: new EntityStatesHub(store),
  });

  const element = document.createElement(
    "hui-area-controls-card-feature"
  ) as LovelaceCardFeature & LitElement;
  element.setConfig({ type: "area-controls", ...config });
  element.context = { area_id: "kitchen" };
  host.appendChild(element);
  document.body.appendChild(host);
  hosts.push(host);
  await element.updateComplete;

  const buttons = () => [
    ...element.shadowRoot!.querySelectorAll("ha-control-button"),
  ];
  return { element, store, buttons };
};

afterEach(() => {
  hosts.forEach((host) => host.remove());
  hosts = [];
});

describe("hui-area-controls-card-feature", () => {
  it("only follows the control entities of its area", async () => {
    const { element, store, buttons } = await mount();
    expect(buttons()).toHaveLength(1);
    expect(buttons()[0].classList.contains("active")).toBe(false);

    const update = vi.spyOn(
      element as unknown as { update: () => void },
      "update"
    );
    store.set(entity("light.hall", "on"));
    store.set(entity("sensor.kitchen", "2"));
    await element.updateComplete;
    expect(update).not.toHaveBeenCalled();

    store.set(entity("light.kitchen", "on"));
    await element.updateComplete;
    expect(update).toHaveBeenCalledTimes(1);
    expect(buttons()[0].classList.contains("active")).toBe(true);
  });

  it("follows entity controls outside the area", async () => {
    const { element, store, buttons } = await mount({
      controls: ["light", { entity_id: "switch.hall" }],
    });
    expect(buttons()).toHaveLength(2);

    store.set(entity("switch.hall", "on"));
    await element.updateComplete;
    expect(buttons()[1].classList.contains("active")).toBe(true);
  });
});
