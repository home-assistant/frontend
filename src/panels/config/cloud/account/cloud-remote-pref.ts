import type { ContextType } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import type { HASSDomTargetEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-switch";
import "../../../../components/ha-tip";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/item/ha-list-item-switch";
import "../../../../components/list/ha-list-base";

import { formatDate } from "../../../../common/datetime/format_date";
import type { HaSwitch } from "../../../../components/ha-switch";
import type { HaListItemSwitch } from "../../../../components/item/ha-list-item-switch";
import "../../../../components/input/ha-input-copy";
import type { CloudStatusLoggedIn } from "../../../../data/cloud";
import {
  connectCloudRemote,
  disconnectCloudRemote,
  updateCloudPref,
} from "../../../../data/cloud";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../data/context";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type { HomeAssistantApi, HomeAssistantConfig } from "../../../../types";
import { showToast } from "../../../../util/toast";
import { obfuscateUrl } from "../../../../util/url";
import { showCloudCertificateDialog } from "../dialog-cloud-certificate/show-dialog-cloud-certificate";
import { cloudSubpageStyle } from "./cloud-subpage-style";

@customElement("cloud-remote-pref")
export class CloudRemotePref extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public cloudStatus?: CloudStatusLoggedIn;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig | undefined>({
    transformer: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  protected render() {
    if (!this.cloudStatus) {
      return nothing;
    }

    const { remote_enabled, remote_allow_remote_enable } =
      this.cloudStatus.prefs;

    const {
      cloud,
      cloud_last_disconnect_reason,
      remote_connected,
      remote_domain,
      remote_certificate,
      remote_certificate_status,
    } = this.cloudStatus;

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._i18n.localize(
          "ui.panel.config.cloud.account.remote.title"
        )}
        back-path="/config/cloud/account"
      >
        <div class="content">
          ${
            !remote_certificate || remote_certificate_status !== "ready"
              ? html`
                  <ha-card outlined>
                    <div class="preparing">
                      ${
                        remote_certificate_status === "error"
                          ? this._i18n.localize(
                              "ui.panel.config.cloud.account.remote.cerificate_error"
                            )
                          : remote_certificate_status === "loading"
                            ? this._i18n.localize(
                                "ui.panel.config.cloud.account.remote.cerificate_loading"
                              )
                            : remote_certificate_status === "loaded"
                              ? this._i18n.localize(
                                  "ui.panel.config.cloud.account.remote.cerificate_loaded"
                                )
                              : this._i18n.localize(
                                  "ui.panel.config.cloud.account.remote.access_is_being_prepared"
                                )
                      }
                    </div>
                  </ha-card>
                `
              : html`
                  <ha-card
                    outlined
                    header=${this._i18n.localize(
                      "ui.panel.config.cloud.account.remote.title"
                    )}
                  >
                    <div class="header-actions">
                      <ha-switch
                        .accessibleLabel=${this._i18n.localize(
                          "ui.panel.config.cloud.account.remote.title"
                        )}
                        .checked=${remote_enabled}
                        @change=${this._toggleChanged}
                      ></ha-switch>
                    </div>

                    <div class="card-content">
                      ${
                        cloud === "connecting" && cloud_last_disconnect_reason
                          ? html`
                              <ha-alert
                                alert-type="warning"
                                .title=${cloud_last_disconnect_reason.reason}
                              ></ha-alert>
                            `
                          : nothing
                      }
                      ${
                        !remote_connected && remote_enabled
                          ? html`
                              <ha-alert
                                .title=${this._i18n.localize(
                                  `ui.panel.config.cloud.account.remote.reconnecting`
                                )}
                              ></ha-alert>
                            `
                          : nothing
                      }
                      <p>
                        ${this._i18n.localize(
                          "ui.panel.config.cloud.account.remote.info"
                        )}
                      </p>
                      ${
                        remote_connected
                          ? nothing
                          : html`
                              <p>
                                ${this._i18n.localize(
                                  "ui.panel.config.cloud.account.remote.info_instance_will_be_available"
                                )}
                              </p>
                            `
                      }

                      <ha-input-copy
                        readonly
                        .value=${`https://${remote_domain}`}
                        .maskedValue=${obfuscateUrl(`https://${remote_domain}`)}
                        .label=${this._i18n.localize(
                          "ui.panel.config.common.copy_link"
                        )}
                      ></ha-input-copy>
                    </div>
                    <div class="card-actions">
                      <ha-button
                        appearance="plain"
                        href="https://www.nabucasa.com/config/remote/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        ${this._i18n.localize(
                          "ui.panel.config.cloud.account.remote.link_learn_how_it_works"
                        )}
                      </ha-button>
                    </div>
                  </ha-card>

                  <ha-card
                    outlined
                    .header=${this._i18n.localize(
                      "ui.panel.config.cloud.account.remote.security_options"
                    )}
                  >
                    <div class="card-content">
                      <ha-list-base>
                        <ha-list-item-switch
                          wrap-supporting-text
                          .checked=${remote_allow_remote_enable}
                          @change=${this._toggleAllowRemoteEnabledChanged}
                        >
                          <span slot="headline"
                            >${this._i18n.localize(
                              "ui.panel.config.cloud.account.remote.external_activation"
                            )}</span
                          >
                          <span slot="supporting-text"
                            >${this._i18n.localize(
                              "ui.panel.config.cloud.account.remote.external_activation_secondary"
                            )}</span
                          >
                        </ha-list-item-switch>
                        <ha-list-item-base wrap-supporting-text>
                          <span slot="headline"
                            >${this._i18n.localize(
                              "ui.panel.config.cloud.account.remote.certificate_info"
                            )}</span
                          >
                          <span slot="supporting-text"
                            >${
                              this.cloudStatus!.remote_certificate
                                ? this._i18n.localize(
                                    "ui.panel.config.cloud.account.remote.certificate_expire",
                                    {
                                      date: formatDate(
                                        new Date(
                                          this.cloudStatus.remote_certificate
                                            .expire_date
                                        ),
                                        this._i18n.locale,
                                        this._hassConfig!
                                      ),
                                    }
                                  )
                                : nothing
                            }</span
                          >
                          <ha-button
                            slot="end"
                            appearance="plain"
                            size="s"
                            @click=${this._openCertInfo}
                          >
                            ${this._i18n.localize(
                              "ui.panel.config.cloud.account.remote.more_info"
                            )}
                          </ha-button>
                        </ha-list-item-base>
                      </ha-list-base>
                    </div>
                  </ha-card>
                  <ha-tip>
                    ${this._i18n.localize(
                      "ui.panel.config.cloud.account.remote.tip_custom_domain"
                    )}
                    <a
                      href="https://support.nabucasa.com/hc/en-us/articles/26497540527517"
                      target="_blank"
                      rel="noreferrer"
                      >${this._i18n.localize(
                        "ui.panel.config.cloud.account.remote.tip_custom_domain_link"
                      )}</a
                    >
                  </ha-tip>
                `
          }
        </div>
      </hass-subpage>
    `;
  }

  private _openCertInfo() {
    showCloudCertificateDialog(this, {
      certificateInfo: this.cloudStatus!.remote_certificate!,
    });
  }

  private async _toggleChanged(ev) {
    const toggle = ev.target as HaSwitch;

    try {
      if (toggle.checked) {
        await connectCloudRemote(this._api.callWS);
      } else {
        await disconnectCloudRemote(this._api.callWS);
      }
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (err: any) {
      showToast(this, { message: err.message });
      toggle.checked = !toggle.checked;
    }
  }

  private async _toggleAllowRemoteEnabledChanged(
    ev: HASSDomTargetEvent<HaListItemSwitch>
  ) {
    const toggle = ev.target;

    try {
      await updateCloudPref(this._api.callWS, {
        remote_allow_remote_enable: toggle.checked,
      });
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (err: any) {
      showToast(this, { message: err.message });
      toggle.checked = !toggle.checked;
    }
  }

  static styles = [
    haStyle,
    cloudSubpageStyle,
    css`
      .preparing {
        padding: var(--ha-space-4);
      }
      a {
        color: var(--primary-color);
      }
      .card-content p {
        color: var(--secondary-text-color);
      }
      .header-actions {
        position: absolute;
        right: var(--ha-space-4);
        inset-inline-end: var(--ha-space-4);
        inset-inline-start: initial;
        top: var(--ha-space-6);
        display: flex;
        flex-direction: row;
      }
      .card-actions {
        display: flex;
        justify-content: flex-end;
      }
      ha-list-base {
        --ha-row-item-padding-inline: 0;
      }
      ha-tip {
        max-width: 600px;
        margin: 0 auto;
      }
      ha-alert {
        display: block;
        margin-bottom: var(--ha-space-4);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-remote-pref": CloudRemotePref;
  }
}
