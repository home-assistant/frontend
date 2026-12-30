import type { ContextType } from "@lit/context";
import memoizeOne from "memoize-one";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import { mdiPowerPlug } from "@mdi/js";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { QueryParamsController } from "../../../../../common/controllers/query-params-controller";
import type { HASSDomEvent } from "../../../../../common/dom/fire_event";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { navigate } from "../../../../../common/navigate";
import type {
  DataTableColumnContainer,
  DataTableRowData,
  RowClickedEvent,
} from "../../../../../components/data-table/ha-data-table";
import "../../../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../../../components/ha-select";
import "../../../../../components/ha-relative-time";
import "../../../../../components/ha-svg-icon";
import {
  brandsAccessTokenContext,
  configEntriesContext,
  connectionContext,
  devicesContext,
  uiContext,
} from "../../../../../data/context";
import type {
  LoRaWANDevice,
  LoRaWANConnection,
} from "../../../../../data/lorawan";
import {
  strongestLoRaWANReception,
  subscribeLoRaWANDevices,
} from "../../../../../data/lorawan";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import { panelIsReady } from "../../../../../layouts/panel-ready";
import { loadVirtualizer } from "../../../../../resources/virtualizer";
import type { HomeAssistant, Route } from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import "./lorawan-connection-link";
import { connectionLabels } from "./connection-labels";

interface DeviceRow extends LoRaWANDevice, DataTableRowData {
  id: string;
  rssi: number | null;
  connection_title: string;
  domain?: string;
}

@customElement("lorawan-devices")
export class LoRaWANDevices extends LitElement {
  @property({ type: Boolean }) public narrow = false;
  @property({ attribute: false }) public route!: Route;
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;
  @state() private _connectionId = "";

  private _queryParams = new QueryParamsController(
    this,
    { string: ["connection"] as const },
    {
      enabled: () => true,
      navigated: () => this._readConnectionFilter(),
    }
  );

  private _tabs = [
    {
      translationKey: "ui.panel.config.lorawan.devices",
      path: "/config/lorawan/devices",
    },
  ];
  @state() private _devices?: LoRaWANDevice[];
  @state() private _error = false;
  @state() private _connections: LoRaWANConnection[] = [];

  @state()
  @consume({ context: configEntriesContext, subscribe: true })
  private _configEntries?: ContextType<typeof configEntriesContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _registryDevices?: HomeAssistant["devices"];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  private _brandsAccessToken?: string;

  private _unsubscribe?: Promise<UnsubscribeFunc>;

  private _connectionLabels = memoizeOne(connectionLabels);

