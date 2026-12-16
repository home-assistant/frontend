import { mdiRefresh } from "@mdi/js";
import type {
  CallbackDataParams,
  TopLevelFormatterParams,
} from "echarts/types/dist/shared";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { relativeTime } from "../../../../../common/datetime/relative_time";
import type { HASSDomTargetEvent } from "../../../../../common/dom/fire_event";
import { computeDeviceName } from "../../../../../common/entity/compute_device_name";
import { consume } from "../../../../../common/decorators/consume";
import { transform } from "../../../../../common/decorators/transform";
import { getDeviceArea } from "../../../../../common/entity/context/get_device_context";
import { navigate } from "../../../../../common/navigate";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../../common/translations/localize";
import { throttle } from "../../../../../common/util/throttle";
import "../../../../../components/chart/ha-network-graph";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../../components/input/ha-input-search";
import { ConnectionSubscriptionController } from "../../../../../data/connection-subscription-controller";
import {
  apiContext,
  areasContext,
  devicesContext,
  internationalizationContext,
  uiContext,
} from "../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";
import type {
  MatterNetworkTopology,
  MatterNetworkTopologyConnection,
  MatterNetworkTopologyNode,
  MatterTopologyDirectionInfo,
} from "../../../../../data/matter";
import {
  fetchMatterNetworkTopology,
  subscribeMatterNetworkTopology,
} from "../../../../../data/matter";
import "../../../../../layouts/hass-subpage";
import type {
  HomeAssistant,
  HomeAssistantUI,
  Route,
} from "../../../../../types";
import {
  createMatterNetworkChartData,
  getBridgedDeviceId,
  getBridgedDevices,
  getTopologyNodeName,
  HOME_ASSISTANT_NODE_ID,
} from "./matter-network-data";

const UPDATE_THROTTLE_TIME = 5000;

