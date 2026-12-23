import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { firstWeekday } from "../../common/datetime/first_weekday";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import type { HaSelectSelectEvent } from "../../components/ha-select";
import "../../components/ha-select";
import "../../components/ha-settings-row";
import { internationalizationContext } from "../../data/context";
import { FirstWeekday } from "../../data/translation";
import type { HomeAssistantInternationalization } from "../../types";

@customElement("ha-pick-first-weekday-row")
class FirstWeekdayRow extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @property({ type: Boolean }) public narrow = false;

  protected render(): TemplateResult {
    return html`
      <ha-settings-row .narrow=${this.narrow}>
        <span slot="heading">
          ${this._i18n.localize("ui.panel.profile.first_weekday.header")}
        </span>
        <span slot="description">
          ${this._i18n.localize("ui.panel.profile.first_weekday.description")}
        </span>
        <ha-select
          .label=${this._i18n.localize(
            "ui.panel.profile.first_weekday.dropdown_label"
          )}
          .disabled=${this._i18n.locale === undefined}
          .value=${this._i18n.locale.first_weekday}
          @selected=${this._handleFormatSelection}
          .options=${[
            FirstWeekday.language,
            FirstWeekday.monday,
            FirstWeekday.saturday,
            FirstWeekday.sunday,
          ].map((day) => ({
            value: day.toString(),
            label: this._i18n.localize(
              `ui.panel.profile.first_weekday.values.${day}`
            ),
            secondary:
              day === FirstWeekday.language
                ? this._i18n.localize(
                    `ui.panel.profile.first_weekday.values.${firstWeekday(
                      this._i18n.locale
                    )}`
                  )
                : undefined,
          }))}
        ></ha-select>
      </ha-settings-row>
    `;
  }

  private async _handleFormatSelection(ev: HaSelectSelectEvent<FirstWeekday>) {
    fireEvent(this, "hass-first-weekday-select", ev.detail.value);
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
    "ha-pick-first-weekday-row": FirstWeekdayRow;
  }
}
