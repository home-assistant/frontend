import { ContextProvider } from "@lit/context";
import { LitElement } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  areasContext,
  configContext,
  devicesContext,
  entitiesContext,
  floorsContext,
  internationalizationContext,
  labelsContext,
  statesContext,
  uiContext,
} from "../../../../src/data/context";
import type { LabelRegistryEntry } from "../../../../src/data/label/label_registry";
import { StrategyDependenciesController } from "../../../../src/panels/lovelace/strategies/strategy-dependencies-controller";
import type {
  LovelaceStrategyDependency,
  LovelaceStrategy,
} from "../../../../src/panels/lovelace/strategies/types";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../../src/types";

class TestHost extends LitElement {}
if (!customElements.get("test-strategy-deps-host")) {
  customElements.define("test-strategy-deps-host", TestHost);
}

declare global {
  interface HTMLElementTagNameMap {
    "test-strategy-deps-host": TestHost;
  }
}

let strategyCounter = 0;
const uniqueName = (prefix: string) => `${prefix}-${++strategyCounter}`;

const registerCustomStrategy = (
  name: string,
  configType: "dashboard" | "view" | "section",
  definition: Partial<LovelaceStrategy>
) => {
  const tag = `ll-strategy-${configType}-${name}`;
  class StrategyEl extends HTMLElement {
    static registryDependencies = definition.registryDependencies;

    static shouldRegenerate = definition.shouldRegenerate;

    static generate = definition.generate ?? (async () => ({}));
  }
  customElements.define(tag, StrategyEl);
  return `custom:${name}`;
};

const createContextRoot = (options?: {
  coreState?: HomeAssistantConfig["config"]["state"];
  provideLabels?: boolean;
}) => {
  const root = document.createElement("div");
  document.body.append(root);

  const entities = new ContextProvider(root, {
    context: entitiesContext,
    initialValue: {} as HomeAssistant["entities"],
  });
  const devices = new ContextProvider(root, {
    context: devicesContext,
    initialValue: {} as HomeAssistant["devices"],
  });
  const areas = new ContextProvider(root, {
    context: areasContext,
    initialValue: {} as HomeAssistant["areas"],
  });
  const floors = new ContextProvider(root, {
    context: floorsContext,
    initialValue: {} as HomeAssistant["floors"],
  });
  const states = new ContextProvider(root, {
    context: statesContext,
    initialValue: {} as HomeAssistant["states"],
  });
  const ui = new ContextProvider(root, {
    context: uiContext,
    initialValue: { panels: {} } as HomeAssistantUI,
  });
  const config = new ContextProvider(root, {
    context: configContext,
    initialValue: {
      config: { state: options?.coreState ?? "RUNNING" },
    } as HomeAssistantConfig,
  });
  const localize = vi.fn((key: string) => key);
  const i18n = new ContextProvider(root, {
    context: internationalizationContext,
    initialValue: { localize } as unknown as HomeAssistantInternationalization,
  });
  const labels = options?.provideLabels
    ? new ContextProvider(root, {
        context: labelsContext,
        initialValue: [] as LabelRegistryEntry[],
      })
    : undefined;

  return {
    root,
    entities,
    devices,
    areas,
    floors,
    states,
    ui,
    config,
    i18n,
    labels,
    localize,
  };
};

afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
});

