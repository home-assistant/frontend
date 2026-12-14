import type { HassConfig } from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { formatDateNumeric } from "../../common/datetime/format_date";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-card";
import type { HaSelectSelectEvent } from "../../components/ha-select";
import "../../components/ha-select";
import "../../components/ha-settings-row";
import { configContext, internationalizationContext } from "../../data/context";
import { DateFormat } from "../../data/translation";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../types";

@customElement("ha-pick-date-format-row")
class DateFormatRow extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _config!: HassConfig;

  @property({ type: Boolean }) public narrow = false;

  protected render(): TemplateResult {
    const date = new Date();
    return html`
      <ha-settings-row .narrow=${this.narrow}>
        <span slot="heading">
          ${this._i18n.localize("ui.panel.profile.date_format.header")}
        </span>
        <span slot="description">
          ${this._i18n.localize("ui.panel.profile.date_format.description")}
        </span>
        <ha-select
          .label=${this._i18n.localize(
            "ui.panel.profile.date_format.dropdown_label"
          )}
          .disabled=${this._i18n.locale === undefined}
          .value=${this._i18n.locale.date_format}
          @selected=${this._handleFormatSelection}
          .options=${Object.values(DateFormat).map((format) => ({
            value: format.toString(),
            label: this._i18n.localize(
              `ui.panel.profile.date_format.formats.${format}`
            ),
            secondary: formatDateNumeric(
              date,
              {
                ...this._i18n.locale,
                date_format: format,
              },
              this._config
            ),
          }))}
        >
        </ha-select>
      </ha-settings-row>
    `;
  }

  private async _handleFormatSelection(ev: HaSelectSelectEvent<DateFormat>) {
    fireEvent(this, "hass-date-format-select", ev.detail.value);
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
    "ha-pick-date-format-row": DateFormatRow;
  }
}
