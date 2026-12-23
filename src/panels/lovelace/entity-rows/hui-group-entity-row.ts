import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { LitElement, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { DOMAINS_TOGGLE } from "../../../common/const";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeEntityStates,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/entity/ha-entity-toggle";
import {
  configContext,
  entityStatesHubContext,
  formattersContext,
} from "../../../data/context";
import type { EntityStatesHub } from "../../../state/entity-states-hub";
import type { HomeAssistantFormatters } from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

const computeCanToggle = (
  groupStates: Record<string, HassEntityState> | undefined,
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
        groupStates,
        groupStates?.[entityId]?.attributes.entity_id,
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
  private _stateObj?: HassEntityState | null;

  @state()
  @consumeEntityStates({ entityIdPath: ["_nestedGroupIds"] })
  private _nestedGroups?: Record<string, HassEntityState> | null;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  @consume({ context: entityStatesHubContext, subscribe: true })
  private _hub?: EntityStatesHub;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig?: HassConfig;

  // Read by @consumeEntityStates: resolve the full group graph in one pass
  protected get _nestedGroupIds(): string[] {
    const ids = new Set<string>();
    const visit = (memberIds: string[] | undefined) => {
      for (const id of memberIds ?? []) {
        if (computeDomain(id) === "group" && !ids.has(id)) {
          ids.add(id);
          visit(
            (this._hub?.get(id) ?? this._nestedGroups?.[id])?.attributes
              .entity_id
          );
        }
      }
    };
    visit(this._stateObj?.attributes.entity_id);
    return [...ids];
  }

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
          computeCanToggle(
            this._nestedGroups ?? undefined,
            stateObj.attributes.entity_id,
            new Set([stateObj.entity_id])
          )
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
