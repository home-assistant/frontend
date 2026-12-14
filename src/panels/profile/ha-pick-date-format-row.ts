import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import {
  formatDateNumeric,
  parseCustomDateFormat,
} from "../../common/datetime/format_date";
import type { HASSDomCurrentTargetEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-card";
import type { HaSelectSelectEvent } from "../../components/ha-select";
import "../../components/ha-select";
import "../../components/ha-settings-row";
import type { HaInput } from "../../components/input/ha-input";
import "../../components/input/ha-input";
import { DateFormat } from "../../data/translation";
import type { HomeAssistant } from "../../types";

const DEFAULT_CUSTOM_DATE_FORMAT = "YYYY-MM-DD";

@customElement("ha-pick-date-format-row")
class DateFormatRow extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  // The custom format while it is edited and not saved yet
  @state() private _customFormat?: string;

  protected render(): TemplateResult {
    const date = new Date();
    const savedCustomFormat =
      this.hass.locale.date_format_custom ?? DEFAULT_CUSTOM_DATE_FORMAT;
    const customFormat = this._customFormat ?? savedCustomFormat;
    const customFormatValid = parseCustomDateFormat(customFormat) !== undefined;
    return html`
      <ha-settings-row .narrow=${this.narrow}>
        <span slot="heading">
          ${this.hass.localize("ui.panel.profile.date_format.header")}
        </span>
        <span slot="description">
          ${this.hass.localize("ui.panel.profile.date_format.description")}
        </span>
        <div class="controls">
          <ha-select
            .label=${this.hass.localize(
              "ui.panel.profile.date_format.dropdown_label"
            )}
            .disabled=${this.hass.locale === undefined}
            .value=${this.hass.locale.date_format}
            @selected=${this._handleFormatSelection}
            .options=${Object.values(DateFormat).map((format) => ({
              value: format.toString(),
              label: this.hass.localize(
                `ui.panel.profile.date_format.formats.${format}`
              ),
              secondary: formatDateNumeric(
                date,
                {
                  ...this.hass.locale,
                  date_format: format,
                  date_format_custom: savedCustomFormat,
                },
                this.hass.config
              ),
            }))}
          >
          </ha-select>
          ${
            this.hass.locale.date_format === DateFormat.custom
              ? html`
                  <ha-input
                    .label=${this.hass.localize(
                      "ui.panel.profile.date_format.custom_label"
                    )}
                    .value=${customFormat}
                    placeholder=${DEFAULT_CUSTOM_DATE_FORMAT}
                    spellcheck="false"
                    autocomplete="off"
                    .hint=${
                      customFormatValid
                        ? this.hass.localize(
                            "ui.panel.profile.date_format.custom_preview",
                            {
                              date: formatDateNumeric(
                                date,
                                {
                                  ...this.hass.locale,
                                  date_format_custom: customFormat,
                                },
                                this.hass.config
                              ),
                            }
                          )
                        : ""
                    }
                    .invalid=${!customFormatValid}
                    .validationMessage=${this.hass.localize(
                      "ui.panel.profile.date_format.custom_invalid"
                    )}
                    @input=${this._handleCustomInput}
                    @change=${this._handleCustomChange}
                  ></ha-input>
                `
              : nothing
          }
        </div>
      </ha-settings-row>
    `;
  }

  private _handleFormatSelection(ev: HaSelectSelectEvent<DateFormat>) {
    this._customFormat = undefined;
    fireEvent(this, "hass-date-format-select", {
      date_format: ev.detail.value,
      // A new custom format starts as ISO 8601
      date_format_custom:
        ev.detail.value === DateFormat.custom
          ? (this.hass.locale.date_format_custom ?? DEFAULT_CUSTOM_DATE_FORMAT)
          : undefined,
    });
  }

  private _handleCustomInput(ev: HASSDomCurrentTargetEvent<HaInput>) {
    this._customFormat = ev.currentTarget.value ?? "";
  }

  private _handleCustomChange(ev: HASSDomCurrentTargetEvent<HaInput>) {
    const format = ev.currentTarget.value ?? "";
    if (!parseCustomDateFormat(format)) {
      return;
    }
    this._customFormat = undefined;
    fireEvent(this, "hass-date-format-select", {
      date_format: DateFormat.custom,
      date_format_custom: format,
    });
  }

  static styles = css`
    .controls {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
      width: 100%;
    }
    ha-select,
    ha-input {
      display: block;
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-pick-date-format-row": DateFormatRow;
  }
}
