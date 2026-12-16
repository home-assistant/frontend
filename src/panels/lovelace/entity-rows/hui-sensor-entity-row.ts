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
import { configContext, formattersContext } from "../../../data/context";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import {
  SENSOR_DEVICE_CLASS_UPTIME,
  SENSOR_TIMESTAMP_DEVICE_CLASSES,
} from "../../../data/sensor";
import { parseDateState } from "../../../common/entity/parse_date_state";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../types";
import type { EntitiesCardEntityConfig } from "../cards/types";
import "../components/hui-generic-entity-row";
import "../components/hui-timestamp-display";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { LovelaceRow } from "./types";

interface SensorEntityConfig extends EntitiesCardEntityConfig {}

@customElement("hui-sensor-entity-row")
class HuiSensorEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: SensorEntityConfig;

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

  public setConfig(config: SensorEntityConfig): void {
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

    const date = this._config.time_format
      ? parseDateState(stateObj)
      : undefined;

    return html`
      <hui-generic-entity-row .stateObj=${stateObj} .config=${this._config}>
        ${
          (date ||
            SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
              stateObj.attributes.device_class
            )) &&
          stateObj.state !== UNAVAILABLE &&
          stateObj.state !== UNKNOWN
            ? html`
                <hui-timestamp-display
                  .ts=${date ?? new Date(stateObj.state)}
                  .dateOnly=${!!date}
                  .format=${
                    this._config.time_format ??
                    (stateObj.attributes.device_class ===
                    SENSOR_DEVICE_CLASS_UPTIME
                      ? "total"
                      : undefined)
                  }
                  capitalize
                ></hui-timestamp-display>
              `
            : this._formatEntityState(stateObj)
        }
      </hui-generic-entity-row>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-sensor-entity-row": HuiSensorEntityRow;
  }
}
