import type { ContextType } from "@lit/context";
import { mdiDragHorizontalVariant, mdiPlus } from "@mdi/js";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { is } from "superstruct";
import { ensureArray } from "../../common/array/ensure-array";
import { consume } from "../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import type { HASSDomCurrentTargetEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import { getEntityContext } from "../../common/entity/context/get_entity_context";
import type { LocalizeFunc } from "../../common/translations/localize";
import {
  formattersContext,
  registriesContext,
  statesContext,
} from "../../data/context";
import type {
  StateContent,
  StateContentItem,
} from "../../data/lovelace/state-content";
import {
  getStateContentEntities,
  stateContentStruct,
} from "../../data/lovelace/state-content";
import { showFormDialog } from "../../dialogs/form/show-form-dialog";
import type { HaFormSchema } from "../ha-form/types";
import {
  STATE_DISPLAY_SPECIAL_CONTENT,
  STATE_DISPLAY_SPECIAL_CONTENT_DOMAINS,
} from "../../state-display/state-display";
import type { HomeAssistantFormatters, ValueChangedEvent } from "../../types";
import "../chips/ha-assist-chip";
import "../chips/ha-chip-set";
import "../chips/ha-input-chip";
import "../ha-combo-box-item";
import "../ha-generic-picker";
import type { HaGenericPicker } from "../ha-generic-picker";
import "../ha-input-helper-text";
import {
  NO_ITEMS_AVAILABLE_ID,
  type PickerComboBoxItem,
} from "../ha-picker-combo-box";
import "../ha-sortable";

const HIDDEN_ATTRIBUTES = [
  "access_token",
  "available_modes",
  "battery_icon",
  "battery_level",
  "code_arm_required",
  "code_format",
  "device_class",
  "editable",
  "effect_list",
  "entity_id",
  "entity_picture",
  "event_types",
  "fan_modes",
  "fan_speed_list",
  "friendly_name",
  "frontend_stream_type",
  "has_date",
  "has_time",
  "hvac_modes",
  "icon",
  "id",
  "max_color_temp_kelvin",
  "max_mireds",
  "max_temp",
  "max",
  "min_color_temp_kelvin",
  "min_mireds",
  "min_temp",
  "min",
  "mode",
  "operation_list",
  "options",
  "percentage_step",
  "precipitation_unit",
  "preset_modes",
  "pressure_unit",
  "remaining",
  "sound_mode_list",
  "source_list",
  "state_class",
  "step",
  "supported_color_modes",
  "supported_features",
  "swing_modes",
  "target_temp_step",
  "temperature_unit",
  "token",
  "unit_of_measurement",
  "visibility_unit",
  "wind_speed_unit",
];

type FormatEntityAttributeName =
  HomeAssistantFormatters["formatEntityAttributeName"];

const ADD_ENTITY_ID = "___ADD_ENTITY___";

@customElement("ha-entity-state-content-picker")
export class HaStateContentPicker extends LitElement {
  @property({ attribute: false }) public entityId?: string;

  // eslint-disable-next-line lit/no-native-attributes
  @property({ type: Boolean }) public autofocus = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = false;

  @property({ type: Boolean, attribute: "allow-name" }) public allowName =
    false;

  @property({ type: Boolean, attribute: "allow-context" }) public allowContext =
    false;

  @property({ type: Boolean, attribute: "allow-entity" }) public allowEntity =
    false;

  @property() public label?: string;

  @property() public value?: StateContent;

  @property() public helper?: string;

