import type { ContextType } from "@lit/context";
import { mdiRefresh } from "@mdi/js";
import type {
  CallbackDataParams,
  TopLevelFormatterParams,
} from "echarts/types/dist/shared";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { HASSDomTargetEvent } from "../../../../../common/dom/fire_event";
import { navigate } from "../../../../../common/navigate";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/chart/ha-network-graph";
import type { NetworkData } from "../../../../../components/chart/ha-network-graph";
import "../../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../../components/input/ha-input-search";
import {
  apiContext,
  areasContext,
  devicesContext,
} from "../../../../../data/context";
import type { ZHADevice } from "../../../../../data/zha";
import {
  fetchDevices,
  refreshTopology,
  ZHADeviceType,
} from "../../../../../data/zha";
import "../../../../../layouts/hass-subpage";
import { MobileAwareMixin } from "../../../../../mixins/mobile-aware-mixin";
import type { Route } from "../../../../../types";
import {
  computeZHADeviceType,
  formatAsPaddedHex,
  formatGreenPowerSrcId,
  getZHADeviceAreaName,
} from "./functions";
import {
  createZHANetworkChartData,
  SPACER_PREFIX,
  VIRTUAL_PARENT_PREFIX,
} from "./zha-network-data";

@customElement("zha-network-visualization-page")
export class ZHANetworkVisualizationPage extends MobileAwareMixin(LitElement) {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public deviceId?: string;

  @state()
  private _networkData: NetworkData = {
    nodes: [],
    links: [],
    categories: [],
  };

  @state()
  private _devices: ZHADevice[] = [];

