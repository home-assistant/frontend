import { mdiSwapHorizontal } from "@mdi/js";
import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import { computeAreaName } from "../../common/entity/compute_area_name";
import { computeDeviceName } from "../../common/entity/compute_device_name";
import { getDeviceArea } from "../../common/entity/context/get_device_context";
import { computeRTL } from "../../common/util/compute_rtl";
import { getConfigEntries, type ConfigEntry } from "../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  internationalizationContext,
  registriesContext,
  statesContext,
  uiContext,
} from "../../data/context";
import {
  deviceComboBoxKeys,
  getDevices,
  type DevicePickerItem,
} from "../../data/device/device_picker";
import {
  fetchDeviceCompositeSplits,
  type DeviceCompositeSplits,
  type DeviceRegistryEntry,
} from "../../data/device/device_registry";
import type { HaEntityPickerEntityFilterFunc } from "../../data/entity/entity";
import { domainToName } from "../../data/integration";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantUI,
} from "../../types";
import { brandsUrl } from "../../util/brands-url";
import "../ha-alert";
import "../ha-button";
import "../ha-generic-picker";
import type { HaGenericPicker } from "../ha-generic-picker";
import type {
  PickerComboBoxItem,
  PickerComboBoxSearchFn,
} from "../ha-picker-combo-box";
import "../ha-svg-icon";
import "../ha-tree-indicator";
import { showDeviceReplacedDialog } from "./show-dialog-device-replaced";

export type HaDevicePickerDeviceFilterFunc = (
  device: DeviceRegistryEntry
) => boolean;

export type HaDevicePickerEntityFilterFunc = (
  entity: HassEntityState
) => boolean;

