import type {
  Connection,
  HassConfig,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { fireEvent } from "../../../common/dom/fire_event";
import { isValidEntityId } from "../../../common/entity/valid_entity_id";
import {
  formatNumber,
  getNumberFormatOptions,
} from "../../../common/number/format_number";
import "../../../components/ha-alert";
import "../../../components/ha-card";
import "../../../components/ha-state-icon";
import {
  apiContext,
  configContext,
  connectionContext,
  entitiesContext,
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import { hasCustomType } from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import {
  getEnergyDataCollection,
  validateEnergyCollectionKey,
} from "../../../data/energy";
import type { StatisticsMetaData } from "../../../data/recorder";
import {
  fetchStatistic,
  getDisplayUnit,
  getStatisticLabel,
  getStatisticMetadata,
  isExternalStatistic,
} from "../../../data/recorder";
import type { FrontendLocaleData } from "../../../data/translation";
import type { EntityStatesHub } from "../../../state/entity-states-hub";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantUI,
} from "../../../types";
import { computeCardSize } from "../common/compute-card-size";
import { findEntities } from "../common/find-entities";
import { createHeaderFooterElement } from "../create-element/create-header-footer-element";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
  LovelaceHeaderFooter,
} from "../types";
import type { HuiErrorCard } from "./hui-error-card";
import type { StatisticCardConfig } from "./types";

/* @deprecated */
export const PERIOD_ENERGY = "energy_date_selection";
export const STATISTIC_CARD_DEFAULT_PERIOD = {
  calendar: { period: "month" },
};

const EMPTY_STATE_OBJ = {
  state: "unavailable",
  attributes: {
    friendly_name: "",
  },
  entity_id: "___.empty",
  context: {
    id: "",
    parent_id: null,
    user_id: null,
  },
  last_changed: "",
  last_updated: "",
} satisfies HassEntityState;

type StatisticCardUI = Pick<HomeAssistantUI, "themes" | "panelUrl">;