@customElement("matter-network-visualization")
export class MatterNetworkVisualization extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _topology?: MatterNetworkTopology;

  @state() private _notSupported = false;

  @state() private _error?: string;

  @state() private _refreshing = false;

  @state() private _searchFilter = "";

  // topology node ids of the bridges whose bridged devices are shown
  @state() private _expandedBridges: ReadonlySet<string> = new Set();

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: HomeAssistant["devices"];

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: HomeAssistant["areas"];

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, HomeAssistant["themes"]>({
    transformer: (value) => value?.themes,
  })
  private _themes!: HomeAssistant["themes"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _throttledUpdateTopology = throttle(
    (topology: MatterNetworkTopology) => {
      this._topology = topology;
    },
    UPDATE_THROTTLE_TIME
  );

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeMatterNetworkTopology(connection, (topology) => {
          if (!this._topology) {
            this._topology = topology;
          } else {
            this._throttledUpdateTopology(topology);
          }
        }).catch((err: { code?: string; message?: string }) => {
          if (
            err?.code === "not_supported" ||
            err?.code === "unknown_command"
          ) {
            this._notSupported = true;
          } else {
            this._error = err?.message || String(err);
          }
          return () => undefined;
        }),
    });
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._throttledUpdateTopology.cancel();
  }

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._i18n.localize(
          "ui.panel.config.matter.visualization.header"
        )}
        back-path="/config/matter/dashboard"
      >
        ${
          this.narrow && this._topology?.nodes.length
            ? html`<div slot="header">${this._renderInputSearch()}</div>`
            : nothing
        }
        ${this._renderContent()}
      </hass-subpage>
    `;
  }

  private _renderContent() {
    if (this._notSupported) {
      return html`<div class="center">
        <ha-alert alert-type="info">
          ${this._i18n.localize(
            "ui.panel.config.matter.visualization.not_supported"
          )}
        </ha-alert>
      </div>`;
    }
    if (this._error) {
      return html`<div class="center">
        <ha-alert alert-type="error">
          ${this._i18n.localize(
            "ui.panel.config.matter.visualization.error_loading",
            { error: this._error }
          )}
        </ha-alert>
      </div>`;
    }
    if (!this._topology || !this._devices || !this._areas) {
      return html`<div class="center"><ha-spinner></ha-spinner></div>`;
    }
    if (!this._topology.nodes.length) {
      return html`<div class="center empty">
        ${this._i18n.localize("ui.panel.config.matter.visualization.empty")}
      </div>`;
    }
    return html`
      <ha-network-graph
        .searchFilter=${this._searchFilter}
        .data=${this._formatNetworkData(
          this._topology,
          this._devices,
          this._areas,
          this._i18n.localize,
          this._themes,
          this._expandedBridges
        )}
        .searchableAttributes=${this._getSearchableAttributes}
        .tooltipFormatter=${this._tooltipFormatter}
        @chart-click=${this._handleChartClick}
      >
        ${!this.narrow ? this._renderInputSearch("search") : nothing}
        <ha-icon-button
          slot="button"
          class="refresh-button"
          .disabled=${this._refreshing}
          .path=${mdiRefresh}
          @click=${this._refreshTopology}
          label=${this._i18n.localize(
            "ui.panel.config.matter.visualization.refresh_topology"
          )}
        ></ha-icon-button>
      </ha-network-graph>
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

  private _handleSearchChange(ev: HASSDomTargetEvent<HaInputSearch>): void {
    this._searchFilter = ev.target.value ?? "";
  }

  private async _refreshTopology(): Promise<void> {
    if (this._refreshing) {
      return;
    }
    this._refreshing = true;
    try {
      this._topology = await fetchMatterNetworkTopology(this._api.callWS, true);
    } catch (err: unknown) {
      this._error = (err as { message?: string })?.message || String(err);
    } finally {
      this._refreshing = false;
    }
  }

  private _formatNetworkData = memoizeOne(
    (
      topology: MatterNetworkTopology,
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"],
      localize: LocalizeFunc,
      // node/link colors are read from the theme
      _themes: HomeAssistant["themes"],
      expandedBridges: ReadonlySet<string>
    ) =>
      createMatterNetworkChartData(
        topology,
        devices,
        areas,
        localize,
        this,
        expandedBridges
      )
  );

  private _getTopologyNode(id: string): MatterNetworkTopologyNode | undefined {
    return this._topology?.nodes.find((node) => node.id === id);
  }

  private _getBridgedDevice(id: string): DeviceRegistryEntry | undefined {
    const deviceId = getBridgedDeviceId(id);
    return deviceId ? this._devices[deviceId] : undefined;
  }

  private _getConnection(
    source: string,
    target: string
  ): MatterNetworkTopologyConnection | undefined {
    return this._topology?.connections.find(
      (conn) =>
        (conn.source === source && conn.target === target) ||
        (conn.source === target && conn.target === source)
    );
  }

  private _getNodeName(id: string): string {
    const bridgedDevice = this._getBridgedDevice(id);
    if (bridgedDevice) {
      return computeDeviceName(bridgedDevice) || id;
    }
    const node = this._getTopologyNode(id);
    return node
      ? getTopologyNodeName(node, this._devices, this._i18n.localize)
      : id;
  }

  private _getDeviceSearchableAttributes(
    device: DeviceRegistryEntry | undefined
  ): string[] {
    const attributes: string[] = [];
    if (device?.manufacturer) {
      attributes.push(device.manufacturer);
    }
    if (device?.model) {
      attributes.push(device.model);
    }
    device?.connections.forEach((connection) => {
      attributes.push(connection[1]);
    });
    return attributes;
  }

  private _getSearchableAttributes = (nodeId: string): string[] => {
    const bridgedDevice = this._getBridgedDevice(nodeId);
    if (bridgedDevice) {
      return this._getDeviceSearchableAttributes(bridgedDevice);
    }
    const node = this._getTopologyNode(nodeId);
    if (!node) {
      return [];
    }
    const attributes: string[] = [];
    if (node.node_id != null) {
      attributes.push(String(node.node_id));
    }
    if (node.network_name) {
      attributes.push(node.network_name);
    }
    if (node.ext_address) {
      attributes.push(node.ext_address);
    }
    if (node.vendor_name) {
      attributes.push(node.vendor_name);
    }
    if (node.model_name) {
      attributes.push(node.model_name);
    }
    if (node.host_name) {
      attributes.push(node.host_name);
    }
    const device = node.ha_device_id
      ? this._devices[node.ha_device_id]
      : undefined;
    attributes.push(...this._getDeviceSearchableAttributes(device));
    if (node.is_bridge && node.ha_device_id) {
      getBridgedDevices(node.ha_device_id, this._devices).forEach((bridged) => {
        const name = computeDeviceName(bridged);
        if (name) {
          attributes.push(name);
        }
      });
    }
    return attributes;
  };

  private _localizeDynamic(prefix: string, value: string): string {
    return (
      this._i18n.localize(
        `ui.panel.config.matter.${prefix}.${value}` as LocalizeKeys
      ) || value
    );
  }

  private _formatDirection(direction: MatterTopologyDirectionInfo): string {
    const strength = this._localizeDynamic(
      "visualization.strength",
      direction.strength
    );
    if (direction.lqi != null) {
      return `${strength} (LQI ${direction.lqi})`;
    }
    if (direction.rssi != null) {
      return `${strength} (RSSI ${direction.rssi} dBm)`;
    }
    return strength;
  }

  private _tooltipFormatter = (params: TopLevelFormatterParams) => {
    const { dataType, data } = params as CallbackDataParams;
    if (dataType === "edge") {
      const { source, target } = data as { source: string; target: string };
      if (this._getBridgedDevice(target)) {
        return html`<b
            >${this._getNodeName(source)} ↔ ${this._getNodeName(target)}</b
          ><br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.network"
            )}:</b
          >
          ${this._i18n.localize(
            "ui.panel.config.matter.visualization.bridged"
          )}`;
      }
      const conn = this._getConnection(source, target);
      if (!conn) {
        return nothing;
      }
      const lines: TemplateResult[] = [];
      // the link color now encodes the transport, and the graph legend can
      // only describe nodes, so name it here
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.network"
            )}:</b
          >
          ${this._localizeDynamic("network_type", conn.network)}`
      );
      if (conn.source_to_target) {
        lines.push(
          html`<br />${this._getNodeName(conn.source)} →
            ${this._getNodeName(conn.target)}:
            ${this._formatDirection(conn.source_to_target)}`
        );
      }
      if (conn.target_to_source) {
        lines.push(
          html`<br />${this._getNodeName(conn.target)} →
            ${this._getNodeName(conn.source)}:
            ${this._formatDirection(conn.target_to_source)}`
        );
      }
      if (!conn.source_to_target && !conn.target_to_source) {
        // no per-direction reading: state the overall strength the width is
        // drawn from, so this edge class is not left unexplained
        const details = [
          this._localizeDynamic("visualization.strength", conn.strength),
        ];
        if (conn.via_route_table) {
          details.push(
            this._i18n.localize(
              "ui.panel.config.matter.visualization.via_route_table"
            )
          );
        }
        lines.push(html`<br />${details.join(" • ")}`);
      }
      return html`<b
          >${this._getNodeName(conn.source)} ↔
          ${this._getNodeName(conn.target)}</b
        >${lines}`;
    }
    const { id } = data as { id: string };
    if (id === HOME_ASSISTANT_NODE_ID) {
      return html`<b>Home Assistant</b>`;
    }
    const bridgedDevice = this._getBridgedDevice(id);
    if (bridgedDevice) {
      return this._bridgedDeviceTooltip(id, bridgedDevice);
    }
    const node = this._getTopologyNode(id);
    if (!node) {
      return nothing;
    }
    const device = node.ha_device_id
      ? this._devices[node.ha_device_id]
      : undefined;
    const area = device
      ? getDeviceArea(device, this._areas, this._devices)
      : undefined;
    const lines: TemplateResult[] = [];
    if (node.node_id != null) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.node_id"
            )}:</b
          >
          ${node.node_id}`
      );
    }
    lines.push(
      html`<br /><b
          >${this._i18n.localize(
            "ui.panel.config.matter.visualization.network"
          )}:</b
        >
        ${this._localizeDynamic("network_type", node.network_type)}${
          node.network_name ? html` (${node.network_name})` : nothing
        }`
    );
    if (node.is_bridge && node.ha_device_id) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.bridged_devices"
            )}:</b
          >
          ${getBridgedDevices(node.ha_device_id, this._devices).length}`
      );
    }
    if (node.role) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.role"
            )}:</b
          >
          ${this._localizeDynamic("visualization.roles", node.role)}`
      );
    }
    if (node.available != null) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.status"
            )}:</b
          >
          ${this._i18n.localize(
            node.available
              ? "ui.panel.config.matter.visualization.online"
              : "ui.panel.config.matter.visualization.offline"
          )}`
      );
    }
    if (device?.manufacturer || node.vendor_name) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.manufacturer"
            )}:</b
          >
          ${device?.manufacturer || node.vendor_name}`
      );
    }
    if (device?.model || node.model_name) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.model"
            )}:</b
          >
          ${device?.model || node.model_name}`
      );
    }
    if (area) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.area"
            )}:</b
          >
          ${area.name}`
      );
    }
    if (node.last_seen != null) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.last_seen"
            )}:</b
          >
          ${relativeTime(new Date(node.last_seen), this._i18n.locale)}`
      );
    }
    if (
      node.is_bridge &&
      node.ha_device_id &&
      getBridgedDevices(node.ha_device_id, this._devices).length
    ) {
      lines.push(
        html`<br /><i
            >${this._i18n.localize(
              this._expandedBridges.has(id)
                ? "ui.panel.config.matter.visualization.hide_bridged_devices"
                : "ui.panel.config.matter.visualization.show_bridged_devices"
            )}</i
          >`
      );
    }
    return html`<b>${this._getNodeName(id)}</b>${lines}`;
  };

  private _bridgedDeviceTooltip(
    id: string,
    device: DeviceRegistryEntry
  ): TemplateResult {
    const bridge = device.via_device_id
      ? this._devices[device.via_device_id]
      : undefined;
    const area = getDeviceArea(device, this._areas, this._devices);
    const lines: TemplateResult[] = [];
    if (bridge) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.bridged_by"
            )}:</b
          >
          ${computeDeviceName(bridge) || bridge.id}`
      );
    }
    if (device.manufacturer) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.manufacturer"
            )}:</b
          >
          ${device.manufacturer}`
      );
    }
    if (device.model) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.model"
            )}:</b
          >
          ${device.model}`
      );
    }
    if (area) {
      lines.push(
        html`<br /><b
            >${this._i18n.localize(
              "ui.panel.config.matter.visualization.area"
            )}:</b
          >
          ${area.name}`
      );
    }
    return html`<b>${this._getNodeName(id)}</b>${lines}`;
  }

  private _handleChartClick(e: CustomEvent): void {
    if (e.detail.dataType !== "node") {
      return;
    }
    const { id } = e.detail.data;
    const node = this._getTopologyNode(id);
    // the label has a pointer cursor, the draggable symbol a move cursor
    if (e.detail.event.target.cursor === "pointer") {
      const deviceId = getBridgedDeviceId(id) ?? node?.ha_device_id;
      if (deviceId) {
        navigate(`/config/devices/device/${deviceId}`);
      }
      return;
    }
    if (node?.is_bridge) {
      this._toggleBridge(id);
    }
  }

  private _toggleBridge(id: string): void {
    const expanded = new Set(this._expandedBridges);
    if (!expanded.delete(id)) {
      expanded.add(id);
    }
    this._expandedBridges = expanded;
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
        .center {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100%;
          padding: var(--ha-space-4);
          box-sizing: border-box;
        }
        ha-alert {
          max-width: 500px;
        }
        .empty {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-network-visualization": MatterNetworkVisualization;
  }
}
