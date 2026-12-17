import { ContextEvent, type Context } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { LocalizeFunc } from "../../../common/translations/localize";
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
  unsubscribe?: () => void;
  hasValue: boolean;
  value: unknown;
}

export interface StrategyDependenciesControllerOptions {
  onRegenerate: () => void;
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
 * are supported via {@link hassUpdated}.
 */
export class StrategyDependenciesController implements ReactiveController {
  private readonly _host: ReactiveControllerHost & HTMLElement;

  private readonly _onRegenerate: () => void;

  private readonly _regenerateOnRunning: boolean;

  private readonly _regenerateOnLocalize: boolean;

  private _connected: boolean;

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

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    options: StrategyDependenciesControllerOptions
  ) {
    this._host = host;
    this._onRegenerate = options.onRegenerate;
    this._regenerateOnRunning = options.regenerateOnRunning ?? true;
    this._regenerateOnLocalize = options.regenerateOnLocalize ?? false;
    this._connected = host.isConnected;
    host.addController(this);
  }

  public hostConnected(): void {
    this._connected = true;
    if (!this._configType || !this._strategyConfig) {
      return;
    }
    this._connectBaseSubscriptions();
    this._connectDependencySubscriptions();
    if (this._pendingLegacyOldHass && this._pendingLegacyNewHass) {
      const oldHass = this._pendingLegacyOldHass;
      const newHass = this._pendingLegacyNewHass;
      this._pendingLegacyOldHass = undefined;
      this._pendingLegacyNewHass = undefined;
      this.hassUpdated(oldHass, newHass);
    }
  }

  public hostDisconnected(): void {
    this._connected = false;
    this._disconnectSubscriptions();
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
    this._legacyStrategy = undefined;
    this._pendingLegacyOldHass = undefined;
    this._pendingLegacyNewHass = undefined;
    this._clearDependencySubscriptions();

    if (!this._configSub) {
      this._configSub = { hasValue: false, value: undefined };
    }
    if (this._regenerateOnLocalize && !this._localizeSub) {
      this._localizeSub = { hasValue: false, value: undefined };
    }
    if (this._connected) {
      this._connectBaseSubscriptions();
    }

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
    this._legacyStrategy = undefined;
    this._pendingLegacyOldHass = undefined;
    this._pendingLegacyNewHass = undefined;
    this._coreState = undefined;
    this._disconnectSubscriptions();
    this._configSub = undefined;
    this._localizeSub = undefined;
    this._depSubs.clear();
  }

  /**
   * Legacy fallback for custom strategies that still implement
   * `shouldRegenerate(config, oldHass, newHass)`. Returns immediately for
   * strategies using `registryDependencies`.
   */
  public hassUpdated(oldHass: HomeAssistant, newHass: HomeAssistant): void {
    const strategy = this._legacyStrategy;
    if (!strategy?.shouldRegenerate || !this._strategyConfig) {
      return;
    }
    if (!this._connected) {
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
      this._legacyStrategy = strategy;
      this._clearDependencySubscriptions();
      return;
    }
    this._legacyStrategy = undefined;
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
        sub.unsubscribe?.();
        sub.unsubscribe = undefined;
        this._depSubs.delete(dep);
      }
    }

    for (const dep of next) {
      if (this._depSubs.has(dep)) {
        continue;
      }
      const sub: ActiveSubscription = { hasValue: false, value: undefined };
      this._depSubs.set(dep, sub);
      if (this._connected) {
        this._connectDependency(dep, sub);
      }
    }
  }

  private _connectBaseSubscriptions(): void {
    if (this._configSub && !this._configSub.unsubscribe) {
      const sub = this._configSub;
      sub.unsubscribe = this._subscribeContext(
        configContext,
        (value: HomeAssistantConfig | undefined) => {
          const nextState = value?.config?.state;
          const prevState = sub.value as HassConfig["state"] | undefined;
          this._coreState = nextState;
          if (!sub.hasValue) {
            sub.hasValue = true;
            sub.value = nextState;
            return;
          }
          if (nextState === prevState) {
            return;
          }
          sub.value = nextState;
          if (
            this._regenerateOnRunning &&
            prevState !== undefined &&
            prevState !== "RUNNING" &&
            nextState === "RUNNING"
          ) {
            this._onRegenerate();
          }
        }
      );
    }

    if (
      this._regenerateOnLocalize &&
      this._localizeSub &&
      !this._localizeSub.unsubscribe
    ) {
      const sub = this._localizeSub;
      sub.unsubscribe = this._subscribeContext(
        internationalizationContext,
        (value: HomeAssistantInternationalization | undefined) => {
          const nextLocalize: LocalizeFunc | undefined = value?.localize;
          if (!sub.hasValue) {
            sub.hasValue = true;
            sub.value = nextLocalize;
            return;
          }
          if (nextLocalize === sub.value) {
            return;
          }
          sub.value = nextLocalize;
          if (this._coreState === "RUNNING") {
            this._onRegenerate();
          }
        }
      );
    }
  }

  private _connectDependencySubscriptions(): void {
    for (const [dep, sub] of this._depSubs) {
      if (!sub.unsubscribe) {
        this._connectDependency(dep, sub);
      }
    }
  }

  private _connectDependency(
    dep: LovelaceStrategyDependency,
    sub: ActiveSubscription
  ): void {
    const binding = DEPENDENCY_BINDINGS[dep];
    if (!binding) {
      return;
    }
    sub.unsubscribe = this._subscribeContext(binding.context, (raw) => {
      const next = binding.select(raw);
      if (!sub.hasValue) {
        sub.hasValue = true;
        sub.value = next;
        return;
      }
      if (next === sub.value) {
        return;
      }
      sub.value = next;
      if (this._coreState === "RUNNING") {
        this._onRegenerate();
      }
    });
  }

  private _clearDependencySubscriptions(): void {
    for (const sub of this._depSubs.values()) {
      sub.unsubscribe?.();
      sub.unsubscribe = undefined;
    }
    this._depSubs.clear();
  }

  private _disconnectSubscriptions(): void {
    if (this._configSub) {
      this._configSub.unsubscribe?.();
      this._configSub.unsubscribe = undefined;
    }
    if (this._localizeSub) {
      this._localizeSub.unsubscribe?.();
      this._localizeSub.unsubscribe = undefined;
    }
    for (const sub of this._depSubs.values()) {
      sub.unsubscribe?.();
      sub.unsubscribe = undefined;
    }
  }

  private _subscribeContext<ValueType>(
    context: Context<unknown, ValueType>,
    onValue: (value: ValueType) => void
  ): () => void {
    let activeUnsubscribe: (() => void) | undefined;
    let disposed = false;

    const callback = (value: ValueType, unsubscribe?: () => void) => {
      if (disposed) {
        unsubscribe?.();
        return;
      }
      if (activeUnsubscribe && activeUnsubscribe !== unsubscribe) {
        activeUnsubscribe();
      }
      activeUnsubscribe = unsubscribe;
      onValue(value);
    };

    this._host.dispatchEvent(
      new ContextEvent(context, this._host, callback, true)
    );

    return () => {
      disposed = true;
      activeUnsubscribe?.();
      activeUnsubscribe = undefined;
    };
  }
}
