import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import "../../../../components/ha-card";
import "../../../../components/ha-svg-icon";
import {
  configContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import type { MeteredResourceType, EnergyData } from "../../../../data/energy";
import {
  computeEnergyDeviceLabels,
  validateEnergyCollectionKey,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import {
  calculateStatisticSumGrowth,
  getStatisticLabel,
  isExternalStatistic,
} from "../../../../data/recorder";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import type { LovelaceCard, LovelaceGridOptions } from "../../types";
import type {
  EnergyCardSankeyConfig,
  GasSankeyCardConfig,
  HeatSankeyCardConfig,
  ResourceSankeyCardConfig,
  WaterSankeyCardConfig,
} from "../types";
import "../../../../components/chart/ha-sankey-chart";
import type { Link, Node } from "../../../../components/chart/ha-sankey-chart";
import { formatNumberWithUnit } from "../../../../common/number/format_number";
import { MobileAwareMixin } from "../../../../mixins/mobile-aware-mixin";
import {
  buildSankeyDeviceNodes,
  buildSankeyLayout,
  DEFAULT_MAX_SANKEY_DEVICES,
  fireSankeyNodeMoreInfo,
  MIN_SANKEY_THRESHOLD_FACTOR,
  resolveSankeyParents,
} from "./common/sankey";
import type { LocalizeKeys } from "../../../../common/translations/localize";
import {
  ENERGY_RESOURCE_MAP,
  getResourceDevices,
} from "../../../../data/energy-resources";

const DEFAULT_CONFIG = {
  group_by_floor: true,
  group_by_area: true,
};

@customElement("hui-energy-resource-sankey-card")
export class HuiEnergyResourceSankeyCard
  extends MobileAwareMixin(LitElement)
  implements LovelaceCard
{
  /** The resource of the legacy card types, which have none in their config */
  protected readonly defaultResource?: MeteredResourceType;

  @state() protected resource!: MeteredResourceType;

  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-sankey-card-editor");
    return document.createElement("hui-energy-sankey-card-editor");
  }

  public static getStubConfig(): ResourceSankeyCardConfig {
    return {
      type: "energy-resource-sankey",
      resource: "water",
      layout: "auto",
      ...DEFAULT_CONFIG,
    };
  }

  @property({ attribute: false }) public layout?: string;

  @state() private _config?: EnergyCardSankeyConfig;

  @state() private _data?: EnergyData;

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
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  // Not @state: labels refresh with _data, not per state.
  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  constructor() {
    super();
    new EnergyCollectionController(this, {
      config: () => this._config,
      onData: (data) => {
        this._data = data;
      },
    });
  }

  public setConfig(config: ResourceSankeyCardConfig): void {
    const resource =
      ("resource" in config ? config.resource : undefined) ??
      this.defaultResource;
    if (!resource) {
      throw new Error("Missing resource");
    }
    this.resource = resource;
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    this._config = { ...DEFAULT_CONFIG, ...config };
  }

  public getCardSize(): Promise<number> | number {
    return 5;
  }

  getGridOptions(): LovelaceGridOptions {
    return {
      columns: 12,
      min_columns: 6,
      rows: 6,
      min_rows: 2,
    };
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const vertical =
      this._config.layout === "vertical" ||
      (this._config.layout !== "horizontal" && this._isMobileSize);

    const cardClasses = classMap({
      "is-grid": this.layout === "grid",
      "is-panel": this.layout === "panel",
      "is-vertical": vertical,
    });

    if (!this._data) {
      return html`
        <ha-card .header=${this._config.title} class=${cardClasses}>
          <div class="card-content">
            <div class="loading" data-skeleton="block">
              ${this._i18n.localize("ui.panel.lovelace.cards.energy.loading")}
            </div>
          </div>
        </ha-card>
      `;
    }

    const data = this._data;
    const resource = this.resource;
    const prefs = data.prefs;
    const sources = prefs.sources.filter(
      (source) => source.resource === resource
    );
    const prefDevices = getResourceDevices(prefs, resource);

    const computedStyle = getComputedStyle(this);

    const nodes: Node[] = [];
    const links: Link[] = [];

    const statValue = (statId: string) =>
      statId in data.stats
        ? calculateStatisticSumGrowth(data.stats[statId]) || 0
        : 0;

    // Devices whose parent has no data move up to the nearest ancestor with data
    const devices = resolveSankeyParents(
      prefDevices,
      (d) => statValue(d.stat_consumption) > 0
    );

    // Sum only top-level devices. Devices with `included_in_stat` are already
    // counted inside their parent stat; adding them again would double-count
    // and push the home total above the source meter.
    const totalDownstreamConsumption = devices.reduce(
      (total, d) =>
        d.included_in_stat ? total : total + statValue(d.stat_consumption),
      0
    );
    const totalSourceSupply = sources.reduce(
      (total, source) =>
        source.resource === resource
          ? total + statValue(source.stat_energy_from)
          : total,
      0
    );
    const totalConsumption = Math.max(
      totalDownstreamConsumption,
      totalSourceSupply
    );

    // Create home/consumption node
    const homeNode: Node = {
      id: "home",
      label: this._hassConfig.location_name,
      value: Math.max(0, totalConsumption),
      color: computedStyle.getPropertyValue("--primary-color").trim(),
      index: 1,
    };
    nodes.push(homeNode);

    const minThreshold = homeNode.value * MIN_SANKEY_THRESHOLD_FACTOR;

    // Add source nodes
    const resourceColor = computedStyle
      .getPropertyValue(ENERGY_RESOURCE_MAP[resource].colorVar)
      .trim();
    const combineSources =
      sources.length > 1 &&
      (this._config.combine_sources ?? data.combineSources ?? false);
    if (combineSources && totalSourceSupply > 0) {
      nodes.push({
        id: `source-${resource}`,
        label: this._i18n.localize(
          `ui.panel.lovelace.cards.energy.energy_distribution.${resource}` as LocalizeKeys
        ),
        value: totalSourceSupply,
        color: resourceColor,
        index: 0,
      });
      links.push({
        source: `source-${resource}`,
        target: "home",
        value: totalSourceSupply,
      });
    }
    sources.forEach((source) => {
      if (combineSources || source.resource !== resource) {
        return;
      }
      const value = statValue(source.stat_energy_from);

      if (value <= 0) {
        return;
      }

      nodes.push({
        id: `source-${source.stat_energy_from}`,
        label:
          source.name ||
          getStatisticLabel(
            this._states,
            this._formatEntityName,
            source.stat_energy_from,
            data.statsMetadata[source.stat_energy_from]
          ),
        value,
        color: resourceColor,
        index: 0,
      });

      links.push({
        source: `source-${source.stat_energy_from}`,
        target: "home",
        value,
      });
    });

    const deviceLabels = computeEnergyDeviceLabels(
      this._states,
      this._formatEntityName,
      prefDevices,
      data.statsMetadata
    );

    const deviceLabel = (statConsumption: string) =>
      deviceLabels[statConsumption] ||
      getStatisticLabel(
        this._states,
        this._formatEntityName,
        statConsumption,
        data.statsMetadata[statConsumption]
      );

    const {
      deviceNodes,
      parentLinks,
      links: deviceLinks,
      untrackedConsumption,
    } = buildSankeyDeviceNodes({
      devices,
      computedStyle,
      localize: this._i18n.localize,
      rootNodeId: "home",
      minThreshold,
      maxDevices: this._config.max_devices ?? DEFAULT_MAX_SANKEY_DEVICES,
      untrackedFloor: 0,
      showUntracked: this._config.show_untracked !== false,
      ceilOtherValue: false,
      initialUntracked: homeNode.value,
      getId: (device) => device.stat_consumption,
      getValue: statValue,
      getLabel: deviceLabel,
      getEntityId: (id) => (isExternalStatistic(id) ? undefined : id),
    });
    links.push(...deviceLinks);

    const { group_by_area, group_by_floor } = this._config;
    const layout = buildSankeyLayout({
      registries: this._registries,
      computedStyle,
      localize: this._i18n.localize,
      deviceNodes,
      parentLinks,
      rootNodeId: "home",
      groupByFloor: !!group_by_floor,
      groupByArea: !!group_by_area,
      untrackedConsumption,
      untrackedFloor: 0,
      showUntracked: this._config.show_untracked !== false,
    });
    nodes.push(...layout.nodes);
    links.push(...layout.links);

    const hasData = nodes.some((node) => node.value > 0);

    return html`
      <ha-card .header=${this._config.title} class=${cardClasses}>
        <div class="card-content">
          ${
            hasData
              ? html`<ha-sankey-chart
                  .data=${{ nodes, links }}
                  .vertical=${vertical}
                  .showValues=${this._config.show_values === true}
                  .valueFormatter=${this._valueFormatter}
                  @node-click=${this._handleNodeClick}
                ></ha-sankey-chart>`
              : html`${this._i18n.localize(
                  "ui.panel.lovelace.cards.energy.no_data_period"
                )}`
          }
        </div>
      </ha-card>
    `;
  }

  private _valueFormatter = (value: number) => {
    const formatOptions =
      value < 0.1 ? { maximumFractionDigits: 3 } : undefined;
    return formatNumberWithUnit(
      value,
      this._data!.units[this.resource],
      this._i18n.locale,
      formatOptions
    );
  };

  private _handleNodeClick(ev: CustomEvent<{ node: Node }>) {
    fireSankeyNodeMoreInfo(this, ev.detail.node);
  }

  static styles = css`
    ha-card {
      height: 400px;
      display: flex;
      flex-direction: column;
      --chart-max-height: none;
    }
    ha-card.is-vertical {
      height: 500px;
    }
    ha-card.is-grid,
    ha-card.is-panel {
      height: 100%;
    }
    .card-content {
      flex: 1;
      display: flex;
    }
    .loading {
      flex: 1;
    }
  `;
}

@customElement("hui-water-sankey-card")
class HuiWaterSankeyCard extends HuiEnergyResourceSankeyCard {
  protected readonly defaultResource = "water";

  public static getStubConfig(): WaterSankeyCardConfig {
    return { type: "water-sankey", layout: "auto", ...DEFAULT_CONFIG };
  }
}

@customElement("hui-gas-sankey-card")
class HuiGasSankeyCard extends HuiEnergyResourceSankeyCard {
  protected readonly defaultResource = "gas";

  public static getStubConfig(): GasSankeyCardConfig {
    return { type: "gas-sankey", layout: "auto", ...DEFAULT_CONFIG };
  }
}

@customElement("hui-heat-sankey-card")
class HuiHeatSankeyCard extends HuiEnergyResourceSankeyCard {
  protected readonly defaultResource = "heat";

  public static getStubConfig(): HeatSankeyCardConfig {
    return { type: "heat-sankey", layout: "auto", ...DEFAULT_CONFIG };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-resource-sankey-card": HuiEnergyResourceSankeyCard;
    "hui-water-sankey-card": HuiWaterSankeyCard;
    "hui-gas-sankey-card": HuiGasSankeyCard;
    "hui-heat-sankey-card": HuiHeatSankeyCard;
  }
}
