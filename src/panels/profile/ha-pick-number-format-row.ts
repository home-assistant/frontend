import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import { formatNumber } from "../../common/number/format_number";
import "../../components/ha-card";
import type { HaSelectSelectEvent } from "../../components/ha-select";
import "../../components/ha-select";
import "../../components/ha-settings-row";
import { internationalizationContext } from "../../data/context";
import { NumberFormat } from "../../data/translation";
import type { HomeAssistantInternationalization } from "../../types";

@customElement("ha-pick-number-format-row")
class NumberFormatRow extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @property({ type: Boolean }) public narrow = false;

  protected render(): TemplateResult {
    return html`
      <ha-settings-row .narrow=${this.narrow}>
        <span slot="heading">
          ${this._i18n.localize("ui.panel.profile.number_format.header")}
        </span>
        <span slot="description">
          ${this._i18n.localize("ui.panel.profile.number_format.description")}
        </span>
        <ha-select
          .label=${this._i18n.localize(
            "ui.panel.profile.number_format.dropdown_label"
          )}
          .disabled=${this._i18n.locale === undefined}
          .value=${this._i18n.locale.number_format}
          @selected=${this._handleFormatSelection}
          .options=${Object.values(NumberFormat).map((format) => {
            const label = this._i18n.localize(
              `ui.panel.profile.number_format.formats.${format}`
            );
            return {
              value: format,
              label,
              secondary:
                label.slice(label.length - 2) !== "89"
                  ? formatNumber(1234567.89, {
                      ...this._i18n.locale,
                      number_format: format,
                    })
                  : undefined,
            };
          })}
        >
        </ha-select>
      </ha-settings-row>
    `;
  }

  private async _handleFormatSelection(ev: HaSelectSelectEvent<NumberFormat>) {
    fireEvent(this, "hass-number-format-select", ev.detail.value);
  }

  static styles = css`
    ha-select {
      display: block;
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-pick-number-format-row": NumberFormatRow;
  }
}
