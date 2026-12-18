import {
  isStrategySection,
  type LovelaceSectionConfig,
  type LovelaceSectionRawConfig,
  type LovelaceStrategySectionConfig,
} from "../../../data/lovelace/config/section";
import type { LovelaceStrategyConfig } from "../../../data/lovelace/config/strategy";
import type {
  LovelaceConfig,
  LovelaceDashboardStrategyConfig,
  LovelaceRawConfig,
} from "../../../data/lovelace/config/types";
import { isStrategyDashboard } from "../../../data/lovelace/config/types";
import type {
  LovelaceStrategyViewConfig,
  LovelaceViewConfig,
} from "../../../data/lovelace/config/view";
import { isStrategyView } from "../../../data/lovelace/config/view";
import type { LovelaceDashboardSuggestions } from "../../../data/lovelace/dashboard";
import type { AsyncReturnType, HomeAssistant } from "../../../types";
import { cleanLegacyStrategyConfig, isLegacyStrategy } from "./legacy-strategy";
import type {
  LovelaceDashboardStrategy,
  LovelaceDashboardStrategyGetCreateSuggestions,
  LovelaceSectionStrategy,
  LovelaceStrategy,
  LovelaceStrategyDependency,
  LovelaceStrategyGenerateOptions,
  LovelaceViewStrategy,
} from "./types";

const MAX_WAIT_STRATEGY_LOAD = 5000;
const CUSTOM_PREFIX = "custom:";

export const DEFAULT_REGISTRY_DEPENDENCIES: readonly LovelaceStrategyDependency[] =
  ["entities", "devices", "areas", "floors"];

const STRATEGIES: Record<LovelaceStrategyConfigType, Record<string, any>> = {
  dashboard: {
    "original-states": () =>
      import("./original-states/original-states-dashboard-strategy"),
    map: () => import("./map/map-dashboard-strategy"),
    iframe: () => import("./iframe/iframe-dashboard-strategy"),
    areas: () => import("./areas/areas-dashboard-strategy"),
    home: () => import("./home/home-dashboard-strategy"),
    energy: () => import("../../energy/strategies/energy-dashboard-strategy"),
  },
  view: {
    "original-states": () =>
      import("./original-states/original-states-view-strategy"),
    "energy-overview": () =>
      import("../../energy/strategies/energy-overview-view-strategy"),
    energy: () => import("../../energy/strategies/energy-view-strategy"),
    "energy-resource": () =>
      import("../../energy/strategies/energy-resource-view-strategy"),
    gas: () => import("../../energy/strategies/energy-resource-view-strategy"),
    water: () =>
      import("../../energy/strategies/energy-resource-view-strategy"),
    heat: () => import("../../energy/strategies/energy-resource-view-strategy"),
    power: () => import("../../energy/strategies/power-view-strategy"),
    map: () => import("./map/map-view-strategy"),
    iframe: () => import("./iframe/iframe-view-strategy"),
    area: () => import("./areas/area-view-strategy"),
    "areas-overview": () => import("./areas/areas-overview-view-strategy"),
    "home-overview": () => import("./home/home-overview-view-strategy"),
    "home-media-players": () =>
      import("./home/home-media-players-view-strategy"),
    "home-area": () => import("./home/home-area-view-strategy"),
    "home-other-devices": () =>
      import("./home/home-other-devices-view-strategy"),
    light: () => import("../../light/strategies/light-view-strategy"),
    security: () => import("../../security/strategies/security-view-strategy"),
    climate: () => import("../../climate/strategies/climate-view-strategy"),
    maintenance: () =>
      import("../../maintenance/strategies/maintenance-view-strategy"),
  },
  section: {
    "common-controls": () =>
      import("./usage_prediction/common-controls-section-strategy"),
    device: () => import("./device/device-section-strategy"),
    entities: () => import("./entities/entities-section-strategy"),
  },
};

export type LovelaceStrategyConfigType = "dashboard" | "view" | "section";

interface Strategies {
  dashboard: LovelaceDashboardStrategy;
  view: LovelaceViewStrategy;
  section: LovelaceSectionStrategy;
}

type StrategyConfig<T extends LovelaceStrategyConfigType> = AsyncReturnType<
  Strategies[T]["generate"]
>;

type StrategyTag =
  | { type: "builtin"; tag: string }
  | { type: "custom"; tag: string; legacyTag: string };

