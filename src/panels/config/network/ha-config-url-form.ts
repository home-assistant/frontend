import type { ContextType } from "@lit/context";
import type {
  Connection,
  HassConfig,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { isIPAddress } from "../../../common/string/is_ip_address";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import type { HaInput } from "../../../components/input/ha-input";
import "../../../components/input/ha-input-copy";
import type { HaInputCopy } from "../../../components/input/ha-input-copy";
import "../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../components/item/ha-list-item-switch";
import type { CloudStatus } from "../../../data/cloud";
import { fetchCloudStatus } from "../../../data/cloud";
import {
  apiContext,
  configContext,
  connectionContext,
} from "../../../data/context";
import { saveCoreConfig } from "../../../data/core";
import type { HttpConfigWithMeta } from "../../../data/http";
import { fetchHttpConfig, getActiveHttpConfig } from "../../../data/http";
import { getNetworkUrls, type NetworkUrls } from "../../../data/network";
import { obfuscateUrl } from "../../../util/url";

type CoreConfig = HassConfig & {
  prefer_internal_url?: boolean;
};

@customElement("ha-config-url-form")
class ConfigUrlForm extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _config!: CoreConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state() private _error?: string;

  @state() private _working = false;

  @state() private _urls?: NetworkUrls;

  @state() private _external_url = "";

  @state() private _internal_url = "";

  // Active HTTP config from core; used to build a realistic internal URL
  // placeholder (scheme from SSL, port from the configured/default port).
  @state() private _httpConfig?: HttpConfigWithMeta;

  @state() private _httpDefault?: HttpConfigWithMeta;

  @state() private _cloudStatus?: CloudStatus | null;

  @state() private _showCustomExternalUrl = false;

  @state() private _showCustomInternalUrl = false;

  @state() private _cloudChecked = false;

  @state() private _preferInternalUrl = false;

  @query('[data-name="external_url"]')
  private _externalUrlField?: HaInputCopy;

  @query('[data-name="internal_url"]')
  private _internalUrlField?: HaInputCopy;

  private _subscribedConnection?: Connection;

  private _unsubCoreConfig?: Promise<UnsubscribeFunc>;

  private _httpConfigFetchId = 0;

  private _handleHttpConfigRefresh = () => {
    this._fetchHttpConfig();
  };

  public connectedCallback() {
    super.connectedCallback();
    this._subscribeCoreConfig();
    window.addEventListener(
      "http-config-resolved",
      this._handleHttpConfigRefresh
    );
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeCoreConfig();
    window.removeEventListener(
      "http-config-resolved",
      this._handleHttpConfigRefresh
    );
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_config")) {
      const prevConfig = changedProps.get("_config") as CoreConfig | undefined;
      if (
        prevConfig === undefined ||
        prevConfig.prefer_internal_url !== this._config?.prefer_internal_url
      ) {
        this._preferInternalUrl = Boolean(this._config?.prefer_internal_url);
      }
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._subscribeCoreConfig();
    }
  }

  private _subscribeCoreConfig() {
    const connection = this._connection?.connection;
    if (connection === this._subscribedConnection) {
      return;
    }
    this._unsubscribeCoreConfig();
    if (!connection || !this.isConnected) {
      return;
    }
    this._subscribedConnection = connection;
    connection.addEventListener("ready", this._handleHttpConfigRefresh);
    this._unsubCoreConfig = connection.subscribeEvents(() => {
      // update the data when the urls are updated in core
      this._fetchUrls();
    }, "core_config_updated");
  }

  private _unsubscribeCoreConfig() {
    this._subscribedConnection?.removeEventListener(
      "ready",
      this._handleHttpConfigRefresh
    );
    this._unsubCoreConfig?.then((unsub) => unsub());
    this._unsubCoreConfig = undefined;
    this._subscribedConnection = undefined;
  }

  protected render() {
    const canEdit = ["storage", "default"].includes(this._config.config_source);
    const disabled = this._working || !canEdit;

    if (this._cloudStatus === undefined || this._urls === undefined) {
      return nothing;
    }

    const internalUrl = this._showCustomInternalUrl
      ? this._internal_url
      : this._urls?.internal || "";

    const externalUrl = this._showCustomExternalUrl
      ? this._external_url
      : (this._cloudChecked ? this._urls?.cloud : this._urls?.external) || "";

    let hasCloud: boolean;
    let remoteEnabled: boolean;
    let httpUseHttps: boolean;

    if (this._cloudStatus === null) {
      hasCloud = false;
      remoteEnabled = false;
      httpUseHttps = false;
    } else {
      httpUseHttps = this._cloudStatus.http_use_ssl;

      if (this._cloudStatus.logged_in) {
        hasCloud = true;
        remoteEnabled =
          this._cloudStatus.active_subscription &&
          this._cloudStatus.prefs.remote_enabled;
      } else {
        hasCloud = false;
        remoteEnabled = false;
      }
    }

    // Build realistic URL placeholders: use https when an SSL certificate is
    // configured, and only show the port when it differs from the scheme
    // default (80 for http, 443 for https).
    const useHttps = this._httpConfig
      ? Boolean(this._httpConfig.ssl_certificate)
      : httpUseHttps;
    const placeholderPort =
      this._httpConfig?.server_port ?? this._httpDefault?.server_port;
    const placeholderParts = {
      protocol: useHttps ? "https" : "http",
      port:
        placeholderPort && placeholderPort !== (useHttps ? 443 : 80)
          ? `:${placeholderPort}`
          : "",
    };
    const internalUrlPlaceholder = this._localize(
      "ui.panel.config.url.internal_url_placeholder",
      placeholderParts
    );
    const externalUrlPlaceholder = this._localize(
      "ui.panel.config.url.external_url_placeholder",
      placeholderParts
    );

    return html`
      <ha-card
        outlined
        .header=${this._localize("ui.panel.config.url.caption")}
      >
        <div class="card-content">
          ${
            !canEdit
              ? html`
                  <ha-alert>
                    ${this._localize(
                      "ui.panel.config.core.section.core.core_config.edit_requires_storage"
                    )}
                  </ha-alert>
                `
              : nothing
          }
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }

          <div class="description">
            ${this._localize("ui.panel.config.url.description")}
          </div>

          <h4>${this._localize("ui.panel.config.url.external_url_label")}</h4>
          ${
            hasCloud
              ? html`
                  <ha-list-item-switch
                    .disabled=${disabled}
                    .checked=${this._cloudChecked}
                    @change=${this._toggleCloud}
                  >
                    <span slot="headline"
                      >${this._localize(
                        "ui.panel.config.url.external_use_ha_cloud"
                      )}</span
                    >
                  </ha-list-item-switch>
                `
              : nothing
          }
          <div class="url-container">
            <ha-input-copy
              auto-validate
              .validationMessage=${this._localize(
                "ui.panel.config.url.invalid_url"
              )}
              data-name="external_url"
              type="url"
              .maskedToggle=${!(this._showCustomExternalUrl && canEdit)}
              .placeholder=${externalUrlPlaceholder}
              .value=${externalUrl}
              .maskedValue=${
                this._showCustomExternalUrl && canEdit
                  ? undefined
                  : obfuscateUrl(externalUrl)
              }
              @change=${this._handleChange}
              .readonly=${!this._showCustomExternalUrl}
              .disabled=${disabled}
            >
            </ha-input-copy>
          </div>
          ${
            hasCloud || !isComponentLoaded(this._config, "cloud")
              ? nothing
              : html`
                  <ha-alert alert-type="info">
                    ${this._localize(
                      "ui.panel.config.url.external_get_ha_cloud"
                    )}
                    <ha-button
                      size="s"
                      href="/config/cloud/register"
                      slot="action"
                    >
                      <span class="no-wrap"
                        >${this._localize(
                          "ui.panel.config.cloud.register.start_trial"
                        )}</span
                      >
                    </ha-button>
                  </ha-alert>
                `
          }
          ${
            !this._showCustomExternalUrl && hasCloud
              ? html`
                  ${
                    remoteEnabled
                      ? html`
                          <div class="row">
                            <div class="flex"></div>
                            <a href="/config/cloud"
                              >${this._localize(
                                "ui.panel.config.url.manage_ha_cloud"
                              )}</a
                            >
                          </div>
                        `
                      : html`
                          <ha-alert alert-type="error">
                            ${this._localize(
                              "ui.panel.config.url.ha_cloud_remote_not_enabled"
                            )}
                            <ha-button
                              size="s"
                              appearance="plain"
                              href="/config/cloud"
                              slot="action"
                            >
                              ${this._localize(
                                "ui.panel.config.url.enable_remote"
                              )}
                            </ha-button>
                          </ha-alert>
                        `
                  }
                `
              : nothing
          }

          <h4>${this._localize("ui.panel.config.url.internal_url_label")}</h4>
          <ha-list-item-switch
            .disabled=${disabled}
            .checked=${!this._showCustomInternalUrl}
            @change=${this._toggleInternalAutomatic}
          >
            <span slot="headline"
              >${this._localize(
                "ui.panel.config.url.internal_url_automatic"
              )}</span
            >
            <span slot="supporting-text"
              >${this._localize(
                "ui.panel.config.url.internal_url_automatic_description"
              )}</span
            >
          </ha-list-item-switch>

          <div class="url-container">
            <ha-input-copy
              auto-validate
              .validationMessage=${this._localize(
                "ui.panel.config.url.invalid_url"
              )}
              data-name="internal_url"
              .maskedToggle=${!(this._showCustomInternalUrl && canEdit)}
              type="url"
              .placeholder=${internalUrlPlaceholder}
              .value=${internalUrl}
              .maskedValue=${
                this._showCustomInternalUrl && canEdit
                  ? undefined
                  : obfuscateUrl(internalUrl)
              }
              @change=${this._handleChange}
              .readonly=${!this._showCustomInternalUrl}
              .disabled=${disabled}
            >
            </ha-input-copy>
          </div>
          ${
            // If the user has configured a cert, show an error if
            httpUseHttps && // there is no internal url configured
            (!internalUrl ||
              // the internal url does not start with https
              !internalUrl.startsWith("https://") ||
              // the internal url points at an IP address
              isIPAddress(new URL(internalUrl).hostname))
              ? html`
                  <ha-alert
                    .alertType=${
                      this._showCustomInternalUrl ? "info" : "warning"
                    }
                    .title=${this._localize(
                      "ui.panel.config.url.internal_url_https_error_title"
                    )}
                  >
                    ${this._localize(
                      "ui.panel.config.url.internal_url_https_error_description"
                    )}
                  </ha-alert>
                `
              : nothing
          }
          ${
            this._config.prefer_internal_url !== undefined &&
            (useHttps ||
              this._preferInternalUrl ||
              this._config.prefer_internal_url)
              ? html`
                  <ha-list-item-switch
                    class="prefer-internal-url"
                    wrap-headline
                    wrap-supporting-text
                    .disabled=${disabled}
                    .checked=${this._preferInternalUrl}
                    @change=${this._togglePreferInternalUrl}
                  >
                    <span slot="headline"
                      >${this._localize(
                        "ui.panel.config.url.prefer_internal_url"
                      )}</span
                    >
                    <span slot="supporting-text"
                      >${this._localize(
                        "ui.panel.config.url.prefer_internal_url_description"
                      )}</span
                    >
                  </ha-list-item-switch>
                `
              : nothing
          }
        </div>
        <div class="card-actions">
          <ha-button @click=${this._save} .disabled=${disabled}>
            ${this._localize(
              "ui.panel.config.core.section.core.core_config.save_button"
            )}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  protected override firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    if (isComponentLoaded(this._config, "cloud")) {
      fetchCloudStatus(this._api.callWS).then((cloudStatus) => {
        this._cloudStatus = cloudStatus;
        this._showCustomExternalUrl = !(
          this._cloudStatus.logged_in && !this._config.external_url
        );
      });
    } else {
      this._cloudStatus = null;
    }
    this._fetchUrls();
    this._fetchHttpConfig();
  }

  private async _fetchHttpConfig() {
    if (!this._api) {
      return;
    }
    const fetchId = ++this._httpConfigFetchId;
    try {
      const httpConfigState = await fetchHttpConfig(this._api.callWS);
      if (fetchId !== this._httpConfigFetchId || !this.isConnected) {
        return;
      }
      this._httpConfig = getActiveHttpConfig(httpConfigState);
      this._httpDefault = httpConfigState.default;
    } catch {
      // Best-effort: the placeholder still works without it, just without a port.
    }
  }

  private _toggleCloud(ev: HASSDomCurrentTargetEvent<HaListItemSwitch>) {
    this._cloudChecked = ev.currentTarget.checked;
    this._showCustomExternalUrl = !this._cloudChecked;
  }

  private _toggleInternalAutomatic(
    ev: HASSDomCurrentTargetEvent<HaListItemSwitch>
  ) {
    this._showCustomInternalUrl = !ev.currentTarget.checked;
  }

  private _togglePreferInternalUrl(
    ev: HASSDomCurrentTargetEvent<HaListItemSwitch>
  ) {
    this._preferInternalUrl = ev.currentTarget.checked;
  }

  private _handleChange(
    ev: InputEvent & HASSDomCurrentTargetEvent<HaInputCopy>
  ) {
    const input = ev.composedPath()[0] as HaInput;
    this[`_${ev.currentTarget.dataset.name}`] = input.value || "";
  }

  private async _save() {
    if (
      this._externalUrlField?.reportValidity() === false ||
      this._internalUrlField?.reportValidity() === false
    ) {
      return;
    }
    this._working = true;
    this._error = undefined;
    try {
      await saveCoreConfig(this._api.callWS, {
        external_url: this._showCustomExternalUrl
          ? this._external_url || null
          : null,
        internal_url: this._showCustomInternalUrl
          ? this._internal_url || null
          : null,
        ...(this._config.prefer_internal_url !== undefined &&
        this._preferInternalUrl !== this._config.prefer_internal_url
          ? { prefer_internal_url: this._preferInternalUrl }
          : undefined),
      });
    } catch (err: any) {
      this._error = err.message || err;
    } finally {
      this._working = false;
    }
  }

  private async _fetchUrls() {
    this._urls = await getNetworkUrls(this._api.callWS);
    this._cloudChecked =
      this._urls?.cloud === this._urls?.external && !this._config.external_url;
    this._showCustomInternalUrl = !!this._config.internal_url;
    this._showCustomExternalUrl = !(
      this._cloudStatus?.logged_in && !this._config.external_url
    );
    this._internal_url = this._urls?.internal ?? "";
    this._external_url = this._urls?.external ?? "";
  }

  static styles = css`
    .description {
      margin-bottom: 1em;
    }
    .row {
      display: flex;
      flex-direction: row;
      margin: 0 -8px;
      align-items: center;
      padding: 8px 0;
    }

    .secondary {
      color: var(--secondary-text-color);
    }

    .flex {
      flex: 1;
    }

    .row > * {
      margin: 0 8px;
    }

    ha-alert {
      display: block;
      margin: 16px calc(var(--ha-space-4) * -1);
    }

    .card-actions {
      display: flex;
      flex-direction: row-reverse;
    }

    a {
      color: var(--primary-color);
      text-decoration: none;
    }

    .url-container {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
      margin-top: 8px;
    }

    ha-input-copy {
      flex: 1;
    }

    ha-list-item-switch {
      --ha-row-item-padding-block: 0;
      --ha-row-item-padding-inline: 0;
      --ha-row-item-min-height: 48px;
    }

    .prefer-internal-url {
      margin-top: var(--ha-space-4);
    }

    .no-wrap {
      white-space: nowrap;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-url-form": ConfigUrlForm;
  }
}
