import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import {
  apiContext,
  configContext,
  formattersContext,
  internationalizationContext,
} from "../../../data/context";
import "../../../components/ha-date-input";
import "../../../components/ha-time-input";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import {
  setInputDateTimeValue,
  stateToIsoDateString,
} from "../../../data/input_datetime";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

@customElement("hui-input-datetime-entity-row")
class HuiInputDatetimeEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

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
          ${createEntityNotFoundWarning(this._i18n.localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    const name = this._formatEntityName(stateObj, this._config.name);

    return html`
      <hui-generic-entity-row
        .stateObj=${stateObj}
        .config=${this._config}
        .hideName=${
          stateObj.attributes.has_date && stateObj.attributes.has_time
        }
      >
        <div
          class=${
            stateObj.attributes.has_date && stateObj.attributes.has_time
              ? "both"
              : ""
          }
        >
          ${
            stateObj.attributes.has_date
              ? html`
                  <ha-date-input
                    .label=${stateObj.attributes.has_time ? name : undefined}
                    .accessibleLabel=${stateObj.attributes.has_time ? undefined : name}
                    .locale=${this._i18n.locale}
                    .disabled=${stateObj.state === UNAVAILABLE}
                    .value=${stateToIsoDateString(stateObj)}
                    @value-changed=${this._dateChanged}
                  >
                  </ha-date-input>
                `
              : ``
          }
          ${
            stateObj.attributes.has_time
              ? html`
                  <ha-time-input
                    .value=${
                      stateObj.state === UNKNOWN
                        ? ""
                        : stateObj.attributes.has_date
                          ? stateObj.state.split(" ")[1]
                          : stateObj.state
                    }
                    .accessibleLabel=${name}
                    .locale=${this._i18n.locale}
                    .disabled=${stateObj.state === UNAVAILABLE}
                    @value-changed=${this._timeChanged}
                    @click=${this._stopEventPropagation}
                  ></ha-time-input>
                `
              : ``
          }
        </div>
      </hui-generic-entity-row>
    `;
  }

  private _stopEventPropagation(ev: Event): void {
    ev.stopPropagation();
  }

  private _timeChanged(ev: ValueChangedEvent<string>): void {
    const stateObj = this._stateObj!;
    setInputDateTimeValue(
      this._api.callService,
      stateObj.entity_id,
      ev.detail.value,
      stateObj.attributes.has_date ? stateObj.state.split(" ")[0] : undefined
    );
  }

  private _dateChanged(ev: ValueChangedEvent<string>): void {
    const stateObj = this._stateObj!;

    setInputDateTimeValue(
      this._api.callService,
      stateObj.entity_id,
      stateObj.attributes.has_time ? stateObj.state.split(" ")[1] : undefined,
      ev.detail.value
    );
  }

  static styles = css`
    ha-date-input + ha-time-input {
      margin-left: 4px;
      margin-inline-start: 4px;
      margin-inline-end: initial;
      direction: var(--direction);
    }
    div.both {
      display: flex;
      justify-content: flex-end;
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-input-datetime-entity-row": HuiInputDatetimeEntityRow;
  }
}