// Resolves the custom element tag(s) for a strategy. Custom strategies also
// expose a legacy tag. `undefined` means the type is neither built-in nor a
// custom strategy.
const getStrategyTag = (
  configType: LovelaceStrategyConfigType,
  strategyType: string
): StrategyTag | undefined => {
  if (strategyType in STRATEGIES[configType]) {
    return { type: "builtin", tag: `${strategyType}-${configType}-strategy` };
  }
  if (strategyType.startsWith(CUSTOM_PREFIX)) {
    const name = strategyType.slice(CUSTOM_PREFIX.length);
    return {
      type: "custom",
      tag: `ll-strategy-${configType}-${name}`,
      legacyTag: `ll-strategy-${name}`,
    };
  }
  return undefined;
};

export const getLovelaceStrategy = async <T extends LovelaceStrategyConfigType>(
  configType: T,
  strategyType: string
): Promise<LovelaceStrategy> => {
  const tags = getStrategyTag(configType, strategyType);

  if (!tags) {
    throw new Error("Unknown strategy");
  }

  if (tags.type === "builtin") {
    await STRATEGIES[configType][strategyType]();
    return customElements.get(tags.tag) as unknown as Strategies[T];
  }

  const { tag, legacyTag } = tags;

  if (
    (await Promise.race([
      customElements.whenDefined(legacyTag),
      customElements.whenDefined(tag),
      new Promise((resolve) => {
        setTimeout(() => resolve(true), MAX_WAIT_STRATEGY_LOAD);
      }),
    ])) === true
  ) {
    throw new Error(
      `Timeout waiting for strategy element ${tag} to be registered`
    );
  }

  return (customElements.get(tag) ??
    customElements.get(legacyTag)) as unknown as Strategies[T];
};

const generateStrategy = async <T extends LovelaceStrategyConfigType>(
  configType: T,
  renderError: (err: string | Error) => StrategyConfig<T>,
  strategyConfig: LovelaceStrategyConfig,
  hass: HomeAssistant,
  options?: LovelaceStrategyGenerateOptions
): Promise<StrategyConfig<T>> => {
  const strategyType = strategyConfig.type;
  if (!strategyType) {
    // @ts-ignore
    return renderError("No strategy type found");
  }

  try {
    const strategy = await getLovelaceStrategy<T>(configType, strategyType);

    // Backward compatibility for custom strategies for loading old strategies format
    if (isLegacyStrategy(strategy)) {
      if (configType === "dashboard" && "generateDashboard" in strategy) {
        return (await strategy.generateDashboard({
          config: { strategy: strategyConfig, views: [] },
          hass,
        })) as StrategyConfig<T>;
      }
      if (configType === "view" && "generateView" in strategy) {
        return (await strategy.generateView({
          config: { views: [] },
          view: { strategy: strategyConfig },
          hass,
        })) as StrategyConfig<T>;
      }
    }

    const config = cleanLegacyStrategyConfig(strategyConfig);

    return await strategy.generate(config, hass, options);
  } catch (err: any) {
    if (err.message !== "timeout") {
      // eslint-disable-next-line
      console.error(err);
    }
    // @ts-ignore
    return renderError(err);
  }
};

export const generateLovelaceDashboardStrategy = async (
  config: LovelaceDashboardStrategyConfig,
  hass: HomeAssistant
): Promise<LovelaceConfig> => {
  const { strategy, ...base } = config;
  const generated = await generateStrategy(
    "dashboard",
    (err) => ({
      views: [
        {
          title: "Error",
          cards: [
            {
              type: "markdown",
              content: `Error loading the dashboard strategy:\n> ${err}`,
            },
          ],
        },
      ],
    }),
    strategy,
    hass
  );
  return {
    ...base,
    ...generated,
  };
};

export const generateLovelaceViewStrategy = async (
  config: LovelaceStrategyViewConfig,
  hass: HomeAssistant,
  options?: LovelaceStrategyGenerateOptions
): Promise<LovelaceViewConfig> => {
  const { strategy, ...base } = config;
  const generated = await generateStrategy(
    "view",
    (err) => ({
      cards: [
        {
          type: "markdown",
          content: `Error loading the view strategy:\n> ${err}`,
        },
      ],
    }),
    strategy,
    hass,
    options
  );
  return {
    ...base,
    ...generated,
  };
};

