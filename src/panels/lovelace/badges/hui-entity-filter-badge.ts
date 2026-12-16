import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { ReactiveElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  configContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../data/context";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../types";
import { computeEntityFilterEntityIds } from "../common/compute-entity-filter-entity-ids";
import { evaluateStateFilter } from "../common/evaluate-filter";
import { processConfigEntities } from "../common/process-config-entities";
import type { ConditionHass } from "../common/validate-condition";
import {
  addEntityToCondition,
  checkConditionsMet,
} from "../common/validate-condition";
import type { EntityFilterEntityConfig } from "../entity-rows/types";
import type { LovelaceBadge } from "../types";
import "./hui-badge";
import type { HuiBadge } from "./hui-badge";
import type { EntityFilterBadgeConfig } from "./types";

@customElement("hui-entity-filter-badge")
export class HuiEntityFilterBadge
  extends ReactiveElement
  implements LovelaceBadge
{
  @property({ attribute: false }) public preview = false;

  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    this._elements?.forEach((element) => {
      element.hass = hass;
    });
  }

  @state() private _config?: EntityFilterBadgeConfig;

  @state() private _entityIds?: string[];

  private _latestStates?: HassEntityStates;

  // Keeps the previous states object until a tracked entity changes, so
  // unrelated state updates don't rerun the filter.
  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HuiEntityFilterBadge, states) {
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

  private _elements?: HuiBadge[];

  private _placeholderBadge?: HTMLElement;

  private _configEntities?: EntityFilterEntityConfig[];

  private _oldEntities?: EntityFilterEntityConfig[];

  public setConfig(config: EntityFilterBadgeConfig): void {
    if (!config.entities.length || !Array.isArray(config.entities)) {
      throw new Error("Entities must be specified");
    }

    if (
      !(
        (config.conditions && Array.isArray(config.conditions)) ||
        (config.state_filter && Array.isArray(config.state_filter))
      ) &&
      !config.entities.every(
        (entity) =>
          typeof entity === "object" &&
          entity.state_filter &&
          Array.isArray(entity.state_filter)
      )
    ) {
      throw new Error("Incorrect filter config");
    }

    while (this.lastChild) {
      this.removeChild(this.lastChild);
    }
    this._elements = undefined;
    this._placeholderBadge = undefined;

    this._configEntities = processConfigEntities(config.entities);
    this._entityIds = computeEntityFilterEntityIds(
      this._configEntities,
      config.conditions
    );
    this._oldEntities = undefined;
    this._config = config;
  }

  protected createRenderRoot() {
    return this;
  }

  protected update(changedProperties: PropertyValues<this>) {
    super.update(changedProperties);
    if (
      !this._latestStates ||
      !this._i18n ||
      !this._hassConfig ||
      !this._config ||
      !this._configEntities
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
      if (conditions) {
        const conditionWithEntity = conditions.map((condition) =>
          addEntityToCondition(condition, entityConf.entity)
        );
        return checkConditionsMet(conditionWithEntity, conditionHass, {});
      }

      const filters = entityConf.state_filter ?? this._config!.state_filter;
      if (filters) {
        return filters.some((filter) => evaluateStateFilter(stateObj, filter));
      }

      return false;
    });

    if (entitiesList.length === 0) {
      this._oldEntities = entitiesList;

      if (!this.preview) {
        this._placeholderBadge = undefined;
        this.style.display = "none";
        return;
      }

      this._placeholderBadge ??= document.createElement("ha-badge");
    } else {
      this._placeholderBadge = undefined;

      const isSame =
        !changedProperties.has("preview") &&
        this._oldEntities &&
        entitiesList.length === this._oldEntities.length &&
        entitiesList.every((entity, idx) => entity === this._oldEntities![idx]);

      if (!isSame) {
        this._elements = [];
        for (const badgeConfig of entitiesList) {
          const element = document.createElement("hui-badge");
          element.hass = this._hass;
          element.preview = this.preview;
          element.config = {
            type: "entity",
            ...badgeConfig,
          };
          element.load();
          this._elements.push(element);
        }
        this._oldEntities = entitiesList;
      }
    }

    if (!this._elements && !this._placeholderBadge) {
      return;
    }

    while (this.lastChild) {
      this.removeChild(this.lastChild);
    }

    if (this._placeholderBadge) {
      this.appendChild(this._placeholderBadge);
    } else {
      for (const element of this._elements!) {
        this.appendChild(element);
      }
    }

    this.style.display = "flex";
    this.style.flexWrap = "wrap";
    this.style.justifyContent = "center";
    this.style.gap = "8px";
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-entity-filter-badge": HuiEntityFilterBadge;
  }
}
