import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import { caseInsensitiveStringCompare } from "../../common/string/compare";
import type { LocalizeFunc } from "../../common/translations/localize";
import {
  apiContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { DeviceAutomation } from "../../data/device/device_automation";
import {
  deviceAutomationsEqual,
  sortDeviceAutomations,
} from "../../data/device/device_automation";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";
import { entityRegistryById } from "../../data/entity/entity_registry";
import type {
  CallWS,
  HomeAssistantFormatters,
  ValueChangedEvent,
} from "../../types";
import "../ha-combo-box-item";
import "../ha-generic-picker";
import {
  DEFAULT_ROW_RENDERER_CONTENT,
  type PickerComboBoxItem,
} from "../ha-picker-combo-box";
import type { PickerValueRenderer } from "../ha-picker-field";

const NO_AUTOMATION_KEY = "NO_AUTOMATION";

export abstract class HaDeviceAutomationPicker<
  T extends DeviceAutomation,
> extends LitElement {
  @property() public label?: string;

  @property({ attribute: false }) public deviceId?: string;

  @property({ type: Object }) public value?: T;

  @property({ type: Boolean }) public invalid = false;

  @property({ attribute: "error-message" }) public errorMessage?: string;

  @state() private _automations?: T[];

  // Trigger an empty render so we start with a clean DOM.
  // paper-listbox does not like changing things around.
  @state() private _renderEmpty = false;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  protected _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (
      this: HaDeviceAutomationPicker<DeviceAutomation>,
      states
    ) {
      const registryById = entityRegistryById(this._entityReg ?? []);
      const picked: HassEntityStates = {};
      [...(this._automations ?? []), this.value].forEach((automation) => {
        const id = automation?.entity_id;
        const entityId = id?.includes(".")
          ? id
          : id && registryById[id]?.entity_id;
        if (entityId && states?.[entityId]) {
          picked[entityId] = states[entityId];
        }
      });
      return preserveUnchangedEntityStatesRecord(this._states, picked);
    },
    watch: ["_automations", "value", "_entityReg"],
  })
  private _states: HassEntityStates = {};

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
  private _api!: ContextType<typeof apiContext>;

  protected get NO_AUTOMATION_TEXT() {
    return this._i18n.localize(
      "ui.panel.config.devices.automation.actions.no_actions"
    );
  }

  /** Error shown when the picked device has nothing to choose from. */
  protected get NOT_SUPPORTED_TEXT() {
    return this._i18n.localize(
      "ui.panel.config.devices.automation.actions.not_supported"
    );
  }

  private _localizeDeviceAutomation: (
    localize: LocalizeFunc,
    states: HassEntityStates,
    formatEntityName: HomeAssistantFormatters["formatEntityName"],
    entityRegistry: EntityRegistryEntry[],
    automation: T
  ) => string;

  private _fetchDeviceAutomations: (
    callWS: CallWS,
    deviceId: string
  ) => Promise<T[]>;

  private _createNoAutomation: (deviceId?: string) => T;

  constructor(
    localizeDeviceAutomation: HaDeviceAutomationPicker<T>["_localizeDeviceAutomation"],
    fetchDeviceAutomations: HaDeviceAutomationPicker<T>["_fetchDeviceAutomations"],
    createNoAutomation: HaDeviceAutomationPicker<T>["_createNoAutomation"]
  ) {
    super();
    this._localizeDeviceAutomation = localizeDeviceAutomation;
    this._fetchDeviceAutomations = fetchDeviceAutomations;
    this._createNoAutomation = createNoAutomation;
  }

  private get _value() {
    if (!this.value || !this._automations) {
      return "";
    }

    if (!this._automations.length) {
      return NO_AUTOMATION_KEY;
    }

    const idx = this._automations.findIndex((automation) =>
      deviceAutomationsEqual(this._entityReg, automation, this.value!)
    );

    if (idx === -1) {
      return this.value.alias || this.value.type || "unknown";
    }

    return `${this._automations[idx].device_id}_${idx}`;
  }

  protected render() {
    if (this._renderEmpty) {
      return nothing;
    }
    const value = this._value;

    return html`<ha-generic-picker
      .label=${this.label}
      .value=${value}
      .disabled=${this._automations?.length === 0}
      .loading=${this._automations === undefined}
      .invalid=${this.invalid}
      .errorMessage=${
        this._automations?.length === 0
          ? this.NOT_SUPPORTED_TEXT
          : this.errorMessage
      }
      .getItems=${this._getItems(
        value,
        this._automations,
        this._i18n.localize,
        this._i18n.locale.language,
        this._states,
        this._formatEntityName,
        this._entityReg
      )}
      @value-changed=${this._automationChanged}
      .rowRenderer=${this._rowRenderer}
      .valueRenderer=${this._valueRenderer}
      .unknownItemText=${this._i18n.localize(
        "ui.panel.config.devices.automation.actions.unknown_action"
      )}
      hide-clear-icon
    >
    </ha-generic-picker>`;
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);

    if (changedProps.has("deviceId")) {
      this._updateDeviceInfo();
    }
  }

  private _getItems = memoizeOne(
    (
      value: string,
      automations: T[] | undefined,
      localize: LocalizeFunc,
      language: string,
      states: HassEntityStates,
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      entityReg: EntityRegistryEntry[]
    ) => {
      if (!automations) {
        return () => undefined;
      }

      const automationListItems = automations.map((automation, idx) => {
        const primary = this._localizeDeviceAutomation(
          localize,
          states,
          formatEntityName,
          entityReg,
          automation
        );
        return {
          id: `${automation.device_id}_${idx}`,
          primary,
        };
      });

      automationListItems.sort((a, b) =>
        caseInsensitiveStringCompare(a.primary, b.primary, language)
      );

      if (value === NO_AUTOMATION_KEY) {
        automationListItems.unshift({
          id: NO_AUTOMATION_KEY,
          primary: this.NO_AUTOMATION_TEXT,
        });
      }

      return () => automationListItems;
    }
  );

  // Device automation labels (entity name + subtype) are often longer than the
  // field, so let the option wrap onto multiple lines instead of truncating.
  private _rowRenderer: RenderItemFunction<PickerComboBoxItem> = (item) =>
    html`<ha-combo-box-item multiline>
      ${DEFAULT_ROW_RENDERER_CONTENT(item)}
    </ha-combo-box-item>`;

  private _valueRenderer: PickerValueRenderer = (value: string) => {
    const automation = this._automations?.find(
      (a, idx) => value === `${a.device_id}_${idx}`
    );

    const described =
      automation ?? (this.value?.domain ? this.value : undefined);

    const text = described
      ? this._localizeDeviceAutomation(
          this._i18n.localize,
          this._states,
          this._formatEntityName,
          this._entityReg,
          described
        )
      : value === NO_AUTOMATION_KEY
        ? this.NO_AUTOMATION_TEXT
        : value;

    return html`<span slot="headline">${text}</span>`;
  };

  private async _updateDeviceInfo() {
    // Asking a removed device for its automations fails rather than returning
    // an empty list.
    this._automations = this.deviceId
      ? (
          await this._fetchDeviceAutomations(
            this._api.callWS,
            this.deviceId
          ).catch(() => [] as T[])
        ).sort(sortDeviceAutomations)
      : // No device, clear the list of automations
        [];

    // If there is no value, or if we have changed the device ID, reset the value.
    if (!this.value || this.value.device_id !== this.deviceId) {
      this._setValue(
        this._automations.length
          ? this._automations[0]
          : this._createNoAutomation(this.deviceId)
      );
    }
    this._renderEmpty = true;
    await this.updateComplete;
    this._renderEmpty = false;
  }

  private _automationChanged(ev: ValueChangedEvent<string>) {
    ev.stopPropagation();
    const value = ev.detail.value;
    if (!value || NO_AUTOMATION_KEY === value) {
      return;
    }
    const [deviceId, idx] = value.split("_");
    const automation = this._automations![idx];
    if (automation.device_id !== deviceId) {
      return;
    }
    this._setValue(automation);
  }

  private _setValue(automation: T) {
    if (
      this.value &&
      deviceAutomationsEqual(this._entityReg, automation, this.value)
    ) {
      return;
    }
    const value = { ...automation };
    delete value.metadata;
    fireEvent(this, "value-changed", { value });
  }
}
