import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import { mdiContentCopy, mdiRestore } from "@mdi/js";
import type {
  Connection,
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { live } from "lit/directives/live";
import { until } from "lit/directives/until";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../../common/entity/compute_device_name";
import { computeEntityEntryName } from "../../../common/entity/compute_entity_name_display";
import { computeDomain } from "../../../common/entity/compute_domain";
import { computeObjectId } from "../../../common/entity/compute_object_id";
import { supportsFeature } from "../../../common/entity/supports-feature";
import { formatNumber } from "../../../common/number/format_number";
import { stringCompare } from "../../../common/string/compare";
import { autoCaseNoun } from "../../../common/translations/auto_case_noun";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../common/translations/localize";
import { copyToClipboard } from "../../../common/util/copy-clipboard";
import "../../../components/entity/ha-entity-picker";
import "../../../components/ha-alert";
import "../../../components/ha-area-picker";
import "../../../components/ha-color-picker";
import "../../../components/ha-domain-icon";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon";
import "../../../components/ha-icon-button";
import "../../../components/ha-icon-picker";
import "../../../components/ha-labels-picker";
import "../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../components/ha-select";
import "../../../components/ha-state-icon";
import "../../../components/ha-switch";
import type { HaSwitch } from "../../../components/ha-switch";
import "../../../components/input/ha-input";
import "../../../components/item/ha-list-item-button";
import "../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../components/item/ha-list-item-switch";
import "../../../components/item/ha-row-item";
import "../../../components/list/ha-list-base";
import {
  CAMERA_ORIENTATIONS,
  CameraEntityFeature,
  type CameraPreferences,
  fetchCameraCapabilities,
  fetchCameraPrefs,
  STREAM_TYPE_HLS,
  updateCameraPrefs,
} from "../../../data/camera";
import type { CoverOpeningDirection } from "../../../data/cover";
import type { ConfigEntry } from "../../../data/config_entries";
import { deleteConfigEntry } from "../../../data/config_entries";
import {
  createConfigFlow,
  handleConfigFlowStep,
} from "../../../data/config_flow";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../data/context";
import {
  dirtyStateContext,
  type DirtyStateContext,
} from "../../../data/context/dirty-state";
import type { DataEntryFlowStepCreateEntry } from "../../../data/data_entry_flow";
import type { DeviceRegistryEntry } from "../../../data/device/device_registry";
import { updateDeviceRegistryEntry } from "../../../data/device/device_registry";
import type {
  AlarmControlPanelEntityOptions,
  CalendarEntityOptions,
  DeviceTrackerEntityOptions,
  EntityRegistryEntry,
  EntityRegistryEntryUpdateParams,
  ExtEntityRegistryEntry,
  LockEntityOptions,
  SensorEntityOptions,
} from "../../../data/entity/entity_registry";
import {
  getAutomaticEntityIds,
  subscribeEntityRegistry,
  updateEntityRegistryEntry,
} from "../../../data/entity/entity_registry";
import { entityIcon, entryIcon } from "../../../data/icons";
import {
  domainToName,
  fetchIntegrationManifest,
} from "../../../data/integration";
import { getNumberDeviceClassConvertibleUnits } from "../../../data/number";
import {
  createOptionsFlow,
  handleOptionsFlowStep,
} from "../../../data/options_flow";
import {
  getSensorDeviceClassConvertibleUnits,
  isNumericSensorDeviceClass,
} from "../../../data/sensor";
import { VacuumEntityFeature } from "../../../data/vacuum";
import type { WeatherUnits } from "../../../data/weather";
import { getWeatherConvertibleUnits } from "../../../data/weather";
import { showOptionsFlowDialog } from "../../../dialogs/config-flow/show-dialog-options-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { showVacuumSegmentMappingView } from "../../../dialogs/more-info/components/vacuum/show-view-vacuum-segment-mapping";
import { showVoiceAssistantsView } from "../../../dialogs/more-info/components/voice/show-view-voice-assistants";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant } from "../../../types";
import { showToast } from "../../../util/toast";
import { showDeviceRegistryDetailDialog } from "../devices/device-registry-detail/show-dialog-device-registry-detail";

export const OVERRIDE_DEVICE_CLASSES = {
  cover: [
    [
      "awning",
      "blind",
      "curtain",
      "damper",
      "door",
      "garage",
      "gate",
      "shade",
      "shutter",
      "window",
    ],
  ],
  binary_sensor: [
    ["lock"], // Lock
    ["window", "door", "garage_door", "opening"], // Door
    ["battery", "battery_charging"], // Battery
    ["cold", "gas", "heat"], // Climate
    ["running", "motion", "moving", "occupancy", "presence", "vibration"], // Presence
    ["power", "plug", "light"], // Power
    [
      "smoke",
      "safety",
      "glass_break",
      "sound",
      "problem",
      "tamper",
      "carbon_monoxide",
      "moisture",
    ], // Alarm
    ["connectivity"], // Connectivity
    ["update"], // Update
  ],
};

const SWITCH_AS_DOMAINS = ["cover", "fan", "light", "lock", "siren", "valve"];
const SWITCH_AS_DOMAINS_INVERT = ["cover", "lock", "valve"];

const PRECISIONS = [0, 1, 2, 3, 4, 5, 6];

const DEFAULT_DEVICE_CLASS = "default";

const DEFAULT_OPENING_DIRECTION = "default";

// Covers that the more-info dialog draws opening to a side
const SIDEWAYS_COVER_DEVICE_CLASSES = ["curtain", "gate"];

const DEVICE_CLASS_ICON_STATES: Record<string, string> = {
  cover: "open",
  binary_sensor: "on",
};

const SCANNER_SOURCE_TYPES = ["router", "bluetooth", "bluetooth_le"];

const ZONE_DOMAINS = ["zone"];

export interface EntitySettingsState {
  name: string | null;
  icon: string | null;
  entityId: string;
  areaId: string | null;
  labels: string[];
  deviceClass: string | null;
  disabledBy: EntityRegistryEntry["disabled_by"];
  hiddenBy: EntityRegistryEntry["hidden_by"];
  unitOfMeasurement: string | null | undefined;
  precision: number | null | undefined;
  defaultCode: string | null | undefined;
  calendarColor: string | null;
  precipitationUnit: string | null | undefined;
  pressureUnit: string | null | undefined;
  temperatureUnit: string | null | undefined;
  visibilityUnit: string | null | undefined;
  windSpeedUnit: string | null | undefined;
  switchAsDomain: string;
  switchAsInvert: boolean;
  openingDirection: CoverOpeningDirection | null;
}

interface DeviceClassOption {
  value: string;
  deviceClass?: string;
  label: string;
}

interface DeviceClassOptions {
  defaultOption: DeviceClassOption;
  related: DeviceClassOption[];
  others: DeviceClassOption[];
}

const computeDeviceClassOptions = (
  domain: string,
  originalDeviceClass: string | undefined,
  localize: LocalizeFunc,
  language: string
): DeviceClassOptions => {
  const deviceClassLabel = (deviceClass: string) =>
    localize(
      `ui.dialogs.entity_registry.editor.device_classes.${domain}.${deviceClass}`
    );

  const toSortedOptions = (deviceClasses: string[]): DeviceClassOption[] =>
    deviceClasses
      .map((deviceClass) => ({
        value: deviceClass,
        deviceClass,
        label: deviceClassLabel(deviceClass),
      }))
      .sort((a, b) => stringCompare(a.label, b.label, language));

  const related: string[] = [];
  const others: string[] = [];
  const groups: string[][] = OVERRIDE_DEVICE_CLASSES[domain];
  for (const group of groups) {
    if (originalDeviceClass && group.includes(originalDeviceClass)) {
      related.push(...group);
    } else {
      others.push(...group);
    }
  }

  const defaultType = originalDeviceClass
    ? deviceClassLabel(originalDeviceClass)
    : domainToName(localize, domain);

  return {
    defaultOption: {
      value: DEFAULT_DEVICE_CLASS,
      deviceClass: originalDeviceClass,
      label: localize("ui.dialogs.entity_registry.editor.type_default", {
        type: defaultType,
      }),
    },
    related: toSortedOptions(related),
    others: toSortedOptions(others),
  };
};

