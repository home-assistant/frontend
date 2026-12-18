import type { Context } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { ReactiveControllerHost } from "lit";
import { ContextSubscriptionController } from "../../../common/decorators/consume";
import {
  areasContext,
  configContext,
  devicesContext,
  entitiesContext,
  floorsContext,
  internationalizationContext,
  labelsContext,
  uiContext,
} from "../../../data/context";
import type { LovelaceStrategyConfig } from "../../../data/lovelace/config/strategy";
import {
  LegacyHassStatesController,
  withHassStates,
} from "../../../state/legacy-hass-states";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../types";
import {
  DEFAULT_REGISTRY_DEPENDENCIES,
  getLoadedLovelaceStrategy,
  whenLovelaceStrategyDefined,
  type LovelaceStrategyConfigType,
} from "./get-strategy";
import type { LovelaceStrategy, LovelaceStrategyDependency } from "./types";

interface DependencyBinding {
  context: Context<unknown, any>;
  select: (value: any) => unknown;
}

const DEPENDENCY_BINDINGS: Record<
  LovelaceStrategyDependency,
  DependencyBinding
> = {
  entities: { context: entitiesContext, select: (value) => value },
  devices: { context: devicesContext, select: (value) => value },
  areas: { context: areasContext, select: (value) => value },
  floors: { context: floorsContext, select: (value) => value },
  labels: { context: labelsContext, select: (value) => value },
  panels: {
    context: uiContext,
    select: (value: HomeAssistantUI | undefined) => value?.panels,
  },
};

interface ActiveSubscription {
  controller?: ContextSubscriptionController<any>;
  hasValue: boolean;
  value: unknown;
}

export interface StrategyDependenciesControllerOptions {
  onRegenerate: () => void;
  /** The host's `hass`, for legacy strategies that compare `hass.states`. */
  getHass: () => HomeAssistant | undefined;
  /** Trigger `onRegenerate` when Home Assistant transitions to `"RUNNING"`. Defaults to `true`. */
  regenerateOnRunning?: boolean;
  /** Trigger `onRegenerate` when `localize` changes while `"RUNNING"`. Defaults to `false`. */
  regenerateOnLocalize?: boolean;
}

/**
 * Tracks a Lovelace strategy's `registryDependencies` (and core `RUNNING`
 * state / optional `localize`) through Lit contexts so strategy hosts never
 * react to `hass.states` updates.
 *
 * Legacy custom strategies that still implement `shouldRegenerate(config, oldHass, newHass)`
 * are supported via {@link hassUpdated}, and get a new `hass` on every state
 * change.
 */
export class StrategyDependenciesController {
  private readonly _host: ReactiveControllerHost & HTMLElement;

  private readonly _onRegenerate: () => void;

  private readonly _regenerateOnRunning: boolean;

  private readonly _regenerateOnLocalize: boolean;

  private _configType?: LovelaceStrategyConfigType;

  private _strategyConfig?: LovelaceStrategyConfig;

  private _strategyType?: string;

  private _generation = 0;

  private _coreState?: HassConfig["state"];

  private _configSub?: ActiveSubscription;

  private _localizeSub?: ActiveSubscription;

  private _depSubs = new Map<LovelaceStrategyDependency, ActiveSubscription>();

  private _legacyStrategy?: LovelaceStrategy;

  private _pendingLegacyOldHass?: HomeAssistant;

  private _pendingLegacyNewHass?: HomeAssistant;

  // The last `hass` given to the legacy strategy, with fixed `states`.
  private _legacyHass?: HomeAssistant;

