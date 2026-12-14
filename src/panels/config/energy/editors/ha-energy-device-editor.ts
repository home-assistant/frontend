import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/entity/ha-statistic-picker";
import "../../../../components/ha-alert";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import type { DeviceConsumptionEnergyPreference } from "../../../../data/energy";
import type {
  EnergyResourceDefinition,
  EnergyUsageUnitClass,
} from "../../../../data/energy-resources";
import {
  ENERGY_RESOURCE_MAP,
  getUnitClassDeviceClass,
} from "../../../../data/energy-resources";
import {
  computeAmbiguousEnergyDevices,
  computeEnergyLabel,
  energyStatisticHelpUrl,
} from "../../../../data/energy";
import {
  getStatisticMetadata,
  isExternalStatistic,
} from "../../../../data/recorder";
import { getSensorDeviceClassConvertibleUnits } from "../../../../data/sensor";
import {
  apiContext,
  entitiesContext,
  formattersContext,
  statesContext,
} from "../../../../data/context";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  ValueChangedEvent,
} from "../../../../types";
import type {
  IntegralDeviceClass,
  IntegralUnits,
} from "../dialogs/energy-integral";
import { confirmIntegrals, integralUnits } from "../dialogs/energy-integral";
import "../dialogs/ha-energy-upstream-device-picker";
import type {
  EnergyDeviceEditorParams,
  EnergyEditorStatus,
} from "./energy-editor";
import {
  deviceTranslationPrefix,
  EnergyEditorMixin,
  energyEditorStyles,
  preselectedStatistics,
} from "./energy-editor";

// Without a consumption sensor, saving offers to create one from the rate sensor
type DeviceConsumptionDraft = Partial<DeviceConsumptionEnergyPreference>;

