import type { LitElement, PropertyValues } from "lit";
import { css } from "lit";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { energyEditorQueryParamConfig } from "../../../../common/url/energy-editor-query-params";
import { decodeQueryParams } from "../../../../common/url/query-params";
import { shallowEqual } from "../../../../common/util/shallow-equal";
import type {
  BatterySourceTypeEnergyPreference,
  DeviceConsumptionEnergyPreference,
  EnergyGasUnitClass,
  EnergyInfo,
  FixedCostEnergyPreference,
  FixedCostType,
  GasSourceTypeEnergyPreference,
  HeatSourceTypeEnergyPreference,
  GridSourceTypeEnergyPreference,
  HomeSourceTypeEnergyPreference,
  SolarSourceTypeEnergyPreference,
  WaterGasResource,
  WaterSourceTypeEnergyPreference,
} from "../../../../data/energy";
import type { StatisticsMetaData } from "../../../../data/recorder";
import type { Constructor } from "../../../../types";

export interface EnergyGridSourceEditorParams {
  source?: GridSourceTypeEnergyPreference;
  grid_sources: GridSourceTypeEnergyPreference[];
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (source: GridSourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergySolarSourceEditorParams {
  info: EnergyInfo;
  source?: SolarSourceTypeEnergyPreference;
  solar_sources: SolarSourceTypeEnergyPreference[];
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (source: SolarSourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergyHomeSourceEditorParams {
  source?: HomeSourceTypeEnergyPreference;
  saveCallback: (source: HomeSourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergyBatterySourceEditorParams {
  source?: BatterySourceTypeEnergyPreference;
  battery_sources: BatterySourceTypeEnergyPreference[];
  /** The sources a battery measured per direction charges from or discharges to */
  has_grid_import: boolean;
  has_grid_export: boolean;
  has_solar: boolean;
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (source: BatterySourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergyGasSourceEditorParams {
  source?: GasSourceTypeEnergyPreference;
  allowedGasUnitClass?: EnergyGasUnitClass;
  gas_sources: GasSourceTypeEnergyPreference[];
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (source: GasSourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergyHeatSourceEditorParams {
  source?: HeatSourceTypeEnergyPreference;
  heat_sources: HeatSourceTypeEnergyPreference[];
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (source: HeatSourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergyWaterSourceEditorParams {
  source?: WaterSourceTypeEnergyPreference;
  water_sources: WaterSourceTypeEnergyPreference[];
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (source: WaterSourceTypeEnergyPreference) => Promise<void>;
}

export interface EnergyDeviceEditorParams {
  /** Unset for electrical devices */
  resource?: "heat";
  device?: DeviceConsumptionEnergyPreference;
  device_consumptions: DeviceConsumptionEnergyPreference[];
  statsMetadata?: Record<string, StatisticsMetaData>;
  saveCallback: (device: DeviceConsumptionEnergyPreference) => Promise<void>;
}

export interface EnergyWaterGasHeatDeviceEditorParams extends Omit<
  EnergyDeviceEditorParams,
  "resource"
> {
  resource: WaterGasResource;
  allowedUnitClass?: EnergyGasUnitClass;
}

export interface EnergyFixedCostEditorParams {
  cost?: FixedCostEnergyPreference;
  type: FixedCostType;
  saveCallback: (cost: FixedCostEnergyPreference) => Promise<void>;
}

export type EnergyEditorConfig =
  | { kind: "grid"; params: EnergyGridSourceEditorParams }
  | { kind: "solar"; params: EnergySolarSourceEditorParams }
  | { kind: "home"; params: EnergyHomeSourceEditorParams }
  | { kind: "battery"; params: EnergyBatterySourceEditorParams }
  | { kind: "device"; params: EnergyDeviceEditorParams }
  | { kind: "gas"; params: EnergyGasSourceEditorParams }
  | { kind: "heat"; params: EnergyHeatSourceEditorParams }
  | { kind: "water"; params: EnergyWaterSourceEditorParams }
  | {
      kind: "water_gas_heat_device";
      params: EnergyWaterGasHeatDeviceEditorParams;
    }
  | { kind: "fixed_cost"; params: EnergyFixedCostEditorParams };

type PreselectedStatistic =
  (typeof energyEditorQueryParamConfig)["string"][number];

/**
 * The statistics of a new item that the page URL preselects, like an energy
 * meter suggestion does. Editors apply them after `_initDirtyTracking`, so
 * the item can be saved right away.
 */
export const preselectedStatistics = <K extends PreselectedStatistic>(
  keys: readonly K[]
) => decodeQueryParams(location.search, { string: keys });

export interface EnergyEditorStatus {
  /** Whether there are changes to save */
  dirty: boolean;
  /** Whether the changes can be saved */
  valid: boolean;
  saving: boolean;
}

export interface EnergyEditorElement extends HTMLElement {
  save(): Promise<boolean>;
}

declare global {
  interface HASSDomEvents {
    "energy-editor-status-changed": EnergyEditorStatus;
  }
}

/**
 * Lets the dialog or page hosting an energy editor render its save button.
 */
export const EnergyEditorMixin = <T extends Constructor<LitElement>>(
  superClass: T
) =>
  class extends superClass {
    private _reportedStatus?: EnergyEditorStatus;

    protected get editorStatus(): EnergyEditorStatus {
      throw new Error("Not implemented");
    }

    public save(): Promise<boolean> {
      throw new Error("Not implemented");
    }

    protected updated(changedProps: PropertyValues) {
      super.updated(changedProps);
      const status = this.editorStatus;
      if (
        !this._reportedStatus ||
        !shallowEqual(status, this._reportedStatus)
      ) {
        this._reportedStatus = status;
        fireEvent(this, "energy-editor-status-changed", status);
      }
    }
  };

export const energyEditorStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--ha-space-4);
  }
  ha-alert,
  ha-statistic-picker,
  ha-entity-picker,
  ha-select,
  ha-input {
    display: block;
  }
  ha-input {
    --ha-input-padding-bottom: 0;
  }
  wa-divider {
    --spacing: 0;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--ha-space-4);
  }
  .group-header {
    display: flex;
    flex-direction: column;
    gap: var(--ha-space-1);
  }
  .group-header h3 {
    margin: 0;
    font-size: var(--ha-font-size-l);
    font-weight: var(--ha-font-weight-medium);
    line-height: var(--ha-line-height-condensed);
  }
  .group-header p {
    margin: 0;
    color: var(--secondary-text-color);
  }
`;
