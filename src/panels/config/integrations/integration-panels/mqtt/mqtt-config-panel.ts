import {
  mdiAlertCircleOutline,
  mdiCheck,
  mdiDevices,
  mdiShape,
  mdiTune,
  mdiVectorPolyline,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { storage } from "../../../../../common/decorators/storage";
import { transform } from "../../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/ha-code-editor";
import "../../../../../components/ha-empty-state";
import "../../../../../components/ha-icon-next";
import type { HaSelectSelectEvent } from "../../../../../components/ha-select";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/ha-switch";
import "../../../../../components/input/ha-input";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import "../../../../../components/list/ha-list-nav";
import type { ConfigEntry } from "../../../../../data/config_entries";
import { getConfigEntries } from "../../../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  uiContext,
} from "../../../../../data/context";
import { fetchIntegrationManifest } from "../../../../../data/integration";
import type { Action } from "../../../../../data/script";
import { callExecuteScript } from "../../../../../data/service";
import { showConfigFlowDialog } from "../../../../../dialogs/config-flow/show-dialog-config-flow";
import { showOptionsFlowDialog } from "../../../../../dialogs/config-flow/show-dialog-options-flow";
import "../../../../../layouts/hass-subpage";
import { mdiMqttLogo } from "../../../../../resources/mqtt-logo-svg";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistant, HomeAssistantUI } from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import { showToast } from "../../../../../util/toast";
import "./mqtt-subscribe-card";

const qosLevel = ["0", "1", "2"];