  @state() private _searchFilter = "";

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @consume({ context: devicesContext, subscribe: true })
  private _haDevices!: ContextType<typeof devicesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected firstUpdated(changedProperties: PropertyValues<this>): void {
    super.firstUpdated(changedProperties);
    this._fetchData();
  }

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config/zha/dashboard"
        .header=${this._localize("ui.panel.config.zha.visualization.header")}
      >
        ${
          this.narrow
            ? html`<div slot="header">${this._renderInputSearch()}</div>`
            : nothing
        }
        <ha-network-graph
          .searchFilter=${this._searchFilter}
          .data=${this._networkData}
          .searchableAttributes=${this._getSearchableAttributes}
          .selectedNode=${
            this._devices.find(
              (device) => device.device_reg_id === this.deviceId
            )?.ieee
          }
          .tooltipFormatter=${this._tooltipFormatter}
          @chart-click=${this._handleChartClick}
        >
          ${!this.narrow ? this._renderInputSearch("search") : nothing}
          <ha-icon-button
            slot="button"
            class="refresh-button"
            .path=${mdiRefresh}
            @click=${this._refreshTopology}
            label=${this._localize(
              "ui.panel.config.zha.visualization.refresh_topology"
            )}
          ></ha-icon-button>
        </ha-network-graph>
      </hass-subpage>
    `;
  }

  private _renderInputSearch(slot = "") {
    return html`<ha-input-search
      appearance="outlined"
      slot=${slot}
      .value=${this._searchFilter}
      @input=${this._handleSearchChange}
    ></ha-input-search>`;
  }

  private async _fetchData() {
    this._devices = await fetchDevices(this._api.callWS);
    this._networkData = createZHANetworkChartData(
      this._devices,
      this._localize,
      this._areas ?? {},
      this._haDevices ?? {},
      this,
      this._isMobileSize
    );
  }

  private _getSearchableAttributes = (nodeId: string): string[] => {
    const device = this._devices.find((d) => d.ieee === nodeId);
    if (!device) {
      return [];
    }
    const attributes: string[] = [];
    if (device.user_given_name) {
      attributes.push(device.user_given_name);
    }
    if (device.manufacturer) {
      attributes.push(device.manufacturer);
    }
    if (device.model) {
      attributes.push(device.model);
    }
    if (device.device_type) {
      attributes.push(computeZHADeviceType(device, this._localize));
    }
    if (device.device_type === ZHADeviceType.GreenPower) {
      const srcId = formatGreenPowerSrcId(device);
      if (srcId) {
        attributes.push(srcId);
      }
    } else if (device.nwk != null) {
      attributes.push(formatAsPaddedHex(device.nwk));
    }
    return attributes;
  };

  private _handleSearchChange(ev: HASSDomTargetEvent<HaInputSearch>): void {
    this._searchFilter = ev.target.value ?? "";
  }

  private _tooltipFormatter = (params: TopLevelFormatterParams) => {
    const { dataType, data, name } = params as CallbackDataParams;
    if (dataType === "edge") {
      const { source, target, value } = data as any;
      // the chain from the coordinator to a virtual parent is invisible
      if (
        target.startsWith(SPACER_PREFIX) ||
        target.startsWith(VIRTUAL_PARENT_PREFIX)
      ) {
        return nothing;
      }
      const targetName = this._networkData.nodes.find(
        (node) => node.id === target
      )!.name;
      const sourceName = this._networkData.nodes.find(
        (node) => node.id === source
      )!.name;
      const reverseValue = this._networkData.links.find(
        (link) => link.source === source && link.target === target
      )?.reverseValue;
      // a virtual link value only sets the edge length, it is not an LQI
      const isVirtual = source.startsWith(VIRTUAL_PARENT_PREFIX);
      return html`${sourceName} →
      ${targetName}${
        value && !isVirtual ? html` <b>LQI:</b> ${value}` : nothing
      }${
        reverseValue
          ? html`<br />${targetName} → ${sourceName}
              <b>LQI:</b> ${reverseValue}`
          : nothing
      }`;
    }
    if ((data as any).id.startsWith(SPACER_PREFIX)) {
      return nothing;
    }
    const device = this._devices.find((d) => d.ieee === (data as any).id);
    if (!device) {
      return html`${name}`;
    }
    const areaName = getZHADeviceAreaName(
      device,
      this._areas ?? {},
      this._haDevices ?? {}
    );
    return html`<b>IEEE: </b>${device.ieee}<br /><b
        >${this._localize("ui.panel.config.zha.visualization.device_type")}: </b
      >${computeZHADeviceType(device, this._localize)}${
        device.device_type === ZHADeviceType.GreenPower
          ? formatGreenPowerSrcId(device)
            ? html`<br /><b
                  >${this._localize(
                    "ui.panel.config.zha.device_page.src_id"
                  )}: </b
                >${formatGreenPowerSrcId(device)}`
            : nothing
          : device.nwk != null
            ? html`<br /><b>NWK: </b>${formatAsPaddedHex(device.nwk)}`
            : nothing
      }${
        device.manufacturer != null && device.model != null
          ? html`<br /><b
                >${this._localize(
                  "ui.panel.config.zha.visualization.device"
                )}: </b
              >${device.manufacturer} ${device.model}`
          : html`<br /><b
                >${this._localize(
                  "ui.panel.config.zha.visualization.device_not_in_db"
                )}</b
              >`
      }${
        areaName
          ? html`<br /><b
                >${this._localize("ui.panel.config.zha.visualization.area")}: </b
              >${areaName}`
          : nothing
      }`;
  };

  private async _refreshTopology(): Promise<void> {
    await refreshTopology(this._api.callWS);
    await this._fetchData();
  }

  private _handleChartClick(e: CustomEvent): void {
    if (
      e.detail.dataType === "node" &&
      e.detail.event.target.cursor === "pointer"
    ) {
      const { id } = e.detail.data;
      const device = this._devices.find((d) => d.ieee === id);
      if (device) {
        navigate(`/config/devices/device/${device.device_reg_id}`);
      }
    }
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        ha-network-graph {
          height: 100%;
        }
        [slot="header"] {
          display: flex;
          align-items: center;
        }
        ha-input-search {
          flex: 1;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-network-visualization-page": ZHANetworkVisualizationPage;
  }
}
