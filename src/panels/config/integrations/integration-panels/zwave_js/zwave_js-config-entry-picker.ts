import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-next";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-nav";
import "../../../../../layouts/hass-loading-screen";
import "../../../../../layouts/hass-subpage";
import type { ConfigEntry } from "../../../../../data/config_entries";
import { apiContext } from "../../../../../data/context";
import { getConfigEntries } from "../../../../../data/config_entries";
import { haStyle } from "../../../../../resources/styles";
import { navigate } from "../../../../../common/navigate";
import { caseInsensitiveStringCompare } from "../../../../../common/string/compare";

@customElement("zwave_js-config-entry-picker")
class ZWaveJSConfigEntryPicker extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ type: Boolean }) public narrow = false;

  @state() private _configEntries?: ConfigEntry[];

  protected async firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    await this._fetchConfigEntries();
  }

  protected render() {
    if (!this._configEntries) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }

    if (this._configEntries.length === 0) {
      return html`
        <hass-subpage
          header="Z-Wave"
          .narrow=${this.narrow}
          back-path="/config/integrations/integration/zwave_js"
        >
          <div class="content">
            <ha-card>
              <div class="card-content">
                <p>
                  ${this._localize(
                    "ui.panel.config.zwave_js.picker.no_entries"
                  )}
                </p>
              </div>
            </ha-card>
          </div>
        </hass-subpage>
      `;
    }

    return html`
      <hass-subpage
        header="Z-Wave"
        .narrow=${this.narrow}
        back-path="/config/integrations/integration/zwave_js"
      >
        <div class="content">
          <ha-card
            .header=${this._localize("ui.panel.config.zwave_js.picker.title")}
          >
            <ha-list-nav
              .ariaLabel=${this._localize(
                "ui.panel.config.zwave_js.picker.title"
              )}
            >
              ${this._configEntries.map(
                (entry) => html`
                  <ha-list-item-button
                    .href=${`/config/zwave_js/dashboard?config_entry=${entry.entry_id}`}
                    .headline=${entry.title}
                  >
                    <ha-icon-next slot="end"></ha-icon-next>
                  </ha-list-item-button>
                `
              )}
            </ha-list-nav>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private async _fetchConfigEntries() {
    const entries = await getConfigEntries(this._api, {
      domain: "zwave_js",
    });
    this._configEntries = entries
      .filter(
        (entry) => entry.disabled_by === null && entry.source !== "ignore"
      )
      .sort((a, b) => caseInsensitiveStringCompare(a.title, b.title));
    if (this._configEntries.length === 1) {
      navigate(
        `/config/zwave_js/dashboard?config_entry=${this._configEntries[0].entry_id}`,
        { replace: true }
      );
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .content {
          padding: 24px;
          display: flex;
          justify-content: center;
        }

        ha-card {
          max-width: var(--ha-content-width-narrow);
          width: 100%;
        }

        .card-header {
          font-size: 20px;
          font-weight: 500;
          padding: 16px;
          padding-bottom: 0;
        }

        ha-list-nav {
          --ha-list-padding: var(--ha-space-2) 0;
        }

        ha-list-item-button ha-icon-next {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-config-entry-picker": ZWaveJSConfigEntryPicker;
  }
}