@customElement("mqtt-config-panel")
export class MQTTConfigPanel extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state()
  @storage({
    key: "panel-dev-mqtt-topic-ls",
    state: true,
    subscribe: false,
  })
  private _topic = "";

  @state()
  @storage({
    key: "panel-dev-mqtt-payload-ls",
    state: true,
    subscribe: false,
  })
  private _payload = "";

  @state()
  @storage({
    key: "panel-dev-mqtt-qos-ls",
    state: true,
    subscribe: false,
  })
  private _qos = "0";

  @state()
  @storage({
    key: "panel-dev-mqtt-retain-ls",
    state: true,
    subscribe: false,
  })
  private _retain = false;

  @state() private _configEntry?: ConfigEntry | null;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: HomeAssistant["devices"];

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this._fetchConfigEntry();
  }

  private _MQTTDeviceIds = memoizeOne(
    (
      devices: HomeAssistant["devices"] | undefined,
      configEntryId?: string
    ): Set<string> => {
      if (!configEntryId || !devices) {
        return new Set();
      }
      return new Set(
        Object.values(devices)
          .filter((device) => device.config_entries.includes(configEntryId))
          .map((device) => device.id)
      );
    }
  );

  private _entityCount = memoizeOne(
    (
      entities: HomeAssistant["entities"] | undefined,
      deviceIds: Set<string>
    ): number =>
      Object.values(entities ?? {}).filter(
        (entity) => entity.device_id && deviceIds.has(entity.device_id)
      ).length
  );

  protected render(): TemplateResult | typeof nothing {
    if (this._configEntry === undefined) {
      return nothing;
    }
    if (this._configEntry === null) {
      return this._renderNotConfigured();
    }
    const isOnline = this._configEntry.state === "loaded";
    const deviceIds = this._MQTTDeviceIds(
      this._devices,
      this._configEntry.entry_id
    );
    const entityCount = this._entityCount(this._entities, deviceIds);

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        header="MQTT"
        back-path="/config/integrations/integration/mqtt"
        has-fab
      >
        <div class="content">
          <div class="container">
            ${this._renderNetworkStatus(isOnline, deviceIds.size)}
            ${this._renderMyNetworkCard(deviceIds.size, entityCount)}
            ${this._renderNavigationCard()} ${this._renderPublishCard()}
            <mqtt-subscribe-card></mqtt-subscribe-card>
          </div>
        </div>
      </hass-subpage>
    `;
  }

  private _renderNotConfigured() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        header="MQTT"
        back-path="/config/integrations/integration/mqtt"
      >
        <ha-empty-state
          .icon=${mdiMqttLogo}
          .heading=${this._localize(
            "ui.panel.config.mqtt.not_configured_title"
          )}
          .description=${this._localize(
            "ui.panel.config.mqtt.not_configured_description"
          )}
        >
          <ha-button appearance="plain" @click=${this._setUp}>
            ${this._localize("ui.panel.config.mqtt.set_up")}
          </ha-button>
        </ha-empty-state>
      </hass-subpage>
    `;
  }

  private _renderNetworkStatus(isOnline: boolean, deviceCount: number) {
    return html`
      <ha-card class="content network-status">
        <div class="card-content">
          <div class="heading">
            <div class="icon ${isOnline ? "success" : "error"}">
              <ha-svg-icon
                .path=${isOnline ? mdiCheck : mdiAlertCircleOutline}
              ></ha-svg-icon>
            </div>
            <div class="details">
              ${this._localize(
                `ui.panel.config.mqtt.status_${isOnline ? "online" : "offline"}`
              )}<br />
              <small>
                ${this._localize("ui.panel.config.mqtt.devices", {
                  count: deviceCount,
                })}
              </small>
            </div>
            <img
              class="logo"
              alt="MQTT"
              crossorigin="anonymous"
              referrerpolicy="no-referrer"
              src=${brandsUrl(
                {
                  domain: "mqtt",
                  type: "icon",
                  darkOptimized: this._darkMode,
                },
                this._connection.hassUrl()
              )}
            />
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderMyNetworkCard(deviceCount: number, entityCount: number) {
    return html`
      <ha-card class="nav-card">
        <div class="card-header">
          ${this._localize("ui.panel.config.mqtt.my_network_title")}
          <ha-button appearance="filled" href="/config/mqtt/visualization">
            <ha-svg-icon slot="start" .path=${mdiVectorPolyline}></ha-svg-icon>
            ${this._localize("ui.panel.config.mqtt.show_map")}
          </ha-button>
        </div>
        <div class="card-content">
          <ha-list-nav
            .ariaLabel=${this._localize(
              "ui.panel.config.mqtt.my_network_title"
            )}
          >
            <ha-list-item-button
              wrap-headline
              href=${`/config/devices/dashboard?historyBack=1&config_entry=${this._configEntry?.entry_id}&status=disabled`}
            >
              <ha-svg-icon slot="start" .path=${mdiDevices}></ha-svg-icon>
              <div slot="headline">
                ${this._localize("ui.panel.config.mqtt.device_count", {
                  count: deviceCount,
                })}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              wrap-headline
              href=${`/config/entities?historyBack=1&config_entry=${this._configEntry?.entry_id}`}
            >
              <ha-svg-icon slot="start" .path=${mdiShape}></ha-svg-icon>
              <div slot="headline">
                ${this._localize("ui.panel.config.mqtt.entity_count", {
                  count: entityCount,
                })}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  private _renderNavigationCard() {
    return html`
      <ha-card class="nav-card">
        <div class="card-content">
          <ha-list-base>
            <ha-list-item-button
              wrap-headline
              wrap-supporting-text
              @click=${this._openOptionFlow}
            >
              <ha-svg-icon slot="start" .path=${mdiTune}></ha-svg-icon>
              <div slot="headline">
                ${this._localize("ui.panel.config.mqtt.option_flow")}
              </div>
              <div slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.mqtt.option_flow_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              wrap-headline
              wrap-supporting-text
              @click=${this._openConfigFlow}
            >
              <ha-svg-icon slot="start" .path=${mdiMqttLogo}></ha-svg-icon>
              <div slot="headline">
                ${this._localize("ui.panel.config.mqtt.config_flow")}
              </div>
              <div slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.mqtt.config_flow_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-base>
        </div>
      </ha-card>
    `;
  }

  private _renderPublishCard() {
    return html`
      <ha-card
        .header=${this._localize("ui.panel.config.mqtt.description_publish")}
      >
        <div class="card-content">
          <div class="panel-dev-mqtt-fields">
            <ha-input
              .label=${this._localize("ui.panel.config.mqtt.topic")}
              .value=${this._topic}
              @change=${this._handleTopic}
            ></ha-input>
            <ha-select
              .label=${this._localize("ui.panel.config.mqtt.qos")}
              .value=${this._qos}
              @selected=${this._handleQos}
              .options=${qosLevel}
            >
            </ha-select>
            <ha-switch @change=${this._handleRetain} .checked=${this._retain}
              >${this._localize("ui.panel.config.mqtt.retain")}</ha-switch
            >
          </div>
          <p>${this._localize("ui.panel.config.mqtt.payload")}</p>
          <ha-code-editor
            mode="jinja2"
            autocomplete-entities
            autocomplete-icons
            .value=${this._payload}
            @value-changed=${this._handlePayload}
            dir="ltr"
          ></ha-code-editor>
        </div>
        <div class="card-actions">
          <ha-button appearance="plain" @click=${this._publish}
            >${this._localize("ui.panel.config.mqtt.publish")}</ha-button
          >
        </div>
      </ha-card>
    `;
  }

  private async _fetchConfigEntry(): Promise<void> {
    const configEntries = await getConfigEntries(this._api, {
      domain: "mqtt",
    });
    const activeEntry = configEntries.find(
      (entry) => entry.disabled_by === null && entry.source !== "ignore"
    );
    this._configEntry = activeEntry ?? null;
  }

  private _handleTopic(ev: InputEvent) {
    this._topic = (ev.target as HTMLInputElement).value;
  }

  private _handlePayload(ev: CustomEvent) {
    this._payload = ev.detail.value;
  }

  private _handleQos(ev: HaSelectSelectEvent) {
    const newValue = ev.detail.value;
    if (Number(newValue) >= 0 && newValue !== this._qos) {
      this._qos = newValue;
    }
  }

  private _handleRetain(ev: CustomEvent) {
    this._retain = (ev.target! as any).checked;
  }

  private _publish(): void {
    const script: Action[] = [
      {
        action: "mqtt.publish",
        data: {
          topic: this._topic,
          payload: this._payload,
          qos: parseInt(this._qos),
          retain: this._retain,
        },
      },
    ];

    callExecuteScript(this._api.callWS, script).catch((err) =>
      showToast(this, {
        message: err.message,
      })
    );
  }

  private async _openOptionFlow() {
    showOptionsFlowDialog(this, this._configEntry!);
  }

  private _openConfigFlow = async () => {
    if (!this._configEntry) {
      return;
    }
    showConfigFlowDialog(this, {
      startFlowHandler: this._configEntry.domain,
      manifest: await fetchIntegrationManifest(
        this._api,
        this._configEntry.domain
      ),
      entryId: this._configEntry.entry_id,
      navigateToResult: true,
    });
  };

  private _setUp = async () => {
    const manifest = await fetchIntegrationManifest(this._api, "mqtt");
    showConfigFlowDialog(this, {
      startFlowHandler: "mqtt",
      manifest,
      dialogClosedCallback: () => this._fetchConfigEntry(),
    });
  };

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          user-select: initial;
        }

        .nav-card {
          overflow: hidden;
        }

        .nav-card .card-content {
          padding: 0;
        }

        .nav-card .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: var(--ha-space-2);
        }
        .content {
          margin-top: var(--ha-space-6);
        }

        .panel-dev-mqtt-fields {
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
        }
        ha-card {
          margin: 0 auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }
        ha-select {
          width: 96px;
          margin: 0 8px;
        }
        ha-input {
          flex: 1;
        }
        @media screen and (max-width: 600px) {
          ha-select {
            margin-left: 0px;
            margin-inline-start: 0px;
            margin-inline-end: initial;
            margin-top: 8px;
          }
          ha-input {
            flex: auto;
            width: 100%;
          }
        }
        ha-card:first-child {
          margin-bottom: 16px;
        }
        mqtt-subscribe-card {
          display: block;
          margin: 16px auto;
        }
        .network-status div.heading {
          display: flex;
          align-items: center;
          column-gap: var(--ha-space-4);
        }

        .network-status div.heading .logo {
          height: 40px;
          width: 40px;
          margin-inline-start: auto;
          object-fit: contain;
        }

        .network-status div.heading .icon {
          position: relative;
          border-radius: var(--ha-border-radius-2xl);
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          --icon-color: var(--primary-color);
        }

        .network-status div.heading .icon.success {
          --icon-color: var(--success-color);
        }

        .network-status div.heading .icon.error {
          --icon-color: var(--error-color);
        }

        .network-status div.heading .icon::before {
          display: block;
          content: "";
          position: absolute;
          inset: 0;
          background-color: var(--icon-color);
          opacity: 0.2;
        }

        .network-status div.heading .icon ha-svg-icon {
          color: var(--icon-color);
          width: 24px;
          height: 24px;
        }

        .network-status div.heading .details {
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          color: var(--primary-text-color);
        }

        .network-status small {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          letter-spacing: 0.25px;
          color: var(--secondary-text-color);
        }

        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter)
            calc(var(--ha-space-16) + var(--safe-area-inset-bottom, 0px));
        }

        a[slot="fab"] {
          text-decoration: none;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "mqtt-config-panel": MQTTConfigPanel;
  }
}