  private _rows = memoizeOne(
    (
      devices: LoRaWANDevice[] | undefined,
      connection: string | null,
      labels: Map<string, string>,
      registryDevices: HomeAssistant["devices"] | undefined,
      configEntries: ContextType<typeof configEntriesContext> | undefined
    ): DeviceRow[] => {
      const entryDomains = new Map(
        (configEntries ?? []).map((entry) => [entry.entry_id, entry.domain])
      );
      return (devices ?? [])
        .filter(
          (device) => !connection || device.connection.entry_id === connection
        )
        .map((device) => {
          const entryId =
            device.device_id &&
            registryDevices?.[device.device_id]?.primary_config_entry;
          return {
            ...device,
            id: `${device.connection.entry_id}:${device.dev_eui}`,
            rssi: strongestLoRaWANReception(device.receptions)?.rssi ?? null,
            connection_title: labels.get(device.connection.entry_id)!,
            domain: entryId ? entryDomains.get(entryId) : undefined,
          };
        });
    }
  );

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this._subscribe();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe?.then((unsubscribe) => unsubscribe());
    this._unsubscribe = undefined;
  }

  protected firstUpdated() {
    this._readConnectionFilter();
    this._subscribe();
  }

  private _subscribe() {
    this._error = false;
    this._unsubscribe = loadVirtualizer()
      .then(() =>
        subscribeLoRaWANDevices(
          this._connection.connection,
          ({ devices, connections }) => {
            this._devices = devices;
            this._connections = connections;
            panelIsReady(this);
          }
        )
      )
      .catch(() => {
        this._error = true;
        panelIsReady(this);
        return () => undefined;
      });
  }

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      narrow: boolean,
      darkMode: boolean | undefined,
      hassUrl: string,
      // Cache key only: the icon URLs carry the brands access token
      _brandsAccessToken: string | undefined
    ): DataTableColumnContainer<DeviceRow> => ({
      icon: {
        title: "",
        label: localize("ui.panel.config.lorawan.icon"),
        type: "icon",
        moveable: false,
        showNarrow: true,
        template: (device) =>
          device.domain
            ? html`<img
                alt=""
                crossorigin="anonymous"
                referrerpolicy="no-referrer"
                src=${brandsUrl(
                  {
                    domain: device.domain,
                    type: "icon",
                    darkOptimized: darkMode,
                  },
                  hassUrl
                )}
              />`
            : "",
      },
      name: {
        title: localize("ui.panel.config.lorawan.device"),
        main: true,
        showNarrow: true,
        filterable: true,
        sortable: true,
        flex: 2,
        minWidth: "220px",
        template: (device) =>
          html`<div>
            <div class="primary">${device.name || device.dev_eui}</div>
            <div class="secondary">
              ${[device.manufacturer, device.model].filter(Boolean).join(" · ") || device.dev_eui}
            </div>
          </div>`,
      },
      dev_eui: {
        title: localize("ui.panel.config.lorawan.dev_eui"),
        hidden: true,
        filterable: true,
      },
      connection_title: {
        groupable: true,
        urlName: "connection",
        hidden: narrow,
        title: localize("ui.panel.config.lorawan.connection"),
        filterable: true,
        sortable: true,
        minWidth: "210px",
        flex: 1.5,
        template: (device) =>
          html`<lorawan-connection-link
            .connection=${device.connection}
          ></lorawan-connection-link>`,
      },
      last_uplink: {
        hidden: narrow,
        title: localize("ui.panel.config.lorawan.last_uplink"),
        sortable: true,
        minWidth: "150px",
        template: (device) => this._time(device.last_uplink, localize),
      },
      rssi: {
        hidden: narrow,
        title: localize("ui.panel.config.lorawan.rssi"),
        sortable: true,
        type: "numeric",
        minWidth: "90px",
        maxWidth: "110px",
        template: (device) =>
          device.rssi === null ? "—" : `${device.rssi} dBm`,
      },
      battery_level: {
        hidden: narrow,
        title: localize("ui.panel.config.lorawan.battery"),
        sortable: true,
        type: "numeric",
        minWidth: "75px",
        maxWidth: "100px",
        template: (device) =>
          device.external_power_source
            ? html`<ha-svg-icon
                .path=${mdiPowerPlug}
                aria-label=${localize("ui.panel.config.lorawan.external_power")}
                title=${localize("ui.panel.config.lorawan.external_power")}
              ></ha-svg-icon>`
            : device.battery_level === null
              ? "—"
              : `${Math.round(device.battery_level)}%`,
      },
    })
  );

  private _time(timestamp: string | null, localize: LocalizeFunc) {
    return timestamp
      ? html`<ha-relative-time
          .datetime=${timestamp}
          title=${timestamp}
        ></ha-relative-time>`
      : localize("ui.panel.config.lorawan.not_observed");
  }

  private _readConnectionFilter() {
    this._connectionId =
      this._queryParams.searchParams()?.get("connection") ?? "";
  }

  private _connectionChanged(ev: HaSelectSelectEvent) {
    this._connectionId = ev.detail.value === "all" ? "" : ev.detail.value;
    this._queryParams.write({ connection: this._connectionId });
  }

  private _clearFilter() {
    this._connectionId = "";
    this._queryParams.write({ connection: "" });
  }

  protected render() {
    const labels = this._connectionLabels(this._connections);
    return html`<hass-tabs-subpage-data-table
      .narrow=${this.narrow}
      .isWide=${this.isWide}
      .route=${this.route}
      .tabs=${this._tabs}
      .columns=${this._columns(
        this._localize,
        this.narrow,
        this._darkMode,
        this._connection.hassUrl(),
        this._brandsAccessToken
      )}
      .data=${this._rows(
        this._devices,
        this._connectionId,
        labels,
        this._registryDevices,
        this._configEntries
      )}
      .loading=${this._devices === undefined && !this._error}
      .loadError=${this._error}
      .noDataText=${this._localize("ui.panel.config.lorawan.no_devices")}
      .filters=${this._connectionId ? 1 : 0}
      has-filters
      sync-url
      clickable
      back-path="/config/lorawan"
      .getRowHref=${this._getRowHref}
      @row-click=${this._rowClicked}
      @retry-load=${this._subscribe}
      @clear-filter=${this._clearFilter}
    >
      <ha-select
        slot="filter-pane"
        .label=${this._localize("ui.panel.config.lorawan.connection")}
        .value=${this._connectionId || "all"}
        .options=${[
          {
            value: "all",
            label: this._localize("ui.panel.config.lorawan.all_connections"),
          },
          ...this._connections.map((connection) => ({
            value: connection.entry_id,
            label: labels.get(connection.entry_id)!,
          })),
        ]}
        @selected=${this._connectionChanged}
      ></ha-select>
    </hass-tabs-subpage-data-table>`;
  }

  // Devices missing from the device registry open a dialog instead
  private _getRowHref = (device: DataTableRowData) =>
    device.device_id ? `/config/devices/device/${device.device_id}` : undefined;

  private _rowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const device = this._devices!.find(
      (candidate) =>
        `${candidate.connection.entry_id}:${candidate.dev_eui}` === ev.detail.id
    )!;
    if (device.device_id) {
      navigate(`/config/devices/device/${device.device_id}`);
      return;
    }
    fireEvent(this, "show-dialog", {
      dialogTag: "dialog-lorawan-device",
      dialogImport: () => import("./dialog-lorawan-device"),
      dialogParams: { device },
    });
  }

  static styles = css`
    :host {
      display: block;
      height: 100%;
    }
    hass-tabs-subpage-data-table {
      display: block;
      --data-table-row-height: 72px;
    }
    ha-select {
      margin: var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "lorawan-devices": LoRaWANDevices;
  }
}