  @query("ha-generic-picker", true) private _picker?: HaGenericPicker;

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<HomeAssistantFormatters, FormatEntityAttributeName>({
    transformer: (formatters) => formatters?.formatEntityAttributeName,
  })
  private _formatEntityAttributeName!: FormatEntityAttributeName;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: (formatters) => formatters?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HaStateContentPicker, states) {
      return preserveUnchangedEntityStatesRecord(
        this._contentStates,
        getStateContentEntities(this.value, states)
      );
    },
    watch: ["value"],
  })
  private _contentStates?: HassEntityStates;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  private _editIndex?: number;

  private _getItems = memoizeOne(
    (
      entityId: string | undefined,
      stateObj: HassEntityState | undefined,
      allowName: boolean,
      allowContext: boolean,
      localize: LocalizeFunc,
      registries: ContextType<typeof registriesContext>,
      formatEntityAttributeName: FormatEntityAttributeName
    ) => {
      const domain = entityId ? computeDomain(entityId) : undefined;
      const items: PickerComboBoxItem[] = [
        {
          id: "state",
          primary: localize("ui.components.state-content-picker.state"),
          sorting_label: localize("ui.components.state-content-picker.state"),
        },
        ...(allowName
          ? [
              {
                id: "name",
                primary: localize("ui.components.state-content-picker.name"),
                sorting_label: localize(
                  "ui.components.state-content-picker.name"
                ),
              } satisfies PickerComboBoxItem,
            ]
          : []),
        {
          id: "last_changed",
          primary: localize("ui.components.state-content-picker.last_changed"),
          sorting_label: localize(
            "ui.components.state-content-picker.last_changed"
          ),
        },
        {
          id: "last_updated",
          primary: localize("ui.components.state-content-picker.last_updated"),
          sorting_label: localize(
            "ui.components.state-content-picker.last_updated"
          ),
        },
        ...(allowContext && stateObj
          ? (() => {
              const context = getEntityContext(
                stateObj,
                registries.entities,
                registries.devices,
                registries.areas,
                registries.floors
              );
              const contextItems: PickerComboBoxItem[] = [];
              if (context.device) {
                contextItems.push({
                  id: "device_name",
                  primary: localize(
                    "ui.components.state-content-picker.device_name"
                  ),
                  sorting_label: localize(
                    "ui.components.state-content-picker.device_name"
                  ),
                });
              }
              if (context.parentDevice) {
                contextItems.push({
                  id: "parent_device_name",
                  primary: localize(
                    "ui.components.state-content-picker.parent_device_name"
                  ),
                  sorting_label: localize(
                    "ui.components.state-content-picker.parent_device_name"
                  ),
                });
              }
              if (context.area) {
                contextItems.push({
                  id: "area_name",
                  primary: localize(
                    "ui.components.state-content-picker.area_name"
                  ),
                  sorting_label: localize(
                    "ui.components.state-content-picker.area_name"
                  ),
                });
              }
              if (context.floor) {
                contextItems.push({
                  id: "floor_name",
                  primary: localize(
                    "ui.components.state-content-picker.floor_name"
                  ),
                  sorting_label: localize(
                    "ui.components.state-content-picker.floor_name"
                  ),
                });
              }
              return contextItems;
            })()
          : []),
        ...(domain
          ? STATE_DISPLAY_SPECIAL_CONTENT.filter((content) =>
              STATE_DISPLAY_SPECIAL_CONTENT_DOMAINS[domain]?.includes(content)
            ).map(
              (content) =>
                ({
                  id: content,
                  primary: localize(
                    `ui.components.state-content-picker.${content}`
                  ),
                  sorting_label: localize(
                    `ui.components.state-content-picker.${content}`
                  ),
                }) satisfies PickerComboBoxItem
            )
          : []),
        ...Object.keys(stateObj?.attributes ?? {})
          .filter((a) => !HIDDEN_ATTRIBUTES.includes(a))
          .map(
            (attribute) =>
              ({
                id: attribute,
                primary: formatEntityAttributeName(stateObj!, attribute),
                sorting_label: formatEntityAttributeName(stateObj!, attribute),
              }) satisfies PickerComboBoxItem
          ),
      ];
      return items;
    }
  );

  private _items() {
    return this._getItems(
      this.entityId,
      this._stateObj,
      this.allowName,
      this.allowContext,
      this._localize,
      this._registries,
      this._formatEntityAttributeName
    );
  }

  protected render() {
    const value = this._value;

    return html`
      ${this.label ? html`<label>${this.label}</label>` : nothing}
      <ha-generic-picker
        .disabled=${this.disabled}
        .required=${this.required && !value.length}
        .value=${this._getPickerValue()}
        .getItems=${this._getFilteredItems}
        .getAdditionalItems=${this._getAdditionalItems}
        .searchFn=${this._searchFn}
        @value-changed=${this._pickerValueChanged}
      >
        <div slot="field" class="container">
          <ha-sortable
            no-style
            @item-moved=${this._moveItem}
            .disabled=${this.disabled}
            handle-selector="button.primary.action"
            filter=".add"
          >
            <ha-chip-set>
              ${repeat(
                this._value,
                (item) => item,
                (item: StateContentItem, idx) => {
                  const label = this._getItemLabel(item);
                  const isValid = !!label;
                  return html`
                    <ha-input-chip
                      data-idx=${idx}
                      @remove=${this._removeItem}
                      @click=${this._editItem}
                      .label=${label || (typeof item === "string" ? item : item.entity)}
                      .selected=${!this.disabled}
                      .disabled=${this.disabled}
                      class=${!isValid ? "invalid" : ""}
                    >
                      <ha-svg-icon
                        slot="icon"
                        .path=${mdiDragHorizontalVariant}
                      ></ha-svg-icon>
                    </ha-input-chip>
                  `;
                }
              )}
              ${
                this.disabled
                  ? nothing
                  : html`
                      <ha-assist-chip
                        @click=${this._addItem}
                        .disabled=${this.disabled}
                        label=${this._localize(
                          "ui.components.entity.entity-state-content-picker.add"
                        )}
                        class="add"
                      >
                        <ha-svg-icon slot="icon" .path=${mdiPlus}></ha-svg-icon>
                      </ha-assist-chip>
                    `
              }
            </ha-chip-set>
          </ha-sortable>
        </div>
      </ha-generic-picker>
      ${this._renderHelper()}
    `;
  }

  private _renderHelper() {
    return this.helper
      ? html` <ha-input-helper-text> ${this.helper} </ha-input-helper-text> `
      : nothing;
  }

  private async _addItem(ev: Event) {
    ev.stopPropagation();
    this._editIndex = undefined;
    await this.updateComplete;
    await this._picker?.open();
  }

  private async _editItem(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx || "", 10);
    if (typeof this._value[idx] !== "string") {
      this._editIndex = undefined;
      await this._editEntityContent(idx);
      return;
    }
    this._editIndex = idx;
    await this.updateComplete;
    await this._picker?.open();
  }

  private get _value() {
    return !this.value ? [] : ensureArray(this.value);
  }

  private _getItemLabel(value: StateContentItem): string | undefined {
    if (typeof value !== "string") {
      const stateObj = this._contentStates?.[value.entity];
      const name = stateObj ? this._formatEntityName(stateObj) : value.entity;
      const content = value.attribute
        ? stateObj
          ? this._formatEntityAttributeName(stateObj, value.attribute)
          : value.attribute
        : this._localize("ui.components.state-content-picker.state");
      return `${name} · ${content}`;
    }
    return this._items().find((item) => item.id === value)?.primary;
  }

  private _toValue = memoizeOne(
    (value: StateContentItem[]): typeof this.value => {
      if (value.length === 0) {
        return undefined;
      }
      if (value.length === 1) {
        return value[0];
      }
      return value;
    }
  );

  private _getPickerValue(): string | undefined {
    if (this._editIndex != null) {
      const value = this._value[this._editIndex];
      return typeof value === "string" ? value : undefined;
    }
    return undefined;
  }

  private _customValueOption = memoizeOne(
    (text: string, localize: LocalizeFunc): PickerComboBoxItem => ({
      id: text,
      primary: localize(
        "ui.components.entity.entity-state-content-picker.custom_attribute"
      ),
      secondary: `"${text}"`,
      search_labels: {
        primary: text,
        secondary: `"${text}"`,
        id: text,
      },
      sorting_label: text,
    })
  );

  private _getFilteredItems = (): PickerComboBoxItem[] => {
    const items = this._items();
    const currentValue =
      this._editIndex != null ? this._value[this._editIndex] : undefined;

    const value = this._value;

    const filteredItems = items.filter(
      (item) => !value.includes(item.id) || item.id === currentValue
    );

    // When editing an existing custom value, include it in the base items
    if (
      typeof currentValue === "string" &&
      !items.find((item) => item.id === currentValue)
    ) {
      filteredItems.push(this._customValueOption(currentValue, this._localize));
    }

    return filteredItems;
  };

  private _getAdditionalItems = (
    searchString?: string
  ): PickerComboBoxItem[] => {
    const items = this._items();
    const additionalItems: PickerComboBoxItem[] = [];

    // If the search string does not match with the id of any of the items,
    // offer to add it as a custom attribute
    const existingItem = items.find((item) => item.id === searchString);
    if (searchString && !existingItem) {
      additionalItems.push(
        this._customValueOption(searchString, this._localize)
      );
    }

    if (this.allowEntity && this._editIndex == null) {
      additionalItems.push({
        id: ADD_ENTITY_ID,
        primary: this._localize(
          "ui.components.entity.entity-state-content-picker.add_entity"
        ),
        icon_path: mdiPlus,
      });
    }

    return additionalItems;
  };

  private _searchFn = (
    search: string,
    filteredItems: PickerComboBoxItem[],
    _allItems: PickerComboBoxItem[]
  ): PickerComboBoxItem[] => {
    if (!search) {
      return filteredItems;
    }

    // Always exclude NO_ITEMS_AVAILABLE_ID (since custom values are allowed) and currentValue (the custom value being edited)
    return filteredItems.filter((item) => item.id !== NO_ITEMS_AVAILABLE_ID);
  };

  private async _moveItem(ev: CustomEvent) {
    ev.stopPropagation();
    const { oldIndex, newIndex } = ev.detail;
    const value = this._value;
    const newValue = value.concat();
    const element = newValue.splice(oldIndex, 1)[0];
    newValue.splice(newIndex, 0, element);
    this._setValue(newValue);
  }

  private async _removeItem(ev: Event) {
    ev.stopPropagation();
    const value = [...this._value];
    const idx = parseInt((ev.target as HTMLElement).dataset.idx || "", 10);
    value.splice(idx, 1);
    this._setValue(value);
  }

  private _pickerValueChanged(ev: ValueChangedEvent<string>): void {
    ev.stopPropagation();
    const value = ev.detail.value;

    if (this.disabled || !value) {
      return;
    }

    if (this._picker) {
      this._picker.value = undefined;
    }

    if (this.allowEntity && value === ADD_ENTITY_ID) {
      this._editEntityContent();
      return;
    }

    const newValue = [...this._value];

    if (this._editIndex != null) {
      newValue[this._editIndex] = value;
      this._editIndex = undefined;
    } else {
      newValue.push(value);
    }

    this._setValue(newValue);
  }

  private _setValue(value: StateContentItem[]) {
    const newValue = this._toValue(value);
    this.value = newValue;
    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  private async _editEntityContent(index?: number): Promise<void> {
    if (this.disabled) return;
    const item = index === undefined ? undefined : this._value[index];
    const schema: HaFormSchema[] = [
      { name: "entity", required: true, selector: { entity: {} } },
      {
        name: "attribute",
        selector: { attribute: { hide_attributes: HIDDEN_ATTRIBUTES } },
        context: { filter_entity: "entity" },
      },
    ];
    const result = await showFormDialog(this, {
      title: this._localize(
        index === undefined
          ? "ui.components.entity.entity-state-content-picker.add_entity"
          : "ui.common.edit"
      ),
      schema,
      data: typeof item === "object" ? { ...item } : {},
      computeLabel: (field: HaFormSchema) =>
        this._localize(`ui.panel.lovelace.editor.card.generic.${field.name}`),
      computeHelper: (field: HaFormSchema) =>
        field.name === "attribute"
          ? this._localize(
              "ui.components.entity.entity-state-content-picker.attribute_helper"
            )
          : undefined,
      submitText: this._localize(
        index === undefined ? "ui.common.add" : "ui.common.save"
      ),
    });
    if (result === null || this.disabled) return;
    const content = {
      entity: result.entity,
      ...(result.attribute ? { attribute: result.attribute } : {}),
    };
    if (!is(content, stateContentStruct)) return;
    const value = [...this._value];
    if (index === undefined) value.push(content);
    else value[index] = content;
    this._setValue(value);
  }

  static styles = css`
    :host {
      position: relative;
      width: 100%;
    }

    .container {
      position: relative;
      background-color: var(--mdc-text-field-fill-color, whitesmoke);
      border-radius: var(--ha-border-radius-sm);
      border-end-end-radius: var(--ha-border-radius-square);
      border-end-start-radius: var(--ha-border-radius-square);
    }
    .container:after {
      display: block;
      content: "";
      position: absolute;
      pointer-events: none;
      bottom: 0;
      left: 0;
      right: 0;
      height: 1px;
      width: 100%;
      background-color: var(
        --mdc-text-field-idle-line-color,
        rgba(0, 0, 0, 0.42)
      );
      transform:
        height 180ms ease-in-out,
        background-color 180ms ease-in-out;
    }
    :host([disabled]) .container:after {
      background-color: var(
        --mdc-text-field-disabled-line-color,
        rgba(0, 0, 0, 0.42)
      );
    }
    .container:focus-within:after {
      height: 2px;
      background-color: var(--mdc-theme-primary);
    }

    label {
      display: block;
      margin: 0 0 var(--ha-space-2);
    }

    .add {
      order: 1;
    }

    ha-chip-set {
      padding: var(--ha-space-2) var(--ha-space-2);
    }

    .invalid {
      text-decoration: line-through;
    }

    .sortable-fallback {
      display: none;
      opacity: 0;
    }

    .sortable-ghost {
      opacity: 0.4;
    }

    .sortable-drag {
      cursor: grabbing;
    }

    ha-input-helper-text {
      display: block;
      margin: var(--ha-space-2) 0 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-state-content-picker": HaStateContentPicker;
  }
}
