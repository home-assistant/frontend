import {
  mdiCableData,
  mdiFileDocumentOutline,
  mdiLan,
  mdiPuzzle,
  mdiRefresh,
  mdiTransitConnectionVariant,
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
import "../../../../../components/ha-alert";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import type { ConfigEntry } from "../../../../../data/config_entries";
import { getConfigEntries } from "../../../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../../../data/context";
import { domainToName } from "../../../../../data/integration";
import type {
  ModbusConnection,
  ModbusConnectionSource,
} from "../../../../../data/modbus";
import {
  listModbusConnections,
  modbusEndpointTarget,
  modbusSerialDevice,
  modbusUnitCount,
} from "../../../../../data/modbus";
import "../../../../../layouts/hass-subpage";
import { panelIsReady } from "../../../../../layouts/panel-ready";
import { haStyle } from "../../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantUI,
  Route,
} from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";

const TRANSPORTS = ["tcp", "udp", "serial"] as const;

type ModbusTransport = (typeof TRANSPORTS)[number];

const isKnownTransport = (transport: string): transport is ModbusTransport =>
  (TRANSPORTS as readonly string[]).includes(transport);

interface ConnectionHolder {
  /** A config entry ID, or a hub name on a YAML connection. */
  id: string;
  entry?: ConfigEntry;
  units: number[];
}

interface ConnectionListItem {
  icon: string;
  primary: string;
  secondary: string;
  state: string;
  serialDevice?: string;
  source: ModbusConnectionSource;
  holders: ConnectionHolder[];
  connection: ModbusConnection;
}

