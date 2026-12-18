import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { DataTableSettingsController } from "../../../../../common/controllers/data-table-settings-controller";
import { storage } from "../../../../../common/decorators/storage";
import { extractSearchParamsObject } from "../../../../../common/url/search-params";
import type { DataTableColumnContainer } from "../../../../../components/data-table/ha-data-table";

import "../../../../../components/ha-icon-button";
import type {
  BluetoothAllocationsData,
  BluetoothConnectionData,
  BluetoothScannersDetails,
} from "../../../../../data/bluetooth";
import {
  subscribeBluetoothAdvertisements,
  subscribeBluetoothConnectionAllocations,
  subscribeBluetoothScannersDetails,
} from "../../../../../data/bluetooth";
import { ConnectionSubscriptionController } from "../../../../../data/connection-subscription-controller";
import { areasContext, devicesContext } from "../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import type { PageNavigation } from "../../../../../layouts/hass-tabs-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistant, Route } from "../../../../../types";

@customElement("bluetooth-connection-monitor")
export class BluetoothConnectionMonitorPanel extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: HomeAssistant["devices"];

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas?: HomeAssistant["areas"];

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  private _tabs: PageNavigation[] = [
    {
      translationKey: "ui.panel.config.bluetooth.navigation.connections",
      path: "/config/bluetooth/connection-monitor",
    },
  ];

  @state() private _data: BluetoothConnectionData[] = [];

  @state() private _scanners: BluetoothScannersDetails = {};

  @state() private _addressNames: Record<string, string> = {};

  @state() private _sourceDevices: Record<string, DeviceRegistryEntry> = {};

  private _tableSettings = new DataTableSettingsController(
    this,
    { grouping: "bluetooth-connection-table-grouping" },
    { defaultGrouping: "source" }
  );

  @storage({
    key: "bluetooth-connection-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed: string[] = [];

  @state() private _connectionAllocationData: Record<
    string,
    BluetoothAllocationsData
  > = {};

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeBluetoothScannersDetails(connection, (scanners) => {
          this._scanners = scanners;
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeBluetoothAdvertisements(connection, (data) => {
          for (const device of data) {
            this._addressNames[device.address] = device.name;
          }
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeBluetoothConnectionAllocations(connection, (data) => {
          for (const allocation of data) {
            this._connectionAllocationData[allocation.source] = allocation;
          }
          const newData: BluetoothConnectionData[] = [];
          for (const allocation of Object.values(
            this._connectionAllocationData
          )) {
            for (const address of allocation.allocated) {
              newData.push({
                address: address,
                source: allocation.source,
              });
            }
          }
          this._data = newData;
        }),
    });
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);

    if (changedProps.has("_devices")) {
      const bluetoothDevices = Object.values(this._devices ?? {}).filter(
        (device) =>
          device.connections.find((connection) => connection[0] === "bluetooth")
      );
      this._sourceDevices = Object.fromEntries(
        bluetoothDevices.map((device) => {
          const connection = device.connections.find(
            (c) => c[0] === "bluetooth"
          )!;
          return [connection[1], device];
        })
      );
    }

    if (this.hasUpdated) {
      return;
    }

    const searchParams = extractSearchParamsObject();
    if (searchParams.source) {
      this._tableSettings.showSearch(searchParams.source);
    }
  }

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<BluetoothConnectionData> = {
        address: {
          title: localize("ui.panel.config.bluetooth.address"),
          sortable: true,
          filterable: true,
          showNarrow: true,
          main: true,
          hideable: false,
          moveable: false,
          direction: "asc",
          flex: 1,
        },
        name: {
          title: localize("ui.panel.config.bluetooth.name"),
          filterable: true,
          sortable: true,
        },
        device: {
          title: localize("ui.panel.config.bluetooth.device"),
          filterable: true,
          sortable: true,
          template: (data) => html`${data.device || "-"}`,
        },
        source: {
          title: localize("ui.panel.config.bluetooth.source"),
          filterable: true,
          sortable: true,
          groupable: true,
          urlName: "source",
        },
        source_address: {
          title: localize("ui.panel.config.bluetooth.source_address"),
          filterable: true,
          sortable: true,
          defaultHidden: true,
        },
      };

      return columns;
    }
  );

  private _dataWithNamedSourceAndIds = memoizeOne((data) =>
    data.map((row) => {
      const device = this._sourceDevices[row.address];
      const scannerDevice = this._sourceDevices[row.source];
      const scanner = this._scanners[row.source];
      const name = this._addressNames[row.address] || row.address;
      const sourceName =
        scannerDevice?.name_by_user ||
        scannerDevice?.name ||
        scanner?.name ||
        row.source;
      const areaName = scannerDevice?.area_id
        ? this._areas?.[scannerDevice.area_id]?.name
        : undefined;
      return {
        ...row,
        id: row.address,
        name: name,
        source_address: row.source,
        source: areaName ? `${sourceName} (${areaName})` : sourceName,
        device: device?.name_by_user || device?.name || undefined,
      };
    })
  );

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        .route=${this.route}
        .tabs=${this._tabs}
        back-path="/config/bluetooth/dashboard"
        .columns=${this._columns(this._localize)}
        .data=${this._dataWithNamedSourceAndIds(this._data)}
        .initialGroupColumn=${this._tableSettings.grouping}
        .initialCollapsedGroups=${this._activeCollapsed}
        .noDataText=${this._localize(
          "ui.panel.config.bluetooth.no_connections"
        )}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
      ></hass-tabs-subpage-data-table>
    `;
  }

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  static styles: CSSResultGroup = haStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "bluetooth-connection-monitor": BluetoothConnectionMonitorPanel;
  }
}