describe("StrategyDependenciesController", () => {
  it("tracks only declared registryDependencies via contexts and ignores states", () => {
    const ctx = createContextRoot();
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const strategyType = registerCustomStrategy(
      uniqueName("areas-panels"),
      "view",
      {
        registryDependencies: ["areas", "panels"],
      }
    );

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("view", { type: strategyType });

    // Initial delivery must not trigger regeneration
    expect(onRegenerate).not.toHaveBeenCalled();

    // Unlisted registries and states must not trigger regeneration
    ctx.entities.setValue({} as HomeAssistant["entities"]);
    ctx.devices.setValue({} as HomeAssistant["devices"]);
    ctx.floors.setValue({} as HomeAssistant["floors"]);
    ctx.states.setValue({} as HomeAssistant["states"]);
    // uiContext change with same panels ref must not trigger regeneration
    ctx.ui.setValue({
      ...ctx.ui.value,
      kioskMode: true,
    } as HomeAssistantUI);
    expect(onRegenerate).not.toHaveBeenCalled();

    // Listed dependencies trigger regeneration
    ctx.areas.setValue({} as HomeAssistant["areas"]);
    expect(onRegenerate).toHaveBeenCalledTimes(1);

    ctx.ui.setValue({
      ...ctx.ui.value,
      panels: {},
    } as HomeAssistantUI);
    expect(onRegenerate).toHaveBeenCalledTimes(2);
  });

  it("uses default dependencies when omitted and none when empty", () => {
    const ctx = createContextRoot();
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const defaultType = registerCustomStrategy(uniqueName("default"), "view", {
      registryDependencies: undefined,
    });
    const emptyType = registerCustomStrategy(uniqueName("empty"), "view", {
      registryDependencies: [],
    });

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("view", { type: defaultType });

    ctx.entities.setValue({} as HomeAssistant["entities"]);
    ctx.devices.setValue({} as HomeAssistant["devices"]);
    ctx.areas.setValue({} as HomeAssistant["areas"]);
    ctx.floors.setValue({} as HomeAssistant["floors"]);
    ctx.ui.setValue({ panels: {} } as HomeAssistantUI);
    expect(onRegenerate).toHaveBeenCalledTimes(4);

    // Switching to [] unsubscribes from all registries
    controller.setStrategy("view", { type: emptyType });
    ctx.entities.setValue({} as HomeAssistant["entities"]);
    ctx.areas.setValue({} as HomeAssistant["areas"]);
    expect(onRegenerate).toHaveBeenCalledTimes(4);
  });

  it("subscribes to lazy labelsContext only when 'labels' is declared", () => {
    const ctx = createContextRoot();
    const labelRequests = vi.fn();
    ctx.root.addEventListener("context-request", (ev: Event) => {
      if ((ev as Event & { context?: unknown }).context === labelsContext) {
        labelRequests();
      }
    });

    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const noLabelsType = registerCustomStrategy(
      uniqueName("no-labels"),
      "section",
      { registryDependencies: ["entities"] }
    );
    const withLabelsType = registerCustomStrategy(
      uniqueName("with-labels"),
      "section",
      { registryDependencies: ["labels"] }
    );

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("section", { type: noLabelsType });
    expect(labelRequests).not.toHaveBeenCalled();

    const labelsProvider = new ContextProvider(ctx.root, {
      context: labelsContext,
      initialValue: [] as LabelRegistryEntry[],
    });

    controller.setStrategy("section", { type: withLabelsType });
    expect(labelRequests).toHaveBeenCalledTimes(1);
    expect(onRegenerate).not.toHaveBeenCalled();

    labelsProvider.setValue([{ label_id: "l1" } as LabelRegistryEntry]);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("gates updates on RUNNING state and regenerates on transition to RUNNING", () => {
    const ctx = createContextRoot({ coreState: "STARTING" });
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const strategyType = registerCustomStrategy(
      uniqueName("starting"),
      "dashboard",
      { registryDependencies: ["areas"] }
    );

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("dashboard", { type: strategyType });

    // Dependency updates while STARTING must not trigger regeneration
    ctx.areas.setValue({} as HomeAssistant["areas"]);
    expect(onRegenerate).not.toHaveBeenCalled();

    // Transition to RUNNING triggers regeneration once
    ctx.config.setValue({
      config: { state: "RUNNING" },
    } as HomeAssistantConfig);
    expect(onRegenerate).toHaveBeenCalledTimes(1);

    // Subsequent dependency update while RUNNING triggers regeneration
    ctx.areas.setValue({} as HomeAssistant["areas"]);
    expect(onRegenerate).toHaveBeenCalledTimes(2);
  });

  it("tracks localize changes via internationalizationContext when enabled", () => {
    const ctx = createContextRoot();
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const strategyType = registerCustomStrategy(uniqueName("i18n"), "view", {
      registryDependencies: [],
    });

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
      regenerateOnLocalize: true,
    });
    controller.setStrategy("view", { type: strategyType });

    // Same localize ref must not regenerate
    ctx.i18n.setValue({
      localize: ctx.localize,
      language: "en",
    } as unknown as HomeAssistantInternationalization);
    expect(onRegenerate).not.toHaveBeenCalled();

    // New localize ref triggers regeneration
    ctx.i18n.setValue({
      localize: vi.fn((key: string) => key),
    } as unknown as HomeAssistantInternationalization);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("updates subscriptions when an async strategy element becomes defined", async () => {
    const ctx = createContextRoot();
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const name = uniqueName("async");
    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("view", { type: `custom:${name}` });

    // Define the strategy later with only ["panels"]
    registerCustomStrategy(name, "view", {
      registryDependencies: ["panels"] as readonly LovelaceStrategyDependency[],
    });
    await customElements.whenDefined(`ll-strategy-view-${name}`);
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    // Default dependencies were unsubscribed
    ctx.entities.setValue({} as HomeAssistant["entities"]);
    expect(onRegenerate).not.toHaveBeenCalled();

    // Declared dependency triggers regeneration
    ctx.ui.setValue({ panels: {} } as HomeAssistantUI);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("ignores updates while disconnected and catches up on reconnect", () => {
    const ctx = createContextRoot();
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const strategyType = registerCustomStrategy(
      uniqueName("reconnect"),
      "dashboard",
      { registryDependencies: ["areas"] }
    );

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("dashboard", { type: strategyType });

    // Disconnect and reconnect with no change: no regeneration
    host.remove();
    ctx.root.append(host);
    expect(onRegenerate).not.toHaveBeenCalled();

    // Disconnect, change areas while away, then reconnect: regenerates once
    host.remove();
    ctx.areas.setValue({} as HomeAssistant["areas"]);
    expect(onRegenerate).not.toHaveBeenCalled();

    ctx.root.append(host);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("supports legacy shouldRegenerate fallback for custom strategies only", () => {
    const ctx = createContextRoot();
    const onRegenerate = vi.fn();
    const host = document.createElement("test-strategy-deps-host") as TestHost;
    ctx.root.append(host);

    const shouldRegenerate = vi.fn(
      (_config, oldHass: HomeAssistant, newHass: HomeAssistant) =>
        oldHass.states !== newHass.states
    );
    const customType = registerCustomStrategy(uniqueName("legacy"), "view", {
      shouldRegenerate,
    });

    const controller = new StrategyDependenciesController(host, {
      onRegenerate,
    });
    controller.setStrategy("view", { type: customType });

    // Context registry updates are bypassed when shouldRegenerate is defined
    ctx.entities.setValue({} as HomeAssistant["entities"]);
    expect(onRegenerate).not.toHaveBeenCalled();

    const sharedStates = {} as HomeAssistant["states"];
    const hass1 = { states: sharedStates } as HomeAssistant;
    const hass2 = { states: sharedStates } as HomeAssistant;
    const hass3 = { states: {} } as HomeAssistant;

    controller.hassUpdated(hass1, hass2);
    expect(shouldRegenerate).toHaveBeenCalledTimes(1);
    expect(onRegenerate).not.toHaveBeenCalled();

    controller.hassUpdated(hass2, hass3);
    expect(shouldRegenerate).toHaveBeenCalledTimes(2);
    expect(onRegenerate).toHaveBeenCalledTimes(1);

    // Cached view/panel pattern: hass assigned while disconnected, then reconnected
    host.remove();
    const hass4 = { states: {} } as HomeAssistant;
    controller.hassUpdated(hass3, hass4);
    expect(shouldRegenerate).toHaveBeenCalledTimes(2);
    expect(onRegenerate).toHaveBeenCalledTimes(1);

    ctx.root.append(host);
    expect(shouldRegenerate).toHaveBeenCalledTimes(3);
    expect(shouldRegenerate).toHaveBeenLastCalledWith(
      { type: customType },
      hass3,
      hass4
    );
    expect(onRegenerate).toHaveBeenCalledTimes(2);
  });
});
