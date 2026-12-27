import { endOfDay, startOfDay } from "date-fns";
import type {
  HassConfig,
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { computeCssColor } from "../../../common/color/compute-color";
import { calcDate } from "../../../common/datetime/calc_date";
import { ensureArray } from "../../../common/array/ensure-array";
import { consume } from "../../../common/decorators/consume";
import { consumeStates } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import {
  createEntityFinder,
  type EntityFilter,
  type EntityFinder,
  excludeEntities,
} from "../../../common/entity/entity_filter";
import { formatNumber } from "../../../common/number/format_number";
import "../../../components/ha-card";
import "../../../components/tile/ha-tile-container";
import "../../../components/tile/ha-tile-icon";
import "../../../components/tile/ha-tile-info";
import {
  apiContext,
  configContext,
  internationalizationContext,
  registriesContext,
} from "../../../data/context";
import type { EnergyData } from "../../../data/energy";
import {
  computeConsumptionData,
  formatConsumptionShort,
  getSummedData,
} from "../../../data/energy";
import { EnergyCollectionController } from "../../../data/energy-collection-controller";
import { filterGroupsWithListedMembers } from "../../../data/group";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../types";
import { hasAction } from "../common/has-action";
import {
  getSummaryLabel,
  HOME_SUMMARIES_COLORS,
  HOME_SUMMARIES_FILTERS,
  HOME_SUMMARIES_ICONS,
  type HomeSummary,
} from "../strategies/home/helpers/home-summaries";
import {
  fetchHomeBatteryStateOfChargeEntities,
  filterLowBatteryEntities,
  filterProblemEntities,
  filterUnavailableBatteryEntities,
  isExcludedFromMaintenance,
} from "../../maintenance/strategies/maintenance-view-strategy";
import {
  isSecurityAlertActive,
  resolveSecurityAlertSeverity,
} from "../../security/strategies/security-alerts";
import type { LovelaceCard, LovelaceGridOptions } from "../types";
import { tileCardStyle } from "./tile/tile-card-style";
import type { HomeSummaryCard } from "./types";

const summaryEntityFinders = new Map<HomeSummary, EntityFinder>();

const getSummaryEntityFinder = (summary: HomeSummary): EntityFinder => {
  let finder = summaryEntityFinders.get(summary);
  if (!finder) {
    finder = createEntityFinder(HOME_SUMMARIES_FILTERS[summary]);
    summaryEntityFinders.set(summary, finder);
  }
  return finder;
};

type StateFilter = (entityId: string, stateObj: HassEntityState) => boolean;

// A superset of the filters: the summary checks their registry part
const matchesStateFilters = (
  filters: EntityFilter[],
  entityId: string,
  stateObj: HassEntityState
) =>
  filters.some(
    ({ domain, device_class }) =>
      (!domain || ensureArray(domain).includes(computeDomain(entityId))) &&
      (!device_class ||
        ensureArray(device_class).includes(
          stateObj.attributes.device_class || "none"
        ))
  );

@customElement("hui-home-summary-card")
export class HuiHomeSummaryCard extends LitElement implements LovelaceCard {
  public connectedWhileHidden = true;

  @state() private _config?: HomeSummaryCard;

  @state() private _energyData?: EnergyData;

  @state() private _homeBatteryStateOfChargeEntities?: Set<string>;

  private _homeBatteryStateOfChargeEntitiesRequested = false;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  private _stateFilter?: StateFilter;

  @consumeStates<HuiHomeSummaryCard>({
    filter: (entityId, stateObj, host) =>
      host._stateFilter!(entityId, stateObj),
    when: (host) => host._stateFilter !== undefined,
    watch: ["_stateFilter"],
  })
  private _summaryStates: HassEntityStates = {};

  private _summaryState?: string;

  constructor() {
    super();
    new EnergyCollectionController(this, {
      config: () =>
        this._config?.summary === "energy"
          ? { collection_key: "energy_home_dashboard" }
          : undefined,
      beforeSubscribe: (collection) => {
        // Ensure we always show today's energy data
        const { locale } = this._i18n;
        collection.setPeriod(
          calcDate(new Date(), startOfDay, locale, this._hassConfig),
          calcDate(new Date(), endOfDay, locale, this._hassConfig)
        );
      },
      onData: (data) => {
        this._energyData = data;
      },
    });
  }

  public setConfig(config: HomeSummaryCard): void {
    this._config = config;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    // Fetch the energy settings again because they may have changed while the panel was in the background
    if (this._homeBatteryStateOfChargeEntitiesRequested) {
      this._homeBatteryStateOfChargeEntitiesRequested = false;
      this.requestUpdate();
    }
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    this._stateFilter = this._config
      ? this._computeStateFilter(
          this._config,
          this._registries,
          this._homeBatteryStateOfChargeEntities
        )
      : undefined;
    if (
      this._config?.summary === "maintenance" &&
      this._api &&
      this._hassConfig &&
      !this._homeBatteryStateOfChargeEntitiesRequested
    ) {
      this._loadHomeBatteryStateOfChargeEntities();
    }
  }

  protected update(changedProps: PropertyValues<this>): void {
    // Not in willUpdate: the states only change after it, in hostUpdate
    this._summaryState = this._computeSummaryState(this._summaryStates);
    if (this._config) {
      this._updateVisibility();
    }
    super.update(changedProps);
  }

  private _updateVisibility(): void {
    const shouldBeHidden = Boolean(
      this._config!.hide_empty && !this._summaryState
    );

    if (shouldBeHidden !== this.hidden) {
      this.style.display = shouldBeHidden ? "none" : "";
      this.toggleAttribute("hidden", shouldBeHidden);
      fireEvent(this, "card-visibility-changed", { value: !shouldBeHidden });
    }
  }

  private async _loadHomeBatteryStateOfChargeEntities() {
    this._homeBatteryStateOfChargeEntitiesRequested = true;
    this._homeBatteryStateOfChargeEntities =
      await fetchHomeBatteryStateOfChargeEntities(
        this._api.callWS,
        this._hassConfig
      );
  }

  public getCardSize(): number {
    return this._config?.vertical ? 2 : 1;
  }

  public getGridOptions(): LovelaceGridOptions {
    const columns = 6;
    let min_columns = 6;
    let rows = 1;

    if (this._config?.vertical) {
      rows++;
      min_columns = 3;
    }
    return {
      columns,
      rows,
      min_columns,
      min_rows: rows,
    };
  }

  private _handleAction(ev: ActionHandlerEvent) {
    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action,
    });
  }

  private get _hasCardAction() {
    return (
      hasAction(this._config?.tap_action) ||
      hasAction(this._config?.hold_action) ||
      hasAction(this._config?.double_tap_action)
    );
  }

  private _computeSecondaryLoading = memoizeOne(
    (
      summary: HomeSummary,
      energyData: EnergyData | undefined,
      homeBatteryStateOfChargeEntities: Set<string> | undefined
    ): boolean =>
      (summary === "energy" && !energyData) ||
      (summary === "maintenance" && !homeBatteryStateOfChargeEntities)
  );

  private _computeStateFilter = memoizeOne(
    (
      config: HomeSummaryCard,
      registries: HomeAssistantRegistries | undefined,
      homeBatteryStateOfChargeEntities: Set<string> | undefined
    ): StateFilter | undefined => {
      const hiddenEntities = new Set(config.hidden_entities);
      const alertEntities = new Set(
        config.alert_entities?.map((alertEntity) => alertEntity.entity)
      );
      const filters = HOME_SUMMARIES_FILTERS[config.summary];
      switch (config.summary) {
        case "energy":
          return undefined;
        case "alerts":
          return (entityId) => alertEntities.has(entityId);
        case "climate": {
          if (!registries?.areas) {
            return undefined;
          }
          const sensors = new Set(
            Object.values(registries.areas).map(
              (area) => area.temperature_entity_id
            )
          );
          return (entityId) =>
            sensors.has(entityId) && !hiddenEntities.has(entityId);
        }
        case "security":
          return (entityId, stateObj) =>
            alertEntities.has(entityId) ||
            (!hiddenEntities.has(entityId) &&
              matchesStateFilters(filters, entityId, stateObj));
        case "maintenance": {
          const entities = registries?.entities;
          if (!entities || !homeBatteryStateOfChargeEntities) {
            return undefined;
          }
          // Low batteries that are charging don't count
          return (entityId, stateObj) =>
            stateObj.attributes.device_class === "battery_charging" ||
            (!hiddenEntities.has(entityId) &&
              !isExcludedFromMaintenance(
                entities,
                homeBatteryStateOfChargeEntities,
                entityId
              ) &&
              matchesStateFilters(filters, entityId, stateObj));
        }
        default:
          // Hidden lights stay in: light groups read their members
          return (entityId, stateObj) =>
            matchesStateFilters(filters, entityId, stateObj);
      }
    }
  );

  private _computeSummaryState(states: HassEntityStates): string {
    if (!this._config || !this._registries || !this._i18n) {
      return "";
    }
    const { entities, devices, areas, floors } = this._registries;
    if (!entities || !devices || !areas || !floors) {
      return "";
    }
    const { localize, locale } = this._i18n;
    const findSummaryEntities = (summary: HomeSummary) =>
      getSummaryEntityFinder(summary)(states, entities, devices, areas, floors);

    switch (this._config.summary) {
      case "light": {
        // Number of lights on
        const lightEntities = filterGroupsWithListedMembers(
          excludeEntities(
            findSummaryEntities("light"),
            this._config.hidden_entities
          ),
          states
        );

        const onLights = lightEntities.filter((entityId) => {
          const s = states[entityId]?.state;
          return s === "on";
        });

        return onLights.length
          ? localize("ui.card.home-summary.count_lights_on", {
              count: onLights.length,
            })
          : localize("ui.card.home-summary.all_lights_off");
      }
      case "climate": {
        // Min/Max temperature of the areas
        const hiddenEntities = new Set(this._config.hidden_entities);
        const areaSensors = Object.values(areas)
          .map((area) => area.temperature_entity_id)
          .filter(
            (entityId): entityId is string =>
              !!entityId && !hiddenEntities.has(entityId)
          );

        const sensorsValues = areaSensors
          .map((entityId) => parseFloat(states[entityId]?.state))
          .filter((value) => Number.isFinite(value));

        if (sensorsValues.length === 0) {
          return "";
        }
        const minTemp = Math.min(...sensorsValues);
        const maxTemp = Math.max(...sensorsValues);

        if (isNaN(minTemp) || isNaN(maxTemp)) {
          return "";
        }

        const formattedMinTemp = formatNumber(minTemp, locale, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
        const formattedMaxTemp = formatNumber(maxTemp, locale, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
        return formattedMinTemp === formattedMaxTemp
          ? `${formattedMinTemp}°`
          : `${formattedMinTemp} - ${formattedMaxTemp}°`;
      }
      case "alerts": {
        const count = (this._config.alert_entities ?? []).filter(
          (alertEntity) =>
            resolveSecurityAlertSeverity(
              alertEntity,
              states[alertEntity.entity]
            ) === "alert" && isSecurityAlertActive(states, alertEntity.entity)
        ).length;
        return count
          ? localize("ui.card.home-summary.count_active_alerts", {
              count,
            })
          : "";
      }
      case "security": {
        // Alarm and lock status
        const securityEntities = excludeEntities(
          findSummaryEntities("security"),
          this._config.hidden_entities
        );

        const locks = securityEntities.filter((entityId) => {
          const domain = computeDomain(entityId);
          return domain === "lock";
        });

        const alarms = securityEntities.filter((entityId) => {
          const domain = computeDomain(entityId);
          return domain === "alarm_control_panel";
        });

        const disarmedAlarms = alarms.filter((entityId) => {
          const s = states[entityId]?.state;
          return s === "disarmed";
        });

        const warningCount = (this._config.alert_entities ?? []).filter(
          (alertEntity) =>
            resolveSecurityAlertSeverity(
              alertEntity,
              states[alertEntity.entity]
            ) === "warning" && isSecurityAlertActive(states, alertEntity.entity)
        ).length;
        const warningText = warningCount
          ? localize("ui.card.home-summary.count_warnings", {
              count: warningCount,
            })
          : undefined;

        if (!locks.length && !alarms.length) {
          return warningText ?? "";
        }

        const unlockedLocks = locks.filter((entityId) => {
          const s = states[entityId]?.state;
          return s === "unlocked" || s === "jammed" || s === "open";
        });

        const statusText = unlockedLocks.length
          ? localize("ui.card.home-summary.count_locks_unlocked", {
              count: unlockedLocks.length,
            })
          : disarmedAlarms.length
            ? localize("ui.card.home-summary.count_alarms_disarmed", {
                count: disarmedAlarms.length,
              })
            : warningText
              ? undefined
              : localize("ui.card.home-summary.all_secure");
        return [warningText, statusText].filter(Boolean).join(", ");
      }
      case "media_players": {
        // Playing media
        const mediaPlayerEntities = findSummaryEntities("media_players");

        const playingMedia = mediaPlayerEntities.filter((entityId) => {
          const s = states[entityId]?.state;
          return s === "playing";
        });

        return playingMedia.length
          ? localize("ui.card.home-summary.count_media_playing", {
              count: playingMedia.length,
            })
          : localize("ui.card.home-summary.no_media_playing");
      }
      case "maintenance": {
        const homeBatteryStateOfChargeEntities =
          this._homeBatteryStateOfChargeEntities;
        if (!homeBatteryStateOfChargeEntities) {
          return "";
        }
        const maintenanceEntities = excludeEntities(
          findSummaryEntities("maintenance"),
          this._config.hidden_entities
        ).filter(
          (entityId) =>
            !isExcludedFromMaintenance(
              entities,
              homeBatteryStateOfChargeEntities,
              entityId
            )
        );

        const lowBatteryEntities = filterLowBatteryEntities(
          states,
          entities,
          maintenanceEntities
        );

        const problemEntities = filterProblemEntities(
          states,
          maintenanceEntities
        );

        const unavailableBatteryEntities = filterUnavailableBatteryEntities(
          states,
          maintenanceEntities
        );

        const lowBatteryText =
          lowBatteryEntities.length > 0
            ? localize(
                "ui.card.home-summary.count_maintenance_low_battery_issues",
                {
                  count: lowBatteryEntities.length,
                }
              )
            : undefined;

        const problemText =
          problemEntities.length > 0
            ? localize(
                "ui.card.home-summary.count_maintenance_problem_issues",
                {
                  count: problemEntities.length,
                }
              )
            : undefined;

        const unavailableText =
          unavailableBatteryEntities.length > 0
            ? localize(
                "ui.card.home-summary.count_maintenance_issues_unavailable_battery_entities",
                {
                  count: unavailableBatteryEntities.length,
                }
              )
            : undefined;

        const status = [lowBatteryText, problemText, unavailableText].filter(
          Boolean
        );

        if (status.length > 0) {
          return status.join(", ");
        }

        return localize("ui.card.home-summary.all_maintenance_good");
      }
      case "energy": {
        if (!this._energyData) {
          return "";
        }
        const { summedData } = getSummedData(this._energyData);
        const { consumption } = computeConsumptionData(summedData, undefined);
        const totalConsumption = consumption.total.used_total;
        return formatConsumptionShort(locale, totalConsumption, "kWh");
      }
      case "persons": {
        const personEntities = findSummaryEntities("persons");
        const personsHome = personEntities.filter((entityId) => {
          const s = states[entityId]?.state;
          return s === "home";
        });
        return personsHome.length
          ? localize("ui.card.home-summary.count_persons_home", {
              count: personsHome.length,
            })
          : localize("ui.card.home-summary.nobody_home");
      }
    }
    return "";
  }

  protected render() {
    if (!this._config || !this._i18n || this.hidden) {
      return nothing;
    }

    const summary = this._config.summary;
    const isAlertsSummary = summary === "alerts";
    const color = computeCssColor(HOME_SUMMARIES_COLORS[summary]);

    const style = {
      "--tile-color": color,
      "--ha-alert-color": isAlertsSummary ? color : undefined,
    };

    const secondary = this._summaryState;
    const secondaryLoading = this._computeSecondaryLoading(
      summary,
      this._energyData,
      this._homeBatteryStateOfChargeEntities
    );

    const label = getSummaryLabel(this._i18n.localize, summary);
    const icon = HOME_SUMMARIES_ICONS[summary];

    return html`
      <ha-card
        class=${classMap({ alert: isAlertsSummary })}
        style=${styleMap(style)}
      >
        <ha-tile-container
          .vertical=${Boolean(this._config.vertical)}
          .interactive=${this._hasCardAction}
          .actionHandlerOptions=${{
            hasHold: hasAction(this._config!.hold_action),
            hasDoubleClick: hasAction(this._config!.double_tap_action),
          }}
          @action=${this._handleAction}
        >
          <ha-tile-icon slot="icon" .icon=${icon}></ha-tile-icon>
          <ha-tile-info
            slot="info"
            .primary=${label}
            .secondary=${secondary}
            .secondaryLoading=${secondaryLoading}
          ></ha-tile-info>
        </ha-tile-container>
      </ha-card>
    `;
  }

  static styles = [
    tileCardStyle,
    css`
      :host {
        --tile-color: var(--state-inactive-color);
        --ha-alert-pulse-opacity: 0.3;
      }
      ha-card.alert {
        position: relative;
        overflow: hidden;
        --tile-color: var(--ha-alert-color);
      }
      ha-card.alert::before {
        position: absolute;
        inset: 0;
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
        background-color: var(--ha-alert-color);
        content: "";
        opacity: var(--ha-alert-pulse-opacity);
        pointer-events: none;
      }
      ha-card.alert ha-tile-container {
        position: relative;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-home-summary-card": HuiHomeSummaryCard;
  }
}
