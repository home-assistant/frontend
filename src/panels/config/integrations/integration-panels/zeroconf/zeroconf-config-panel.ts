import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { DataTableSettingsController } from "../../../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { connectionContext } from "../../../../../data/context";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type {
  RowClickedEvent,
  DataTableColumnContainer,
} from "../../../../../components/data-table/ha-data-table";

import "../../../../../components/ha-icon-button";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConnection, Route } from "../../../../../types";
import type { ZeroconfDiscoveryData } from "../../../../../data/zeroconf";
import { storage } from "../../../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../../../common/dom/fire_event";
import { subscribeZeroconfDiscovery } from "../../../../../data/zeroconf";
import { showZeroconfDiscoveryInfoDialog } from "./show-dialog-zeroconf-discovery-info";

@customElement("zeroconf-config-panel")
export class ZeroconfConfigPanel extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _data: ZeroconfDiscoveryData[] = [];

  private _tableSettings = new DataTableSettingsController(
    this,
    { grouping: "zeroconf-discovery-table-grouping" },
    { defaultGrouping: "type" }
  );

  @storage({
    key: "zeroconf-discovery-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed: string[] = [];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  private _unsub?: UnsubscribeFunc;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated && !this._unsub) {
      this._subscribe();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._unsubscribe();
    }
    if (!this._unsub) {
      this._subscribe();
    }
  }

  private _subscribe(): void {
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._unsub = subscribeZeroconfDiscovery(this._connection, (data) => {
      this._data = data;
    });
  }

  private _unsubscribe(): void {
    this._unsub?.();
    this._unsub = undefined;
  }

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<ZeroconfDiscoveryData> = {
        name: {
          title: localize("ui.panel.config.zeroconf.name"),
          sortable: true,
          filterable: true,
          showNarrow: true,
          main: true,
          hideable: false,
          moveable: false,
          direction: "asc",
          template: (data) =>
            html`${data.name.slice(0, -data.type.length - 1)}`,
        },
        type: {
          title: localize("ui.panel.config.zeroconf.type"),
          filterable: true,
          sortable: true,
          groupable: true,
          urlName: "type",
        },
        ip_addresses: {
          title: localize("ui.panel.config.zeroconf.ip_addresses"),
          showNarrow: true,
          filterable: true,
          sortable: false,
          template: (data) => html`${data.ip_addresses.join(", ")}`,
        },
        port: {
          title: localize("ui.panel.config.zeroconf.port"),
          filterable: true,
          sortable: true,
        },
      };

      return columns;
    }
  );

  private _dataWithIds = memoizeOne((data) =>
    data.map((row) => ({
      ...row,
      id: row.name,
    }))
  );

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config/integrations/integration/zeroconf"
        .columns=${this._columns(this._localize)}
        .initialGroupColumn=${this._tableSettings.grouping}
        .initialCollapsedGroups=${this._activeCollapsed}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        .data=${this._dataWithIds(this._data)}
        .noDataText=${this._localize(
          "ui.panel.config.zeroconf.no_devices_found"
        )}
        @row-click=${this._handleRowClicked}
        clickable
        sync-url
      ></hass-tabs-subpage-data-table>
    `;
  }

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const entry = this._data.find((ent) => ent.name === ev.detail.id);
    showZeroconfDiscoveryInfoDialog(this, {
      entry: entry!,
    });
  }

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  static styles: CSSResultGroup = haStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "zeroconf-config-panel": ZeroconfConfigPanel;
  }
}
