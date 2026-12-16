import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import type { HASSDomCurrentTargetEvent } from "../../../../common/dom/fire_event";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/entity/ha-entity-picker";
import "../../../../components/entity/ha-statistic-picker";
import "../../../../components/ha-alert";
import "../../../../components/ha-markdown";
import "../../../../components/ha-select";
import type {
  HaSelectOption,
  HaSelectSelectEvent,
} from "../../../../components/ha-select";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import {
  apiContext,
  configContext,
  entitiesContext,
  formattersContext,
  statesContext,
} from "../../../../data/context";
import type { MeterSourceTypeEnergyPreference } from "../../../../data/energy";
import {
  computeEnergyLabel,
  emptyMeterEnergyPreference,
  energyStatisticHelpUrl,
} from "../../../../data/energy";
import type {
  EnergyResourceDefinition,
  EnergyUsageUnitClass,
} from "../../../../data/energy-resources";
import {
  ENERGY_RESOURCE_MAP,
  getUnitClassDeviceClass,
} from "../../../../data/energy-resources";
import {
  getDisplayUnit,
  getStatisticLabel,
  getStatisticMetadata,
  isExternalStatistic,
} from "../../../../data/recorder";
import { getSensorDeviceClassConvertibleUnits } from "../../../../data/sensor";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  ValueChangedEvent,
} from "../../../../types";
import type {
  IntegralDeviceClass,
  IntegralUnits,
} from "../dialogs/energy-integral";
import {
  confirmIntegrals,
  findIntegral,
  integralTotalUnit,
  integralUnits,
} from "../dialogs/energy-integral";
import type {
  EnergyEditorStatus,
  EnergyResourceSourceEditorParams,
} from "./energy-editor";
import {
  EnergyEditorMixin,
  energyEditorStyles,
  preselectedStatistics,
} from "./energy-editor";

type CostType = "no-costs" | "number" | "entity" | "statistic";

interface SourceFormState {
  source: MeterSourceTypeEnergyPreference;
  costs: CostType;
}

// Units a price entity can be in, as examples for the helper
const PRICE_EXAMPLE_UNITS: Record<EnergyUsageUnitClass, [string, string]> = {
  energy: ["kWh", "Wh"],
  volume: ["m³", "ft³"],
  mass: ["kg", "lb"],
};