@customElement("ha-device-picker")
export class HaDevicePicker extends LitElement {
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: (ui) => ui?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (config) => config?.auth?.data.hassUrl,
  })
  private _hassUrl?: string;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api?: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  // eslint-disable-next-line lit/no-native-attributes
  @property({ type: Boolean }) public autofocus = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = false;

  @property() public label?: string;

  @property() public value?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public invalid = false;

  @property({ attribute: "error-message" }) public errorMessage?: string;

  @property() public placeholder?: string;

  @property({ type: String, attribute: "search-label" })
  public searchLabel?: string;

  @property({ attribute: false }) public createDomains?: string[];

  /**
   * Show only devices with entities from specific domains.
   * @type {Array}
   * @attr include-domains
   */
  @property({ type: Array, attribute: "include-domains" })
  public includeDomains?: string[];

  /**
   * Show no devices with entities of these domains.
   * @type {Array}
   * @attr exclude-domains
   */
  @property({ type: Array, attribute: "exclude-domains" })
  public excludeDomains?: string[];

  /**
   * Show only devices with entities of these device classes.
   * @type {Array}
   * @attr include-device-classes
   */
  @property({ type: Array, attribute: "include-device-classes" })
  public includeDeviceClasses?: string[];

  /**
   * List of devices to be excluded.
   * @type {Array}
   * @attr exclude-devices
   */
  @property({ type: Array, attribute: "exclude-devices" })
  public excludeDevices?: string[];

  @property({ attribute: false })
  public deviceFilter?: HaDevicePickerDeviceFilterFunc;

  @property({ attribute: false })
  public entityFilter?: HaDevicePickerEntityFilterFunc;

  @property({ attribute: "hide-clear-icon", type: Boolean })
  public hideClearIcon = false;

  /**
   * The split devices that can actually replace the current value, when the
   * caller knows better than this picker. Narrows the replacement candidates,
   * so the user is only asked to choose when there is a real choice.
   */
  @property({ attribute: false })
  public replacementDeviceIds?: string[];

  @query("ha-generic-picker") private _picker?: HaGenericPicker;

  @state() private _configEntryLookup: Record<string, ConfigEntry> = {};

  @state() private _compositeSplits?: DeviceCompositeSplits;

  private _loadingCompositeSplits = false;

  private _getDevicesMemoized = memoizeOne(
    (
      states: HomeAssistant["states"],
      registries: ContextType<typeof registriesContext>,
      i18n: ContextType<typeof internationalizationContext>,
      configEntryLookup: Record<string, ConfigEntry>,
      includeDomains?: string[],
      excludeDomains?: string[],
      includeDeviceClasses?: string[],
      deviceFilter?: HaDevicePickerDeviceFilterFunc,
      entityFilter?: HaEntityPickerEntityFilterFunc,
      excludeDevices?: string[],
      value?: string
    ) =>
      getDevices({
        states,
        areas: registries.areas,
        devices: registries.devices,
        entities: registries.entities,
        localize: i18n.localize,
        language: i18n.locale.language,
        translationMetadata: i18n.translationMetadata,
        configEntryLookup,
        includeDomains,
        excludeDomains,
        includeDeviceClasses,
        deviceFilter,
        entityFilter,
        excludeDevices,
        value,
        nested: true,
      })
  );

  protected firstUpdated(_changedProperties: PropertyValues<this>): void {
    super.firstUpdated(_changedProperties);
    this._loadConfigEntries();
  }

  protected willUpdate(changedProperties: PropertyValues): void {
    const devices = this._registries?.devices;
    if (
      !devices ||
      !this.value ||
      this._compositeSplits !== undefined ||
      this._loadingCompositeSplits
    ) {
      return;
    }
    const oldRegistries = changedProperties.get("_registries") as
      ContextType<typeof registriesContext> | undefined;
    const devicesChanged =
      changedProperties.has("_registries") &&
      devices !== oldRegistries?.devices;
    if (
      (changedProperties.has("value") || devicesChanged) &&
      !devices[this.value]
    ) {
      // The selected device is not in the registry; it might be a legacy
      // composite device that was split into separate devices. Fetch the
      // split map so we can offer to replace the reference.
      this._loadCompositeSplits();
    }
  }

  private async _loadConfigEntries() {
    if (!this._api) {
      return;
    }
    const configEntries = await getConfigEntries(this._api);
    this._configEntryLookup = Object.fromEntries(
      configEntries.map((entry) => [entry.entry_id, entry])
    );
  }

  private async _loadCompositeSplits() {
    if (!this._api || !this._connection) {
      return;
    }
    this._loadingCompositeSplits = true;
    try {
      this._compositeSplits = await fetchDeviceCompositeSplits(
        this._connection.connection,
        this._api.callWS
      );
    } catch (_err) {
      this._compositeSplits = {};
    } finally {
      this._loadingCompositeSplits = false;
    }
  }

  private _getReplacement = memoizeOne(
    (
      value: string | undefined,
      devices: HomeAssistant["devices"],
      compositeSplits: DeviceCompositeSplits | undefined,
      items: (DevicePickerItem | string)[],
      replacementDeviceIds: string[] | undefined
    ) => {
      if (!value || !compositeSplits || devices[value]) {
        return undefined;
      }
      const split = compositeSplits[value];
      if (!split) {
        return undefined;
      }
      // Keep only the split devices that pass this picker's filters. In
      // practice usually exactly one of the split devices matches.
      const selectableIds = new Set(
        items
          .filter((item): item is DevicePickerItem => typeof item !== "string")
          .map((item) => item.id)
      );
      const candidates = split.split_ids.filter(
        (id) =>
          selectableIds.has(id) &&
          (!replacementDeviceIds || replacementDeviceIds.includes(id))
      );
      return { candidates, primaryId: split.primary_id };
    }
  );

  private _getItems = () =>
    this._getDevicesMemoized(
      this._states,
      this._registries,
      this._i18n,
      this._configEntryLookup,
      this.includeDomains,
      this.excludeDomains,
      this.includeDeviceClasses,
      this.deviceFilter,
      this.entityFilter,
      this.excludeDevices,
      this.value
    );

  // The fuzzy search ranks matches by relevance, which would pull a child device
  // above its parent (the parent often only matches through the lower-weighted
  // child names). Restore the nested order from the full item list and recompute
  // which child is last, so the tree connectors stay correct while searching.
  private _searchFn: PickerComboBoxSearchFn<DevicePickerItem> = (
    _search,
    filteredItems,
    allItems
  ) => {
    const matchedIds = new Set(filteredItems.map((item) => item.id));
    const ordered = allItems.filter((item) => matchedIds.has(item.id));
    // Keep any items the search added that are not part of the nested list
    // (for example the "no items available" placeholder or additional items).
    const orderedIds = new Set(ordered.map((item) => item.id));
    const extras = filteredItems.filter((item) => !orderedIds.has(item.id));

    return [
      ...ordered.map((item, index) => {
        if (!item.is_child) {
          return item;
        }
        const nextItem = ordered[index + 1];
        return { ...item, last: !nextItem || !nextItem.is_child };
      }),
      ...extras,
    ];
  };

  private _valueRenderer = memoizeOne(
    (
      configEntriesLookup: Record<string, ConfigEntry>,
      isReplaced: boolean,
      registries: ContextType<typeof registriesContext>,
      localize: ContextType<typeof internationalizationContext>["localize"],
      darkMode: boolean | undefined,
      hassUrl: string | undefined,
      _brandsAccessToken: string | undefined
    ) =>
      (value: string) => {
        const deviceId = value;
        const device = registries.devices[deviceId];

        if (!device) {
          // The removed device has no name left to show, so say what happened
          // to it instead. The alert below names the replacements. Without a
          // replacement, fall back to the normal "not found" display.
          if (isReplaced) {
            return html`
              <ha-svg-icon
                slot="start"
                .path=${mdiSwapHorizontal}
              ></ha-svg-icon>
              <span slot="headline"
                >${localize("ui.components.device-picker.device_replaced")}</span
              >
            `;
          }
          return html`<span slot="headline">${deviceId}</span>`;
        }

        const area = getDeviceArea(
          device,
          registries.areas,
          registries.devices
        );

        const deviceName = device ? computeDeviceName(device) : undefined;
        const areaName = area ? computeAreaName(area) : undefined;

        const primary = deviceName;
        const secondary = areaName;

        const configEntry = device.primary_config_entry
          ? configEntriesLookup[device.primary_config_entry]
          : undefined;

        return html`
          ${
            configEntry
              ? html`<img
                  slot="start"
                  alt=""
                  crossorigin="anonymous"
                  referrerpolicy="no-referrer"
                  src=${brandsUrl(
                    {
                      domain: configEntry.domain,
                      type: "icon",
                      darkOptimized: darkMode,
                    },
                    hassUrl
                  )}
                />`
              : nothing
          }
          <span slot="headline">${primary}</span>
          <span slot="supporting-text">${secondary}</span>
        `;
      }
  );

  private _rowRenderer: RenderItemFunction<DevicePickerItem> = (item) => {
    const rtl = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );
    return html`
      <ha-combo-box-item
        style=${
          item.is_child
            ? "--ha-combo-box-item-padding-inline-start: var(--ha-space-12);"
            : ""
        }
      >
        ${
          item.is_child
            ? html`<ha-tree-indicator
                style=${styleMap({
                  width: "var(--ha-space-12)",
                  position: "absolute",
                  top: "0",
                  height: "100%",
                  left: rtl ? undefined : "var(--ha-space-1)",
                  right: rtl ? "var(--ha-space-1)" : undefined,
                  transform: rtl ? "scaleX(-1)" : "",
                })}
                .end=${item.last}
                slot="start"
              ></ha-tree-indicator>`
            : nothing
        }
        ${
          item.domain
            ? html`
                <img
                  slot="start"
                  alt=""
                  crossorigin="anonymous"
                  referrerpolicy="no-referrer"
                  src=${brandsUrl(
                    {
                      domain: item.domain,
                      type: "icon",
                      darkOptimized: this._darkMode,
                    },
                    this._hassUrl
                  )}
                />
              `
            : nothing
        }

        <span slot="headline">${item.primary}</span>
        ${
          item.secondary
            ? html`<span slot="supporting-text">${item.secondary}</span>`
            : nothing
        }
        ${
          item.domain_name
            ? html`
                <div slot="trailing-supporting-text" class="domain">
                  ${item.domain_name}
                </div>
              `
            : nothing
        }
      </ha-combo-box-item>
    `;
  };

  // Match the integration name shown in the trailing text of each device row,
  // so similarly named devices remain distinguishable to screen-reader users.
  private _getOptionAnnouncementDetail = (item: PickerComboBoxItem) =>
    (item as DevicePickerItem).domain_name;

  protected render() {
    const placeholder =
      this.placeholder ??
      this._i18n.localize("ui.components.device-picker.placeholder");

    // Only resolve a replacement (which needs the full item list) when the
    // value is a missing device that we know was replaced, to avoid computing
    // the item list on every render for the common case.
    const replacement =
      this.value &&
      !this._registries.devices[this.value] &&
      this._compositeSplits?.[this.value]
        ? this._getReplacement(
            this.value,
            this._registries.devices,
            this._compositeSplits,
            this._getItems(),
            this.replacementDeviceIds
          )
        : undefined;

    // Only treat the value as "replaced" when there is an available
    // replacement device; otherwise fall back to normal "not found" behavior.
    const canReplace = !!replacement?.candidates.length;

    const valueRenderer = this._valueRenderer(
      this._configEntryLookup,
      canReplace,
      this._registries,
      this._i18n.localize,
      this._darkMode,
      this._hassUrl,
      this._brandsAccessToken
    );

    return html`
      <ha-generic-picker
        .noUnknownState=${canReplace}
        .autofocus=${this.autofocus}
        .disabled=${this.disabled}
        .helper=${this.helper}
        .invalid=${this.invalid}
        .errorMessage=${this.errorMessage}
        .label=${this.label}
        .searchLabel=${this.searchLabel}
        .notFoundLabel=${this._notFoundLabel}
        .emptyLabel=${this._i18n.localize(
          "ui.components.device-picker.no_devices"
        )}
        .placeholder=${placeholder}
        .value=${this.value}
        .rowRenderer=${this._rowRenderer}
        .getOptionAnnouncementDetail=${this._getOptionAnnouncementDetail}
        .getItems=${this._getItems}
        .searchFn=${this._searchFn}
        no-sort
        .hideClearIcon=${this.hideClearIcon}
        .valueRenderer=${valueRenderer}
        .searchKeys=${deviceComboBoxKeys}
        .unknownItemText=${this._i18n.localize(
          "ui.components.device-picker.unknown"
        )}
        @value-changed=${this._valueChanged}
      >
      </ha-generic-picker>
      ${canReplace ? this._renderReplacedAlert(replacement!) : nothing}
    `;
  }

  private _renderReplacedAlert(replacement: {
    candidates: string[];
    primaryId: string | null;
  }) {
    const { candidates } = replacement;

    // The split devices all inherit the composite's name, so the integration is
    // what tells them apart.
    const replacementDevice =
      candidates.length === 1
        ? this._registries.devices[candidates[0]]
        : undefined;
    const replacementName = replacementDevice
      ? computeDeviceName(replacementDevice)
      : undefined;
    const replacementDomain = replacementDevice?.primary_config_entry
      ? this._configEntryLookup[replacementDevice.primary_config_entry]?.domain
      : undefined;

    return html`
      <ha-alert alert-type="warning">
        ${
          replacementName && replacementDomain
            ? this._i18n.localize(
                "ui.components.device-picker.device_replaced_by_one_integration",
                {
                  device: replacementName,
                  integration: domainToName(
                    this._i18n.localize,
                    replacementDomain
                  ),
                }
              )
            : replacementName
              ? this._i18n.localize(
                  "ui.components.device-picker.device_replaced_by_one",
                  { device: replacementName }
                )
              : this._i18n.localize(
                  "ui.components.device-picker.device_replaced_by_multiple",
                  { count: candidates.length }
                )
        }
        <ha-button
          slot="action"
          appearance="plain"
          variant="warning"
          @click=${this._handleReplace}
        >
          ${
            candidates.length === 1
              ? this._i18n.localize(
                  "ui.components.device-picker.replace_update"
                )
              : this._i18n.localize(
                  "ui.components.device-picker.replace_choose"
                )
          }
        </ha-button>
      </ha-alert>
    `;
  }

  private _handleReplace = () => {
    const replacement = this._getReplacement(
      this.value,
      this._registries.devices,
      this._compositeSplits,
      this._getItems(),
      this.replacementDeviceIds
    );
    if (!replacement?.candidates.length) {
      return;
    }
    const { candidates, primaryId } = replacement;
    if (candidates.length === 1) {
      this._setValue(candidates[0]);
      return;
    }
    showDeviceReplacedDialog(this, {
      originalDeviceId: this.value!,
      candidates,
      primaryId,
      onResolved: (deviceId) => this._setValue(deviceId),
    });
  };

  private _setValue(value: string) {
    this.value = value;
    fireEvent(this, "value-changed", { value });
  }

  public async open() {
    await this.updateComplete;
    await this._picker?.open();
  }

  private _valueChanged(ev) {
    ev.stopPropagation();
    const value = ev.detail.value;
    this.value = value;
    fireEvent(this, "value-changed", { value });
  }

  private _notFoundLabel = (search: string) =>
    this._i18n.localize("ui.components.device-picker.no_match", {
      term: html`<b>‘${search}’</b>`,
    });

  static styles = css`
    ha-alert {
      display: block;
      margin-top: 8px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-picker": HaDevicePicker;
  }
}
