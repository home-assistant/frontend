import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { LitElement, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/entity/ha-entity-toggle";
import { configContext, formattersContext } from "../../../data/context";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

@customElement("hui-valve-entity-row")
class HuiValveEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityState"]
  >({
    transformer: ({ formatEntityState }) => formatEntityState,
  })
  private _formatEntityState!: HomeAssistantFormatters["formatEntityState"];

  public setConfig(config: EntityConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  protected render() {
    if (!this._config) {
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

    const showToggle =
      stateObj.state === "open" ||
      stateObj.state === "closed" ||
      stateObj.state === UNAVAILABLE ||
      stateObj.state === UNKNOWN;

    return html`
      <hui-generic-entity-row
        .stateObj=${stateObj}
        .config=${this._config}
        .catchInteraction=${!showToggle}
      >
        ${
          showToggle
            ? html`
                <ha-entity-toggle .stateObj=${stateObj}></ha-entity-toggle>
              `
            : html`
                <div class="text-content">
                  ${this._formatEntityState(stateObj)}
                </div>
              `
        }
      </hui-generic-entity-row>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-valve-entity-row": HuiValveEntityRow;
  }
}