@customElement("modbus-config-dashboard")
export class ModbusConfigDashboard extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _connections?: ModbusConnection[];

  @state() private _entries?: Record<string, ConfigEntry>;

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

  protected async firstUpdated(): Promise<void> {
    await this._fetchConnections();
    await panelIsReady(this);
  }

  private async _fetchConnections(): Promise<void> {
    try {
      const [connections, entries] = await Promise.all([
        listModbusConnections(this._api.callWS),
        getConfigEntries(this._api),
      ]);
      this._connections = connections;
      this._entries = Object.fromEntries(
        entries.map((entry) => [entry.entry_id, entry])
      );
      this._error = undefined;
    } catch (err: any) {
      this._error = err.message;
    }
  }

  private _transportName(transport: string): string {
    return isKnownTransport(transport)
      ? this._i18n.localize(`ui.panel.config.modbus.transport.${transport}`)
      : transport;
  }

  // A serial port is open or closed. Opening one says nothing about whether a
  // device answers on the wire, which a network connection's handshake does.
  private _stateName(connected: boolean, serial: boolean): string {
    if (serial) {
      return this._i18n.localize(
        `ui.panel.config.modbus.state_${connected ? "open" : "closed"}`
      );
    }
    return this._i18n.localize(
      `ui.panel.config.modbus.state_${connected ? "connected" : "not_connected"}`
    );
  }

  // A YAML hub is a link of its own rather than a hold on a shared
  // connection, so the same device can be listed twice
  private _secondaryName(connection: ModbusConnection): string {
    const transport = this._transportName(connection.endpoint[0]);
    if (connection.source !== "yaml") {
      return transport;
    }
    return `${transport} • ${this._i18n.localize(
      "ui.panel.config.modbus.configured_in_yaml"
    )}`;
  }

  private _connectionListItem(
    connection: ModbusConnection,
    entries: Record<string, ConfigEntry>
  ): ConnectionListItem {
    const serialDevice = modbusSerialDevice(connection.endpoint);

    return {
      icon: serialDevice ? mdiCableData : mdiLan,
      primary: modbusEndpointTarget(connection.endpoint),
      secondary: this._secondaryName(connection),
      state: this._stateName(connection.connected, serialDevice !== undefined),
      serialDevice,
      source: connection.source,
      holders: Object.entries(connection.units).map(([id, units]) => ({
        id,
        entry: connection.source === "yaml" ? undefined : entries[id],
        units,
      })),
      connection,
    };
  }

  private _sortedConnections = memoizeOne(
    (
      connections: ModbusConnection[],
      entries: Record<string, ConfigEntry>,
      _localize: LocalizeFunc,
      language: string
    ): ConnectionListItem[] =>
      connections
        .map((connection) => this._connectionListItem(connection, entries))
        .sort((a, b) =>
          caseInsensitiveStringCompare(a.primary, b.primary, language)
        )
  );

  private _renderUnits(holder: ConnectionHolder): TemplateResult {
    return html`
      <div slot="supporting-text">
        ${this._i18n.localize("ui.panel.config.modbus.units", {
          count: holder.units.length,
          ids: holder.units.join(", "),
        })}
      </div>
    `;
  }

  private _renderHolder(
    holder: ConnectionHolder,
    source: ModbusConnectionSource
  ): TemplateResult {
    // A YAML hub is named by the key it is configured under, and an entry
    // removed while the connection was listed has nowhere to link to
    if (!holder.entry) {
      return html`
        <ha-list-item-base class="holder">
          <ha-svg-icon
            slot="start"
            .path=${source === "yaml" ? mdiFileDocumentOutline : mdiPuzzle}
          ></ha-svg-icon>
          <div slot="headline">${holder.id}</div>
          ${this._renderUnits(holder)}
        </ha-list-item-base>
      `;
    }

    const { domain, title } = holder.entry;

    return html`
      <ha-list-item-button
        class="holder"
        href=${`/config/integrations/integration/${domain}#config_entry=${holder.id}`}
      >
        <img
          slot="start"
          .src=${brandsUrl(
            {
              domain,
              type: "icon",
              darkOptimized: this._darkMode,
            },
            this._connection.hassUrl()
          )}
          crossorigin="anonymous"
          referrerpolicy="no-referrer"
          alt=${domain}
        />
        <div slot="headline">
          ${title || domainToName(this._i18n.localize, domain)}
        </div>
        ${this._renderUnits(holder)}
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  private _renderSerialPortLink(): TemplateResult {
    return html`
      <ha-list-item-button class="holder" href="/config/serial">
        <ha-svg-icon slot="start" .path=${mdiCableData}></ha-svg-icon>
        <div slot="headline">
          ${this._i18n.localize("ui.panel.config.modbus.view_serial_port")}
        </div>
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  // A closed link is not a fault: the library opens one when an integration
  // next polls, and a device may drop an idle one in the meantime
  private _renderState(item: ConnectionListItem): TemplateResult {
    return html`
      <div slot="end" class="state">
        <span
          class="dot ${item.connection.connected ? "online" : "offline"}"
        ></span>
        ${item.state}
      </div>
    `;
  }

  private _renderConnectionItem(item: ConnectionListItem): TemplateResult {
    return html`
      <ha-list-item-base class="connection">
        <ha-svg-icon slot="start" .path=${item.icon}></ha-svg-icon>
        <div slot="headline">${item.primary}</div>
        <div slot="supporting-text">${item.secondary}</div>
        ${this._renderState(item)}
      </ha-list-item-base>
      ${item.holders.map((holder) => this._renderHolder(holder, item.source))}
      ${
        item.serialDevice && isComponentLoaded(this._hassConfig, "usb")
          ? this._renderSerialPortLink()
          : nothing
      }
    `;
  }

  private _renderConnectionsCard(items: ConnectionListItem[]): TemplateResult {
    return html`
      <ha-card class="connections">
        <div class="card-header">
          ${this._i18n.localize("ui.panel.config.modbus.connections")}
        </div>
        <div class="card-content">
          <div class="description">
            ${this._i18n.localize(
              "ui.panel.config.modbus.connections_description"
            )}
          </div>
          <ha-list-base>
            ${items.map((item) => this._renderConnectionItem(item))}
          </ha-list-base>
        </div>
      </ha-card>
    `;
  }

  // No health verdict: the summary is a count, since a closed link is normal
  private _renderStatusCard(items: ConnectionListItem[]): TemplateResult {
    return html`
      <ha-card class="status">
        <div class="card-content">
          <div class="heading">
            <div class="icon">
              <ha-svg-icon .path=${mdiTransitConnectionVariant}></ha-svg-icon>
            </div>
            <div class="details">
              ${this._i18n.localize("ui.panel.config.modbus.status_summary", {
                units: items.reduce(
                  (total, item) => total + modbusUnitCount(item.connection),
                  0
                ),
                total: items.length,
              })}
            </div>
          </div>
        </div>
      </ha-card>
    `;
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.modbus.title")}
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
          .title=${this._i18n.localize("ui.panel.config.modbus.loading_error")}
        >
          ${this._error}
        </ha-alert>
      `;
    }

    if (!this._connections || !this._entries) {
      return html`
        <div class="loading">
          <ha-spinner></ha-spinner>
        </div>
      `;
    }

    const items = this._sortedConnections(
      this._connections,
      this._entries,
      this._i18n.localize,
      this._i18n.locale.language
    );

    if (!items.length) {
      return html`
        <ha-card>
          <div class="card-content">
            <div class="empty">
              ${this._i18n.localize("ui.panel.config.modbus.no_connections")}
              <br />
              <small>
                ${this._i18n.localize(
                  "ui.panel.config.modbus.no_connections_description"
                )}
              </small>
            </div>
          </div>
        </ha-card>
      `;
    }

    return html`
      ${this._renderStatusCard(items)} ${this._renderConnectionsCard(items)}
    `;
  }

  private _handleRefresh(): void {
    this._fetchConnections();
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

        ha-card.connections {
          overflow: hidden;
        }

        ha-card.connections .card-content {
          padding: 0;
        }

        ha-card.connections .card-header {
          padding-bottom: var(--ha-space-2);
        }

        .status div.heading {
          display: flex;
          align-items: center;
          column-gap: var(--ha-space-4);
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

        ha-list-item-base.connection:not(:first-child) {
          border-top: 1px solid var(--divider-color);
          margin-top: var(--ha-space-2);
          --ha-row-item-padding-block: var(--ha-space-4) var(--ha-space-2);
        }

        .state {
          display: flex;
          align-items: center;
          column-gap: var(--ha-space-2);
          font-size: var(--ha-font-size-m);
          color: var(--secondary-text-color);
        }

        .state .dot {
          width: var(--ha-space-2);
          height: var(--ha-space-2);
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--disabled-text-color);
        }

        .state .dot.online {
          background-color: var(--success-color);
        }

        .holder {
          --ha-row-item-padding-inline: var(--ha-space-14) var(--ha-space-4);
        }

        .holder img[slot="start"] {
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

        .empty small {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "modbus-config-dashboard": ModbusConfigDashboard;
  }
}