  private readonly _legacyHassStates: LegacyHassStatesController;

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    options: StrategyDependenciesControllerOptions
  ) {
    this._host = host;
    this._onRegenerate = options.onRegenerate;
    this._regenerateOnRunning = options.regenerateOnRunning ?? true;
    this._regenerateOnLocalize = options.regenerateOnLocalize ?? false;
    this._legacyHassStates = new LegacyHassStatesController(host, {
      getHass: options.getHass,
      onHass: (hass) => {
        const oldHass = this._legacyHass;
        this._legacyHass = hass;
        if (oldHass) {
          this._checkLegacy(oldHass, hass);
        }
      },
    });
  }

  public setStrategy(
    configType: LovelaceStrategyConfigType,
    strategyConfig: LovelaceStrategyConfig
  ): void {
    const strategyType = strategyConfig.type;
    if (!strategyType) {
      this.clear();
      return;
    }

    if (
      this._configType === configType &&
      this._strategyType === strategyType
    ) {
      this._strategyConfig = strategyConfig;
      return;
    }

    this._generation++;
    this._configType = configType;
    this._strategyConfig = strategyConfig;
    this._strategyType = strategyType;
    this._setLegacyStrategy(undefined);
    this._clearDependencySubscriptions();

    this._ensureBaseSubscriptions();

    const loaded = getLoadedLovelaceStrategy(configType, strategyType);
    if (loaded) {
      this._applyStrategy(loaded);
      return;
    }

    this._syncDependencies(DEFAULT_REGISTRY_DEPENDENCIES);
    const generation = this._generation;
    void whenLovelaceStrategyDefined(configType, strategyType).then(
      (strategy) => {
        if (generation !== this._generation || !strategy) {
          return;
        }
        this._applyStrategy(strategy);
      }
    );
  }

  public clear(): void {
    this._generation++;
    this._configType = undefined;
    this._strategyConfig = undefined;
    this._strategyType = undefined;
    this._setLegacyStrategy(undefined);
    this._coreState = undefined;
    this._removeSubscription(this._configSub);
    this._removeSubscription(this._localizeSub);
    this._configSub = undefined;
    this._localizeSub = undefined;
    this._clearDependencySubscriptions();
  }

  /**
   * Legacy fallback for custom strategies that still implement
   * `shouldRegenerate(config, oldHass, newHass)`. Returns immediately for
   * strategies using `registryDependencies`.
   */
  public hassUpdated(oldHass: HomeAssistant, newHass: HomeAssistant): void {
    if (!this._legacyStrategy) {
      return;
    }
    // Keep the states last handed over, so a state change missed while
    // disconnected still shows up as one.
    this._legacyHass = this._legacyHass
      ? withHassStates(newHass, this._legacyHass.states)
      : this._legacyHassStates.apply(newHass);
    this._checkLegacy(oldHass, newHass);
  }

  private _setLegacyStrategy(strategy: LovelaceStrategy | undefined): void {
    this._legacyStrategy = strategy;
    this._pendingLegacyOldHass = undefined;
    this._pendingLegacyNewHass = undefined;
    this._legacyHass = undefined;
    this._legacyHassStates.setActive(Boolean(strategy));
  }

  private _checkLegacy(oldHass: HomeAssistant, newHass: HomeAssistant): void {
    const strategy = this._legacyStrategy;
    if (!strategy?.shouldRegenerate || !this._strategyConfig) {
      return;
    }
    if (!this._host.isConnected) {
      this._pendingLegacyOldHass ??= oldHass;
      this._pendingLegacyNewHass = newHass;
      return;
    }
    if (this._coreState !== "RUNNING") {
      return;
    }
    if (strategy.shouldRegenerate(this._strategyConfig, oldHass, newHass)) {
      this._onRegenerate();
    }
  }

  private _applyStrategy(strategy: LovelaceStrategy): void {
    if (
      this._strategyType?.startsWith("custom:") &&
      strategy.shouldRegenerate
    ) {
      this._setLegacyStrategy(strategy);
      this._clearDependencySubscriptions();
      return;
    }
    this._setLegacyStrategy(undefined);
    this._syncDependencies(
      strategy.registryDependencies ?? DEFAULT_REGISTRY_DEPENDENCIES
    );
  }

  private _syncDependencies(
    dependencies: readonly LovelaceStrategyDependency[]
  ): void {
    const next = new Set(dependencies);

    for (const [dep, sub] of this._depSubs) {
      if (!next.has(dep)) {
        this._removeSubscription(sub);
        this._depSubs.delete(dep);
      }
    }

    for (const dep of next) {
      if (!this._depSubs.has(dep)) {
        this._addDependency(dep);
      }
    }
  }

  // Lit runs `hostConnected()` in registration order, so the config
  // subscription is created before any dependency one.
  private _ensureBaseSubscriptions(): void {
    this._configSub ??= this._subscribe(
      configContext,
      (sub, value: HomeAssistantConfig | undefined) => {
        const nextState = value?.config?.state;
        const prevState = sub.value as HassConfig["state"] | undefined;
        this._coreState = nextState;
        const initial = !sub.hasValue;
        sub.hasValue = true;
        sub.value = nextState;
        if (
          !initial &&
          this._regenerateOnRunning &&
          prevState !== undefined &&
          prevState !== "RUNNING" &&
          nextState === "RUNNING"
        ) {
          this._onRegenerate();
        }
        this._flushPendingLegacy();
      }
    );

    if (this._regenerateOnLocalize) {
      this._localizeSub ??= this._subscribe(
        internationalizationContext,
        (sub, value: HomeAssistantInternationalization | undefined) => {
          this._onValueChanged(sub, value?.localize);
        }
      );
    }
  }

  private _addDependency(dep: LovelaceStrategyDependency): void {
    const binding = DEPENDENCY_BINDINGS[dep];
    if (!binding) {
      return;
    }
    this._depSubs.set(
      dep,
      this._subscribe(binding.context, (sub, raw) => {
        this._onValueChanged(sub, binding.select(raw));
      })
    );
  }

  private _onValueChanged(sub: ActiveSubscription, next: unknown): void {
    const initial = !sub.hasValue;
    const changed = next !== sub.value;
    sub.hasValue = true;
    sub.value = next;
    if (!initial && changed && this._coreState === "RUNNING") {
      this._onRegenerate();
    }
  }

  private _flushPendingLegacy(): void {
    if (!this._pendingLegacyOldHass || !this._pendingLegacyNewHass) {
      return;
    }
    const oldHass = this._pendingLegacyOldHass;
    const newHass = this._pendingLegacyNewHass;
    this._pendingLegacyOldHass = undefined;
    this._pendingLegacyNewHass = undefined;
    this._checkLegacy(oldHass, newHass);
  }

  private _clearDependencySubscriptions(): void {
    for (const sub of this._depSubs.values()) {
      this._removeSubscription(sub);
    }
    this._depSubs.clear();
  }

  private _subscribe<ValueType>(
    context: Context<unknown, ValueType>,
    onValue: (sub: ActiveSubscription, value: ValueType) => void
  ): ActiveSubscription {
    const sub: ActiveSubscription = { hasValue: false, value: undefined };
    sub.controller = new ContextSubscriptionController(
      this._host,
      context,
      (value) => onValue(sub, value)
    );
    return sub;
  }

  private _removeSubscription(sub?: ActiveSubscription): void {
    if (!sub?.controller) {
      return;
    }
    sub.controller.dispose();
    sub.controller = undefined;
  }
}
