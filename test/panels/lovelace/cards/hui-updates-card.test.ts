import { ContextProvider } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configContext,
  internationalizationContext,
  statesContext,
} from "../../../../src/data/context";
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

interface Mounted {
  element: HuiUpdatesCard;
  states: ContextProvider<typeof statesContext>;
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
  const states = new ContextProvider(host, {
    context: statesContext,
    initialValue: {} as HassEntityStates,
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

  return { element, states };
};

afterEach(() => {
  hosts.forEach((host) => host.remove());
  hosts = [];
  vi.restoreAllMocks();
});

describe("hui-updates-card", () => {
  // A changed count makes render() run, so a second call there would show.
  it("counts updates once per states change", async () => {
    const { element, states } = await mount();

    countInstallableUpdates.mockClear();
    countInstallableUpdates.mockReturnValueOnce(1);

    states.setValue({ ...states.value });

    await element.updateComplete;

    expect(countInstallableUpdates).toHaveBeenCalledTimes(1);
  });

  it("shows the card once an update is found", async () => {
    const { element, states } = await mount({ hide_empty: true });

    expect(element.hidden).toBe(true);

    countInstallableUpdates.mockReturnValueOnce(1);
    states.setValue({ ...states.value });
    await element.updateComplete;

    expect(element.hidden).toBe(false);
  });
});
