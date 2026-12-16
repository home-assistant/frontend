import type {
  HassConfig,
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import { LitElement, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { DOMAINS_TOGGLE } from "../../../common/const";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/entity/ha-entity-toggle";
import {
  configContext,
  formattersContext,
  statesContext,
} from "../../../data/context";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

const computeCanToggle = (
  states: HassEntityStates,
  entityIds: string[] | undefined,
  visited = new Set<string>()
): boolean =>
  // Nested groups may not exist
  (entityIds ?? []).some((entityId) => {
    const domain = computeDomain(entityId);
    if (domain === "group") {
      if (visited.has(entityId)) {
        return false;
      }
      visited.add(entityId);
      return computeCanToggle(
        states,
        states[entityId]?.attributes.entity_id,
        visited
      );
    }
    return DOMAINS_TOGGLE.has(domain);
  });

@customElement("hui-group-entity-row")
class HuiGroupEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, boolean>({
    transformer: function (this: HuiGroupEntityRow, states) {
      const entityId = this._config?.entity;
      if (!states || !entityId) {
        return false;
      }
      return computeCanToggle(
        states,
        states[entityId]?.attributes.entity_id,
        new Set([entityId])
      );
    },
    watch: ["_config"],
  })
  private _canToggle?: boolean;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig?: HassConfig;

  public setConfig(config: EntityConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  protected render() {
    if (
      !this._config ||
      !this._localize ||
      !this._hassConfig ||
      !this._formatters
    ) {
      return nothing;
    }

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    return html`
      <hui-generic-entity-row .stateObj=${stateObj} .config=${this._config}>
        ${
          this._canToggle
            ? html`
                <ha-entity-toggle .stateObj=${stateObj}></ha-entity-toggle>
              `
            : html`
                <div class="text-content">
                  ${this._formatters.formatEntityState(stateObj)}
                </div>
              `
        }
      </hui-generic-entity-row>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-group-entity-row": HuiGroupEntityRow;
  }
}