@customElement("ha-energy-resource-source-editor")
export class HaEnergyResourceSourceEditor extends EnergyEditorMixin(
  DirtyStateProviderMixin<SourceFormState>()(LitElement)
) {
  @property({ attribute: false })
  public params!: EnergyResourceSourceEditorParams;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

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
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  // Kept current without rendering on every state change
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<ContextType<typeof statesContext>, string>({
    transformer: function (this: HaEnergyResourceSourceEditor, states) {
      const statRate = this._source?.stat_rate;
      return statRate
        ? states?.[statRate]?.attributes.unit_of_measurement
        : undefined;
    },
    watch: ["_source"],
  })
  private _rateUnit?: string;

  @state() private _source?: MeterSourceTypeEnergyPreference;

  @state() private _costs: CostType = "no-costs";

  @state() private _numberPriceText = "";

  @state() private _pickedDisplayUnit?: string | null;

  @state() private _units?: Partial<Record<EnergyUsageUnitClass, string[]>>;

  @state() private _rateUnits?: string[];

  @state() private _error?: string;

  @state() private _saving = false;

  private _excludeList?: string[];

  private _excludeListRate?: string[];

  private get _definition(): EnergyResourceDefinition {
    return ENERGY_RESOURCE_MAP[this.params.resource];
  }

  private get _unitClasses(): EnergyUsageUnitClass[] {
    return this.params.allowedUnitClass
      ? [this.params.allowedUnitClass]
      : this._definition.usageUnitClasses;
  }

  private _t(key: string, params?: Record<string, string>): string {
    return this._localize(
      `ui.panel.config.energy.${this.params.resource}.dialog.${key}` as LocalizeKeys,
      params
    );
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("params")) {
      this._init();
    }
  }

  private _init() {
    const params = this.params;
    this._error = undefined;
    this._saving = false;
    this._source = params.source
      ? { ...params.source }
      : emptyMeterEnergyPreference(params.resource);
    this._pickedDisplayUnit = getDisplayUnit(
      this._states,
      params.source?.stat_energy_from,
      params.source?.stat_energy_from
        ? params.statsMetadata?.[params.source.stat_energy_from]
        : undefined
    );
    this._costs = this._source.stat_cost
      ? "statistic"
      : this._source.entity_energy_price
        ? "entity"
        : typeof this._source.number_energy_price === "number"
          ? "number"
          : "no-costs";
    this._numberPriceText =
      typeof this._source.number_energy_price === "number"
        ? String(this._source.number_energy_price)
        : "";
    this._excludeList = params.sources
      .map((entry) => entry.stat_energy_from)
      .filter((id) => id !== this._source?.stat_energy_from);
    this._excludeListRate = params.sources
      .map((entry) => entry.stat_rate)
      .filter((id): id is string => !!id && id !== this._source?.stat_rate);
    this._initDirtyTracking(
      { type: "deep" },
      { source: this._source, costs: this._costs }
    );
    if (!params.source) {
      this._source = {
        ...this._source,
        ...preselectedStatistics(["stat_energy_from"]),
      };
      this._pickedDisplayUnit = getDisplayUnit(
        this._states,
        this._source.stat_energy_from,
        undefined
      );
      this._updateFormDirtyState();
    }
    this._loadUnits();
  }

  private async _loadUnits() {
    const resource = this.params.resource;
    const definition = this._definition;
    try {
      const [rateUnits, ...usageUnits] = await Promise.all([
        definition.rateUnitClass
          ? getSensorDeviceClassConvertibleUnits(
              this._api.callWS,
              definition.rateUnitClass
            )
          : { units: [] },
        ...definition.usageUnitClasses.map((unitClass) =>
          getSensorDeviceClassConvertibleUnits(
            this._api.callWS,
            getUnitClassDeviceClass(resource, unitClass)
          )
        ),
      ]);
      if (this.params.resource !== resource) {
        return;
      }
      this._rateUnits = rateUnits.units;
      this._units = Object.fromEntries(
        definition.usageUnitClasses.map((unitClass, index) => [
          unitClass,
          usageUnits[index].units,
        ])
      );
    } catch (err: unknown) {
      this._error = err instanceof Error ? err.message : String(err);
    }
  }

  protected get editorStatus(): EnergyEditorStatus {
    const source = this._source;
    return {
      dirty: this.isDirtyState,
      valid:
        !!(source?.stat_energy_from || this._integralUnits()) &&
        (this._costs !== "number" ||
          (typeof source?.number_energy_price === "number" &&
            Number.isFinite(source.number_energy_price))) &&
        (this._costs !== "entity" || !!source?.entity_energy_price) &&
        (this._costs !== "statistic" || !!source?.stat_cost),
      saving: this._saving,
    };
  }

  protected render() {
    if (!this._source) {
      return nothing;
    }

    const resource = this.params.resource;
    const definition = this._definition;
    const unitClasses = this._unitClasses;
    const pickableUnit = unitClasses
      .flatMap((unitClass) => this._units?.[unitClass] ?? [])
      .join(", ");
    const deviceClasses = unitClasses.flatMap(
      (unitClass) => definition.deviceClasses[unitClass] ?? []
    );
    const rateKey =
      definition.rateUnitClass === "power" ? "power" : "flow_rate";

    const labelStatistic =
      this._source.stat_energy_from || this._source.stat_rate;

    return html`
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
      <div class="group">
        <div class="group-header">
          <p>${this._t("paragraph")}</p>
          ${
            definition.usageUnitClasses.length > 1
              ? html`<p>${this._t("note_para")}</p>`
              : nothing
          }
        </div>
        <ha-statistic-picker
          .helpMissingEntityUrl=${energyStatisticHelpUrl}
          statistic-types="sum"
          .includeUnitClass=${unitClasses}
          .includeDeviceClass=${deviceClasses}
          .value=${this._source.stat_energy_from}
          .label=${this._t(`${resource}_usage`)}
          .excludeStatistics=${this._excludeList}
          @value-changed=${this._statisticChanged}
          .disabled=${this._saving}
          .helper=${this._t("entity_para", { unit: pickableUnit })}
        ></ha-statistic-picker>
        <ha-input
          .label=${this._t("display_name")}
          type="text"
          .disabled=${!labelStatistic || this._saving}
          .value=${this._source.name || ""}
          .placeholder=${
            labelStatistic
              ? getStatisticLabel(
                  this._states,
                  this._formatEntityName,
                  labelStatistic,
                  this.params.statsMetadata?.[labelStatistic]
                )
              : ""
          }
          @input=${this._nameChanged}
        >
        </ha-input>
      </div>

      ${
        definition.rateUnitClass
          ? html`<wa-divider></wa-divider>

              <ha-statistic-picker
                statistic-types="mean"
                .includeUnitClass=${[definition.rateUnitClass]}
                .value=${this._source.stat_rate}
                .label=${this._t(`${resource}_${rateKey}`)}
                .excludeStatistics=${this._excludeListRate}
                @value-changed=${this._rateStatisticChanged}
                .disabled=${this._saving}
                .invalid=${!!this._rateError()}
                .errorMessage=${this._rateError()}
                .helper=${this._t(`${rateKey}_para`, {
                  unit: this._rateUnits?.join(", ") || "",
                })}
              ></ha-statistic-picker>`
          : nothing
      }

      <wa-divider></wa-divider>

      <div class="group">
        <ha-select
          .label=${this._t("cost_tracking")}
          .helper=${this._t("cost_para")}
          .value=${this._costs}
          .options=${this._costOptions()}
          .disabled=${this._saving}
          @selected=${this._handleCostChanged}
        ></ha-select>
        ${this._renderCost()}
      </div>
    `;
  }

  private _costOptions(): HaSelectOption[] {
    // External statistics (from integrations) cannot use entity/number cost tracking
    const externalSource =
      !!this._source?.stat_energy_from &&
      isExternalStatistic(this._source.stat_energy_from);
    return [
      { value: "no-costs", label: this._t("no_cost") },
      { value: "statistic", label: this._t("cost_stat") },
      {
        value: "entity",
        label: this._t("cost_entity"),
        disabled: externalSource,
      },
      {
        value: "number",
        label: this._t("cost_number"),
        disabled: externalSource,
      },
    ];
  }

  private _pickedUnitClass(
    displayUnit: string | null | undefined
  ): EnergyUsageUnitClass | undefined {
    const usageUnitClasses = this._definition.usageUnitClasses;
    if (usageUnitClasses.length === 1) {
      return usageUnitClasses[0];
    }
    return displayUnit
      ? usageUnitClasses.find((unitClass) =>
          this._units?.[unitClass]?.includes(displayUnit)
        )
      : undefined;
  }

  private _renderCost() {
    const definition = this._definition;
    const currency = this._hassConfig.currency;
    const displayUnit = definition.priceUnit
      ? definition.priceUnit(this._hassConfig)
      : this._source!.stat_energy_from
        ? this._pickedDisplayUnit
        : this._integralTotalUnit();
    const unitPrice = displayUnit ? `${currency}/${displayUnit}` : undefined;

    switch (this._costs) {
      case "statistic":
        return html`<ha-statistic-picker
          .disabled=${this._saving}
          statistic-types="sum"
          .value=${this._source!.stat_cost ?? undefined}
          .label=${`${this._t("cost_stat_input")} (${currency})`}
          @value-changed=${this._priceStatChanged}
        ></ha-statistic-picker>`;
      case "entity": {
        const unitClass = this._pickedUnitClass(this._pickedDisplayUnit);
        return html`<ha-entity-picker
          .disabled=${this._saving}
          .includeDomains=${["sensor", "input_number"]}
          .value=${this._source!.entity_energy_price ?? undefined}
          .label=${this._t("cost_entity_input")}
          .helper=${
            unitClass
              ? html`<ha-markdown
                  .content=${this._t("cost_entity_helper", {
                    currency,
                    ...(definition.usageUnitClasses.length > 1
                      ? {
                          class: this._t(`cost_entity_helper_${unitClass}`),
                          unit1: PRICE_EXAMPLE_UNITS[unitClass][0],
                          unit2: PRICE_EXAMPLE_UNITS[unitClass][1],
                        }
                      : {}),
                  })}
                ></ha-markdown>`
              : nothing
          }
          @value-changed=${this._priceEntityChanged}
        ></ha-entity-picker>`;
      }
      case "number":
        return html`<ha-input
          .disabled=${this._saving}
          .label=${`${this._t("cost_number_input")}${
            unitPrice ? ` (${unitPrice})` : ""
          }`}
          step="any"
          type="number"
          required
          auto-validate
          .value=${this._numberPriceText}
          @input=${this._numberPriceChanged}
        >
          ${unitPrice ? html`<span slot="end">${unitPrice}</span>` : nothing}
        </ha-input>`;
      default:
        return nothing;
    }
  }

  private _handleCostChanged(ev: HaSelectSelectEvent) {
    this._costs = ev.detail.value as CostType;
    this._updateFormDirtyState();
  }

  private _numberPriceChanged(ev: HASSDomCurrentTargetEvent<HaInput>) {
    // Render the typed text so partial input such as "0." is not rewritten
    this._numberPriceText = ev.currentTarget.value ?? "";
    this._source = {
      ...this._source!,
      number_energy_price: this._numberPriceText
        ? parseFloat(this._numberPriceText)
        : null,
      entity_energy_price: null,
      stat_cost: null,
    };
    this._updateFormDirtyState();
  }

  private _priceStatChanged(ev: ValueChangedEvent<string>) {
    this._numberPriceText = "";
    this._source = {
      ...this._source!,
      entity_energy_price: null,
      number_energy_price: null,
      stat_cost: ev.detail.value,
    };
    this._updateFormDirtyState();
  }

  private _priceEntityChanged(ev: ValueChangedEvent<string>) {
    this._numberPriceText = "";
    this._source = {
      ...this._source!,
      entity_energy_price: ev.detail.value,
      number_energy_price: null,
      stat_cost: null,
    };
    this._updateFormDirtyState();
  }

  private _rateStatisticChanged(ev: ValueChangedEvent<string>) {
    this._source = {
      ...this._source!,
      stat_rate: ev.detail.value || undefined,
    };
    this._updateFormDirtyState();
  }

  private async _statisticChanged(ev: ValueChangedEvent<string>) {
    const statisticId = ev.detail.value;
    this._source = { ...this._source!, stat_energy_from: statisticId };
    if (
      statisticId &&
      isExternalStatistic(statisticId) &&
      this._costs !== "statistic"
    ) {
      this._costs = "no-costs";
    }
    this._updateFormDirtyState();
    if (!statisticId) {
      this._pickedDisplayUnit = undefined;
      return;
    }
    const params = this.params;
    const isCurrent = () =>
      this.params === params && this._source?.stat_energy_from === statisticId;
    try {
      const [metadata] = await getStatisticMetadata(this._api.callWS, [
        statisticId,
      ]);
      if (!isCurrent()) {
        return;
      }
      if (
        metadata &&
        isExternalStatistic(statisticId) &&
        params.statsMetadata &&
        !(statisticId in params.statsMetadata)
      ) {
        params.statsMetadata[statisticId] = metadata;
      }
      this._pickedDisplayUnit = getDisplayUnit(
        this._states,
        statisticId,
        metadata
      );
    } catch (err: unknown) {
      if (isCurrent()) {
        this._error = err instanceof Error ? err.message : String(err);
      }
    }
  }

  private _nameChanged(ev: HASSDomCurrentTargetEvent<HaInput>) {
    this._source = {
      ...this._source!,
      name: ev.currentTarget.value,
    };
    if (!this._source.name) {
      delete this._source.name;
    }
    this._updateFormDirtyState();
  }

  private _updateFormDirtyState(): void {
    this._updateDirtyState({ source: this._source!, costs: this._costs });
  }

  // A volume can be calculated from a flow rate, as long as the meters of the
  // resource don't measure another unit class
  private _integralUnits(): IntegralUnits | undefined {
    const volumeUnits = this._units?.volume;
    if (
      !this._source?.stat_rate ||
      this._definition.rateUnitClass !== "volume_flow_rate" ||
      !volumeUnits ||
      !this._unitClasses.includes("volume")
    ) {
      return undefined;
    }
    return integralUnits(this._rateUnit, volumeUnits);
  }

  private _rateError(): string | undefined {
    if (
      this._definition.rateUnitClass !== "volume_flow_rate" ||
      this._source?.stat_energy_from ||
      !this._source?.stat_rate ||
      !this._units ||
      this._integralUnits()
    ) {
      return undefined;
    }
    return this._t(
      this._unitClasses.includes("volume")
        ? "flow_rate_no_volume"
        : "flow_rate_energy_sources"
    );
  }

  private _integralTotalUnit(): string | undefined {
    const units = this._integralUnits();
    if (!units) {
      return undefined;
    }
    const statRate = this._source!.stat_rate!;
    // A reused helper can display another unit than a new one would
    const existing = findIntegral(
      this._states,
      this._entities,
      statRate,
      getUnitClassDeviceClass(
        this.params.resource,
        "volume"
      ) as IntegralDeviceClass,
      this._excludeList
    );
    return existing
      ? getDisplayUnit(this._states, existing, undefined) || undefined
      : integralTotalUnit(this._rateUnit!, units);
  }

  public async save(): Promise<boolean> {
    // The editor can be replaced while saving, but a created helper must still
    // be saved with the submitted source
    const params = this.params;
    if (!this.editorStatus.valid || this._saving) {
      return false;
    }
    const costs = this._costs;
    let source = this._source!;
    const isCurrent = () => this.params === params && this.isConnected;
    this._error = undefined;
    this._saving = true;
    try {
      if (!source.stat_energy_from) {
        const statEnergyFrom = await this._usageFromRate(source);
        if (!statEnergyFrom) {
          return false;
        }
        source = { ...source, stat_energy_from: statEnergyFrom };
        if (isCurrent()) {
          this._pickedDisplayUnit = this._integralTotalUnit();
          // Keep edits made meanwhile, only fill in the new sensor
          this._source = { ...this._source!, stat_energy_from: statEnergyFrom };
          this._updateFormDirtyState();
        }
      }
      source = {
        ...source,
        entity_energy_price:
          costs === "entity" ? source.entity_energy_price : null,
        number_energy_price:
          costs === "number" ? source.number_energy_price : null,
        stat_cost: costs === "statistic" ? source.stat_cost : null,
      };
      await params.saveCallback(source);
      if (isCurrent()) {
        this._markDirtyStateClean();
      }
      return true;
    } catch (err: unknown) {
      if (isCurrent()) {
        this._error = err instanceof Error ? err.message : String(err);
      }
      return false;
    } finally {
      if (isCurrent()) {
        this._saving = false;
      }
    }
  }

  private async _usageFromRate(
    draft: MeterSourceTypeEnergyPreference
  ): Promise<string | undefined> {
    const statRate = draft.stat_rate!;
    const units = this._integralUnits();
    if (!units) {
      return undefined;
    }
    const resource = this.params.resource;
    const deviceClass = getUnitClassDeviceClass(
      resource,
      "volume"
    ) as IntegralDeviceClass;
    const sensors = await confirmIntegrals(this, {
      api: this._api,
      localize: this._localize,
      formatEntityName: this._formatEntityName,
      deviceClass,
      states: this._states,
      entities: this._entities,
      requests: [
        {
          rate: statRate,
          units,
          name: this._localize(
            `ui.panel.config.energy.integral.${deviceClass}.sensor_name` as LocalizeKeys,
            {
              name: computeEnergyLabel(
                this._states,
                this._formatEntityName,
                statRate,
                this.params.statsMetadata?.[statRate],
                draft.name
              ),
            }
          ),
        },
      ],
      intro: this._t(`${resource}_sensor_needed`),
      exclude: this._excludeList,
      statsMetadata: this.params.statsMetadata,
    });
    return sensors?.[0];
  }

  static get styles(): CSSResultGroup {
    return energyEditorStyles;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-energy-resource-source-editor": HaEnergyResourceSourceEditor;
  }
}
