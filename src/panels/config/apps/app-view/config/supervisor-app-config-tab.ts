import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-spinner";
import type { HassioAddonDetails } from "../../../../../data/hassio/addon";
import { haStyle } from "../../../../../resources/styles";
import { supervisorAppsStyle } from "../../resources/supervisor-apps-style";
import "../info/supervisor-app-system-managed";
import "./supervisor-app-audio";
import "./supervisor-app-config";
import "./supervisor-app-network";

@customElement("supervisor-app-config-tab")
class SupervisorAppConfigDashboard extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public addon?: HassioAddonDetails;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, attribute: "control-enabled" })
  public controlEnabled = false;

  protected render(): TemplateResult {
    if (!this.addon) {
      return html`<ha-spinner></ha-spinner>`;
    }
    const hasConfiguration =
      (this.addon.options && Object.keys(this.addon.options).length) ||
      (this.addon.schema && Object.keys(this.addon.schema).length);

    return html`
      <div class="content">
        ${
          this.addon.system_managed &&
          (hasConfiguration || this.addon.network || this.addon.audio)
            ? html`
                <supervisor-app-system-managed
                  .narrow=${this.narrow}
                  .hideButton=${this.controlEnabled}
                ></supervisor-app-system-managed>
              `
            : nothing
        }
        ${
          hasConfiguration || this.addon.network || this.addon.audio
            ? html`
                ${
                  hasConfiguration
                    ? html`
                        <supervisor-app-config
                          .addon=${this.addon}
                          .disabled=${
                            this.addon.system_managed && !this.controlEnabled
                          }
                        ></supervisor-app-config>
                      `
                    : nothing
                }
                ${
                  this.addon.network
                    ? html`
                        <supervisor-app-network
                          .addon=${this.addon}
                          .disabled=${
                            this.addon.system_managed && !this.controlEnabled
                          }
                        ></supervisor-app-network>
                      `
                    : nothing
                }
                ${
                  this.addon.audio
                    ? html`
                        <supervisor-app-audio
                          .addon=${this.addon}
                          .disabled=${
                            this.addon.system_managed && !this.controlEnabled
                          }
                        ></supervisor-app-audio>
                      `
                    : nothing
                }
              `
            : this._localize(
                "ui.panel.config.apps.configuration.no_configuration"
              )
        }
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      supervisorAppsStyle,
      css`
        .content {
          margin: auto;
          padding: var(--ha-space-2) var(--ha-content-gutter);
          max-width: var(--ha-content-width-narrow);
        }
        supervisor-app-network,
        supervisor-app-audio,
        supervisor-app-config {
          margin-bottom: var(--ha-space-6);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "supervisor-app-config-tab": SupervisorAppConfigDashboard;
  }
}
