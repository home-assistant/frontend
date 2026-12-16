import {
  mdiAlertCircleOutline,
  mdiCableData,
  mdiCheck,
  mdiConnection,
  mdiInformationOutline,
  mdiMemory,
  mdiPowerPlugOff,
  mdiPuzzle,
  mdiRefresh,
  mdiTransitConnectionVariant,
  mdiUsb,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { CSSResultGroup, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../../../common/config/is_component_loaded";
import { consume } from "../../../../../common/decorators/consume";
import { transform } from "../../../../../common/decorators/transform";
import { caseInsensitiveStringCompare } from "../../../../../common/string/compare";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../../../data/context";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-app-icon";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import {
  domainToName,
  getConfigPanelPath,
} from "../../../../../data/integration";
import {
  listModbusConnections,
  modbusSerialDevice,
} from "../../../../../data/modbus";
import type {
  SerialPort,
  SerialPortConsumer,
  SerialPortDiscoveryFlow,
  SerialPortUsage,
} from "../../../../../data/usb";
import { listSerialPortsWithUsage } from "../../../../../data/usb";
import { showConfigFlowDialog } from "../../../../../dialogs/config-flow/show-dialog-config-flow";
import "../../../../../layouts/hass-subpage";
import { panelIsReady } from "../../../../../layouts/panel-ready";
import { mdiEsphomeLogo } from "../../../../../resources/esphome-logo-svg";
import { haStyle } from "../../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantUI,
  Panels,
  Route,
} from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import { showSerialPortInfoDialog } from "./show-dialog-serial-port-info";

const ESPHOME_HASS_SCHEME = "esphome-hass://";

type SerialPortType =
  "serial_proxy" | "integration" | "usb" | "embedded" | "unnamed";

const TYPE_ICONS: Record<SerialPortType, string> = {
  serial_proxy: mdiEsphomeLogo,
  integration: mdiConnection,
  usb: mdiUsb,
  embedded: mdiMemory,
  unnamed: mdiMemory,
};

// A Thread radio is held by the Open Thread Border Router app rather than by a
// config entry, so its panel is found through the integration behind the app
const APP_INTEGRATIONS: Record<string, string> = {
  core_openthread_border_router: "thread",
};

const getPortType = (port: SerialPort): SerialPortType => {
  if (port.device.startsWith(ESPHOME_HASS_SCHEME)) {
    return "serial_proxy";
  }
  if (port.device.includes("://")) {
    return "integration";
  }
  if (port.vid || port.pid) {
    return "usb";
  }
  if (port.description || port.manufacturer) {
    return "embedded";
  }
  return "unnamed";
};

interface PortListItem {
  icon: string;
  primary: string;
  serialNumber?: string;
  matchingIntegrations: string[];
  consumers: SerialPortConsumer[];
  discoveryFlows: SerialPortDiscoveryFlow[];
  port: SerialPortUsage;
}

interface UiState {
  darkMode?: boolean;
  panels: Panels;
}

@customElement("serial-config-dashboard")
export class SerialConfigDashboard extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _ports?: SerialPortUsage[];

  @state() private _modbusDevices?: Set<string>;

  @state() private _error?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  private _pickUi = memoizeOne(
    (darkMode: boolean | undefined, panels: Panels): UiState => ({
      darkMode,
      panels,
    })
  );

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, UiState>({
    transformer: function (this: SerialConfigDashboard, ui) {
      return ui ? this._pickUi(ui.themes?.darkMode, ui.panels) : undefined;
    },
  })
  private _ui?: UiState;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected async firstUpdated(): Promise<void> {
    await this._fetchPorts();
    await panelIsReady(this);
  }

  private async _fetchPorts(): Promise<void> {
    try {
      const [ports, modbusConnections] = await Promise.all([
        listSerialPortsWithUsage(this._api),
        // Modbus only annotates the ports; failing to reach it is not an error
        isComponentLoaded(this._hassConfig, "modbus")
          ? listModbusConnections(this._api.callWS).catch(() => [])
          : [],
      ]);
      this._ports = ports;
      this._modbusDevices = new Set(
        modbusConnections
          .map((connection) => modbusSerialDevice(connection.endpoint))
          .filter((device) => device !== undefined)
      );
      this._error = undefined;
    } catch (err: any) {
      this._error = err.message;
    }
  }

  // Modbus keeps the device path it was configured with verbatim, which may be
  // an alias of the scanned path, so both are matched
  private _usedByModbus(port: SerialPort): boolean {
    return (
      this._modbusDevices !== undefined &&
      (this._modbusDevices.has(port.device) ||
        (port.resolved_device !== null &&
          this._modbusDevices.has(port.resolved_device)))
    );
  }

  private _portListItem(
    port: SerialPortUsage,
    localize: LocalizeFunc
  ): PortListItem {
    const type = getPortType(port);

    const productManufacturer =
      port.description && port.manufacturer
        ? `${port.description} — ${port.manufacturer}`
        : port.description || port.manufacturer;

    let primary: string;
    if (
      port.interface_description &&
      port.interface_description !== port.description
    ) {
      primary = port.interface_description;
    } else {
      primary = productManufacturer || port.device;
    }

    return {
      icon: port.present ? TYPE_ICONS[type] : mdiPowerPlugOff,
      primary,
      // The full port details are shown in the info dialog
      serialNumber: port.serial_number
        ? localize("ui.panel.config.serial.serial_number", {
            serial_number: port.serial_number,
          })
        : undefined,
      matchingIntegrations: port.matching_integrations,
      consumers: port.consumers,
      discoveryFlows: port.discovery_flows,
      port,
    };
  }

  private _sortedPorts = memoizeOne(
    (
      ports: SerialPortUsage[],
      localize: LocalizeFunc,
      language: string
    ): {
      available: PortListItem[];
      connected: PortListItem[];
      disconnected: PortListItem[];
    } => {
      const available: PortListItem[] = [];
      const connected: PortListItem[] = [];
      const disconnected: PortListItem[] = [];

      for (const port of ports) {
        let bucket: PortListItem[];
        if (!port.present) {
          bucket = disconnected;
        } else if (port.consumers.length) {
          bucket = connected;
        } else {
          bucket = available;
        }
        bucket.push(this._portListItem(port, localize));
      }

      const byPrimary = (a: PortListItem, b: PortListItem) =>
        caseInsensitiveStringCompare(a.primary, b.primary, language);
      available.sort(byPrimary);
      connected.sort(byPrimary);
      disconnected.sort(byPrimary);

      return { available, connected, disconnected };
    }
  );

  private _consumerName(consumer: SerialPortConsumer): string {
    const name =
      consumer.title ||
      (consumer.domain
        ? domainToName(this._i18n.localize, consumer.domain)
        : consumer.slug!);

    return consumer.active
      ? name
      : this._i18n.localize("ui.panel.config.serial.consumer_not_running", {
          name,
        });
  }

  // The panel the integration behind this consumer is configured in, if it has
  // one. A stopped consumer has no panel loaded to send the user to.
  private _consumerPanel(consumer: SerialPortConsumer): string | undefined {
    if (!consumer.active) {
      return undefined;
    }
    const domain =
      consumer.kind === "config_entry"
        ? consumer.domain
        : consumer.slug && APP_INTEGRATIONS[consumer.slug];

    if (!domain || !this._ui || !isComponentLoaded(this._hassConfig, domain)) {
      return undefined;
    }

    return getConfigPanelPath(domain, this._ui.panels);
  }

  // Where the port's use is managed, falling back to the consumer's own page
  private _consumerHref(consumer: SerialPortConsumer): string {
    const panel = this._consumerPanel(consumer);

    if (consumer.kind !== "config_entry") {
      return panel ? `/${panel}` : `/config/app/${consumer.slug}/info`;
    }

    return panel
      ? `/${panel}?config_entry=${consumer.config_entry_id}`
      : `/config/integrations/integration/${consumer.domain}#config_entry=${consumer.config_entry_id}`;
  }

  private _renderConsumer(consumer: SerialPortConsumer): TemplateResult {
    const href = this._consumerHref(consumer);

    return html`
      <ha-list-item-button href=${href} class="consumer">
        ${
          consumer.kind === "config_entry"
            ? html`<img
                slot="start"
                .src=${brandsUrl(
                  {
                    domain: consumer.domain!,
                    type: "icon",
                    darkOptimized: this._ui?.darkMode,
                  },
                  this._connection.hassUrl()
                )}
                crossorigin="anonymous"
                referrerpolicy="no-referrer"
                alt=${consumer.domain!}
              />`
            : consumer.kind === "app"
              ? html`<ha-app-icon
                  slot="start"
                  .slug=${consumer.slug!}
                  .alt=${consumer.title || consumer.slug!}
                >
                  <ha-svg-icon .path=${mdiPuzzle}></ha-svg-icon>
                </ha-app-icon>`
              : html`<ha-svg-icon
                  slot="start"
                  .path=${mdiPuzzle}
                ></ha-svg-icon>`
        }
        <div slot="headline">${this._consumerName(consumer)}</div>
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  private _renderDiscoveryFlow(flow: SerialPortDiscoveryFlow): TemplateResult {
    return html`
      <ha-list-item-button
        class="consumer"
        .flowId=${flow.flow_id}
        @click=${this._continueFlow}
      >
        <img
          slot="start"
          .src=${brandsUrl(
            {
              domain: flow.domain,
              type: "icon",
              darkOptimized: this._ui?.darkMode,
            },
            this._connection.hassUrl()
          )}
          crossorigin="anonymous"
          referrerpolicy="no-referrer"
          alt=${flow.domain}
        />
        <div slot="headline">
          ${this._i18n.localize("ui.panel.config.serial.discovered_by", {
            integration: domainToName(this._i18n.localize, flow.domain),
          })}
        </div>
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  private _renderModbusLink(): TemplateResult {
    return html`
      <ha-list-item-button class="consumer" href="/config/modbus">
        <ha-svg-icon
          slot="start"
          .path=${mdiTransitConnectionVariant}
        ></ha-svg-icon>
        <div slot="headline">
          ${this._i18n.localize("ui.panel.config.serial.used_by_modbus")}
        </div>
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  private _continueFlow(ev: Event): void {
    showConfigFlowDialog(this, {
      continueFlowId: (ev.currentTarget as any).flowId,
      dialogClosedCallback: () => {
        this._fetchPorts();
      },
    });
  }

  private _renderPortItem(item: PortListItem): TemplateResult {
    const discoveredDomains = new Set(
      item.discoveryFlows.map((flow) => flow.domain)
    );
    const remainingIntegrations = item.matchingIntegrations.filter(
      (domain) => !discoveredDomains.has(domain)
    );

    const matchingIntegrations =
      !item.consumers.length && remainingIntegrations.length
        ? remainingIntegrations
            .map((domain) => domainToName(this._i18n.localize, domain))
            .join(", ")
        : undefined;

    return html`
      <ha-list-item-base class="port">
        <ha-svg-icon
          slot="start"
          class=${item.port.present ? "" : "disconnected"}
          .path=${item.icon}
        ></ha-svg-icon>
        <div slot="headline">${item.primary}</div>
        ${
          item.serialNumber
            ? html`<div slot="supporting-text">${item.serialNumber}</div>`
            : nothing
        }
        ${
          matchingIntegrations
            ? html`<div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.serial.can_be_used_with",
                  {
                    integrations: matchingIntegrations,
                  }
                )}
              </div>`
            : nothing
        }
        ${
          item.port.present
            ? html`<ha-icon-button
                slot="end"
                .label=${this._i18n.localize(
                  "ui.panel.config.serial.port_information"
                )}
                .path=${mdiInformationOutline}
                .port=${item.port}
                @click=${this._showPortInfo}
              ></ha-icon-button>`
            : nothing
        }
      </ha-list-item-base>
      ${item.consumers.map((consumer) => this._renderConsumer(consumer))}
      ${this._usedByModbus(item.port) ? this._renderModbusLink() : nothing}
      ${item.discoveryFlows.map((flow) => this._renderDiscoveryFlow(flow))}
    `;
  }

  private _showPortInfo(ev: Event): void {
    showSerialPortInfoDialog(this, {
      port: (ev.currentTarget as any).port,
    });
  }

  private _renderPortsCard(
    header: string,
    description: string,
    items: PortListItem[]
  ): TemplateResult {
    return html`
      <ha-card class="ports">
        <div class="card-header">${header}</div>
        <div class="card-content">
          <div class="description">${description}</div>
          <ha-list-base>
            ${items.map((item) => this._renderPortItem(item))}
          </ha-list-base>
        </div>
      </ha-card>
    `;
  }

  private _renderStatusCard(
    inUse: number,
    available: number,
    disconnected: number
  ): TemplateResult {
    const status = disconnected ? "disconnected" : "ok";

    let summary = this._i18n.localize("ui.panel.config.serial.status_summary", {
      in_use: inUse,
      total: inUse + available,
    });

    if (disconnected) {
      summary += ` · ${this._i18n.localize(
        "ui.panel.config.serial.status_summary_disconnected",
        { count: disconnected }
      )}`;
    }

    return html`
      <ha-card class="status">
        <div class="card-content">
          <div class="heading">
            <div class="icon ${status}">
              <ha-svg-icon
                .path=${disconnected ? mdiAlertCircleOutline : mdiCheck}
              ></ha-svg-icon>
            </div>
            <div class="details">
              ${this._i18n.localize(`ui.panel.config.serial.status_${status}`)}
              <br />
              <small>${summary}</small>
            </div>
            <ha-svg-icon class="logo" .path=${mdiCableData}></ha-svg-icon>
          </div>
        </div>
      </ha-card>
    `;
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.serial.title")}
        back-path="/config/connectivity"
      >
        <ha-icon-button
          slot="toolbar-icon"
          .label=${this._i18n.localize("ui.common.refresh")}
          .path=${mdiRefresh}
          @click=${this._handleRefresh}
        ></ha-icon-button>
        <div class="container">${this._renderContent()}</div>
      </hass-subpage>
    `;
  }

  private _renderContent(): TemplateResult {
    if (this._error !== undefined) {
      return html`
        <ha-alert
          alert-type="error"
          .title=${this._i18n.localize("ui.panel.config.serial.loading_error")}
        >
          ${this._error}
        </ha-alert>
      `;
    }

    if (!this._ports) {
      return html`
        <div class="loading">
          <ha-spinner></ha-spinner>
        </div>
      `;
    }

    const { available, connected, disconnected } = this._sortedPorts(
      this._ports,
      this._i18n.localize,
      this._i18n.locale.language
    );

    if (!available.length && !connected.length && !disconnected.length) {
      return html`
        <ha-card>
          <div class="card-content">
            <div class="empty">
              ${this._i18n.localize("ui.panel.config.serial.no_ports")}
            </div>
          </div>
        </ha-card>
      `;
    }

    return html`
      ${this._renderStatusCard(
        connected.length,
        available.length,
        disconnected.length
      )}
      ${
        connected.length
          ? this._renderPortsCard(
              this._i18n.localize("ui.panel.config.serial.connected"),
              this._i18n.localize(
                "ui.panel.config.serial.connected_description"
              ),
              connected
            )
          : nothing
      }
      ${
        available.length
          ? this._renderPortsCard(
              this._i18n.localize("ui.panel.config.serial.available"),
              this._i18n.localize(
                "ui.panel.config.serial.available_description"
              ),
              available
            )
          : nothing
      }
      ${
        disconnected.length
          ? this._renderPortsCard(
              this._i18n.localize("ui.panel.config.serial.disconnected"),
              this._i18n.localize(
                "ui.panel.config.serial.disconnected_description"
              ),
              disconnected
            )
          : nothing
      }
    `;
  }

  private _handleRefresh(): void {
    this._fetchPorts();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter) var(--ha-space-4);
        }

        ha-card,
        ha-alert {
          display: block;
          margin: 0px auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }

        ha-card:first-child {
          margin-top: var(--ha-space-6);
        }

        .loading {
          display: flex;
          justify-content: center;
          padding: var(--ha-space-12) 0;
        }

        ha-card.ports {
          overflow: hidden;
        }

        ha-card.ports .card-content {
          padding: 0;
        }

        ha-card.ports .card-header {
          padding-bottom: var(--ha-space-2);
        }

        .status div.heading {
          display: flex;
          align-items: center;
          column-gap: var(--ha-space-4);
        }

        .status div.heading .logo {
          margin-inline-start: auto;
          --mdc-icon-size: 40px;
        }

        .status div.heading .icon {
          position: relative;
          border-radius: var(--ha-border-radius-2xl);
          width: var(--ha-space-10);
          height: var(--ha-space-10);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          --icon-color: var(--primary-color);
        }

        .status div.heading .icon.ok {
          --icon-color: var(--success-color);
        }

        .status div.heading .icon.disconnected {
          --icon-color: var(--warning-color);
        }

        .status div.heading .icon::before {
          display: block;
          content: "";
          position: absolute;
          inset: 0;
          background-color: var(--icon-color);
          opacity: 0.2;
        }

        .status div.heading .icon ha-svg-icon {
          color: var(--icon-color);
          width: var(--ha-space-6);
          height: var(--ha-space-6);
        }

        .status div.heading .details {
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          color: var(--primary-text-color);
        }

        .status small {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          letter-spacing: 0.25px;
          color: var(--secondary-text-color);
        }

        ha-list-item-base,
        ha-list-item-button {
          --ha-row-item-padding-block: var(--ha-space-2);
          --ha-row-item-min-height: 0;
        }

        ha-list-item-base.port:not(:first-child) {
          border-top: 1px solid var(--divider-color);
          margin-top: var(--ha-space-2);
          --ha-row-item-padding-block: var(--ha-space-4) var(--ha-space-2);
        }

        ha-list-item-base .disconnected {
          color: var(--disabled-text-color);
        }

        .consumer {
          --ha-row-item-padding-inline: var(--ha-space-14) var(--ha-space-4);
        }

        .consumer img[slot="start"],
        .consumer ha-app-icon[slot="start"] {
          width: 24px;
          height: 24px;
        }

        .description {
          padding: 0 var(--ha-space-4) var(--ha-space-2);
          color: var(--secondary-text-color);
        }

        .empty {
          padding: var(--ha-space-4);
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "serial-config-dashboard": SerialConfigDashboard;
  }
}