@customElement("hui-statistic-card")
export class HuiStatisticCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-statistic-card-editor");
    return document.createElement("hui-statistic-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFill: string[]
  ) {
    const includeDomains = ["sensor"];
    const maxEntities = 1;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFill,
      includeDomains,
      (stateObj: HassEntityState) => "state_class" in stateObj.attributes
    );

    return {
      entity: foundEntities[0] || "",
      period: STATISTIC_CARD_DEFAULT_PERIOD,
    };
  }

  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._footerElement && "hass" in this._footerElement) {
      this._footerElement.hass = this._footerHass(hass);
    }
  }

  @state() private _config?: StatisticCardConfig;

  // Only read to create the energy collection, so it never rerenders the card
  @consume({ context: entityStatesHubContext, subscribe: true })
  private _hub?: EntityStatesHub;

  private _unsubHubReady?: UnsubscribeFunc;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consume({
    context: internationalizationContext,
    subscribe: true,
    transform: ({ locale }) => locale,
  })
  private _locale?: FrontendLocaleData;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName?: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: function (this: HuiStatisticCard, { themes, panelUrl }) {
      const ui = this._ui;
      return ui?.themes === themes && ui.panelUrl === panelUrl
        ? ui
        : { themes, panelUrl };
    },
  })
  private _ui?: StatisticCardUI;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api?: HomeAssistantApi;

  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @state() private _value?: number | null;

  @state() private _metadata?: StatisticsMetaData;

  @state() private _error?: string;

  private _energySub?: UnsubscribeFunc;

  @state() private _energyStart?: Date;

  @state() private _energyEnd?: Date;

  private _interval?: number;

  private _footerElement?: HuiErrorCard | LovelaceHeaderFooter;

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: (hass) => {
      if (this._footerElement && "hass" in this._footerElement) {
        this._footerElement.hass = hass;
      }
    },
  });

  private _footerHass(hass = this._hass) {
    return hass ? this._legacyHassStates.apply(hass) : hass;
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeEnergy();
    clearInterval(this._interval);
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this._useEnergyDateSelect()) {
      this._subscribeEnergy();
    } else {
      this._setFetchStatisticTimer();
    }
  }

  private _subscribeEnergy() {
    if (
      this._energySub ||
      !this.isConnected ||
      !this._connection ||
      !this._api ||
      !this._entities ||
      !this._hub ||
      !this._locale ||
      !this._hassConfig
    ) {
      return;
    }
    const hub = this._hub;
    if (!hub.ready) {
      this._unsubHubReady ??= hub.subscribe(() => {
        if (hub.ready) {
          this._stopWaitingForHub();
          if (this._useEnergyDateSelect()) {
            this._subscribeEnergy();
          }
        }
      });
      return;
    }
    this._stopWaitingForHub();
    this._energySub = getEnergyDataCollection(this._connection, {
      callWS: this._api.callWS,
      entities: this._entities,
      states: hub.states,
      locale: this._locale,
      config: this._hassConfig,
      panelUrl: this._ui?.panelUrl ?? "",
      key: this._config?.collection_key,
    }).subscribe((data) => {
      this._energyStart = data.start;
      // Energy selection defines a "day" as:
      //   start: 00:00:00.000
      //   end:   23:59:59.999
      // this is fine for recorder/statistics_during_period, which returns a
      // full 24 hour dataset for this start/end pair.
      // recorder/statistic_during_period however expects a full day to be
      // 00:00:00 to 00:00:00 and in some cases will only use 23 hours worth
      // of data if the end is before midnight.
      let end = data.end;
      if (end && end.getMilliseconds() === 999) {
        end = new Date(end);
        end.setMilliseconds(1000);
      }
      this._energyEnd = end;
      this._fetchStatistic();
    });
  }

  private _stopWaitingForHub() {
    this._unsubHubReady?.();
    this._unsubHubReady = undefined;
  }

  private _unsubscribeEnergy() {
    this._stopWaitingForHub();
    if (this._energySub) {
      this._energySub();
      this._energySub = undefined;
    }
    this._energyStart = undefined;
    this._energyEnd = undefined;
  }

  public setConfig(config: StatisticCardConfig): void {
    if (!config.entity) {
      throw new Error("Entity must be specified");
    }
    if (!config.stat_type) {
      throw new Error("Statistic type must be specified");
    }
    if (!config.period) {
      throw new Error("Period must be specified");
    }
    if (
      config.entity &&
      !isExternalStatistic(config.entity) &&
      !isValidEntityId(config.entity)
    ) {
      throw new Error("Invalid entity");
    }
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    // Migrate legacy period option to new key
    if (config.period === PERIOD_ENERGY) {
      config = {
        energy_date_selection: true,
        ...config,
        period: STATISTIC_CARD_DEFAULT_PERIOD,
      };
    }

    this._config = config;
    this._error = undefined;

    this._legacyHassStates.setActive(hasCustomType([this._config.footer]));
    if (this._config.footer) {
      const footerElement = createHeaderFooterElement(this._config.footer);
      // A lazy loaded footer has no `hass` accessor before it is upgraded,
      // so the forwarding skips it until then
      if (this.hass && "hass" in footerElement) {
        footerElement.hass = this._footerHass();
      }
      footerElement.addEventListener(
        "ll-upgrade",
        () => {
          if ("hass" in footerElement) {
            footerElement.hass = this._footerHass();
          }
        },
        { once: true }
      );
      this._footerElement = footerElement;
    } else if (this._footerElement) {
      this._footerElement = undefined;
    }
  }

  public async getCardSize(): Promise<number> {
    let size = 2;
    if (this._footerElement) {
      const footerSize = computeCardSize(this._footerElement);
      size += footerSize instanceof Promise ? await footerSize : footerSize;
    }
    return size;
  }

  protected render() {
    if (!this._config || !this._locale || !this._formatEntityName) {
      return nothing;
    }

    if (this._error) {
      return html` <ha-alert alert-type="error">${this._error}</ha-alert> `;
    }

    const stateObj = this._stateObj;
    const stateObjs = stateObj ? { [this._config.entity]: stateObj } : {};
    const name =
      (this._config.name
        ? this._formatEntityName(stateObj || EMPTY_STATE_OBJ, this._config.name)
        : "") ||
      getStatisticLabel(
        stateObjs,
        this._formatEntityName,
        this._config.entity,
        this._metadata
      );

    const interactive = !isExternalStatistic(this._config.entity);

    return html`
      <ha-card
        @click=${interactive ? this._handleClick : nothing}
        .tabIndex=${interactive ? 0 : -1}
        ?interactive=${interactive}
      >
        <div class="header">
          <div class="name" .title=${name}>${name}</div>
          <div class="icon">
            <ha-state-icon
              .icon=${this._config.icon}
              .stateObj=${stateObj}
            ></ha-state-icon>
          </div>
        </div>
        <div class="info">
          <span class="value"
            >${
              this._value === undefined
                ? ""
                : this._value === null
                  ? "?"
                  : formatNumber(
                      this._value,
                      this._locale,
                      getNumberFormatOptions(
                        undefined,
                        this._entities?.[this._config.entity]
                      )
                    )
            }</span
          >
          <span class="measurement"
            >${
              this._config.unit ||
              getDisplayUnit(stateObjs, this._config.entity, this._metadata)
            }</span
          >
        </div>
        ${this._footerElement}
      </ha-card>
    `;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!this._config) {
      return;
    }

    const useDateSelect = this._useEnergyDateSelect();
    if (useDateSelect && !this._energySub) {
      this._subscribeEnergy();
      return;
    }
    if (!changedProps.has("_config")) {
      return;
    }
    const oldConfig = changedProps.get("_config") as
      StatisticCardConfig | undefined;

    if (!useDateSelect && this._energySub) {
      this._unsubscribeEnergy();
      this._setFetchStatisticTimer();
      return;
    }
    if (
      useDateSelect &&
      this._energySub &&
      oldConfig?.collection_key !== this._config.collection_key
    ) {
      this._unsubscribeEnergy();
      this._subscribeEnergy();
    }

    if (oldConfig?.entity !== this._config.entity) {
      this._fetchMetadata().then(() => {
        this._setFetchStatisticTimer();
      });
    }
  }

  protected firstUpdated() {
    this._fetchStatistic();
    this._fetchMetadata();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (!this._config || !this._ui?.themes) {
      return;
    }

    const oldConfig = changedProps.get("_config") as
      StatisticCardConfig | undefined;
    const oldUi = changedProps.get("_ui") as StatisticCardUI | undefined;

    if (
      (changedProps.has("_ui") && oldUi?.themes !== this._ui.themes) ||
      (changedProps.has("_config") && oldConfig?.theme !== this._config.theme)
    ) {
      applyThemesOnElement(this, this._ui.themes, this._config.theme);
    }
  }

  private _useEnergyDateSelect() {
    if (!this._config) return false;
    // Use date selection if enabled through config key
    if (this._config.energy_date_selection) return true;
    // Otherwise check if period key is set to the legacy energy mode value
    return this._config.period === PERIOD_ENERGY;
  }

  private _setFetchStatisticTimer() {
    this._fetchStatistic();
    // statistics are created every hour
    clearInterval(this._interval);
    if (!this._useEnergyDateSelect()) {
      this._interval = window.setInterval(
        () => this._fetchStatistic(),
        5 * 1000 * 60
      );
    }
  }

  private async _fetchStatistic() {
    if (!this._api || !this._locale || !this._config) {
      return;
    }
    try {
      const stats = await fetchStatistic(
        this._api.callWS,
        this._locale,
        this._config.entity,
        this._energyStart && this._energyEnd
          ? { fixed_period: { start: this._energyStart, end: this._energyEnd } }
          : typeof this._config?.period === "object"
            ? this._config?.period
            : {}
      );
      this._value = stats[this._config!.stat_type];
      this._error = undefined;
    } catch (e: any) {
      this._error = e.message;
    }
  }

  private async _fetchMetadata() {
    if (!this._api || !this._config) {
      return;
    }
    try {
      this._metadata = (
        await getStatisticMetadata(this._api.callWS, [this._config.entity])
      )?.[0];
    } catch (e: any) {
      this._error = e.message;
    }
  }

  private _handleClick(): void {
    fireEvent(this, "hass-more-info", { entityId: this._config!.entity });
  }

  public getGridOptions(): LovelaceGridOptions {
    return {
      columns: 6,
      rows: 2,
      min_columns: 6,
      min_rows: 2,
    };
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        ha-card {
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          outline: none;
        }
        ha-card[interactive] {
          cursor: pointer;
        }

        .header {
          display: flex;
          padding: 8px 16px 0;
          justify-content: space-between;
        }

        .name {
          color: var(--secondary-text-color);
          line-height: 40px;
          font-size: var(--ha-font-size-l);
          font-weight: var(--ha-font-weight-medium);
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }

        .icon {
          color: var(--state-icon-color, #44739e);
          line-height: 40px;
        }

        .info {
          display: flex;
          align-items: baseline;
          padding: 0px 16px 16px;
          margin-top: -4px;
          line-height: var(--ha-line-height-condensed);
        }

        .info > * {
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }

        .value {
          font-size: var(--ha-font-size-3xl);
          margin-right: 4px;
          margin-inline-end: 4px;
          margin-inline-start: initial;
        }

        .measurement {
          font-size: var(--ha-font-size-l);
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-statistic-card": HuiStatisticCard;
  }
}
