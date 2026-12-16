import { mdiHelpCircleOutline } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { isEmptyEntityDomainFilter } from "../../../common/entity/entity_domain_filter";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-switch";
import type { HaSwitch } from "../../../components/ha-switch";
import "../../../components/input/ha-input";
import type { HaInput } from "../../../components/input/ha-input";
import "../../../components/item/ha-list-item-switch";
import "../../../components/item/ha-row-item";
import type { HaListItemSwitch } from "../../../components/item/ha-list-item-switch";
import "../../../components/voice-assistant-brand-icon";
import type { CloudStatusLoggedIn } from "../../../data/cloud";
import { updateCloudPref } from "../../../data/cloud";
import { apiContext, statesContext } from "../../../data/context";
import type { ExposeEntitySettings } from "../../../data/expose";
import {
  getExposeNewEntities,
  setExposeNewEntities,
} from "../../../data/expose";
import type { HomeAssistantApi } from "../../../types";
import { showSaveSuccessToast } from "../../../util/toast-saved-success";

@customElement("cloud-google-pref")
export class CloudGooglePref extends LitElement {
  @property({ attribute: false }) public exposedEntities?: Record<
    string,
    ExposeEntitySettings
  >;

  @property({ attribute: false }) public cloudStatus?: CloudStatusLoggedIn;

  @state() private _exposeNew?: boolean;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, number>({
    transformer: function (this: CloudGooglePref, states) {
      if (!this.exposedEntities || !states) {
        return 0;
      }
      return Object.entries(this.exposedEntities).filter(
        ([entityId, expose]) =>
          expose["cloud.google_assistant"] && entityId in states
      ).length;
    },
    watch: ["exposedEntities"],
  })
  private _exposedEntitiesCount = 0;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  protected willUpdate() {
    if (!this.hasUpdated) {
      getExposeNewEntities(this._api.callWS, "cloud.google_assistant").then(
        (value) => {
          this._exposeNew = value.expose_new;
        }
      );
    }
  }

  protected render() {
    if (!this.cloudStatus) {
      return nothing;
    }

    const google_registered = this.cloudStatus.google_registered;
    const { google_enabled, google_report_state, google_secure_devices_pin } =
      this.cloudStatus.prefs;

    const manualConfig = !isEmptyEntityDomainFilter(
      this.cloudStatus.google_entities
    );

    return html`
      <ha-card outlined>
        <h1 class="card-header">
          <voice-assistant-brand-icon
            .voiceAssistantId=${"cloud.google_assistant"}
          >
          </voice-assistant-brand-icon
          >${this._localize("ui.panel.config.cloud.account.google.title")}
        </h1>
        <div class="header-actions">
          <ha-icon-button
            .label=${this._localize(
              "ui.panel.config.cloud.account.google.link_learn_how_it_works"
            )}
            .path=${mdiHelpCircleOutline}
            href="https://www.nabucasa.com/config/google_assistant/"
            target="_blank"
            rel="noreferrer"
            class="icon-link"
          ></ha-icon-button>
          <ha-switch
            .accessibleLabel=${this._localize(
              "ui.panel.config.cloud.account.google.title"
            )}
            .checked=${google_enabled}
            @change=${this._enabledToggleChanged}
          ></ha-switch>
        </div>
        <div class="card-content">
          <p>${this._localize("ui.panel.config.cloud.account.google.info")}</p>
          ${
            manualConfig
              ? html`<ha-alert alert-type="warning">
                  ${this._localize(
                    "ui.panel.config.cloud.account.google.manual_config"
                  )}
                </ha-alert>`
              : nothing
          }
          ${
            !google_enabled
              ? nothing
              : html`
                  ${
                    !google_registered
                      ? html`
                          <ha-alert
                            .title=${this._localize(
                              "ui.panel.config.cloud.account.google.not_configured_title"
                            )}
                          >
                            ${this._localize(
                              "ui.panel.config.cloud.account.google.not_configured_text"
                            )}

                            <ul>
                              <li>
                                <a
                                  href="https://www.nabucasa.com/config/google_assistant/"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  ${this._localize(
                                    "ui.panel.config.cloud.account.google.config_documentation"
                                  )}
                                </a>
                              </li>
                            </ul>
                          </ha-alert>
                        `
                      : nothing
                  }
                  <ha-list-item-switch
                    wrap-headline
                    wrap-supporting-text
                    .checked=${this._exposeNew}
                    .disabled=${this._exposeNew === undefined}
                    @change=${this._exposeNewToggleChanged}
                  >
                    <span slot="headline"
                      >${this._localize(
                        "ui.panel.config.cloud.account.google.expose_new_entities"
                      )}</span
                    >
                    <span slot="supporting-text"
                      >${this._localize(
                        "ui.panel.config.cloud.account.google.expose_new_entities_info"
                      )}</span
                    >
                  </ha-list-item-switch>
                  ${
                    google_registered
                      ? html`
                          ${
                            this.cloudStatus.http_use_ssl
                              ? html`
                                  <ha-alert
                                    alert-type="warning"
                                    .title=${this._localize(
                                      "ui.panel.config.cloud.account.google.http_use_ssl_warning_title"
                                    )}
                                  >
                                    ${this._localize(
                                      "ui.panel.config.cloud.account.google.http_use_ssl_warning_text"
                                    )}
                                    <a
                                      href="https://www.nabucasa.com/config/google_assistant/#local-communication"
                                      target="_blank"
                                      rel="noreferrer"
                                      >${this._localize(
                                        "ui.panel.config.common.learn_more"
                                      )}</a
                                    >
                                  </ha-alert>
                                `
                              : nothing
                          }
                          <ha-list-item-switch
                            wrap-headline
                            wrap-supporting-text
                            .checked=${google_report_state}
                            @change=${this._reportToggleChanged}
                          >
                            <span slot="headline"
                              >${this._localize(
                                "ui.panel.config.cloud.account.google.enable_state_reporting"
                              )}</span
                            >
                            <span slot="supporting-text"
                              >${this._localize(
                                "ui.panel.config.cloud.account.google.info_state_reporting"
                              )}</span
                            >
                          </ha-list-item-switch>

                          <ha-row-item wrap-headline wrap-supporting-text>
                            <span slot="headline"
                              >${this._localize(
                                "ui.panel.config.cloud.account.google.security_devices"
                              )}</span
                            >
                            <span slot="supporting-text"
                              >${this._localize(
                                "ui.panel.config.cloud.account.google.enter_pin_info"
                              )}</span
                            >
                          </ha-row-item>

                          <ha-input
                            id="google_secure_devices_pin"
                            .label=${this._localize(
                              "ui.panel.config.cloud.account.google.devices_pin"
                            )}
                            .placeholder=${this._localize(
                              "ui.panel.config.cloud.account.google.enter_pin_hint"
                            )}
                            .value=${google_secure_devices_pin || ""}
                            @change=${this._pinChanged}
                          ></ha-input>
                        `
                      : nothing
                  }
                `
          }
        </div>
        ${
          google_enabled
            ? html`<div class="card-actions">
                <ha-button
                  appearance="plain"
                  size="s"
                  href="/config/voice-assistants/expose?assistants=cloud.google_assistant&historyBack"
                >
                  ${
                    manualConfig
                      ? this._localize(
                          "ui.panel.config.cloud.account.google.show_entities"
                        )
                      : this._localize(
                          "ui.panel.config.cloud.account.google.exposed_entities",
                          {
                            number: this._exposedEntitiesCount,
                          }
                        )
                  }
                </ha-button>
              </div>`
            : nothing
        }
      </ha-card>
    `;
  }

