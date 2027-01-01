import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { fireEvent } from "../../../common/dom/fire_event";
import { deleteConfigEntry } from "../../../data/config_entries";
import { apiContext } from "../../../data/context";
import type { IntegrationManifest } from "../../../data/integration";
import { showConfirmationDialog } from "../../../dialogs/generic/show-dialog-box";
import type { ConfigEntryExtended } from "./ha-config-integrations";
import "./ha-integration-action-card";
import "../../../components/ha-button";

@customElement("ha-ignored-config-entry-card")
export class HaIgnoredConfigEntryCard extends LitElement {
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
        .banner=${this._localize("ui.panel.config.integrations.ignore.ignored")}
        .domain=${this.entry.domain}
        .localizedDomainName=${this.entry.localized_domain_name}
        .label=${
          this.entry.title === "Ignored"
            ? // In 2020.2 we added support for entry.title. All ignored entries before
              // that have title "Ignored" so we fallback to localized domain name.
              this.entry.localized_domain_name
            : this.entry.title
        }
      >
        <ha-button appearance="plain" @click=${this._removeIgnoredIntegration}>
          ${this._localize("ui.panel.config.integrations.ignore.stop_ignore")}
        </ha-button>
      </ha-integration-action-card>
    `;
  }

  private async _removeIgnoredIntegration() {
    showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.integrations.ignore.confirm_delete_ignore_title",
        { name: this._localize(`component.${this.entry.domain}.title`) }
      ),
      text: this._localize(
        "ui.panel.config.integrations.ignore.confirm_delete_ignore"
      ),
      confirmText: this._localize(
        "ui.panel.config.integrations.ignore.stop_ignore"
      ),
      confirm: async () => {
        const result = await deleteConfigEntry(this._api, this.entry.entry_id);
        if (result.require_restart) {
          alert(
            this._localize(
              "ui.panel.config.integrations.config_entry.restart_confirm"
            )
          );
        }
        fireEvent(this, "change", undefined, {
          bubbles: false,
        });
      },
    });
  }

  static styles = css`
    :host {
      --state-color: var(--divider-color, #e0e0e0);
    }

    ha-button {
      --mdc-theme-primary: var(--primary-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-ignored-config-entry-card": HaIgnoredConfigEntryCard;
  }
}
