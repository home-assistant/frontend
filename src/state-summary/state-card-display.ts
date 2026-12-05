import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { computeDomain } from "../common/entity/compute_domain";
import "../components/entity/state-info";
import { UNAVAILABLE, UNKNOWN } from "../data/entity/entity";
import {
  SENSOR_TIMESTAMP_DEVICE_CLASSES,
  SENSOR_DEVICE_CLASS_UPTIME,
} from "../data/sensor";
import "../panels/lovelace/components/hui-timestamp-display";
import { haStyle } from "../resources/styles";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import { formattersContext } from "../data/context";
import type { HomeAssistantFormatters } from "../types";

@customElement("state-card-display")
class StateCardDisplay extends LitElement {
  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityState"] | undefined
  >({
    transformer: (formatters) => formatters?.formatEntityState,
  })
  private _formatEntityState?: HomeAssistantFormatters["formatEntityState"];

  @property({ attribute: false }) public stateObj!: HassEntityState;

  @property({ attribute: "in-dialog", type: Boolean }) public inDialog = false;

  // property used only in CSS
  @property({ type: Boolean, reflect: true }) public rtl = false;

  protected render(): TemplateResult {
    return html`
      <div class="horizontal justified layout">
        <state-info .stateObj=${this.stateObj} .inDialog=${this.inDialog}>
        </state-info>
        <div
          class="state ${classMap({
            "has-unit_of_measurement":
              "unit_of_measurement" in this.stateObj.attributes,
          })}"
        >
          ${
            computeDomain(this.stateObj.entity_id) === "sensor" &&
            SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
              this.stateObj.attributes.device_class
            ) &&
            this.stateObj.state !== UNAVAILABLE &&
            this.stateObj.state !== UNKNOWN
              ? html`<hui-timestamp-display
                  .ts=${new Date(this.stateObj.state)}
                  .format=${
                    this.stateObj.attributes.device_class ===
                    SENSOR_DEVICE_CLASS_UPTIME
                      ? "total"
                      : "datetime"
                  }
                  capitalize
                ></hui-timestamp-display>`
              : this._formatEntityState?.(this.stateObj)
          }
        </div>
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        state-info {
          flex: 0 1 fit-content;
          min-width: 120px;
        }
        .state {
          color: var(--primary-text-color);
          margin-inline-start: 16px;
          margin-inline-end: initial;
          text-align: var(--float-end, right);
          min-width: 50px;
          flex: 0 1 fit-content;
          word-break: break-word;
          display: flex;
          align-items: center;
          justify-content: flex-end;
        }
        .state.has-unit_of_measurement {
          white-space: nowrap;
          direction: ltr;
          justify-content: var(--float-end, right);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "state-card-display": StateCardDisplay;
  }
}
