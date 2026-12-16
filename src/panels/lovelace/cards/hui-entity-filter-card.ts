import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { ReactiveElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import {
  configContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../data/context";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../types";
import { computeCardSize } from "../common/compute-card-size";
import { computeEntityFilterEntityIds } from "../common/compute-entity-filter-entity-ids";
import { evaluateStateFilter } from "../common/evaluate-filter";
import { findEntities } from "../common/find-entities";
import { processConfigEntities } from "../common/process-config-entities";
import type { ConditionHass } from "../common/validate-condition";
import {
  addEntityToCondition,
  checkConditionsMet,
} from "../common/validate-condition";
import type { EntityFilterEntityConfig } from "../entity-rows/types";
import type { LovelaceCard } from "../types";
import type { HuiCard } from "./hui-card";
import type { EntityFilterCardConfig } from "./types";

@customElement("hui-entity-filter-card")
export class HuiEntityFilterCard
  extends ReactiveElement
  implements LovelaceCard
{
  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): EntityFilterCardConfig {
    const maxEntities = 3;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFallback,
      ["light", "switch", "sensor"]
    );

    return {
      type: "entity-filter",
      entities: foundEntities,
      conditions: foundEntities[0]
        ? [
            {
              condition: "state",
              state: hass.states[foundEntities[0]].state,
            },
          ]
        : [],
      card: { type: "entities" },
    };
  }

  public connectedWhileHidden = true;

  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._element) {
      this._element.hass = hass;
    }
  }

  @property({ attribute: false }) public layout?: string;

  @property({ type: Boolean }) public preview = false;

  @state() private _config?: EntityFilterCardConfig;

  @state() private _entityIds?: string[];

  private _latestStates?: HassEntityStates;

  // Keeps the previous states object until a tracked entity changes, so
  // unrelated state updates don't rerun the filter.
  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HuiEntityFilterCard, states) {
      this._latestStates = states ?? undefined;
      const previous = this._states;
      if (
        previous &&
        states &&
        (!this._entityIds ||
          this._entityIds.every((id) => states[id] === previous[id]))
      ) {
        return previous;
      }
      return states ?? undefined;
    },
    watch: ["_entityIds"],
  })
  private _states?: HassEntityStates;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: HomeAssistantConfig;

  @consume({ context: registriesContext, subscribe: true })
  private _registries?: HomeAssistantRegistries;

  private _element?: HuiCard;

  private _configEntities?: EntityFilterEntityConfig[];

  private _baseCardConfig?: LovelaceCardConfig;

  private _oldEntities?: EntityFilterEntityConfig[];

  public getCardSize(): number | Promise<number> {
    return this._element ? computeCardSize(this._element) : 1;
  }

  public setConfig(config: EntityFilterCardConfig): void {
    if (
      !config.entities ||
      !config.entities.length ||
      !Array.isArray(config.entities)
    ) {
      throw new Error("Entities must be specified");
    }

    if (
      !config.conditions &&
      !config.state_filter &&
      !config.entities.some(
        (entity) =>
          typeof entity === "object" &&
          (entity.state_filter || entity.conditions)
      )
    ) {
      throw new Error("At least one conditions or state_filter is required");
    }

    if (
      (config.conditions && !Array.isArray(config.conditions)) ||
      (config.state_filter && !Array.isArray(config.state_filter)) ||
      config.entities.some(
        (entity) =>
          typeof entity === "object" &&
          ((entity.state_filter && !Array.isArray(entity.state_filter)) ||
            (entity.conditions && !Array.isArray(entity.conditions)))
      )
    ) {
      throw new Error("Conditions or state_filter must be an array");
    }

    if (
      (config.conditions && config.state_filter) ||
      config.entities.some(
        (entity) =>
          typeof entity === "object" && entity.state_filter && entity.conditions
      )
    ) {
      throw new Error(
        "Conditions and state_filter may not be simultaneously defined"
      );
    }

    this._configEntities = processConfigEntities(config.entities);
    this._entityIds = computeEntityFilterEntityIds(
      this._configEntities,
      config.conditions
    );
    this._config = config;
    this._baseCardConfig = {
      type: "entities",
      entities: [],
      ...this._config.card,
    };

    if (this.lastChild) {
      this.removeChild(this.lastChild);
    }

    this._element = this._createCardElement(this._baseCardConfig);
  }

  protected createRenderRoot() {
    return this;
  }

  protected update(changedProps: PropertyValues<this>) {
    super.update(changedProps);
    if (this._element) {
      this._element.preview = this.preview;
      this._element.layout = this.layout;
    }
    if (
      !this._latestStates ||
      !this._i18n ||
      !this._hassConfig ||
      !this._config ||
      !this._configEntities ||
      !this._element
    ) {
      return;
    }

    const states = this._latestStates;
    const conditionHass: ConditionHass = {
      states,
      user: this._hassConfig.user,
      locale: this._i18n.locale,
      config: this._hassConfig.config,
      entities: this._registries?.entities ?? {},
      devices: this._registries?.devices ?? {},
      areas: this._registries?.areas ?? {},
    };

    const entitiesList = this._configEntities.filter((entityConf) => {
      const stateObj = states[entityConf.entity];
      if (!stateObj) return false;

      const conditions = entityConf.conditions ?? this._config!.conditions;
      if (conditions && !entityConf.state_filter) {
        const conditionWithEntity = conditions.map((condition) =>
          addEntityToCondition(condition, entityConf.entity)
        );
        return checkConditionsMet(conditionWithEntity, conditionHass, {});
      }

      const filters = entityConf.state_filter ?? this._config!.state_filter;
      if (filters) {
        return filters.some((filter) => evaluateStateFilter(stateObj, filter));
      }

      return true;
    });

    if (
      entitiesList.length === 0 &&
      this._config.show_empty === false &&
      !this.preview
    ) {
      if (!this.hidden) {
        this.style.display = "none";
        this.toggleAttribute("hidden", true);
        fireEvent(this, "card-visibility-changed", { value: false });
      }
      return;
    }

    if (!this.lastChild) {
      this._element.config = {
        ...this._baseCardConfig!,
        entities: entitiesList,
      };
      this._oldEntities = entitiesList;
    } else {
      const isSame =
        this._oldEntities &&
        entitiesList.length === this._oldEntities.length &&
        entitiesList.every((entity, idx) => entity === this._oldEntities![idx]);

      if (!isSame) {
        this._oldEntities = entitiesList;
        this._element.config = {
          ...this._baseCardConfig!,
          entities: entitiesList,
        };
      }
    }

    // Attach element if it has never been attached.
    if (!this.lastChild) {
      this.appendChild(this._element);
    }

    if (this.hidden) {
      this.style.display = "block";
      this.toggleAttribute("hidden", false);
      fireEvent(this, "card-visibility-changed", { value: true });
    }
  }

  private _createCardElement(cardConfig: LovelaceCardConfig) {
    const element = document.createElement("hui-card");
    element.hass = this._hass;
    element.preview = this.preview;
    element.config = cardConfig;
    element.load();
    return element;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-entity-filter-card": HuiEntityFilterCard;
  }
}