@customElement("entity-registry-settings-editor")
export class EntityRegistrySettingsEditor extends LitElement {
  @property({ type: Object }) public entry!: ExtEntityRegistryEntry;

  @property({ type: Boolean, attribute: "hide-name" }) public hideName = false;

  @property({ type: Boolean, attribute: "hide-icon" }) public hideIcon = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ attribute: false }) public helperConfigEntry?: ConfigEntry;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _hassConfig!: HomeAssistant["config"];

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection!: Connection;

  // For willUpdate, which runs before _stateObj follows a new entry
  private _allStates?: HassEntityStates;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: EntityRegistrySettingsEditor, states) {
      this._allStates = states ?? undefined;
      return this.entry ? states?.[this.entry.entity_id] : undefined;
    },
    watch: ["entry"],
  })
  private _stateObj?: HassEntityState;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: dirtyStateContext, subscribe: true })
  @state()
  private _dirtyState?: DirtyStateContext<
    EntitySettingsState,
    "entity-registry"
  >;

  @state() private _name!: string;

  @state() private _isMainEntity = false;

  @state() private _icon!: string;

  @state() private _entityId!: EntitySettingsState["entityId"];

  @state() private _deviceClass: EntitySettingsState["deviceClass"] = null;

  @state() private _switchAsDomain: EntitySettingsState["switchAsDomain"] =
    "switch";

  @state() private _switchAsInvert: EntitySettingsState["switchAsInvert"] =
    false;

  @state()
  private _openingDirection: EntitySettingsState["openingDirection"] = null;

  @state() private _areaId?: string | null;

  @state() private _labels?: string[] | null;

  @state() private _disabledBy!: EntitySettingsState["disabledBy"];

  @state() private _hiddenBy!: EntitySettingsState["hiddenBy"];

  @state() private _device?: DeviceRegistryEntry;

  @state()
  private _unit_of_measurement?: EntitySettingsState["unitOfMeasurement"];

  @state() private _precision?: EntitySettingsState["precision"];

  @state()
  private _precipitation_unit?: EntitySettingsState["precipitationUnit"];

  @state() private _pressure_unit?: EntitySettingsState["pressureUnit"];

  @state()
  private _temperature_unit?: EntitySettingsState["temperatureUnit"];

  @state() private _visibility_unit?: EntitySettingsState["visibilityUnit"];

  @state() private _wind_speed_unit?: EntitySettingsState["windSpeedUnit"];

  @state() private _cameraPrefs?: CameraPreferences;

  @state() private _numberDeviceClassConvertibleUnits?: string[];

  @state() private _sensorDeviceClassConvertibleUnits?: string[];

  @state() private _weatherConvertibleUnits?: WeatherUnits;

  @state() private _defaultCode?: EntitySettingsState["defaultCode"];

  @state() private _calendarColor?: EntitySettingsState["calendarColor"];

  @state() private _associatedZone?: string;

  @state() private _noDeviceArea?: boolean;

  @state() private _mainEntityWithOwnArea = false;

  private _origEntityId!: string;

  protected willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    this._device = this.entry.device_id
      ? this._registries.devices?.[this.entry.device_id]
      : undefined;
    if (
      !changedProperties.has("entry") ||
      changedProperties.get("entry")?.id === this.entry.id
    ) {
      return;
    }

    this._name = this.entry.name || this._originalName;
    this._isMainEntity = !!this._device && !this._entryName;
    this._icon = this.entry.icon || "";
    this._deviceClass = this.entry.device_class ?? null;
    this._origEntityId = this.entry.entity_id;
    this._areaId = this.entry.area_id;
    this._mainEntityWithOwnArea = this._isMainEntity && !!this.entry.area_id;
    this._labels = this.entry.labels;
    this._entityId = this.entry.entity_id;
    this._disabledBy = this.entry.disabled_by;
    this._hiddenBy = this.entry.hidden_by;
    this._switchAsInvert = this.entry.options?.switch_as_x?.invert === true;

    const domain = computeDomain(this.entry.entity_id);

    const stateObj: HassEntityState | undefined =
      this._allStates?.[this.entry.entity_id];

    if (domain === "camera" && isComponentLoaded(this._hassConfig, "stream")) {
      if (stateObj && supportsFeature(stateObj, CameraEntityFeature.STREAM)) {
        this._fetchCameraPrefs();
      }
    }

    if (domain === "number" || domain === "sensor") {
      this._unit_of_measurement = stateObj?.attributes?.unit_of_measurement;
    }

    if (domain === "sensor") {
      this._precision = this.entry.options?.sensor?.display_precision;
    }

    if (domain === "lock") {
      this._defaultCode = this.entry.options?.lock?.default_code;
    }

    if (domain === "alarm_control_panel") {
      this._defaultCode = this.entry.options?.alarm_control_panel?.default_code;
    }

    if (domain === "calendar") {
      this._calendarColor = this.entry.options?.calendar?.color;
    }

    if (domain === "cover") {
      this._openingDirection = this._storedOpeningDirection;
    }

    if (domain === "device_tracker") {
      this._associatedZone =
        this.entry.options?.device_tracker?.associated_zone ?? "zone.home";
    }

    if (domain === "weather") {
      this._precipitation_unit = stateObj?.attributes?.precipitation_unit;
      this._pressure_unit = stateObj?.attributes?.pressure_unit;
      this._temperature_unit = stateObj?.attributes?.temperature_unit;
      this._visibility_unit = stateObj?.attributes?.visibility_unit;
      this._wind_speed_unit = stateObj?.attributes?.wind_speed_unit;
    }
  }

  private _showDeviceClassSelect(domain: string): boolean {
    if (!(domain in OVERRIDE_DEVICE_CLASSES)) {
      return false;
    }
    // Template binary sensor device_class should be edited via template options,
    // not the entity registry override UI used by other binary sensors.
    const isTemplateBinarySensor =
      domain === "binary_sensor" &&
      this.entry.platform === "template" &&
      !!this.entry.config_entry_id;
    return !isTemplateBinarySensor;
  }

  private _precisionLabel(precision?: number, stateValue?: string) {
    const stateValueNumber = Number(stateValue);
    const value = !isNaN(stateValueNumber) ? stateValue! : 0;
    return formatNumber(value, this._i18n.locale, {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    });
  }

  private _isInvalidDefaultCode(
    codeFormat?: string,
    value?: string | null
  ): boolean {
    if (codeFormat && value) {
      return !RegExp(codeFormat).test(value);
    }
    return false;
  }

  protected async updated(changedProps: PropertyValues): Promise<void> {
    if (changedProps.has("helperConfigEntry")) {
      if (this.helperConfigEntry?.domain === "switch_as_x") {
        this._switchAsDomain = computeDomain(this.entry.entity_id);
        this._i18n.loadBackendTranslation("title", SWITCH_AS_DOMAINS, false);
      } else {
        this._switchAsDomain = "switch";
        this._switchAsInvert = false;
      }
    }

    if (this._name === undefined || this._entityId === undefined) {
      return;
    }

    this._dirtyState?.setState(
      {
        name: this._computeName(),
        icon: this._icon || null,
        entityId: this._entityId,
        areaId: this._computeAreaId(),
        labels: this._labels ?? [],
        deviceClass: this._deviceClass,
        disabledBy: this._disabledBy,
        hiddenBy: this._hiddenBy,
        unitOfMeasurement: this._unit_of_measurement,
        precision: this._precision,
        defaultCode: this._defaultCode,
        calendarColor: this._calendarColor ?? null,
        precipitationUnit: this._precipitation_unit,
        pressureUnit: this._pressure_unit,
        temperatureUnit: this._temperature_unit,
        visibilityUnit: this._visibility_unit,
        windSpeedUnit: this._wind_speed_unit,
        switchAsDomain: this._switchAsDomain,
        switchAsInvert: this._switchAsInvert,
        openingDirection: this._openingDirection,
      },
      "entity-registry"
    );

    if (changedProps.has("_deviceClass")) {
      const domain = computeDomain(this.entry.entity_id);

      if (domain === "number" && this._effectiveDeviceClass) {
        const { units } = await getNumberDeviceClassConvertibleUnits(
          this._api.callWS,
          this._effectiveDeviceClass
        );
        this._numberDeviceClassConvertibleUnits = units;
      } else {
        this._numberDeviceClassConvertibleUnits = [];
      }
      if (domain === "sensor" && this._effectiveDeviceClass) {
        const { units } = await getSensorDeviceClassConvertibleUnits(
          this._api.callWS,
          this._effectiveDeviceClass
        );
        this._sensorDeviceClassConvertibleUnits = units;
      } else {
        this._sensorDeviceClassConvertibleUnits = [];
      }
    }
    if (changedProps.has("_entityId")) {
      const domain = computeDomain(this.entry.entity_id);
      if (domain === "switch") {
        this._i18n.loadBackendTranslation("title", SWITCH_AS_DOMAINS, false);
      }

      if (domain === "weather") {
        const { units } = await getWeatherConvertibleUnits(this._api.callWS);
        this._weatherConvertibleUnits = units;
      } else {
        this._weatherConvertibleUnits = undefined;
      }
    }
  }

  protected render() {
    if (this.entry.entity_id !== this._origEntityId) {
      return nothing;
    }
    const stateObj = this._stateObj;

    const domain = computeDomain(this.entry.entity_id);

    const invalidDefaultCode =
      domain === "lock" &&
      this._isInvalidDefaultCode(
        stateObj?.attributes?.code_format,
        this._defaultCode
      );

    const defaultPrecision =
      this.entry.options?.sensor?.suggested_display_precision ?? undefined;
    const defaultName = this._originalName;
    const previewStateObj = this._previewStateObj(
      stateObj,
      this._effectiveDeviceClass
    );

    return html`
      ${
        !this.hideName && this._device
          ? html`<ha-row-item wrap-supporting-text class="main-entity">
              <span slot="headline"
                >${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.main_entity",
                  {
                    device: computeDeviceNameDisplay(
                      this._device,
                      this._i18n.localize
                    ),
                  }
                )}</span
              >
              <span slot="supporting-text"
                >${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.main_entity_description"
                )}
                ${
                  this._isMainEntity
                    ? this._i18n.localize(
                        "ui.dialogs.entity_registry.editor.change_device_settings",
                        {
                          link: html`<button
                            class="link"
                            @click=${this._openDeviceSettings}
                          >
                            ${this._i18n.localize(
                              "ui.dialogs.entity_registry.editor.change_device_name_link"
                            )}
                          </button>`,
                        }
                      )
                    : nothing
                }</span
              >
              <ha-switch
                slot="end"
                .accessibleLabel=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.main_entity",
                  {
                    device: computeDeviceNameDisplay(
                      this._device,
                      this._i18n.localize
                    ),
                  }
                )}
                .checked=${this._isMainEntity}
                .disabled=${this.disabled}
                @change=${this._mainEntityChanged}
              ></ha-switch>
            </ha-row-item>`
          : nothing
      }
      ${
        this.hideName || (this._device && this._isMainEntity)
          ? nothing
          : html`<ha-input
              inset-label
              class="name"
              .value=${this._name}
              .label=${this._i18n.localize(
                "ui.dialogs.entity_registry.editor.name"
              )}
              .disabled=${this.disabled}
              @input=${this._nameChanged}
            >
              ${
                this._name !== defaultName
                  ? html`<ha-icon-button
                      slot="end"
                      .path=${mdiRestore}
                      .label=${this._i18n.localize(
                        "ui.dialogs.entity_registry.editor.restore_name"
                      )}
                      .disabled=${this.disabled}
                      @click=${this._restoreName}
                    ></ha-icon-button>`
                  : nothing
              }
            </ha-input>`
      }
      ${
        this.hideIcon
          ? nothing
          : html`
              <ha-icon-picker
                .value=${this._icon}
                @value-changed=${this._iconChanged}
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.icon"
                )}
                .placeholder=${
                  this.entry.original_icon ||
                  stateObj?.attributes.icon ||
                  (previewStateObj &&
                    until(
                      entityIcon(
                        this._registries.entities,
                        this._hassConfig,
                        this._connection,
                        previewStateObj
                      )
                    )) ||
                  until(
                    entryIcon(
                      this._hassConfig,
                      this._connection,
                      this.entry,
                      stateObj
                    )
                  )
                }
                .disabled=${this.disabled}
              >
                ${
                  !this._icon && !stateObj?.attributes.icon && previewStateObj
                    ? html`
                        <ha-state-icon
                          slot="start"
                          .stateObj=${previewStateObj}
                        ></ha-state-icon>
                      `
                    : nothing
                }
              </ha-icon-picker>
            `
      }
      ${
        domain === "switch"
          ? html`<ha-select
              .label=${this._i18n.localize(
                "ui.dialogs.entity_registry.editor.device_class"
              )}
              @selected=${this._switchAsDomainChanged}
              value=${this._switchAsLabel(
                this._switchAsDomain,
                this._effectiveDeviceClass
              )}
            >
              <ha-dropdown-item
                value="switch"
                .selected=${
                  this._switchAsDomain === "switch" &&
                  (!this._effectiveDeviceClass ||
                    this._effectiveDeviceClass === "switch")
                }
              >
                ${domainToName(this._i18n.localize, "switch")}
              </ha-dropdown-item>
              <ha-dropdown-item
                value="outlet"
                .selected=${
                  this._switchAsDomain === "switch" &&
                  this._effectiveDeviceClass === "outlet"
                }
              >
                ${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.device_classes.switch.outlet"
                )}
              </ha-dropdown-item>
              <wa-divider></wa-divider>
              ${this._switchAsDomainsSorted(
                SWITCH_AS_DOMAINS,
                this._i18n.localize
              ).map(
                (entry) => html`
                  <ha-dropdown-item
                    .value=${entry.domain}
                    .selected=${this._switchAsDomain === entry.domain}
                  >
                    ${entry.label}
                  </ha-dropdown-item>
                `
              )}
            </ha-select>`
          : this.helperConfigEntry?.domain === "switch_as_x"
            ? html`<ha-select
                  .label=${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.switch_as_x"
                  )}
                  .value=${this._switchAsLabel(this._switchAsDomain)}
                  @selected=${this._switchAsDomainChanged}
                >
                  <ha-dropdown-item
                    value="switch"
                    .selected=${this._switchAsDomain === "switch"}
                  >
                    ${domainToName(this._i18n.localize, "switch")}
                  </ha-dropdown-item>
                  <ha-dropdown-item
                    .value=${domain}
                    .selected=${this._switchAsDomain === domain}
                  >
                    ${domainToName(this._i18n.localize, domain)}
                  </ha-dropdown-item>
                  <wa-divider></wa-divider>
                  ${this._switchAsDomainsSorted(
                    SWITCH_AS_DOMAINS,
                    this._i18n.localize
                  ).map((entry) =>
                    domain === entry.domain
                      ? nothing
                      : html`
                          <ha-dropdown-item
                            .value=${entry.domain}
                            .selected=${this._switchAsDomain === entry.domain}
                          >
                            ${entry.label}
                          </ha-dropdown-item>
                        `
                  )}
                </ha-select>
                ${
                  SWITCH_AS_DOMAINS_INVERT.includes(this._switchAsDomain)
                    ? html`
                        <ha-list-item-switch
                          wrap-supporting-text
                          .checked=${!!this.entry.options?.switch_as_x?.invert}
                          @change=${this._switchAsInvertChanged}
                        >
                          <span slot="headline"
                            >${this._i18n.localize(
                              "ui.dialogs.entity_registry.editor.invert.label"
                            )}</span
                          >
                          <span slot="supporting-text"
                            >${this._i18n.localize(
                              `ui.dialogs.entity_registry.editor.invert.descriptions.${this._switchAsDomain}`
                            )}</span
                          >
                        </ha-list-item-switch>
                      `
                    : nothing
                } `
            : nothing
      }
      ${this._renderDeviceClassSelect(domain)}
      ${
        domain === "cover" && this._opensSideways
          ? html`
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.opening_direction.label"
                )}
                .helper=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.opening_direction.helper"
                )}
                .value=${this._openingDirection ?? DEFAULT_OPENING_DIRECTION}
                .disabled=${this.disabled}
                @selected=${this._openingDirectionChanged}
                .options=${(
                  [DEFAULT_OPENING_DIRECTION, "left", "right"] as const
                ).map((direction) => ({
                  value: direction,
                  label: this._i18n.localize(
                    `ui.dialogs.entity_registry.editor.opening_direction.${direction}`
                  ),
                }))}
              >
              </ha-select>
            `
          : nothing
      }
      ${
        domain === "number" &&
        this._effectiveDeviceClass &&
        stateObj?.attributes.unit_of_measurement &&
        this._numberDeviceClassConvertibleUnits?.includes(
          stateObj?.attributes.unit_of_measurement
        )
          ? html`
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.unit_of_measurement"
                )}
                .value=${
                  this._unit_of_measurement ||
                  stateObj.attributes.unit_of_measurement
                }
                @selected=${this._unitChanged}
                .options=${this._numberDeviceClassConvertibleUnits}
              >
              </ha-select>
            `
          : nothing
      }
      ${
        domain === "lock"
          ? html`
              <ha-input
                .validationMessage=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.default_code_error"
                )}
                .value=${this._defaultCode == null ? "" : this._defaultCode}
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.default_code"
                )}
                type="password"
                .invalid=${invalidDefaultCode}
                .disabled=${this.disabled}
                @input=${this._defaultcodeChanged}
                password-toggle
              ></ha-input>
            `
          : nothing
      }
      ${
        domain === "alarm_control_panel"
          ? html`
              <ha-input
                .value=${this._defaultCode == null ? "" : this._defaultCode}
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.default_code"
                )}
                type="password"
                .disabled=${this.disabled}
                @input=${this._defaultcodeChanged}
                password-toggle
              ></ha-input>
            `
          : nothing
      }
      ${
        domain === "calendar"
          ? html`
              <ha-color-picker
                .value=${this._calendarColor ?? ""}
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.calendar_color"
                )}
                .disabled=${this.disabled}
                @value-changed=${this._calendarColorChanged}
              ></ha-color-picker>
            `
          : nothing
      }
      ${
        domain === "device_tracker" &&
        SCANNER_SOURCE_TYPES.includes(stateObj?.attributes?.source_type)
          ? html`
              <ha-entity-picker
                .value=${this._associatedZone}
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.associated_zone"
                )}
                .includeDomains=${ZONE_DOMAINS}
                .disabled=${this.disabled}
                @value-changed=${this._associatedZoneChanged}
              ></ha-entity-picker>
            `
          : nothing
      }
      ${
        domain === "sensor" &&
        this._effectiveDeviceClass &&
        stateObj?.attributes.unit_of_measurement &&
        this._sensorDeviceClassConvertibleUnits?.includes(
          stateObj?.attributes.unit_of_measurement
        )
          ? html`
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.unit_of_measurement"
                )}
                .value=${
                  this._unit_of_measurement ||
                  stateObj.attributes.unit_of_measurement
                }
                @selected=${this._unitChanged}
                .options=${this._sensorDeviceClassConvertibleUnits}
              >
              </ha-select>
            `
          : nothing
      }
      ${
        domain === "sensor" &&
        // Allow customizing the precision for a sensor with numerical device class,
        // a unit of measurement or state class
        (isNumericSensorDeviceClass(this._effectiveDeviceClass) ||
          stateObj?.attributes.unit_of_measurement ||
          stateObj?.attributes.state_class)
          ? html`
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.precision"
                )}
                .value=${
                  this._precision == null
                    ? "default"
                    : this._precision.toString()
                }
                @selected=${this._precisionChanged}
                .options=${[
                  {
                    value: "default",
                    label: this._i18n.localize(
                      "ui.dialogs.entity_registry.editor.precision_default",
                      {
                        value: this._precisionLabel(
                          defaultPrecision,
                          stateObj?.state
                        ),
                      }
                    ),
                  },
                  ...PRECISIONS.map((precision) => ({
                    value: precision.toString(),
                    label: this._precisionLabel(precision, stateObj?.state),
                  })),
                ]}
              >
              </ha-select>
            `
          : nothing
      }
      ${
        domain === "weather"
          ? html`
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.precipitation_unit"
                )}
                .value=${this._precipitation_unit || undefined}
                @selected=${this._precipitationUnitChanged}
                .options=${this._weatherConvertibleUnits?.precipitation_unit}
              >
              </ha-select>
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.pressure_unit"
                )}
                .value=${this._pressure_unit || undefined}
                @selected=${this._pressureUnitChanged}
                .options=${this._weatherConvertibleUnits?.pressure_unit}
              >
              </ha-select>
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.temperature_unit"
                )}
                .value=${this._temperature_unit || undefined}
                @selected=${this._temperatureUnitChanged}
                .options=${this._weatherConvertibleUnits?.temperature_unit}
              >
              </ha-select>
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.visibility_unit"
                )}
                .value=${this._visibility_unit || undefined}
                @selected=${this._visibilityUnitChanged}
                .options=${this._weatherConvertibleUnits?.visibility_unit}
              >
              </ha-select>
              <ha-select
                .label=${this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.wind_speed_unit"
                )}
                .value=${this._wind_speed_unit || undefined}
                @selected=${this._windSpeedUnitChanged}
                .options=${this._weatherConvertibleUnits?.wind_speed_unit}
              >
              </ha-select>
            `
          : nothing
      }
      <ha-input
        class="entityId"
        .value=${computeObjectId(this._entityId)}
        .inputPrefix=${domain + "."}
        .label=${this._i18n.localize(
          "ui.dialogs.entity_registry.editor.entity_id"
        )}
        .disabled=${this.disabled}
        required
        @input=${this._entityIdChanged}
        autocapitalize="none"
        autocomplete="off"
        .autocorrect=${false}
        .spellcheck=${false}
      >
        <ha-icon-button
          slot="end"
          @click=${this._restoreEntityId}
          .path=${mdiRestore}
          .label=${this._i18n.localize(
            "ui.dialogs.entity_registry.editor.restore_entity_id"
          )}
        ></ha-icon-button>
        <ha-icon-button
          slot="end"
          @click=${this._copyEntityId}
          .path=${mdiContentCopy}
          .label=${this._i18n.localize(
            "ui.dialogs.entity_registry.editor.copy_entity_id"
          )}
        ></ha-icon-button>
      </ha-input>
      ${
        !this.entry.device_id
          ? html`<ha-area-picker
              .value=${this._areaId}
              .disabled=${this.disabled}
              @value-changed=${this._areaPicked}
            ></ha-area-picker>`
          : nothing
      }
      <ha-labels-picker
        .value=${this._labels}
        .disabled=${!!this.disabled}
        @value-changed=${this._labelsChanged}
      ></ha-labels-picker>
      ${
        this._cameraPrefs
          ? html`
              <ha-list-item-switch
                wrap-supporting-text
                .checked=${this._cameraPrefs.preload_stream}
                .disabled=${this.disabled}
                @change=${this._handleCameraPrefsChanged}
              >
                <span slot="headline"
                  >${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.stream.preload_stream"
                  )}</span
                >
                <span slot="supporting-text"
                  >${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.stream.preload_stream_description"
                  )}</span
                >
              </ha-list-item-switch>
              <ha-row-item wrap-supporting-text>
                <span slot="headline"
                  >${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.stream.stream_orientation"
                  )}</span
                >
                <span slot="supporting-text"
                  >${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.stream.stream_orientation_description"
                  )}</span
                >
                <ha-select
                  slot="supporting-text"
                  .label=${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.stream.stream_orientation"
                  )}
                  .disabled=${this.disabled}
                  @selected=${this._handleCameraOrientationChanged}
                  .options=${CAMERA_ORIENTATIONS.map((num) => ({
                    value: num.toString(),
                    label: this._i18n.localize(
                      ("ui.dialogs.entity_registry.editor.stream.stream_orientation_" +
                        num.toString()) as LocalizeKeys
                    ),
                  }))}
                  .value=${this._cameraPrefs.orientation.toString()}
                >
                </ha-select>
              </ha-row-item>
            `
          : nothing
      }
      <ha-list-base>
        ${
          this.helperConfigEntry &&
          this.helperConfigEntry.supports_options &&
          this.helperConfigEntry.domain !== "switch_as_x"
            ? html`
                <ha-list-item-button
                  wrap-supporting-text
                  class="menu-item"
                  .disabled=${this.disabled}
                  @click=${this._showOptionsFlow}
                >
                  <span slot="headline"
                    >${this._i18n.localize(
                      "ui.dialogs.entity_registry.editor.configure_state",
                      {
                        integration: domainToName(
                          this._i18n.localize,
                          this.helperConfigEntry.domain
                        ),
                      }
                    )}</span
                  >
                  <span slot="supporting-text"
                    >${this._i18n.localize(
                      "ui.dialogs.entity_registry.editor.configure_state_secondary",
                      {
                        integration: domainToName(
                          this._i18n.localize,
                          this.helperConfigEntry.domain
                        ),
                      }
                    )}</span
                  >
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>
              `
            : nothing
        }
        <ha-list-item-button
          wrap-supporting-text
          class="menu-item"
          .disabled=${this.disabled}
          @click=${this._handleVoiceAssistantsClicked}
        >
          <span slot="headline"
            >${this._i18n.localize(
              "ui.dialogs.entity_registry.editor.voice_assistants"
            )}</span
          >
          <span slot="supporting-text">
            ${
              this.entry.aliases.filter((a) => a !== null).length
                ? this.entry.aliases
                    .filter((a): a is string => a !== null)
                    .join(", ")
                : this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.no_aliases"
                  )
            }
          </span>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
        ${
          domain === "vacuum" &&
          stateObj &&
          supportsFeature(stateObj, VacuumEntityFeature.CLEAN_AREA)
            ? html`
                <ha-list-item-button
                  wrap-supporting-text
                  class="menu-item"
                  .disabled=${this.disabled}
                  @click=${this._handleVacuumSegmentMappingClicked}
                >
                  <span slot="headline"
                    >${this._i18n.localize(
                      "ui.dialogs.vacuum_segment_mapping.title"
                    )}</span
                  >
                  <span slot="supporting-text">
                    ${this._i18n.localize(
                      "ui.dialogs.vacuum_segment_mapping.description"
                    )}
                  </span>
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>
              `
            : nothing
        }
      </ha-list-base>
      ${
        this._disabledBy &&
        this._disabledBy !== "user" &&
        this._disabledBy !== "integration"
          ? html`<ha-alert alert-type="warning"
              >${this._i18n.localize(
                "ui.dialogs.entity_registry.editor.enabled_cause",
                {
                  cause: this._i18n.localize(
                    `config_entry.disabled_by.${this._disabledBy!}`
                  ),
                }
              )}</ha-alert
            >`
          : nothing
      }

      <ha-list-item-switch
        wrap-supporting-text
        .checked=${!this._disabledBy}
        .disabled=${
          this.disabled ||
          this._device?.disabled_by ||
          (this._disabledBy &&
            this._disabledBy !== "user" &&
            this._disabledBy !== "integration")
        }
        @change=${this._enabledChanged}
      >
        <span slot="headline"
          >${this._i18n.localize(
            "ui.dialogs.entity_registry.editor.enabled_label"
          )}</span
        >
        <span slot="supporting-text"
          >${this._i18n.localize(
            "ui.dialogs.entity_registry.editor.enabled_description"
          )}</span
        >
      </ha-list-item-switch>

      ${
        this._hiddenBy && this._hiddenBy !== "user"
          ? html`<ha-alert alert-type="warning"
              >${this._i18n.localize(
                "ui.dialogs.entity_registry.editor.hidden_cause",
                {
                  cause: this._i18n.localize(
                    `config_entry.hidden_by.${this._hiddenBy!}`
                  ),
                }
              )}</ha-alert
            >`
          : nothing
      }

      <ha-list-item-switch
        wrap-supporting-text
        .checked=${!this._disabledBy && !this._hiddenBy}
        .disabled=${this.disabled || this._disabledBy}
        @change=${this._hiddenChanged}
      >
        <span slot="headline"
          >${this._i18n.localize(
            "ui.dialogs.entity_registry.editor.visible_label"
          )}</span
        >
        <span slot="supporting-text"
          >${this._i18n.localize(
            "ui.dialogs.entity_registry.editor.hidden_explanation"
          )}</span
        >
      </ha-list-item-switch>

      ${
        this.entry.device_id
          ? html`
              <ha-row-item wrap-supporting-text class="device-area">
                <span slot="headline"
                  >${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.use_device_area"
                  )}
                  ${
                    this._device?.area_id
                      ? `(${this._registries.areas?.[this._device.area_id]?.name})`
                      : nothing
                  }</span
                >
                <span slot="supporting-text"
                  >${this._i18n.localize(
                    !this._hasOwnName
                      ? "ui.dialogs.entity_registry.editor.use_device_area_required"
                      : "ui.dialogs.entity_registry.editor.change_device_settings",
                    {
                      link: html`<button
                        class="link"
                        @click=${this._openDeviceSettings}
                      >
                        ${this._i18n.localize(
                          "ui.dialogs.entity_registry.editor.change_device_area_link"
                        )}
                      </button>`,
                    }
                  )}</span
                >
                <ha-switch
                  slot="end"
                  .accessibleLabel=${this._i18n.localize(
                    "ui.dialogs.entity_registry.editor.use_device_area"
                  )}
                  .checked=${live(
                    this._useDeviceArea ||
                      (!this._areaId && !this._noDeviceArea)
                  )}
                  .disabled=${this.disabled || this._useDeviceArea}
                  @change=${this._useDeviceAreaChanged}
                ></ha-switch>
              </ha-row-item>
              ${
                !this._useDeviceArea && (this._areaId || this._noDeviceArea)
                  ? html`<ha-area-picker
                      .value=${this._areaId}
                      .disabled=${this.disabled}
                      @value-changed=${this._areaPicked}
                    ></ha-area-picker>`
                  : nothing
              }
            `
          : nothing
      }
    `;
  }

  public async updateEntry(): Promise<
    { close: boolean; entry: ExtEntityRegistryEntry } | undefined
  > {
    if (this._useDeviceArea && this._areaId) {
      const confirmed = await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.dialogs.entity_registry.editor.use_device_area_confirm_title"
        ),
        text: this._i18n.localize(
          "ui.dialogs.entity_registry.editor.use_device_area_confirm_text",
          {
            area: this._registries.areas?.[this._areaId]?.name ?? this._areaId,
          }
        ),
        confirmText: this._i18n.localize("ui.common.save"),
        dismissText: this._i18n.localize("ui.common.cancel"),
      });
      if (!confirmed) {
        return undefined;
      }
    }

    let close = true;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let parent: HTMLElement = this;
    while (parent?.localName !== "home-assistant") {
      parent = (parent.getRootNode() as ShadowRoot).host as HTMLElement;
    }

    const params: Partial<EntityRegistryEntryUpdateParams> = {
      name: this._computeName(),
      icon: this._icon.trim() || null,
      area_id: this._computeAreaId(),
      labels: this._labels || [],
      new_entity_id: this._entityId.trim(),
    };

    if (this._deviceClass !== (this.entry.device_class ?? null)) {
      params.device_class = this._deviceClass;
    }

    const stateObj = this._stateObj;
    const domain = computeDomain(this.entry.entity_id);

    if (
      this.entry.disabled_by !== this._disabledBy &&
      (this._disabledBy === null || this._disabledBy === "user")
    ) {
      params.disabled_by = this._disabledBy;
    }
    if (
      this.entry.hidden_by !== this._hiddenBy &&
      (this._hiddenBy === null || this._hiddenBy === "user")
    ) {
      params.hidden_by = this._hiddenBy;
    }
    if (
      (domain === "number" || domain === "sensor") &&
      stateObj?.attributes?.unit_of_measurement !== this._unit_of_measurement
    ) {
      params.options_domain = domain;
      params.options = this.entry.options?.[domain] || {};
      params.options.unit_of_measurement = this._unit_of_measurement;
    }
    if (
      domain === "sensor" &&
      this.entry.options?.[domain]?.display_precision !== this._precision
    ) {
      params.options_domain = domain;
      params.options = params.options || this.entry.options?.[domain] || {};
      (params.options as SensorEntityOptions).display_precision =
        this._precision;
    }
    if (
      domain === "lock" &&
      this.entry.options?.[domain]?.default_code !== this._defaultCode
    ) {
      params.options_domain = domain;
      params.options = this.entry.options?.[domain] || {};
      (params.options as LockEntityOptions).default_code = this._defaultCode;
    }
    if (
      domain === "alarm_control_panel" &&
      this.entry.options?.[domain]?.default_code !== this._defaultCode
    ) {
      params.options_domain = domain;
      params.options = this.entry.options?.[domain] || {};
      (params.options as AlarmControlPanelEntityOptions).default_code =
        this._defaultCode;
    }
    if (domain === "calendar") {
      const currentColor = this.entry.options?.calendar?.color ?? null;
      const newColor = this._calendarColor ?? null;
      if (currentColor !== newColor) {
        params.options_domain = domain;
        params.options = this.entry.options?.calendar || {};
        (params.options as CalendarEntityOptions).color = this._calendarColor;
      }
    }
    if (
      domain === "cover" &&
      this._openingDirection !== this._storedOpeningDirection
    ) {
      params.options_domain = domain;
      params.options = {
        ...this.entry.options?.cover,
        opening_direction: this._openingDirection ?? undefined,
      };
    }
    if (
      domain === "device_tracker" &&
      this._associatedZone !== undefined &&
      (this.entry.options?.device_tracker?.associated_zone ?? "zone.home") !==
        this._associatedZone
    ) {
      params.options_domain = "device_tracker";
      params.options = {
        associated_zone: this._associatedZone,
      } as DeviceTrackerEntityOptions;
    }
    if (
      domain === "weather" &&
      (stateObj?.attributes?.precipitation_unit !== this._precipitation_unit ||
        stateObj?.attributes?.pressure_unit !== this._pressure_unit ||
        stateObj?.attributes?.temperature_unit !== this._temperature_unit ||
        stateObj?.attributes?.visbility_unit !== this._visibility_unit ||
        stateObj?.attributes?.wind_speed_unit !== this._wind_speed_unit)
    ) {
      params.options_domain = "weather";
      params.options = {
        precipitation_unit: this._precipitation_unit,
        pressure_unit: this._pressure_unit,
        temperature_unit: this._temperature_unit,
        visibility_unit: this._visibility_unit,
        wind_speed_unit: this._wind_speed_unit,
      };
    }

    const result = await updateEntityRegistryEntry(
      this._api.callWS,
      this.entry.entity_id,
      params
    );
    if (result.require_restart) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.dialogs.entity_registry.editor.enabled_restart_confirm"
        ),
      });
    }
    if (result.reload_delay) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.dialogs.entity_registry.editor.enabled_delay_confirm",
          { delay: result.reload_delay }
        ),
      });
    }

    if (domain === "switch" && this._switchAsDomain !== "switch") {
      // generate config flow for switch_as_x
      if (
        await showConfirmationDialog(this, {
          text: this._i18n.localize(
            "ui.dialogs.entity_registry.editor.switch_as_x_confirm",
            {
              domain: autoCaseNoun(
                domainToName(this._i18n.localize, this._switchAsDomain),
                this._i18n.locale.language
              ),
            }
          ),
        })
      ) {
        const configFlow = await createConfigFlow(
          this._api.callApi,
          "switch_as_x"
        );
        const configFlowResult = (await handleConfigFlowStep(
          this._api.callApi,
          configFlow.flow_id,
          {
            entity_id: this._entityId.trim(),
            invert: this._switchAsInvert,
            target_domain: this._switchAsDomain,
          }
        )) as DataEntryFlowStepCreateEntry<ConfigEntry>;
        if (configFlowResult.result?.entry_id) {
          try {
            const entry = await this._waitForEntityRegistryUpdate(
              configFlowResult.result.entry_id
            );
            showMoreInfoDialog(parent, { entityId: entry.entity_id });
            close = false;
          } catch (_err) {
            // ignore
          }
        }
      }
    } else if (
      this.helperConfigEntry?.domain === "switch_as_x" &&
      this._switchAsDomain !== domain
    ) {
      // change a current switch as x to something else
      if (
        await showConfirmationDialog(this, {
          text:
            this._switchAsDomain === "switch"
              ? this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.switch_as_x_remove_confirm",
                  {
                    domain: autoCaseNoun(
                      domainToName(this._i18n.localize, domain),
                      this._i18n.locale.language
                    ),
                  }
                )
              : this._i18n.localize(
                  "ui.dialogs.entity_registry.editor.switch_as_x_change_confirm",
                  {
                    domain_1: autoCaseNoun(
                      domainToName(this._i18n.localize, domain),
                      this._i18n.locale.language
                    ),
                    domain_2: autoCaseNoun(
                      domainToName(this._i18n.localize, this._switchAsDomain),
                      this._i18n.locale.language
                    ),
                  }
                ),
        })
      ) {
        const origEntityId = this.entry.options?.switch_as_x?.entity_id;
        // remove current helper
        await deleteConfigEntry(this._api, this.helperConfigEntry.entry_id);

        if (!origEntityId) {
          // should not happen, guard for types
        } else if (this._switchAsDomain === "switch") {
          // done, original switch is back
          showMoreInfoDialog(parent, { entityId: origEntityId });
          close = false;
        } else {
          const configFlow = await createConfigFlow(
            this._api.callApi,
            "switch_as_x"
          );
          const configFlowResult = (await handleConfigFlowStep(
            this._api.callApi,
            configFlow.flow_id,
            {
              entity_id: origEntityId,
              invert: this._switchAsInvert,
              target_domain: this._switchAsDomain,
            }
          )) as DataEntryFlowStepCreateEntry<ConfigEntry>;
          if (configFlowResult.result?.entry_id) {
            try {
              const entry = await this._waitForEntityRegistryUpdate(
                configFlowResult.result.entry_id
              );
              showMoreInfoDialog(parent, { entityId: entry.entity_id });
              close = false;
            } catch (_err) {
              // ignore
            }
          }
        }
      }
    } else if (
      this.helperConfigEntry?.domain === "switch_as_x" &&
      this._switchAsDomain === domain &&
      this._switchAsInvert !== this.entry.options?.switch_as_x?.invert
    ) {
      // Change invert setting
      const origEntityId = this.entry.options?.switch_as_x?.entity_id;
      if (!origEntityId) {
        // should not happen, guard for types
      } else {
        const configFlow = await createOptionsFlow(
          this._api.callApi,
          this.helperConfigEntry.entry_id
        );
        await handleOptionsFlowStep(this._api.callApi, configFlow.flow_id, {
          invert: this._switchAsInvert,
        });
      }
    }

    return { close, entry: result.entity_entry };
  }

  private async _waitForEntityRegistryUpdate(config_entry_id: string) {
    return new Promise<EntityRegistryEntry>((resolve, reject) => {
      const timeout = setTimeout(reject, 5000);
      const unsub = subscribeEntityRegistry(
        this._connection,
        (entityRegistry) => {
          const entity = entityRegistry.find(
            (reg) => reg.config_entry_id === config_entry_id
          );
          if (entity) {
            clearTimeout(timeout);
            unsub();
            resolve(entity);
          }
        }
      );
      // @ts-ignore Force refresh
      this._connection._entityRegistry?.refresh();
    });
  }

  private _nameChanged(ev: InputEvent): void {
    this._name = (ev.target as HTMLInputElement).value;
  }

  private _iconChanged(ev: CustomEvent): void {
    this._icon = ev.detail.value;
  }

  private async _restoreEntityId(): Promise<void> {
    // use the unsaved name and area, as they are part of the entity ID
    const entityIds = await getAutomaticEntityIds(
      this._api.callWS,
      [this._origEntityId],
      {
        [this._origEntityId]: {
          name: this._computeName(),
          area_id: this._computeAreaId(),
        },
      }
    );
    this._entityId = entityIds[this._origEntityId] || this._origEntityId;
  }

  private async _copyEntityId(): Promise<void> {
    await copyToClipboard(this._entityId);
    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _entityIdChanged(ev: InputEvent): void {
    this._entityId = `${computeDomain(this._origEntityId)}.${(ev.target as HTMLInputElement).value}`;
  }

  private _deviceClassChanged(ev: HaSelectSelectEvent): void {
    const value = ev.detail.value;
    this._deviceClass = value === DEFAULT_DEVICE_CLASS ? null : value;
    if (!this._opensSideways) {
      // Drop a side picked while the select was shown.
      this._openingDirection = this._storedOpeningDirection;
    }
  }

  private _unitChanged(ev: HaSelectSelectEvent): void {
    this._unit_of_measurement = ev.detail.value;
  }

  private _defaultcodeChanged(ev: InputEvent): void {
    this._defaultCode =
      (ev.target as HTMLInputElement).value === ""
        ? null
        : (ev.target as HTMLInputElement).value;
  }

  private _calendarColorChanged(ev: CustomEvent): void {
    this._calendarColor = ev.detail.value || null;
  }

  private _associatedZoneChanged(ev: CustomEvent): void {
    this._associatedZone = ev.detail.value || "zone.home";
  }

  private _precipitationUnitChanged(ev: HaSelectSelectEvent): void {
    this._precipitation_unit = ev.detail.value;
  }

  private _precisionChanged(ev: HaSelectSelectEvent): void {
    this._precision =
      ev.detail.value === "default" ? null : Number(ev.detail.value);
  }

  private _pressureUnitChanged(ev: HaSelectSelectEvent): void {
    this._pressure_unit = ev.detail.value;
  }

  private _temperatureUnitChanged(ev: HaSelectSelectEvent): void {
    this._temperature_unit = ev.detail.value;
  }

  private _visibilityUnitChanged(ev: HaSelectSelectEvent): void {
    this._visibility_unit = ev.detail.value;
  }

  private _windSpeedUnitChanged(ev: HaSelectSelectEvent): void {
    this._wind_speed_unit = ev.detail.value;
  }

  private _switchAsDomainChanged(ev: HaSelectSelectEvent): void {
    const value = ev.detail.value;
    if (value === "") {
      return;
    }

    // If value is "outlet" that means the user kept the "switch" domain, but actually changed
    // the device_class of the switch to "outlet".
    this._switchAsDomain = value === "outlet" ? "switch" : value;

    if (
      (computeDomain(this.entry.entity_id) === "switch" &&
        value === "outlet") ||
      value === "switch"
    ) {
      this._deviceClass = value === this._originalDeviceClass ? null : value;
    }
  }

  private _switchAsInvertChanged(ev): void {
    this._switchAsInvert = ev.target.checked;
  }

  private get _opensSideways(): boolean {
    return SIDEWAYS_COVER_DEVICE_CLASSES.includes(
      this._effectiveDeviceClass ?? ""
    );
  }

  private get _storedOpeningDirection(): EntitySettingsState["openingDirection"] {
    return this.entry.options?.cover?.opening_direction ?? null;
  }

  private _openingDirectionChanged(
    ev: HaSelectSelectEvent<
      CoverOpeningDirection | typeof DEFAULT_OPENING_DIRECTION
    >
  ): void {
    const value = ev.detail.value;
    this._openingDirection = value === DEFAULT_OPENING_DIRECTION ? null : value;
  }

  private _useDeviceAreaChanged(ev): void {
    this._noDeviceArea = !ev.target.checked;
    if (!this._noDeviceArea) {
      this._areaId = undefined;
    }
  }

  private _areaPicked(ev: CustomEvent) {
    this._areaId = ev.detail.value;
  }

  private _labelsChanged(ev: CustomEvent) {
    this._labels = ev.detail.value;
  }

  private async _fetchCameraPrefs() {
    const capabilities = await fetchCameraCapabilities(
      this._api.callWS,
      this.entry.entity_id
    );

    // The stream component for HLS streams supports a server-side pre-load
    // option that client initiated WebRTC streams do not

    if (!capabilities.frontend_stream_types.includes(STREAM_TYPE_HLS)) {
      this._cameraPrefs = undefined;
      return;
    }

    this._cameraPrefs = await fetchCameraPrefs(
      this._api.callWS,
      this.entry.entity_id
    );
  }

  private async _handleCameraPrefsChanged(
    ev: HASSDomCurrentTargetEvent<HaListItemSwitch>
  ) {
    const checkbox = ev.currentTarget;
    try {
      this._cameraPrefs = await updateCameraPrefs(
        this._api.callWS,
        this.entry.entity_id,
        {
          preload_stream: checkbox.checked!,
        }
      );
    } catch (err: any) {
      showAlertDialog(this, { text: err.message });
      checkbox.checked = !checkbox.checked;
    }
  }

  private async _handleCameraOrientationChanged(ev: HaSelectSelectEvent) {
    try {
      this._cameraPrefs = await updateCameraPrefs(
        this._api.callWS,
        this.entry.entity_id,
        {
          orientation: Number(ev.detail.value),
        }
      );
    } catch (err: any) {
      showAlertDialog(this, { text: err.message });
    }
  }

  private _enabledChanged(ev: CustomEvent): void {
    if ((ev.target as any).checked) {
      this._disabledBy = null;
    } else {
      this._disabledBy = "user";
    }
  }

  private _hiddenChanged(ev: CustomEvent): void {
    if ((ev.target as any).checked) {
      this._hiddenBy = null;
    } else {
      this._hiddenBy = "user";
    }
  }

  private _mainEntityChanged(ev: HASSDomCurrentTargetEvent<HaSwitch>): void {
    this._isMainEntity = ev.currentTarget.checked;
    this._mainEntityWithOwnArea = false;
  }

  private get _hasOwnName(): boolean {
    if (this._device && this._isMainEntity) {
      return false;
    }
    return !!(this._computeName() ?? this._originalName);
  }

  private get _entryName(): string | undefined {
    return computeEntityEntryName(this.entry);
  }

  private get _useDeviceArea(): boolean {
    return !!this._device && !this._hasOwnName && !this._mainEntityWithOwnArea;
  }

  private get _originalName(): string {
    return String(this.entry.original_name ?? "");
  }

  private get _originalDeviceClass(): string | undefined {
    return this.entry.original_device_class || undefined;
  }

  private get _effectiveDeviceClass(): string | undefined {
    return this._deviceClass || this._originalDeviceClass;
  }

  private _renderDeviceClassSelect(domain: string) {
    if (!this._showDeviceClassSelect(domain)) {
      return nothing;
    }
    const options = this._deviceClassOptions(
      domain,
      this._originalDeviceClass,
      this._i18n.localize,
      this._i18n.locale.language
    );
    const selectedValue = this._deviceClass || DEFAULT_DEVICE_CLASS;
    const selectedOption = [
      options.defaultOption,
      ...options.related,
      ...options.others,
    ].find((option) => option.value === selectedValue);

    return html`
      <ha-select
        .label=${this._i18n.localize("ui.dialogs.entity_registry.editor.type")}
        .value=${selectedOption?.label}
        @selected=${this._deviceClassChanged}
      >
        ${this._renderDeviceClassItem(domain, options.defaultOption)}
        <wa-divider></wa-divider>
        ${options.related.map((option) =>
          this._renderDeviceClassItem(domain, option)
        )}
        ${
          options.related.length && options.others.length
            ? html`<wa-divider></wa-divider>`
            : nothing
        }
        ${options.others.map((option) =>
          this._renderDeviceClassItem(domain, option)
        )}
      </ha-select>
    `;
  }

  private _renderDeviceClassItem(domain: string, option: DeviceClassOption) {
    return html`
      <ha-dropdown-item
        .value=${option.value}
        .selected=${option.value === (this._deviceClass || DEFAULT_DEVICE_CLASS)}
      >
        <ha-domain-icon
          slot="icon"
          .domain=${domain}
          .deviceClass=${option.deviceClass}
          .state=${DEVICE_CLASS_ICON_STATES[domain]}
        ></ha-domain-icon>
        ${option.label}
      </ha-dropdown-item>
    `;
  }

  private _deviceClassOptions = memoizeOne(computeDeviceClassOptions);

  private _previewStateObj = memoizeOne(
    (
      stateObj: HassEntityState | undefined,
      deviceClass: string | undefined
    ): HassEntityState | undefined => {
      if (!stateObj || stateObj.attributes.device_class === deviceClass) {
        return stateObj;
      }
      return {
        ...stateObj,
        attributes: { ...stateObj.attributes, device_class: deviceClass },
      };
    }
  );

  private _restoreName(): void {
    this._name = this._originalName;
    if (this._device && !this._originalName) {
      this._isMainEntity = true;
    }
  }

  private _computeAreaId(): string | null {
    if (this._useDeviceArea) {
      return null;
    }
    return this._areaId || null;
  }

  private _computeName(): string | null {
    if (this.hideName) {
      return this.entry.name;
    }
    if (this._device && this._isMainEntity) {
      if (!this._entryName) {
        return this.entry.name;
      }
      return this._originalName ? "" : null;
    }
    const name = this._name.trim();
    return name && name !== this._originalName ? name : null;
  }

  private _openDeviceSettings() {
    showDeviceRegistryDetailDialog(this, {
      device: this._device!,
      updateEntry: async (updates) => {
        await updateDeviceRegistryEntry(
          this._api.callWS,
          this._device!.id,
          updates
        );
      },
    });
  }

  private _handleVoiceAssistantsClicked() {
    showVoiceAssistantsView(
      this,
      this._i18n.localize("ui.dialogs.entity_registry.editor.voice_assistants")
    );
  }

  private _handleVacuumSegmentMappingClicked() {
    showVacuumSegmentMappingView(
      this,
      this._i18n.localize,
      this.entry.entity_id
    );
  }

  private async _showOptionsFlow() {
    showOptionsFlowDialog(this, this.helperConfigEntry!, {
      manifest: await fetchIntegrationManifest(
        this._api,
        this.helperConfigEntry!.domain
      ),
    });
  }

  private _switchAsDomainsSorted = memoizeOne(
    (domains: string[], localize: LocalizeFunc) =>
      domains
        .map((domain) => ({
          domain,
          label: domainToName(localize, domain),
        }))
        .sort((a, b) =>
          stringCompare(a.label, b.label, this._i18n.locale.language)
        )
  );

  private _switchAsLabel = memoizeOne(
    (switchAsDomain: string, deviceClass?: string) => {
      if (switchAsDomain !== "switch") {
        const switchAsDomains = this._switchAsDomainsSorted(
          SWITCH_AS_DOMAINS,
          this._i18n.localize
        );

        for (const entry of switchAsDomains) {
          if (entry.domain === switchAsDomain) {
            return entry.label;
          }
        }
      }

      if (!deviceClass || deviceClass === "switch") {
        return domainToName(this._i18n.localize, "switch");
      }

      if (deviceClass === "outlet") {
        return this._i18n.localize(
          "ui.dialogs.entity_registry.editor.device_classes.switch.outlet"
        );
      }

      return switchAsDomain;
    }
  );

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
        }
        ha-input.entityId,
        ha-input.name {
          --ha-icon-button-size: 36px;
          --mdc-icon-size: 20px;
        }

        ha-input.name {
          --ha-input-padding-bottom: 0;
        }
        ha-input.entityId ha-icon-button:last-child {
          margin-inline-start: 0;
        }
        ha-row-item,
        ha-list-item-switch {
          --ha-row-item-padding-inline: 0;
        }
        ha-row-item ha-select {
          width: auto;
        }
        ha-input,
        ha-icon-picker,
        ha-select,
        ha-area-picker {
          display: block;
          margin: var(--ha-space-2) 0;
          width: 100%;
        }
        .menu-item {
          --ha-row-item-padding-inline: 0;
          border-radius: var(--ha-border-radius-sm);
          margin-top: 3px;
          margin-bottom: 3px;
          overflow: hidden;
        }
        .entityId {
          direction: ltr;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "entity-registry-settings-editor": EntityRegistrySettingsEditor;
  }
}
