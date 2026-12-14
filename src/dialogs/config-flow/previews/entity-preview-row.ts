import { format } from "date-fns";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import "../../../components/entity/ha-entity-toggle";
import "../../../components/entity/state-badge";
import "../../../components/ha-button";
import "../../../components/ha-climate-state";
import "../../../components/ha-cover-controls";
import "../../../components/ha-cover-tilt-controls";
import "../../../components/ha-date-input";
import "../../../components/ha-humidifier-state";
import "../../../components/ha-select";
import "../../../components/ha-slider";
import "../../../components/ha-time-input";
import "../../../components/input/ha-input";
import {
  connectionContext,
  formattersContext,
  internationalizationContext,
} from "../../../data/context";
import { isTiltOnly } from "../../../data/cover";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import type { ImageEntity } from "../../../data/image";
import { computeImageUrl } from "../../../data/image";
import { showNumberSlider } from "../../../data/number";
import "../../../panels/lovelace/components/hui-timestamp-display";
import type {
  HomeAssistantConnection,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../types";
import {
  SENSOR_DEVICE_CLASS_UPTIME,
  SENSOR_TIMESTAMP_DEVICE_CLASSES,
} from "../../../data/sensor";

@customElement("entity-preview-row")
class EntityPreviewRow extends LitElement {
  @state() private stateObj?: HassEntityState;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, HomeAssistantConnection["hassUrl"]>({
    transformer: ({ hassUrl }) => hassUrl,
  })
  private _hassUrl!: HomeAssistantConnection["hassUrl"];

  protected render() {
    if (!this.stateObj) {
      return nothing;
    }
    const stateObj = this.stateObj;
    return html`<state-badge .stateObj=${stateObj} color="state"></state-badge>
      <div class="name" .title=${this._formatters.formatEntityName(stateObj)}>
        ${this._formatters.formatEntityName(stateObj)}
      </div>
      <div class="value">${this._renderEntityState(stateObj)}</div>`;
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      flex-direction: row;
    }
    .name {
      margin-left: 16px;
      margin-right: 8px;
      margin-inline-start: 16px;
      margin-inline-end: 8px;
      flex: 1 1 30%;
    }
    .value {
      direction: ltr;
    }
    .numberflex {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      flex-grow: 2;
    }
    .numberstate {
      min-width: 45px;
      text-align: end;
    }
    ha-input {
      text-align: end;
      direction: ltr !important;
    }
    ha-slider {
      width: 100%;
      max-width: 200px;
    }
    ha-time-input {
      margin-left: 4px;
      margin-inline-start: 4px;
      margin-inline-end: initial;
      direction: var(--direction);
    }
    .datetimeflex {
      display: flex;
      justify-content: flex-end;
      width: 100%;
    }
    ha-button {
      margin-right: -0.57em;
      margin-inline-end: -0.57em;
      margin-inline-start: initial;
    }
    img {
      display: block;
      width: 100%;
    }
  `;

  private _renderEntityState(
    stateObj: HassEntityState
  ): TemplateResult | string | typeof nothing {
    const domain = stateObj.entity_id.split(".", 1)[0];
    const disabled = stateObj.state === UNAVAILABLE;
    const noValue =
      stateObj.state === UNAVAILABLE || stateObj.state === UNKNOWN;

    if (domain === "button") {
      return html`
        <ha-button appearance="plain" size="s" .disabled=${disabled}>
          ${this._i18n.localize("ui.card.button.press")}
        </ha-button>
      `;
    }

    const climateDomains = ["climate", "water_heater"];
    if (climateDomains.includes(domain)) {
      return html`
        <ha-climate-state .stateObj=${stateObj}> </ha-climate-state>
      `;
    }

    if (domain === "cover") {
      return html`
        ${
          isTiltOnly(stateObj)
            ? html`
                <ha-cover-tilt-controls
                  .stateObj=${stateObj}
                ></ha-cover-tilt-controls>
              `
            : html`
                <ha-cover-controls .stateObj=${stateObj}></ha-cover-controls>
              `
        }
      `;
    }

    if (domain === "date") {
      return html`
        <ha-date-input
          .locale=${this._i18n.locale}
          .disabled=${disabled}
          .value=${noValue ? undefined : stateObj.state}
        >
        </ha-date-input>
      `;
    }

    if (domain === "datetime") {
      const dateObj = noValue ? undefined : new Date(stateObj.state);
      const time = dateObj ? format(dateObj, "HH:mm:ss") : undefined;
      const date = dateObj ? format(dateObj, "yyyy-MM-dd") : undefined;
      return html`
        <div class="datetimeflex">
          <ha-date-input
            .label=${this._formatters.formatEntityName(stateObj)}
            .locale=${this._i18n.locale}
            .value=${date}
            .disabled=${disabled}
          >
          </ha-date-input>
          <ha-time-input
            .value=${time}
            .disabled=${disabled}
            .locale=${this._i18n.locale}
          ></ha-time-input>
        </div>
      `;
    }

    if (domain === "event") {
      return html`
        <div class="when">
          ${
            noValue
              ? this._formatters.formatEntityState(stateObj)
              : html`<hui-timestamp-display
                  .ts=${new Date(stateObj.state)}
                  capitalize
                ></hui-timestamp-display>`
          }
        </div>
        <div class="what">
          ${
            noValue
              ? nothing
              : this._formatters.formatEntityAttributeValue(
                  stateObj,
                  "event_type"
                )
          }
        </div>
      `;
    }

    const toggleDomains = ["fan", "light", "remote", "siren", "switch"];
    if (toggleDomains.includes(domain)) {
      const showToggle =
        stateObj.state === "on" || stateObj.state === "off" || noValue;
      return html`
        ${
          showToggle
            ? html`
                <ha-entity-toggle .stateObj=${stateObj}></ha-entity-toggle>
              `
            : this._formatters.formatEntityState(stateObj)
        }
      `;
    }

    if (domain === "humidifier") {
      return html`
        <ha-humidifier-state .stateObj=${stateObj}> </ha-humidifier-state>
      `;
    }

    if (domain === "image") {
      const image = computeImageUrl(stateObj as ImageEntity);
      if (!image) {
        return nothing;
      }
      return html`
        <img
          alt=${this._formatters.formatEntityName(stateObj)}
          src=${this._hassUrl(image)}
        />
      `;
    }

    if (domain === "lock") {
      return html`
        <ha-button
          .disabled=${disabled}
          class="text-content"
          appearance="plain"
          size="s"
        >
          ${
            stateObj.state === "locked"
              ? this._i18n.localize("ui.card.lock.unlock")
              : this._i18n.localize("ui.card.lock.lock")
          }
        </ha-button>
      `;
    }

    if (domain === "number") {
      return html`
        ${
          showNumberSlider(stateObj)
            ? html`
                <div class="numberflex">
                  <ha-slider
                    labeled
                    .disabled=${disabled}
                    .step=${Number(stateObj.attributes.step)}
                    .min=${Number(stateObj.attributes.min)}
                    .max=${Number(stateObj.attributes.max)}
                    .value=${Number(stateObj.state)}
                  ></ha-slider>
                  <span class="state">
                    ${this._formatters.formatEntityState(stateObj)}
                  </span>
                </div>
              `
            : html`<div class="numberflex numberstate">
                <ha-input
                  auto-validate
                  .disabled=${disabled}
                  pattern="[0-9]+([\\.][0-9]+)?"
                  .step=${Number(stateObj.attributes.step)}
                  .min=${Number(stateObj.attributes.min)}
                  .max=${Number(stateObj.attributes.max)}
                  .value=${stateObj.state}
                  type="number"
                >
                  ${
                    stateObj.attributes.unit_of_measurement
                      ? html`<span slot="end"
                          >${stateObj.attributes.unit_of_measurement}</span
                        >`
                      : nothing
                  }
                </ha-input>
              </div>`
        }
      `;
    }

    if (domain === "select") {
      return html`
        <ha-select
          .label=${this._formatters.formatEntityName(stateObj)}
          .value=${stateObj.state}
          .disabled=${disabled}
          .options=${
            stateObj.attributes.options?.map((option) => ({
              value: option,
              label: this._formatters.formatEntityState(stateObj, option),
            })) || []
          }
        >
        </ha-select>
      `;
    }

    if (domain === "sensor") {
      const showSensor =
        SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
          stateObj.attributes.device_class
        ) && !noValue;
      return html`
        ${
          showSensor
            ? html`
                <hui-timestamp-display
                  .ts=${new Date(stateObj.state)}
                  .format=${
                    stateObj.attributes.device_class ===
                    SENSOR_DEVICE_CLASS_UPTIME
                      ? "total"
                      : undefined
                  }
                  capitalize
                ></hui-timestamp-display>
              `
            : this._formatters.formatEntityState(stateObj)
        }
      `;
    }

    if (domain === "text") {
      return html`
        <ha-input
          .label=${this._formatters.formatEntityName(stateObj)}
          .disabled=${disabled}
          .value=${stateObj.state}
          .minlength=${stateObj.attributes.min}
          .maxlength=${stateObj.attributes.max}
          .autoValidate=${stateObj.attributes.pattern}
          .pattern=${stateObj.attributes.pattern}
          .type=${stateObj.attributes.mode}
          .placeholder=${this._i18n.localize("ui.card.text.empty_value")}
        ></ha-input>
      `;
    }

    if (domain === "time") {
      return html`
        <ha-time-input
          .value=${noValue ? undefined : stateObj.state}
          .locale=${this._i18n.locale}
          .disabled=${disabled}
        ></ha-time-input>
      `;
    }

    if (domain === "weather") {
      return html`
        <div>
          ${
            noValue ||
            stateObj.attributes.temperature === undefined ||
            stateObj.attributes.temperature === null
              ? this._formatters.formatEntityState(stateObj)
              : this._formatters.formatEntityAttributeValue(
                  stateObj,
                  "temperature"
                )
          }
        </div>
      `;
    }

    return this._formatters.formatEntityState(stateObj);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "entity-preview-row": EntityPreviewRow;
  }
}
