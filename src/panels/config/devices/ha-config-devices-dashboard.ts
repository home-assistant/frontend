import "@home-assistant/webawesome/dist/components/divider/divider";
import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { ContextType } from "@lit/context";
import {
  mdiCancel,
  mdiDelete,
  mdiDotsVertical,
  mdiMenuDown,
  mdiPlus,
  mdiTextureBox,
} from "@mdi/js";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { QueryParamsController } from "../../../common/controllers/query-params-controller";
import { consume } from "../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../common/decorators/consume-context-entry";
import { storage } from "../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeAreaName } from "../../../common/entity/compute_area_name";
import { computeDeviceNameDisplay } from "../../../common/entity/compute_device_name";
import { computeFloorName } from "../../../common/entity/compute_floor_name";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import { getDeviceArea } from "../../../common/entity/context/get_device_context";
import {
  PROTOCOL_INTEGRATIONS,
  protocolIntegrationPicked,
} from "../../../common/integrations/protocolIntegrationPicked";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import {
  devicesFilterQueryParamConfig,
  devicesFilterQueryParams,
  devicesFilterQueryString,
  devicesLinkFromUrl,
} from "../../../common/url/devices-query-params";
import { deepEqual } from "../../../common/util/deep-equal";
import {
  hasRejectedItems,
  rejectedItems,
} from "../../../common/util/promise-all-settled-results";
import {
  groupActionsSlot,
  type DataTableColumnContainer,
  type RowClickedEvent,
  type SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/data-table/ha-data-table-labels";
import "../../../components/entity/ha-battery-icon";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-filter-floor-areas";
import "./ha-floor-group-actions";
import "../../../components/ha-filter-integrations";
import "../../../components/ha-filter-labels";
import "../../../components/ha-filter-states";
import "../../../components/ha-icon-button";
import "../../../components/skeleton/ha-skeleton-icon";
import "../../../components/skeleton/ha-skeleton-text";
import { skeletonOr } from "../../../components/skeleton/skeleton-arrival";
import { createAreaRegistryEntry } from "../../../data/area/area_registry";
import type { ConfigEntry, SubEntry } from "../../../data/config_entries";
import { getSubEntries, sortConfigEntries } from "../../../data/config_entries";
import {
  apiContext,
  areasContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  devicesContext,
  floorsContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  labelsContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import type { DataTableFilters } from "../../../data/data_table_filters";
import {
  countActiveFilters,
  deserializeFilters,
  isFilterUsed,
  matchesListFilter,
  serializeFilters,
} from "../../../data/data_table_filters";
import type {
  DeviceEntityLookup,
  DeviceRegistryEntry,
} from "../../../data/device/device_registry";
import {
  removeDeviceFromRegistry,
  updateDeviceRegistryEntry,
} from "../../../data/device/device_registry";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import {
  findBatteryChargingEntity,
  findBatteryEntity,
} from "../../../data/entity/entity_registry";
import type { IntegrationManifest } from "../../../data/integration";
import type { LabelRegistryEntry } from "../../../data/label/label_registry";
import { createLabelRegistryEntry } from "../../../data/label/label_registry";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../resources/styles";
import type { FrontendLocaleData } from "../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantFormatters,
  Route,
} from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { areaGroupActions } from "../areas/area-group-actions";
import { showAreaRegistryDetailDialog } from "../areas/show-dialog-area-registry-detail";
import {
  getAreaTableColumn,
  getCreatedAtTableColumn,
  getFloorTableColumn,
  getLabelsTableColumn,
  getModifiedAtTableColumn,
} from "../common/data-table-columns";
import { configSections } from "../config-sections";
import "../integrations/ha-integration-overflow-menu";
import { integrationGroupActions } from "../integrations/integration-group-actions";
import { showAddIntegrationDialog } from "../integrations/show-add-integration-dialog";
import { showLabelDetailDialog } from "../labels/show-dialog-label-detail";

interface DeviceRowData extends DeviceRegistryEntry {
  device?: DeviceRowData;
  area?: string;
  integration?: string;
  battery_entity?: [string | undefined, string | undefined];
  label_entries: LabelRegistryEntry[];
}

const deviceDomains = (device: { domains: string[] }) => device.domains;

@customElement("ha-config-devices-dashboard")
export class HaConfigDeviceDashboard extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public entries?: ConfigEntry[];

  @property({ attribute: false }) public entriesFailed = false;

  @state() private _subEntries?: SubEntry[];

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  entities?: EntityRegistryEntry[];

  @property({ attribute: false }) public manifests!: IntegrationManifest[];

  @property({ attribute: false }) public route!: Route;

  @state() private _selected: string[] = [];

  private _selectedCanDelete: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _tableSettings = new DataTableSettingsController(this, {
    search: "devices-table-search",
    sorting: "devices-table-sort",
    grouping: "devices-table-grouping",
  });

  @state()
  private _filters: DataTableFilters = {};

  @storage({
    storage: "sessionStorage",
    key: "devices-table-filters-full",
    state: false,
    subscribe: false,
    serializer: serializeFilters,
    deserializer: deserializeFilters,
  })
  private _storageFilters: DataTableFilters = {};

  @state() private _expandedFilter?: string;

  @consume({ context: labelsContext, subscribe: true })
  @state()
  _labels?: LabelRegistryEntry[];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @state()
  @consume({ context: floorsContext, subscribe: true })
  private _floors!: ContextType<typeof floorsContext>;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HaConfigDeviceDashboard, states) {
      const picked: HassEntityStates = {};
      for (const [entityId, stateObj] of Object.entries(states ?? {})) {
        const deviceClass = stateObj.attributes.device_class;
        if (deviceClass === "battery" || deviceClass === "battery_charging") {
          picked[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._batteryStates, picked);
    },
  })
  private _batteryStates: HassEntityStates = {};

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: ({ formatEntityState }) => formatEntityState,
  })
  private _formatEntityState!: HomeAssistantFormatters["formatEntityState"];

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config ?? undefined,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  private _brandsAccessToken?: string;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @storage({ key: "devices-table-collapsed", state: false, subscribe: false })
  private _activeCollapsed?: string;

  @storage({
    key: "devices-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "devices-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  private _sizeController = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width,
  });

  // The filters are kept in the URL by the page, the search, sorting and
  // grouping by the table
  private _filterParams = new QueryParamsController(
    this,
    devicesFilterQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyLink(),
    }
  );

  private _states = memoizeOne((localize: LocalizeFunc) => [
    {
      value: "disabled",
      label: localize("ui.panel.config.devices.data_table.disabled_by"),
    },
  ]);

  willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      this._filters = this._storageFilters;
      this._applyLink();
    }
    if (changedProps.has("_selected") || changedProps.has("entries")) {
      this._selectedCanDelete = this._selected.filter((d) => {
        const device = this._devices[d];
        const entries = device.config_entries;
        return entries.some(
          (entryId) =>
            this.entries?.find((e) => e.entry_id === entryId)
              ?.supports_remove_device
        );
      });
    }
  }

  // Links, like the ones on an integration page, say in the URL what to show.
  // The router keeps the page open, so a link can land on it.
  private _applyLink() {
    const searchParams = this._filterParams.searchParams();
    const link = searchParams ? devicesLinkFromUrl(searchParams) : undefined;

    // Shown, but not stored as the user's choice
    if (link) {
      this._tableSettings.showSearch(link.search);
      this._filters = this._keepItems(link.filters);
    } else if (searchParams?.toString() === "") {
      // Opened again without params, like from the sidebar. Written once the
      // table has seen the URL without params, so it restores what it stored
      this._filters = this._keepItems(this._storageFilters);
      queueMicrotask(() => this._writeFilters());

      return;
    }

    this._writeFilters();
  }

  // The filters only work out their items again when their value changes, so
  // keep the items of the ones that stay as they are
  private _keepItems(filters: DataTableFilters): DataTableFilters {
    return Object.fromEntries(
      Object.entries(filters).map(([key, filter]) => {
        const current = this._filters[key];

        return [
          key,
          current && deepEqual(filter.value, current.value) ? current : filter,
        ];
      })
    );
  }

  private _writeFilters() {
    this._filterParams.write(devicesFilterQueryParams(this._filters));
  }

  private _reloadConfigEntries() {
    fireEvent(this, "reload-config-entries");
  }

  private _clearFilter() {
    this._filters = {};
    this._storageFilters = {};
    this._writeFilters();
  }

  private _devicesAndFilterDomains = memoizeOne(
    (
      devices: HomeAssistant["devices"],
      entries: ConfigEntry[] | undefined,
      entriesFailed: boolean,
      entities: EntityRegistryEntry[] = [],
      areas: HomeAssistant["areas"],
      floors: HomeAssistant["floors"],
      batteryStates: HassEntityStates,
      manifests: IntegrationManifest[],
      filters: DataTableFilters,
      localize: LocalizeFunc,
      labelReg?: LabelRegistryEntry[]
    ) => {
      // Some older installations might have devices pointing at invalid entryIDs
      // So we guard for that.
      let outputDevices: DeviceRowData[] = Object.values(devices).map(
        (device) => ({
          ...device,
          label_entries: [],
        })
      );

      const deviceEntityLookup: DeviceEntityLookup<EntityRegistryEntry> = {};
      for (const entity of entities) {
        if (!entity.device_id) {
          continue;
        }
        if (!(entity.device_id in deviceEntityLookup)) {
          deviceEntityLookup[entity.device_id] = [];
        }
        deviceEntityLookup[entity.device_id].push(entity);
      }

      const entryLookup: Record<string, ConfigEntry> = {};

      for (const entry of entries ?? []) {
        entryLookup[entry.entry_id] = entry;
      }

      const manifestLookup: Record<string, IntegrationManifest> = {};
      for (const manifest of manifests) {
        manifestLookup[manifest.domain] = manifest;
      }

      let filteredConfigEntry: ConfigEntry | undefined;

      const filteredDomains = new Set<string>();

      Object.entries(filters).forEach(([key, filter]) => {
        if (
          key === "config_entry" &&
          Array.isArray(filter.value) &&
          filter.value.length
        ) {
          outputDevices = outputDevices.filter((device) =>
            device.config_entries.some((entryId) =>
              (filter.value as string[]).includes(entryId)
            )
          );

          const configEntries = (entries ?? []).filter(
            (entry) =>
              entry.entry_id &&
              (filter.value as string[]).includes(entry.entry_id)
          );

          configEntries.forEach((configEntry) => {
            filteredDomains.add(configEntry.domain);
          });
          if (configEntries.length === 1) {
            filteredConfigEntry = configEntries[0];
          }
        } else if (
          key === "sub_entry" &&
          Array.isArray(filter.value) &&
          filter.value.length
        ) {
          const configEntryIds = this._filters.config_entry?.value;
          const subEntryIds = filter.value;

          if (
            !Array.isArray(configEntryIds) ||
            !configEntryIds.length ||
            !Array.isArray(subEntryIds)
          ) {
            return;
          }

          outputDevices = outputDevices.filter((device) =>
            configEntryIds.some((configEntryId) =>
              device.config_entries_subentries[configEntryId]?.some(
                (subEntryId) =>
                  subEntryId !== null && subEntryIds.includes(subEntryId)
              )
            )
          );

          // The titles shown in the filter chip need a single config entry
          if (configEntryIds.length === 1 && !this._subEntries) {
            this._loadSubEntries(configEntryIds[0]);
          }
        } else if (
          key === "ha-filter-integrations" &&
          Array.isArray(filter.value) &&
          filter.value.length
        ) {
          const entryIds = (entries ?? [])
            .filter((entry) =>
              (filter.value as string[]).includes(entry.domain)
            )
            .map((entry) => entry.entry_id);
          outputDevices = outputDevices.filter((device) =>
            device.config_entries.some((entryId) => entryIds.includes(entryId))
          );
          (filter.value as string[]).forEach((domain) =>
            filteredDomains.add(domain)
          );
        } else if (isFilterUsed(key, filter, "ha-filter-labels")) {
          outputDevices = outputDevices.filter((device) =>
            matchesListFilter(filter.value, device.labels)
          );
        } else if (filter.items) {
          outputDevices = outputDevices.filter((device) =>
            filter.items!.has(device.id)
          );
        }
      });

      const stateFilters = filters["ha-filter-states"]?.value as
        string[] | undefined;

      const showDisabled =
        stateFilters?.length && stateFilters.includes("disabled");

      if (!showDisabled) {
        outputDevices = outputDevices.filter((device) => !device.disabled_by);
      }

      // Build a label lookup once instead of scanning labelReg for every
      // label of every device.
      const labelLookup = labelReg
        ? new Map(labelReg.map((label) => [label.label_id, label]))
        : undefined;

      // Ids of devices that have at least one child device, so a parent can be
      // grouped together with its children.
      const deviceIdsWithChildren = new Set<string>();
      for (const dev of Object.values(devices)) {
        if (dev.parent_device_id) {
          deviceIdsWithChildren.add(dev.parent_device_id);
        }
      }

      const formattedOutputDevices = outputDevices.map((device) => {
        const deviceEntries = sortConfigEntries(
          device.config_entries
            .filter((entId) => entId in entryLookup)
            .map((entId) => entryLookup[entId]),
          device.primary_config_entry
        );

        const labels = labelReg && device?.labels;
        const labelsEntries = (labels || [])
          .map((lbl) => labelLookup!.get(lbl))
          .filter((entry): entry is LabelRegistryEntry => entry !== undefined);

        const parentDevice = device.parent_device_id
          ? devices[device.parent_device_id]
          : undefined;
        const viaDevice = device.via_device_id
          ? devices[device.via_device_id]
          : undefined;
        // The device that identifies this device's family: its parent for a
        // child device, itself for a device that has children.
        const familyParentDevice =
          parentDevice ??
          (deviceIdsWithChildren.has(device.id) ? device : undefined);

        const area = getDeviceArea(device, areas, devices);
        const areaName = area ? computeAreaName(area) : undefined;

        const floorId = area?.floor_id;
        const floorName =
          floorId && floors?.[floorId]
            ? computeFloorName(floors[floorId])
            : undefined;

        return {
          ...device,
          name: computeDeviceNameDisplay(device, localize),
          model:
            device.model ||
            device.model_id ||
            `<${localize("ui.panel.config.devices.data_table.unknown")}>`,
          manufacturer:
            device.manufacturer ||
            `<${localize("ui.panel.config.devices.data_table.unknown")}>`,
          area: areaName,
          floor: floorName,
          integration: !entries
            ? localize("ui.common.loading")
            : entriesFailed
              ? `<${localize("ui.panel.config.devices.data_table.unknown")}>`
              : deviceEntries.length
                ? deviceEntries
                    .map(
                      (entry) =>
                        localize(`component.${entry.domain}.title`) ||
                        entry.domain
                    )
                    .join(", ")
                : localize("ui.panel.config.devices.data_table.no_integration"),
          domains: deviceEntries.map((entry) => entry.domain),
          parent_device_name: parentDevice
            ? computeDeviceNameDisplay(parentDevice, localize)
            : "",
          via_device_name: viaDevice
            ? computeDeviceNameDisplay(viaDevice, localize)
            : undefined,
          // Grouping key that keeps a device with its family: children group
          // under their parent's name, a parent groups under its own name, and
          // standalone devices stay ungrouped. The name is always computed from
          // the family's parent device with the same arguments, so a parent and
          // its children can never end up in different groups. Like the area and
          // floor columns, this groups on the display name rather than the id,
          // because the data table renders the raw group value as its header.
          device_family_name: familyParentDevice
            ? computeDeviceNameDisplay(familyParentDevice, localize)
            : undefined,
          firmware_version: device.sw_version || undefined,
          serial_number: device.serial_number || undefined,
          battery_entity: [
            this._batteryEntity(device.id, deviceEntityLookup, batteryStates),
            this._batteryChargingEntity(
              device.id,
              deviceEntityLookup,
              batteryStates
            ),
          ],
          battery_level:
            batteryStates[
              this._batteryEntity(
                device.id,
                deviceEntityLookup,
                batteryStates
              ) || ""
            ]?.state,
          label_entries: labelsEntries,
        };
      });

      return {
        devicesOutput: formattedOutputDevices,
        filteredConfigEntry,
        filteredDomains,
      };
    }
  );

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      locale: FrontendLocaleData,
      config: HassConfig,
      darkMode: boolean | undefined,
      // Cache key only: the icon URLs carry the brands access token
      _brandsAccessToken: string | undefined
    ) => {
      type DeviceItem = ReturnType<
        typeof this._devicesAndFilterDomains
      >["devicesOutput"][number];

      return {
        icon: {
          title: "",
          label: localize("ui.panel.config.devices.data_table.icon"),
          type: "icon",
          moveable: false,
          showNarrow: true,
          template: (device) =>
            skeletonOr(
              !this.entries,
              html`<ha-skeleton-icon></ha-skeleton-icon>`,
              () =>
                device.domains.length
                  ? html`<img
                      alt=""
                      crossorigin="anonymous"
                      referrerpolicy="no-referrer"
                      src=${brandsUrl(
                        {
                          domain: device.domains[0],
                          type: "icon",
                          darkOptimized: darkMode,
                        },
                        this._connection.hassUrl()
                      )}
                    />`
                  : ""
            ),
        },
        name: {
          title: localize("ui.panel.config.devices.data_table.device"),
          main: true,
          sortable: true,
          filterable: true,
          direction: "asc",
          grows: true,
          flex: 2,
          minWidth: "150px",
          extraTemplate: (device) => html`
            ${
              device.parent_device_name
                ? html`<div style="color: var(--secondary-text-color);">
                    ${localize(
                      "ui.panel.config.devices.data_table.part_of_device",
                      { name: device.parent_device_name }
                    )}
                  </div>`
                : nothing
            }
            ${skeletonOr(
              !device.label_entries.length &&
                device.labels.length > 0 &&
                !this._labels,
              html`<ha-skeleton-text></ha-skeleton-text>`,
              () =>
                device.label_entries.length
                  ? html`
                      <ha-data-table-labels
                        .labels=${device.label_entries}
                      ></ha-data-table-labels>
                    `
                  : nothing
            )}
          `,
        },
        area: getAreaTableColumn(localize),
        floor: getFloorTableColumn(localize),
        integration: {
          title: localize("ui.panel.config.devices.data_table.integration"),
          sortable: true,
          filterable: true,
          groupable: true,
          urlName: "integration",
          minWidth: "120px",
          template: (device) =>
            skeletonOr(
              !this.entries,
              html`<ha-skeleton-text></ha-skeleton-text>`,
              () => device.integration
            ),
        },
        device_family_name: {
          title: localize("ui.panel.config.devices.data_table.parent_device"),
          // Keyed on the family name so grouping/sorting keeps a parent together
          // with its children (grouping uses the column key directly). The cell
          // only shows the parent name for child devices. Filterable stays on
          // even when hidden, so searching a parent's name surfaces its children.
          sortable: true,
          filterable: true,
          groupable: true,
          urlName: "parent",
          defaultHidden: true,
          minWidth: "120px",
          template: (device) => device.parent_device_name || "",
        },
        via_device_name: {
          title: localize("ui.panel.config.devices.data_table.connected_via"),
          sortable: true,
          filterable: true,
          groupable: true,
          urlName: "via",
          defaultHidden: true,
          minWidth: "120px",
        },
        manufacturer: {
          title: localize("ui.panel.config.devices.data_table.manufacturer"),
          sortable: true,
          filterable: true,
          groupable: true,
          urlName: "manufacturer",
          minWidth: "120px",
        },
        model: {
          title: localize("ui.panel.config.devices.data_table.model"),
          sortable: true,
          filterable: true,
          minWidth: "120px",
        },
        firmware_version: {
          title: localize(
            "ui.panel.config.devices.data_table.firmware_version"
          ),
          sortable: true,
          filterable: true,
          defaultHidden: true,
          minWidth: "120px",
        },
        serial_number: {
          title: localize("ui.panel.config.devices.data_table.serial_number"),
          sortable: true,
          filterable: true,
          defaultHidden: true,
          minWidth: "120px",
        },
        battery_entity: {
          title: localize("ui.panel.config.devices.data_table.battery"),
          showNarrow: true,
          sortable: true,
          type: "numeric",
          maxWidth: "101px",
          minWidth: "101px",
          valueColumn: "battery_level",
          template: (device) =>
            skeletonOr(
              !this.entities,
              html`<ha-skeleton-text></ha-skeleton-text>`,
              () => {
                const batteryEntityPair = device.battery_entity;

                const battery =
                  batteryEntityPair && batteryEntityPair[0]
                    ? this._batteryStates[batteryEntityPair[0]]
                    : undefined;

                const batteryDomain = battery
                  ? computeStateDomain(battery)
                  : undefined;

                const batteryCharging =
                  batteryEntityPair && batteryEntityPair[1]
                    ? this._batteryStates[batteryEntityPair[1]]
                    : undefined;

                return battery &&
                  (batteryDomain === "binary_sensor" ||
                    !isNaN(Number(battery.state)))
                  ? html`
                      ${
                        batteryDomain === "sensor"
                          ? html`<span
                              >${this._formatEntityState(battery)}</span
                            >`
                          : nothing
                      }
                      <ha-battery-icon
                        .batteryStateObj=${battery}
                        .batteryChargingStateObj=${batteryCharging}
                      ></ha-battery-icon>
                    `
                  : "—";
              }
            ),
        },
        created_at: getCreatedAtTableColumn(localize, locale, config),
        modified_at: getModifiedAtTableColumn(localize, locale, config),
        disabled_by: {
          title: localize("ui.panel.config.devices.picker.state"),
          type: "icon",
          defaultHidden: true,
          sortable: true,
          filterable: true,
          minWidth: "80px",
          maxWidth: "80px",
          template: (device) =>
            device.disabled_by
              ? html`
                  <div
                    tabindex="0"
                    style="display:inline-block; position: relative;"
                  >
                    <ha-svg-icon
                      .id="svg-icon-${device.id}"
                      .path=${mdiCancel}
                    ></ha-svg-icon>
                    <ha-tooltip .for="svg-icon-${device.id}" placement="left">
                      ${localize(
                        "ui.panel.config.entities.picker.status.disabled"
                      )}
                    </ha-tooltip>
                  </div>
                `
              : "—",
        },
        labels: getLabelsTableColumn(),
      } as DataTableColumnContainer<DeviceItem>;
    }
  );

  private _renderAreaItems = (slot = "") =>
    html`${Object.values(this._areas).map(
        (area) =>
          html`<ha-dropdown-item .value=${`area_${area.area_id}`} .slot=${slot}>
            ${
              area.icon
                ? html`<ha-icon slot="icon" .icon=${area.icon}></ha-icon>`
                : html`<ha-svg-icon
                    slot="icon"
                    .path=${mdiTextureBox}
                  ></ha-svg-icon>`
            }
            ${area.name}
          </ha-dropdown-item>`
      )}
      <ha-dropdown-item value="area_no" .slot=${slot}>
        ${this._i18n.localize(
          "ui.panel.config.devices.picker.bulk_actions.no_area"
        )}
      </ha-dropdown-item>
      <wa-divider .slot=${slot}></wa-divider>
      <ha-dropdown-item value="area_create" .slot=${slot}>
        ${this._i18n.localize(
          "ui.panel.config.devices.picker.bulk_actions.add_area"
        )}
      </ha-dropdown-item>`;

  private _renderLabelItems = (slot = "") =>
    html`${this._labels?.map((label) => {
        const selected = this._selected.every((deviceId) =>
          this._devices[deviceId]?.labels.includes(label.label_id)
        );
        const partial =
          !selected &&
          this._selected.some((deviceId) =>
            this._devices[deviceId]?.labels.includes(label.label_id)
          );
        return html`<ha-dropdown-item
          .slot=${slot}
          .value=${`label_${label.label_id}`}
          .action=${selected ? "remove" : "add"}
          keep-open
          type="checkbox"
          .checked=${selected}
          .indeterminate=${partial}
        >
          <ha-label
            .color=${label.color}
            .description=${label.description || undefined}
          >
            ${
              label.icon
                ? html`<ha-icon slot="icon" .icon=${label.icon}></ha-icon>`
                : nothing
            }
            ${label.name}
          </ha-label>
        </ha-dropdown-item>`;
      })}
      <wa-divider .slot=${slot}></wa-divider>
      <ha-dropdown-item value="label_create" .slot=${slot}>
        ${this._i18n.localize("ui.panel.config.labels.add_label")}
      </ha-dropdown-item>`;

  protected render(): TemplateResult {
    const { devicesOutput } = this._devicesAndFilterDomains(
      this._devices,
      this.entries,
      this.entriesFailed,
      this.entities,
      this._areas,
      this._floors,
      this._batteryStates,
      this.manifests,
      this._filters,
      this._i18n.localize,
      this._labels
    );

    const areasInOverflow =
      (this._sizeController.value && this._sizeController.value < 700) ||
      (!this._sizeController.value && this._ui.dockedSidebar === "docked");

    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config"
        .tabs=${configSections.devices}
        .route=${this.route}
        .searchLabel=${this._i18n.localize(
          "ui.panel.config.devices.picker.search",
          { number: devicesOutput.length }
        )}
        .columns=${this._columns(
          this._i18n.localize,
          this._i18n.locale,
          this._hassConfig!,
          this._ui?.themes?.darkMode,
          this._brandsAccessToken
        )}
        .data=${devicesOutput}
        .loadError=${
          this.entriesFailed
            ? this._i18n.localize(
                "ui.panel.config.devices.config_entries_load_failed"
              )
            : undefined
        }
        @retry-load=${this._reloadConfigEntries}
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        .filter=${this._tableSettings.search}
        has-filters
        .filters=${countActiveFilters(
          Object.values(this._filters).map((filter) => filter.value)
        )}
        .initialGroupColumn=${this._tableSettings.grouping}
        .renderGroupActions=${
          this._groupActions(
            this._tableSettings.grouping,
            "integration",
            devicesOutput,
            deviceDomains
          ) ?? this._areaGroupActions(this._tableSettings.grouping, this._areas)
        }
        .initialCollapsedGroups=${this._activeCollapsed}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @clear-filter=${this._clearFilter}
        @search-changed=${this._tableSettings.searchChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        @row-click=${this._handleRowClicked}
        clickable
        sync-url
        has-fab
        class=${this.narrow ? "narrow" : ""}
      >
        <ha-integration-overflow-menu
          slot="toolbar-icon"
        ></ha-integration-overflow-menu>
        <ha-button slot="fab" size="l" @click=${this._addDevice}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.devices.add_device")}
        </ha-button>
        ${
          this._tableSettings.grouping === "floor"
            ? Object.values(this.hass.floors ?? {}).map(
                (floor) => html`
                  <ha-floor-group-actions
                    slot=${groupActionsSlot(computeFloorName(floor))}
                    .floor=${floor}
                  ></ha-floor-group-actions>
                `
              )
            : nothing
        }
        ${
          Array.isArray(this._filters.config_entry?.value) &&
          this._filters.config_entry?.value.length
            ? html`<ha-alert slot="filter-pane">
                ${this._i18n.localize(
                  "ui.panel.config.devices.filtering_by_config_entry"
                )}
                ${skeletonOr(
                  !this.entries,
                  html`<ha-skeleton-text></ha-skeleton-text>`,
                  () =>
                    this.entries?.find(
                      (entry) =>
                        entry.entry_id === this._filters.config_entry!.value![0]
                    )?.title || this._filters.config_entry!.value![0]
                )}${
                  this._filters.config_entry.value.length === 1 &&
                  Array.isArray(this._filters.sub_entry?.value) &&
                  this._filters.sub_entry.value.length
                    ? html` (${
                        this._subEntries?.find(
                          (entry) =>
                            entry.subentry_id ===
                            this._filters.sub_entry!.value![0]
                        )?.title || this._filters.sub_entry!.value![0]
                      })`
                    : nothing
                }
              </ha-alert>`
            : nothing
        }
        <ha-filter-floor-areas
          type="device"
          .value=${this._filters["ha-filter-floor-areas"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-floor-areas"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-floor-areas>
        <ha-filter-integrations
          .value=${this._filters["ha-filter-integrations"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-integrations"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-integrations>
        <ha-filter-states
          .value=${this._filters["ha-filter-states"]?.value}
          .states=${this._states(this._i18n.localize)}
          .label=${this._i18n.localize("ui.panel.config.devices.picker.state")}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-states"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-states>
        <ha-filter-labels
          .value=${this._filters["ha-filter-labels"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-labels"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-labels>

        ${
          !this.narrow
            ? html`<ha-dropdown
                  slot="selection-bar"
                  @wa-select=${this._handleBulkLabel}
                >
                  <ha-assist-chip
                    slot="trigger"
                    .label=${this._i18n.localize(
                      "ui.panel.config.automation.picker.bulk_actions.add_label"
                    )}
                  >
                    <ha-svg-icon
                      slot="trailing-icon"
                      .path=${mdiMenuDown}
                    ></ha-svg-icon>
                  </ha-assist-chip>
                  ${this._renderLabelItems()}
                </ha-dropdown>

                ${
                  areasInOverflow
                    ? nothing
                    : html`<ha-dropdown
                        slot="selection-bar"
                        @wa-select=${this._handleBulkArea}
                      >
                        <ha-assist-chip
                          slot="trigger"
                          .label=${this._i18n.localize(
                            "ui.panel.config.devices.picker.bulk_actions.move_area"
                          )}
                        >
                          <ha-svg-icon
                            slot="trailing-icon"
                            .path=${mdiMenuDown}
                          ></ha-svg-icon>
                        </ha-assist-chip>
                        ${this._renderAreaItems()}
                      </ha-dropdown>`
                }`
            : nothing
        }
        <ha-dropdown slot="selection-bar" @wa-select=${this._handleBulkAction}>
          ${
            this.narrow
              ? html`<ha-assist-chip
                  .label=${this._i18n.localize(
                    "ui.panel.config.automation.picker.bulk_action"
                  )}
                  slot="trigger"
                >
                  <ha-svg-icon
                    slot="trailing-icon"
                    .path=${mdiMenuDown}
                  ></ha-svg-icon>
                </ha-assist-chip>`
              : html`<ha-icon-button
                  .path=${mdiDotsVertical}
                  .label=${this._i18n.localize(
                    "ui.panel.config.automation.picker.bulk_action"
                  )}
                  slot="trigger"
                ></ha-icon-button>`
          }
          ${
            this.narrow
              ? html`<ha-dropdown-item>
                  ${this._i18n.localize(
                    "ui.panel.config.automation.picker.bulk_actions.add_label"
                  )}
                  ${this._renderLabelItems("submenu")}
                </ha-dropdown-item>`
              : nothing
          }
          ${
            areasInOverflow
              ? html`<ha-dropdown-item>
                    ${this._i18n.localize(
                      "ui.panel.config.devices.picker.bulk_actions.move_area"
                    )}
                    ${this._renderAreaItems("submenu")}
                  </ha-dropdown-item>
                  <wa-divider></wa-divider>`
              : nothing
          }
          <ha-dropdown-item
            value="delete_selected"
            .disabled=${!this._selectedCanDelete.length}
            variant="danger"
          >
            <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.devices.picker.bulk_actions.delete_selected.button"
            )}
          </ha-dropdown-item>
        </ha-dropdown>
      </hass-tabs-subpage-data-table>
    `;
  }

  private async _loadSubEntries(entryId: string) {
    this._subEntries = await getSubEntries(this._api.callWS, entryId);
  }

  private _filterExpanded(ev) {
    if (ev.detail.expanded) {
      this._expandedFilter = ev.target.localName;
    } else if (this._expandedFilter === ev.target.localName) {
      this._expandedFilter = undefined;
    }
  }

  private _filterChanged(ev) {
    const type = ev.target.localName;
    const filters = { ...this._filters, [type]: ev.detail };

    // A filter can still finish looking up its items after the page is left.
    // Keep them for when the page comes back, but leave the URL alone.
    if (!this.isConnected) {
      this._filters = filters;

      return;
    }

    // A filter also sends the value it was given, once it has found its items.
    // Only a change to what the URL holds is the user's, so a link isn't stored.
    if (
      devicesFilterQueryString(filters) !==
      devicesFilterQueryString(this._filters)
    ) {
      this._storageFilters = { ...this._storageFilters, [type]: ev.detail };
    }

    this._filters = filters;
    this._writeFilters();
  }

  private _batteryEntity(
    deviceId: string,
    deviceEntityLookup: DeviceEntityLookup,
    states: HassEntityStates
  ): string | undefined {
    const batteryEntity = findBatteryEntity(
      states,
      deviceEntityLookup[deviceId] || []
    );
    return batteryEntity ? batteryEntity.entity_id : undefined;
  }

  private _batteryChargingEntity(
    deviceId: string,
    deviceEntityLookup: DeviceEntityLookup,
    states: HassEntityStates
  ): string | undefined {
    const batteryChargingEntity = findBatteryChargingEntity(
      states,
      deviceEntityLookup[deviceId] || []
    );
    return batteryChargingEntity ? batteryChargingEntity.entity_id : undefined;
  }

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const deviceId = ev.detail.id;
    navigate(`/config/devices/device/${deviceId}`);
  }

  private _addDevice() {
    const { filteredConfigEntry, filteredDomains } =
      this._devicesAndFilterDomains(
        this._devices,
        this.entries,
        this.entriesFailed,
        this.entities,
        this._areas,
        this._floors,
        this._batteryStates,
        this.manifests,
        this._filters,
        this._i18n.localize,
        this._labels
      );

    if (
      filteredDomains.size === 1 &&
      (PROTOCOL_INTEGRATIONS as readonly string[]).includes(
        [...filteredDomains][0]
      )
    ) {
      protocolIntegrationPicked(
        this,
        this._api.callWS,
        this._i18n.localize,
        this._i18n.loadBackendTranslation,
        this._hassConfig!,
        [...filteredDomains][0],
        {
          config_entry: filteredConfigEntry?.entry_id,
        }
      );
      return;
    }

    const integrations = this._filters["ha-filter-integrations"]?.value;
    showAddIntegrationDialog(this, {
      domain:
        Array.isArray(integrations) && integrations.length === 1
          ? integrations[0]
          : undefined,
      navigateToResult: true,
    });
  }

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    this._selected = ev.detail.value;
  }

  private _handleBulkArea(ev: HaDropdownSelectEvent) {
    const area = ev.detail.item.value;

    if (area === "area_create") {
      this._bulkCreateArea();
      return;
    }
    if (area === "area_no") {
      this._bulkAddArea(null);
      return;
    }

    this._bulkAddArea(area.substring(5));
  }

  private async _bulkAddArea(area: string | null) {
    const promises: Promise<DeviceRegistryEntry>[] = [];
    this._selected.forEach((deviceId) => {
      promises.push(
        updateDeviceRegistryEntry(this._api.callWS, deviceId, {
          area_id: area,
        })
      );
    });
    const result = await Promise.allSettled(promises);
    if (hasRejectedItems(result)) {
      const rejected = rejectedItems(result);
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.common.multiselect.failed",
          {
            number: rejected.length,
          }
        ),
        text: html`<pre>
${rejected
            .map((r) => r.reason.message || r.reason.code || r.reason)
            .join("\r\n")}</pre>`,
      });
    }
  }

  private _bulkCreateArea = () => {
    showAreaRegistryDetailDialog(this, {
      createEntry: async (values) => {
        const area = await createAreaRegistryEntry(this._api, values);
        this._bulkAddArea(area.area_id);
        return area;
      },
    });
  };

  private async _handleBulkLabel(ev: HaDropdownSelectEvent) {
    ev.preventDefault(); // Prevent the dropdown from closing

    const label = ev.detail.item.value;

    if (!label) {
      return;
    }

    if (label === "label_create") {
      this._bulkCreateLabel();
      return;
    }

    const action = (ev.detail.item as any).action;
    await this._bulkLabel(label.substring(6), action);
  }

  private async _bulkLabel(label: string, action: "add" | "remove") {
    const promises: Promise<DeviceRegistryEntry>[] = [];
    this._selected.forEach((deviceId) => {
      promises.push(
        updateDeviceRegistryEntry(this._api.callWS, deviceId, {
          labels:
            action === "add"
              ? this._devices[deviceId].labels.concat(label)
              : this._devices[deviceId].labels.filter((lbl) => lbl !== label),
        })
      );
    });
    const result = await Promise.allSettled(promises);
    if (hasRejectedItems(result)) {
      const rejected = rejectedItems(result);
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.common.multiselect.failed",
          {
            number: rejected.length,
          }
        ),
        text: html`<pre>
${rejected
            .map((r) => r.reason.message || r.reason.code || r.reason)
            .join("\r\n")}</pre>`,
      });
    }
  }

  private _bulkCreateLabel = () => {
    showLabelDetailDialog(this, {
      createEntry: async (values) => {
        const label = await createLabelRegistryEntry(this._api.callWS, values);
        this._bulkLabel(label.label_id, "add");
      },
    });
  };

  private _deleteSelected = () => {
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.devices.picker.bulk_actions.delete_selected.confirm_title"
      ),
      text:
        this._selectedCanDelete.length === this._selected.length
          ? this._i18n.localize(
              "ui.panel.config.devices.picker.bulk_actions.delete_selected.confirm_text"
            )
          : this._i18n.localize(
              "ui.panel.config.devices.picker.bulk_actions.delete_selected.confirm_partly_text",
              {
                deletable: this._selectedCanDelete.length,
                selected: this._selected.length,
              }
            ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
      confirm: async () => {
        const proms: Promise<null>[] = [];
        this._selectedCanDelete.forEach((deviceId) => {
          proms.push(removeDeviceFromRegistry(this._api.callWS, deviceId));
        });
        const results = await Promise.allSettled(proms);
        if (hasRejectedItems(results)) {
          showAlertDialog(this, {
            text: this._i18n.localize(
              "ui.panel.config.devices.picker.bulk_actions.delete_selected.partial_failure"
            ),
            title: this._i18n.localize(
              "ui.panel.config.devices.picker.bulk_actions.delete_selected.partial_failure_title"
            ),
          });
        }
        this._clearSelection();
      },
    });
  };

  private _clearSelection() {
    this._dataTable.clearSelection();
  }

  private _groupActions = memoizeOne(
    integrationGroupActions<{ domains: string[] }>
  );

  private _areaGroupActions = memoizeOne(areaGroupActions);

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }

  private _handleBulkAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;

    if (!action) {
      return;
    }

    if (action === "delete_selected") {
      this._deleteSelected();
    }

    if (action.startsWith("label_")) {
      this._handleBulkLabel(ev);
      return;
    }

    if (action.startsWith("area_")) {
      this._handleBulkArea(ev);
    }
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        :host {
          display: block;
        }
        hass-tabs-subpage-data-table {
          --data-table-row-height: 60px;
        }
        hass-tabs-subpage-data-table.narrow {
          --data-table-row-height: 72px;
        }
        .clear {
          color: var(--primary-color);
          padding-left: 8px;
          padding-inline-start: 8px;
          text-transform: uppercase;
          direction: var(--direction);
        }
        ha-assist-chip {
          --ha-assist-chip-container-shape: 10px;
        }
        ha-alert ha-skeleton-text {
          --ha-skeleton-text-width: 100px;
        }
        ha-dropdown::part(menu),
        ha-dropdown::part(submenu) {
          --auto-size-available-width: calc(50vw - var(--ha-space-4));
        }
        ha-dropdown ha-assist-chip {
          --ha-assist-chip-trailing-space: 8px;
        }
      `,
      haStyle,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-devices-dashboard": HaConfigDeviceDashboard;
  }
}
