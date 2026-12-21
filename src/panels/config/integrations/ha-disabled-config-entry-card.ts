import { mdiCog } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-icon-button";
import type { DisableConfigEntryResult } from "../../../data/config_entries";
import { enableConfigEntry } from "../../../data/config_entries";
import { apiContext } from "../../../data/context";
import type { IntegrationManifest } from "../../../data/integration";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import type { ConfigEntryExtended } from "./ha-config-integrations";
import "./ha-integration-action-card";

@customElement("ha-disabled-config-entry-card")
export class HaDisabledConfigEntryCard extends LitElement {
  @property({ attribute: false }) public entry!: ConfigEntryExtended;

  @property({ attribute: false }) public manifest?: IntegrationManifest;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected render(): TemplateResult {
    return html`
      <ha-integration-action-card
        .manifest=${this.manifest}
        .banner=${this._localize(
          "ui.panel.config.integrations.config_entry.disable.disabled_cause",
          {
            cause:
              this._localize(
                `ui.panel.config.integrations.config_entry.disable.disabled_by.${
                  this.entry.disabled_by!
                }`
              ) || this.entry.disabled_by,
          }
        )}
        .domain=${this.entry.domain}
        .localizedDomainName=${this.entry.localized_domain_name}
        .label=${this.entry.title || this.entry.localized_domain_name}
      >
        <ha-icon-button
          .path=${mdiCog}
          .label=${this._localize("ui.panel.config.integrations.details")}
          href=${`/config/integrations/integration/${this.entry.domain}`}
          slot="header-button"
        ></ha-icon-button>
        <ha-button @click=${this._handleEnable} appearance="filled">
          ${this._localize("ui.common.enable")}
        </ha-button>
      </ha-integration-action-card>
    `;
  }

  private async _handleEnable() {
    const entryId = this.entry.entry_id;

    let result: DisableConfigEntryResult;
    try {
      result = await enableConfigEntry(this._api.callWS, entryId);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.integrations.config_entry.disable_error"
        ),
        text: err.message,
      });
      return;
    }

    if (result.require_restart) {
      showAlertDialog(this, {
        text: this._localize(
          "ui.panel.config.integrations.config_entry.enable_restart_confirm"
        ),
      });
    }
  }

  static styles = css`
    :host {
      --state-color: var(--divider-color, #e0e0e0);
    }

    ha-button {
      --mdc-theme-primary: var(--primary-color);
    }
    ha-icon-button {
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-disabled-config-entry-card": HaDisabledConfigEntryCard;
  }
}