export const generateLovelaceSectionStrategy = async (
  config: LovelaceStrategySectionConfig,
  hass: HomeAssistant,
  throwOnError = false
): Promise<LovelaceSectionConfig> => {
  const { strategy, ...base } = config;
  const generated = await generateStrategy(
    "section",
    (err) => {
      if (throwOnError) {
        throw err instanceof Error ? err : new Error(err);
      }
      return {
        cards: [
          {
            type: "markdown",
            content: `Error loading the section strategy:\n> ${err}`,
          },
        ],
      };
    },
    strategy,
    hass
  );
  return {
    ...base,
    ...generated,
  };
};

export const getLoadedLovelaceStrategy = (
  configType: LovelaceStrategyConfigType,
  strategyType: string
): LovelaceStrategy | undefined => {
  const tags = getStrategyTag(configType, strategyType);
  if (!tags) {
    return undefined;
  }
  return (customElements.get(tags.tag) ??
    (tags.type === "custom"
      ? customElements.get(tags.legacyTag)
      : undefined)) as unknown as LovelaceStrategy | undefined;
};

export const whenLovelaceStrategyDefined = async (
  configType: LovelaceStrategyConfigType,
  strategyType: string
): Promise<LovelaceStrategy | undefined> => {
  const existing = getLoadedLovelaceStrategy(configType, strategyType);
  if (existing) {
    return existing;
  }
  const tags = getStrategyTag(configType, strategyType);
  if (!tags) {
    return undefined;
  }
  if (tags.type === "builtin") {
    await customElements.whenDefined(tags.tag);
    return getLoadedLovelaceStrategy(configType, strategyType);
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      customElements.whenDefined(tags.tag),
      customElements.whenDefined(tags.legacyTag),
      new Promise<void>((resolve) => {
        timeoutId = setTimeout(resolve, MAX_WAIT_STRATEGY_LOAD);
      }),
    ]);
  } finally {
    clearTimeout(timeoutId);
  }
  return getLoadedLovelaceStrategy(configType, strategyType);
};

export const expandLovelaceSectionStrategies = async (
  section: LovelaceSectionRawConfig,
  hass: HomeAssistant,
  throwOnError = false
): Promise<LovelaceSectionConfig> => {
  let newSection: LovelaceSectionConfig;
  if (isStrategySection(section)) {
    const { disabled: _disabled, ...generated } =
      await generateLovelaceSectionStrategy(section, hass, throwOnError);
    newSection = generated;
  } else {
    newSection = { ...section };
  }

  if (newSection.sections) {
    newSection.sections = await Promise.all(
      newSection.sections.map((childSection) =>
        expandLovelaceSectionStrategies(childSection, hass, throwOnError)
      )
    );
  }

  return newSection;
};

/**
 * Find all references to strategies and replaces them with the generated output
 */
export const expandLovelaceConfigStrategies = async (
  config: LovelaceRawConfig,
  hass: HomeAssistant
): Promise<LovelaceConfig> => {
  const newConfig = isStrategyDashboard(config)
    ? await generateLovelaceDashboardStrategy(config, hass)
    : { ...config };

  newConfig.views = await Promise.all(
    newConfig.views.map(async (view) => {
      const newView = isStrategyView(view)
        ? await generateLovelaceViewStrategy(view, hass)
        : { ...view };

      if (newView.sections) {
        newView.sections = await Promise.all(
          newView.sections.map((section) =>
            expandLovelaceSectionStrategies(section, hass)
          )
        );
      }

      return newView;
    })
  );

  return newConfig;
};

interface DashboardStrategyClassWithSuggestions extends LovelaceDashboardStrategy {
  getCreateSuggestions?: LovelaceDashboardStrategyGetCreateSuggestions;
}

async function readDashboardCreateSuggestions(
  hass: HomeAssistant,
  strategyClass: DashboardStrategyClassWithSuggestions
): Promise<LovelaceDashboardSuggestions | undefined> {
  const fn = strategyClass.getCreateSuggestions;
  if (typeof fn !== "function") {
    return undefined;
  }
  return fn.call(strategyClass, hass);
}

/** Loads a dashboard strategy and any optional create-dialog field suggestions. */
export async function loadDashboardStrategyWithCreateSuggestions(
  hass: HomeAssistant,
  strategyType: string
): Promise<{
  strategyClass: LovelaceDashboardStrategy;
  fieldSuggestions: LovelaceDashboardSuggestions | undefined;
}> {
  const strategyClass = (await getLovelaceStrategy(
    "dashboard",
    strategyType
  )) as LovelaceDashboardStrategy;
  const fieldSuggestions = await readDashboardCreateSuggestions(
    hass,
    strategyClass
  );
  return { strategyClass, fieldSuggestions };
}