  private async _exposeNewToggleChanged(
    ev: HASSDomTargetEvent<HaListItemSwitch>
  ) {
    const toggle = ev.target;
    if (this._exposeNew === undefined || this._exposeNew === toggle.checked) {
      return;
    }
    try {
      await setExposeNewEntities(
        this._api.callWS,
        "cloud.google_assistant",
        toggle.checked
      );
    } catch (_err: any) {
      toggle.checked = !toggle.checked;
    }
  }

  private async _enabledToggleChanged(ev) {
    const toggle = ev.target as HaSwitch;
    try {
      await updateCloudPref(this._api.callWS, {
        google_enabled: toggle.checked!,
      });
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (_err: any) {
      toggle.checked = !toggle.checked;
    }
  }

  private async _reportToggleChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    const toggle = ev.target;
    try {
      await updateCloudPref(this._api.callWS, {
        google_report_state: toggle.checked!,
      });
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (err: any) {
      alert(
        `Unable to ${toggle.checked ? "enable" : "disable"} report state. ${
          err.message
        }`
      );
      toggle.checked = !toggle.checked;
    }
  }

  private async _pinChanged(ev: InputEvent) {
    const input = ev.target as HaInput;
    try {
      await updateCloudPref(this._api.callWS, {
        [input.id]: input.value || null,
      });
      showSaveSuccessToast(this, this._localize);
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (err: any) {
      alert(
        `${this._localize(
          "ui.panel.config.cloud.account.google.enter_pin_error"
        )} ${err.message}`
      );
      input.value = this.cloudStatus!.prefs.google_secure_devices_pin || "";
    }
  }

  static styles = css`
    a {
      color: var(--primary-color);
    }
    .header-actions {
      position: absolute;
      right: 24px;
      inset-inline-end: 24px;
      inset-inline-start: initial;
      top: 24px;
      display: flex;
      flex-direction: row;
    }
    .header-actions .icon-link {
      margin-top: -16px;
      margin-right: 8px;
      margin-inline-end: 8px;
      margin-inline-start: initial;
      direction: var(--direction);
      color: var(--secondary-text-color);
    }
    ha-row-item,
    ha-list-item-switch {
      --ha-row-item-padding-inline: 0;
    }
    ha-input {
      width: 250px;
      margin-top: 8px;
    }
    .card-actions {
      display: flex;
    }
    .card-actions a {
      text-decoration: none;
    }
    .warning {
      color: var(--error-color);
    }
    .card-header {
      display: flex;
      align-items: center;
    }
    voice-assistant-brand-icon {
      height: 28px;
      margin-right: 16px;
      margin-inline-end: 16px;
      margin-inline-start: initial;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-google-pref": CloudGooglePref;
  }
}
