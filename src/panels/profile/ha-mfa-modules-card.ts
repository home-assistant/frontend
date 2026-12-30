import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-card";
import "../../components/ha-button";
import { apiContext } from "../../data/context";
import { showConfirmationDialog } from "../../dialogs/generic/show-dialog-box";
import type { MFAModule } from "../../types";
import { showMfaModuleSetupFlowDialog } from "./show-ha-mfa-module-setup-flow-dialog";

@customElement("ha-mfa-modules-card")
class HaMfaModulesCard extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public mfaModules!: MFAModule[];

  protected render(): TemplateResult {
    return html`
      <ha-card .header=${this._localize("ui.panel.profile.mfa.header")}>
        ${this.mfaModules.map(
          (module) =>
            html`<ha-settings-row two-line>
              <span slot="heading">${module.name}</span>
              <span slot="description">${module.id}</span>
              <ha-button
                size="s"
                appearance="plain"
                .module=${module}
                @click=${module.enabled ? this._disable : this._enable}
                >${this._localize(
                  `ui.panel.profile.mfa.${module.enabled ? "disable" : "enable"}`
                )}</ha-button
              >
            </ha-settings-row>`
        )}
      </ha-card>
    `;
  }

  static styles = css`
    ha-button {
      margin-right: -0.57em;
      margin-inline-end: -0.57em;
      margin-inline-start: initial;
    }
  `;

  private _enable(ev) {
    showMfaModuleSetupFlowDialog(this, {
      mfaModuleId: ev.currentTarget.module.id,
      dialogClosedCallback: () => this._refreshCurrentUser(),
    });
  }

  private async _disable(ev) {
    const mfamodule = ev.currentTarget.module;
    if (
      !(await showConfirmationDialog(this, {
        text: this._localize("ui.panel.profile.mfa.confirm_disable", {
          name: mfamodule.name,
        }),
      }))
    ) {
      return;
    }

    const mfaModuleId = mfamodule.id;

    this._api
      .callWS({
        type: "auth/depose_mfa",
        mfa_module_id: mfaModuleId,
      })
      .then(() => {
        this._refreshCurrentUser();
      });
  }

  private _refreshCurrentUser() {
    fireEvent(this, "hass-refresh-current-user");
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-mfa-modules-card": HaMfaModulesCard;
  }
}
