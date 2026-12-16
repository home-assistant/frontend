import type { HassConfig } from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { formatDateTimeNumeric } from "../../common/datetime/format_date_time";
import { resolveTimeZone } from "../../common/datetime/resolve-time-zone";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-card";
import type { HaSelectSelectEvent } from "../../components/ha-select";
import "../../components/ha-select";
import "../../components/ha-settings-row";
import { configContext, internationalizationContext } from "../../data/context";
import { TimeZone } from "../../data/translation";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../types";

@customElement("ha-pick-time-zone-row")
class TimeZoneRow extends LitElement {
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
          ${this._i18n.localize("ui.panel.profile.time_zone.header")}
        </span>
        <span slot="description">
          ${this._i18n.localize("ui.panel.profile.time_zone.description")}
        </span>
        <ha-select
          .label=${this._i18n.localize(
            "ui.panel.profile.time_zone.dropdown_label"
          )}
          .disabled=${this._i18n.locale === undefined}
          .value=${this._i18n.locale.time_zone}
          @selected=${this._handleFormatSelection}
          .options=${Object.values(TimeZone).map((format) => ({
            value: format.toString(),
            label: this._i18n.localize(
              `ui.panel.profile.time_zone.options.${format}`,
              {
                timezone: resolveTimeZone(
                  format,
                  this._config.time_zone
                ).replace("_", " "),
              }
            ),
            secondary: formatDateTimeNumeric(
              date,
              {
                ...this._i18n.locale,
                time_zone: format,
              },
              this._config
            ),
          }))}
        >
        </ha-select>
      </ha-settings-row>
    `;
  }

  private async _handleFormatSelection(ev: HaSelectSelectEvent<TimeZone>) {
    fireEvent(this, "hass-time-zone-select", ev.detail.value);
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
    "ha-pick-time-zone-row": TimeZoneRow;
  }
}
