import { ContextProvider } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configContext,
  entityStatesHubContext,
  internationalizationContext,
} from "../../../../src/data/context";
import { EntityStatesHub } from "../../../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "../../../state/mock-entity-states-store";
import "../../../../src/panels/lovelace/cards/hui-updates-card";
import type { HuiUpdatesCard } from "../../../../src/panels/lovelace/cards/hui-updates-card";
import type { UpdatesCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../../src/types";

const { countInstallableUpdates } = vi.hoisted(() => ({
  countInstallableUpdates: vi.fn((): number => 0),
}));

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

vi.mock("../../../../src/data/update", () => ({
  countInstallableUpdates,
}));

const makeEntity = (entityId: string, state: string): HassEntityState =>
  ({ entity_id: entityId, state, attributes: {} }) as HassEntityState;

interface Mounted {
  element: HuiUpdatesCard;
  store: ReturnType<typeof createMockEntityStatesStore>;
}

let hosts: HTMLElement[] = [];

const mount = async (
  config: Partial<UpdatesCardConfig> = {}
): Promise<Mounted> => {
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: {
      locale: { language: "en" },
      localize: vi.fn((key: string) => key),
    } as unknown as HomeAssistantInternationalization,
  });
  new ContextProvider(host, {
    context: configContext,
    initialValue: { user: { is_admin: true } } as HomeAssistantConfig,
  });
  const store = createMockEntityStatesStore({});
  new ContextProvider(host, {
    context: entityStatesHubContext,
    initialValue: new EntityStatesHub(store),
  });

  const element = document.createElement("hui-updates-card") as HuiUpdatesCard;
  element.setConfig({
    type: "updates",
    hide_empty: false,
    ...config,
  } as UpdatesCardConfig);
  host.appendChild(element);
  document.body.appendChild(host);
  hosts.push(host);
  await element.updateComplete;

  return { element, store };
};

afterEach(() => {
  hosts.forEach((host) => host.remove());
  hosts = [];
  vi.restoreAllMocks();
});

describe("hui-updates-card", () => {
  it("counts updates once per update entity change and skips other entities", async () => {
    const { element, store } = await mount();

    countInstallableUpdates.mockClear();
    store.set(makeEntity("light.kitchen", "on"));
    await element.updateComplete;
    expect(countInstallableUpdates).not.toHaveBeenCalled();

    countInstallableUpdates.mockReturnValueOnce(1);
    store.set(makeEntity("update.core", "on"));
    await element.updateComplete;
    expect(countInstallableUpdates).toHaveBeenCalledTimes(1);
  });

  it("shows the card once an update is found", async () => {
    const { element, store } = await mount({ hide_empty: true });

    expect(element.hidden).toBe(true);

    countInstallableUpdates.mockReturnValueOnce(1);
    store.set(makeEntity("update.core", "on"));
    await element.updateComplete;

    expect(element.hidden).toBe(false);
  });
});
