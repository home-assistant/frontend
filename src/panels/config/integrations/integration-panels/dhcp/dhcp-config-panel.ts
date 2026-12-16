import type { CSSResultGroup, TemplateResult, PropertyValues } from "lit";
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
import type { DataTableColumnContainer } from "../../../../../components/data-table/ha-data-table";
import { extractSearchParamsObject } from "../../../../../common/url/search-params";

import "../../../../../components/ha-icon-button";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConnection, Route } from "../../../../../types";
import type { DHCPDiscoveryData } from "../../../../../data/dhcp";

import { subscribeDHCPDiscovery } from "../../../../../data/dhcp";

@customElement("dhcp-config-panel")
export class DHCPConfigPanel extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _data: DHCPDiscoveryData[] = [];

  private _tableSettings = new DataTableSettingsController(this, {});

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
    this._unsub = subscribeDHCPDiscovery(this._connection, (data) => {
      this._data = data;
    });
  }

  private _unsubscribe(): void {
    this._unsub?.();
    this._unsub = undefined;
  }

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<DHCPDiscoveryData> = {
        mac_address: {
          title: localize("ui.panel.config.dhcp.mac_address"),
          sortable: true,
          filterable: true,
          showNarrow: true,
          main: true,
          hideable: false,
          moveable: false,
          direction: "asc",
        },
        hostname: {
          title: localize("ui.panel.config.dhcp.hostname"),
          filterable: true,
          sortable: true,
        },
        ip_address: {
          title: localize("ui.panel.config.dhcp.ip_address"),
          filterable: true,
          sortable: true,
          type: "ip",
        },
      };

      return columns;
    }
  );

  private _dataWithIds = memoizeOne((data) =>
    data.map((row) => ({
      ...row,
      id: row.mac_address,
    }))
  );

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);

    if (this.hasUpdated) {
      return;
    }

    const searchParams = extractSearchParamsObject();
    const macAddress = searchParams.mac_address;
    if (macAddress) {
      this._tableSettings.showSearch(macAddress.toUpperCase());
    }
  }

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config/integrations/integration/dhcp"
        .columns=${this._columns(this._localize)}
        .data=${this._dataWithIds(this._data)}
        .noDataText=${this._localize("ui.panel.config.dhcp.no_devices_found")}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
      ></hass-tabs-subpage-data-table>
    `;
  }

  static styles: CSSResultGroup = haStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "dhcp-config-panel": DHCPConfigPanel;
  }
}