@customElement("ha-energy-device-editor")
export class HaEnergyDeviceEditor extends EnergyEditorMixin(
  DirtyStateProviderMixin<DeviceConsumptionDraft | null>()(LitElement)
) {
  @property({ attribute: false }) public params!: EnergyDeviceEditorParams;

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
    transformer: function (this: HaEnergyDeviceEditor, states) {
      const statRate = this._device?.stat_rate;
      return statRate
        ? states?.[statRate]?.attributes.unit_of_measurement
        : undefined;
    },
    watch: ["_device"],
  })
  private _rateUnit?: string;

  @state() private _device?: DeviceConsumptionDraft;

  @state() private _units?: Partial<Record<EnergyUsageUnitClass, string[]>>;

  @state() private _rateUnits?: string[];

  @state() private _error?: string;

  @state() private _saving = false;

  private _excludeList?: string[];

  private _excludeListRate?: string[];

  private _possibleParents: DeviceConsumptionEnergyPreference[] = [];

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("params")) {
      this._init();
    }
  }

  private _init() {
    const params = this.params;
    this._device = params.device;
    this._error = undefined;
    this._saving = false;
    this._computePossibleParents();
    this._excludeList = params.device_consumptions
      .map((entry) => entry.stat_consumption)
      .filter((id) => id !== this._device?.stat_consumption);
    this._excludeListRate = params.device_consumptions
      .map((entry) => entry.stat_rate)
      .filter((id) => id && id !== this._device?.stat_rate) as string[];
    this._initDirtyTracking({ type: "deep" }, this._device ?? null);
    const { stat_consumption } = params.device
      ? {}
      : preselectedStatistics(["stat_consumption"]);
    if (stat_consumption) {
      this._device = { resource: params.resource, stat_consumption };
      this._computePossibleParents();
      this._updateDirtyState(this._device);
    }
    this._loadUnits();
  }

  private get _definition(): EnergyResourceDefinition {
    return ENERGY_RESOURCE_MAP[this.params.resource];
  }

  private get _unitClasses(): EnergyUsageUnitClass[] {
    return this.params.allowedUnitClass
      ? [this.params.allowedUnitClass]
      : this._definition.usageUnitClasses;
  }

  // Device classes tell apart resources whose unit classes overlap
  private get _deviceClasses(): string[] | undefined {
    const definition = this._definition;
    return definition.usageUnitClasses.length > 1
      ? this._unitClasses.flatMap(
          (unitClass) => definition.deviceClasses[unitClass] ?? []
        )
      : undefined;
  }

  // The unit class a consumption sensor created from the rate sensor has
  private get _integralUnitClass(): EnergyUsageUnitClass | undefined {
    switch (this._definition.rateUnitClass) {
      case "power":
        return "energy";
      case "volume_flow_rate":
        return "volume";
      default:
        return undefined;
    }
  }

  private get _integralDeviceClass(): IntegralDeviceClass {
    return getUnitClassDeviceClass(
      this.params.resource,
      this._integralUnitClass!
    ) as IntegralDeviceClass;
  }

  private _t(key: string, params?: Record<string, string>): string {
    return this._localize(
      `ui.panel.config.energy.${deviceTranslationPrefix(this.params.resource)}.dialog.${key}` as LocalizeKeys,
      params
    );
  }

  private async _loadUnits() {
    const resource = this.params.resource;
    const definition = this._definition;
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
  }

  // Label the device would get without a display name, so the placeholder
  // matches the device list and the charts.
  private _namePlaceholder(): string {
    const device = this._device;
    if (!device) {
      return "";
    }
    const statisticId = device.stat_consumption ?? device.stat_rate;
    if (!statisticId) {
      return "";
    }
    // Saving a draft without a consumption statistic creates the helper the
    // device will be labelled by, so there is no entity to tell it apart yet.
    if (!device.stat_consumption) {
      return computeEnergyLabel(
        this._states,
        this._formatEntityName,
        statisticId,
        this.params.statsMetadata?.[statisticId]
      );
    }
    // The saved entry of the device being edited is replaced by the draft
    // without a display name, which is what the placeholder stands for. The
    // draft may point at another statistic by now, so match the saved one.
    const edited = this.params.device?.stat_consumption;
    const devices = [
      ...this.params.device_consumptions.filter(
        (other) => other.stat_consumption !== edited
      ),
      { ...device, name: undefined },
    ];

    return computeEnergyLabel(
      this._states,
      this._formatEntityName,
      statisticId,
      this.params.statsMetadata?.[statisticId],
      undefined,
      computeAmbiguousEnergyDevices(
        this._states,
        this._formatEntityName,
        devices
      ).has(statisticId)
    );
  }

  private _computePossibleParents() {
    if (!this._device) {
      this._possibleParents = [];
      return;
    }
    const children: string[] = [];
    const devices = this.params.device_consumptions;
    function getChildren(stat) {
      devices.forEach((d) => {
        if (d.included_in_stat === stat) {
          children.push(d.stat_consumption);
          getChildren(d.stat_consumption);
        }
      });
    }
    // Saving without an energy sensor can reuse the original one
    const stat =
      this._device.stat_consumption ?? this.params.device?.stat_consumption;
    if (stat) {
      getChildren(stat);
    }
    this._possibleParents = this.params.device_consumptions.filter(
      (d) =>
        d.stat_consumption !== this._device!.stat_consumption &&
        d.stat_consumption !== this.params.device?.stat_consumption &&
        !children.includes(d.stat_consumption)
    );
  }

  protected get editorStatus(): EnergyEditorStatus {
    return {
      dirty: this.isDirtyState,
      valid: !!(this._device?.stat_consumption || this._integralUnits()),
      saving: this._saving,
    };
  }

  protected render() {
    const resource = this.params.resource;
    const definition = this._definition;
    const pickableUnit = this._unitClasses
      .flatMap((unitClass) => this._units?.[unitClass] ?? [])
      .join(", ");
    // Electricity and heat name their meters after energy and power
    const usageKey =
      definition.usageUnitClasses.length === 1 &&
      definition.usageUnitClasses[0] === "energy"
        ? "device_consumption_energy"
        : `device_consumption_${resource}`;
    const rateKey =
      definition.rateUnitClass === "power"
        ? "device_consumption_power"
        : `device_consumption_${resource}_flow_rate`;

    return html`
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
      <div class="group">
        <ha-statistic-picker
          .helpMissingEntityUrl=${energyStatisticHelpUrl}
          .includeUnitClass=${this._unitClasses}
          .includeDeviceClass=${this._deviceClasses}
          .value=${this._device?.stat_consumption}
          .label=${this._t(usageKey)}
          .excludeStatistics=${this._excludeList}
          @value-changed=${this._statisticChanged}
          .disabled=${this._saving}
          .helper=${this._t("selected_stat_intro", { unit: pickableUnit })}
        ></ha-statistic-picker>
        <ha-input
          .label=${this._t("display_name")}
          .disabled=${!this._device || this._saving}
          .value=${this._device?.name || ""}
          .placeholder=${this._namePlaceholder()}
          @input=${this._nameChanged}
        >
        </ha-input>
      </div>

      <wa-divider></wa-divider>

      ${
        definition.rateUnitClass
          ? html`<ha-statistic-picker
                .includeUnitClass=${[definition.rateUnitClass]}
                .value=${this._device?.stat_rate}
                .label=${this._t(rateKey)}
                .excludeStatistics=${this._excludeListRate}
                @value-changed=${this._rateStatisticChanged}
                .disabled=${this._saving}
                .invalid=${!!this._rateError()}
                .errorMessage=${this._rateError()}
                .helper=${this._t("selected_stat_intro", {
                  unit: this._rateUnits?.join(", ") || "",
                })}
              ></ha-statistic-picker>

              <wa-divider></wa-divider>`
          : nothing
      }

      <ha-energy-upstream-device-picker
        .label=${this._t("included_in_device")}
        .helper=${this._t("included_in_device_helper")}
        .value=${this._device?.included_in_stat}
        .possibleParents=${this._possibleParents}
        .devices=${this.params.device_consumptions}
        .statsMetadata=${this.params.statsMetadata}
        .emptyLabel=${this._t("no_upstream_devices")}
        .disabled=${!this._device || this._saving}
        @value-changed=${this._parentChanged}
      ></ha-energy-upstream-device-picker>
    `;
  }

  private async _statisticChanged(ev: ValueChangedEvent<string>) {
    const device: DeviceConsumptionDraft = {
      ...this._device,
      resource: this.params.resource,
    };
    if (ev.detail.value) {
      device.stat_consumption = ev.detail.value;
    } else {
      delete device.stat_consumption;
    }
    this._device =
      device.stat_consumption || device.stat_rate ? device : undefined;
    this._computePossibleParents();
    // The new energy sensor can rule out the picked upstream device
    if (
      device.included_in_stat &&
      !this._possibleParents.some(
        (parent) => parent.stat_consumption === device.included_in_stat
      )
    ) {
      delete device.included_in_stat;
    }
    this._updateDirtyState(this._device ?? null);

    if (
      ev.detail.value &&
      isExternalStatistic(ev.detail.value) &&
      this.params.statsMetadata &&
      !(ev.detail.value in this.params.statsMetadata)
    ) {
      const [metadata] = await getStatisticMetadata(this._api.callWS, [
        ev.detail.value,
      ]);
      if (metadata) {
        this.params.statsMetadata[ev.detail.value] = metadata;
        this.requestUpdate();
      }
    }
  }

  private _rateStatisticChanged(ev: ValueChangedEvent<string>) {
    const newDevice: DeviceConsumptionDraft = {
      ...this._device,
      resource: this.params.resource,
      stat_rate: ev.detail.value,
    };
    if (!newDevice.stat_rate) {
      delete newDevice.stat_rate;
    }
    this._device =
      newDevice.stat_consumption || newDevice.stat_rate ? newDevice : undefined;
    this._computePossibleParents();
    this._updateDirtyState(this._device ?? null);
  }

  private _nameChanged(ev: InputEvent) {
    const newDevice: DeviceConsumptionDraft = {
      ...this._device!,
      name: (ev.target as HaInput).value,
    };
    if (!newDevice.name) {
      delete newDevice.name;
    }
    this._device = newDevice;
    this._updateDirtyState(this._device);
  }

  private _parentChanged(ev: ValueChangedEvent<string>) {
    const newDevice: DeviceConsumptionDraft = {
      ...this._device!,
      included_in_stat: ev.detail.value,
    };
    if (!newDevice.included_in_stat) {
      delete newDevice.included_in_stat;
    }
    this._device = newDevice;
    this._updateDirtyState(this._device);
  }

  private _integralUnits(): IntegralUnits | undefined {
    const unitClass = this._integralUnitClass;
    const units = unitClass && this._units?.[unitClass];
    if (
      !this._device?.stat_rate ||
      !units ||
      !this._unitClasses.includes(unitClass)
    ) {
      return undefined;
    }
    return integralUnits(this._rateUnit, units);
  }

  private _rateError(): string | undefined {
    if (
      this._definition.rateUnitClass !== "volume_flow_rate" ||
      this._device?.stat_consumption ||
      !this._device?.stat_rate ||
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

  public async save(): Promise<boolean> {
    // The editor can be replaced while saving, but a created helper must still
    // be saved with the submitted device
    const params = this.params;
    const draft = this._device!;
    const isCurrent = () => this.params === params && this.isConnected;
    this._error = undefined;
    this._saving = true;
    try {
      const statConsumption =
        draft.stat_consumption ?? (await this._usageFromRate(draft));
      if (!statConsumption) {
        return false;
      }
      const device = {
        ...draft,
        resource: params.resource,
        stat_consumption: statConsumption,
      };
      if (isCurrent()) {
        this._device = device;
        this._updateDirtyState(device);
      }
      await params.saveCallback(device);
      if (isCurrent()) {
        this._markDirtyStateClean();
      }
      return true;
    } catch (err: any) {
      if (isCurrent()) {
        this._error = err.message;
      }
      return false;
    } finally {
      if (isCurrent()) {
        this._saving = false;
      }
    }
  }

  private async _usageFromRate(
    draft: DeviceConsumptionDraft
  ): Promise<string | undefined> {
    const statRate = draft.stat_rate!;
    const units = this._integralUnits();
    if (!units) {
      return undefined;
    }
    const deviceClass = this._integralDeviceClass;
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
            `ui.panel.config.energy.integral.${deviceClass}.sensor_name`,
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
      intro: this._t(`${deviceClass}_sensor_needed`),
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
    "ha-energy-device-editor": HaEnergyDeviceEditor;
  }
}
