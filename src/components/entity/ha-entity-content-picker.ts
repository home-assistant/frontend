import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import type { ContextType } from "@lit/context";
import {
  mdiCheck,
  mdiDragHorizontalVariant,
  mdiFormatText,
  mdiPlus,
  mdiRestore,
} from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../common/decorators/consume-context-entry";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { computeDefaultEntityNameItems } from "../../common/entity/compute_entity_name_display";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import { getEntityContext } from "../../common/entity/context/get_entity_context";
import {
  ENTITY_CONTENT_STATE_VARIANTS,
  ENTITY_CONTENT_TYPES,
  entityNameItemToContentPart,
  getDefaultStateContentParts,
  isEntityContentPartSupported,
  removeEmptyEntityContentParts,
  type EntityContent,
  type EntityContentDefault,
  type EntityContentPart,
  type EntityContentStateVariant,
  type EntityContentType,
} from "../../common/entity/entity_content";
import {
  ENTITY_NAME_TYPES,
  type EntityNameType,
} from "../../common/entity/entity_name_config";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../common/translations/localize";
import { formattersContext, registriesContext } from "../../data/context";
import type { HomeAssistantFormatters, ValueChangedEvent } from "../../types";
import "../chips/ha-chip-set";
import "../chips/ha-input-chip";
import "../ha-button";
import "../ha-combo-box-item";
import "../ha-generic-picker";
import type { HaGenericPicker } from "../ha-generic-picker";
import "../ha-icon-button";
import "../ha-input-helper-text";
import {
  NO_ITEMS_AVAILABLE_ID,
  type PickerComboBoxItem,
} from "../ha-picker-combo-box";
import "../ha-sortable";
import "../ha-svg-icon";
import type { SortableInstance } from "../../resources/sortable";
import { ENTITY_CONTENT_HIDDEN_ATTRIBUTES } from "./const";

type PickerGroup = "name" | "state" | "attribute";

type PickerGroups = Record<PickerGroup, PickerComboBoxItem[]>;

type SortableChip = HTMLElement & { sortableData?: EntityContentPart };

interface TextEdit {
  index: number;
  replace: boolean;
}

const NEW_TEXT_OPTION = "___text___";

const PICKER_GROUPS: PickerGroup[] = ["name", "state", "attribute"];

const NAME_ORDER: EntityNameType[] = [
  "entity",
  "device",
  "parent_device",
  "area",
  "floor",
];

const NAME_TYPES = new Set<string>(ENTITY_NAME_TYPES);

const STATE_VARIANTS = new Set<string>(ENTITY_CONTENT_STATE_VARIANTS);

const DEFAULT_NAME_WITHOUT_ENTITY: EntityContentPart[] = [
  { type: "name", name: "device" },
  { type: "name", name: "entity" },
];

const DEFAULT_STATE_WITHOUT_ENTITY: EntityContentPart[] = [{ type: "state" }];

const ROW_VALUE_STYLE =
  "min-width: 0; max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ha-font-size-m); font-weight: var(--ha-font-weight-normal);";

const rowRenderer: RenderItemFunction<PickerComboBoxItem> = (item) => html`
  <ha-combo-box-item .disabled=${!!item.disabled}>
    ${
      item.icon_path
        ? html`<ha-svg-icon slot="start" .path=${item.icon_path}></ha-svg-icon>`
        : nothing
    }
    <span slot="headline">${item.primary}</span>
    ${
      item.secondary
        ? html`<span slot="trailing-supporting-text" style=${ROW_VALUE_STYLE}
            >${item.secondary}</span
          >`
        : nothing
    }
  </ha-combo-box-item>
`;

const matchesSearch = (item: PickerComboBoxItem, search?: string): boolean => {
  if (!search) {
    return true;
  }
  const primary = item.primary.toLowerCase();
  const secondary = item.secondary?.toLowerCase() ?? "";
  return primary.includes(search) || secondary.includes(search);
};

const formatOptionValue = (part: EntityContentPart): string => {
  if (part.type === "text") {
    return `___text:${part.text}___`;
  }
  if (part.type === "name") {
    return `___name:${part.name}___`;
  }
  if (part.type === "attribute") {
    return `___attribute:${part.attribute}___`;
  }
  if (part.type === "state" && part.state) {
    return `___state:${part.state}___`;
  }
  return `___${part.type}___`;
};

const parseOptionValue = (value: string): EntityContentPart | undefined => {
  if (!value.startsWith("___") || !value.endsWith("___")) {
    return undefined;
  }
  const option = value.slice(3, -3);
  const separatorIndex = option.indexOf(":");
  const type = separatorIndex === -1 ? option : option.slice(0, separatorIndex);
  const detail =
    separatorIndex === -1 ? undefined : option.slice(separatorIndex + 1);

  if (type === "name" && detail && NAME_TYPES.has(detail)) {
    return { type: "name", name: detail as EntityNameType };
  }
  if (type === "attribute" && detail) {
    return { type: "attribute", attribute: detail };
  }
  if (type === "state" && detail && STATE_VARIANTS.has(detail)) {
    return { type: "state", state: detail as EntityContentStateVariant };
  }
  if (type === "state" && !detail) {
    return { type: "state" };
  }
  if (type === "text" && detail) {
    return { type: "text", text: detail };
  }
  if (type === "entity_id") {
    return { type: "entity_id" };
  }
  return undefined;
};

@customElement("ha-entity-content-picker")
export class HaEntityContentPicker extends LitElement {
  @property({ attribute: false }) public entityId?: string;

  @property({ attribute: false }) public value?: EntityContent;

  @property({ attribute: false }) public defaultContent?: EntityContentDefault;

  @property({ attribute: false }) public types?: readonly EntityContentType[];

  @property({ attribute: false }) public dragGroup?: string;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public required = false;

  @property({ type: Boolean, reflect: true }) public disabled = false;

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @query("ha-generic-picker") private _picker?: HaGenericPicker;

  @query("ha-button.add") private _addButton?: HTMLElement;

  @query(".text-edit") private _textEditContainer?: HTMLElement;

  @query(".text-edit input") private _textEditInput?: HTMLInputElement;

  @state() private _textEdit?: TextEdit;

  @state() private _editIndex?: number;

  public async focus() {
    await this.updateComplete;
    this._addButton?.focus();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("pointerdown", this._pressOutsideTextEdit, true);
    this._textEdit = undefined;
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (!changedProps.has("_textEdit")) {
      return;
    }
    if (!this._textEdit) {
      window.removeEventListener(
        "pointerdown",
        this._pressOutsideTextEdit,
        true
      );
      return;
    }
    this._textEditInput?.focus();
    this._textEditInput?.select();
    window.addEventListener("pointerdown", this._pressOutsideTextEdit, true);
  }

  private _pressOutsideTextEdit = (ev: PointerEvent) => {
    const container = this._textEditContainer;
    if (!container || ev.composedPath().includes(container)) {
      return;
    }
    this._commitTextEdit();
  };

  protected render() {
    return html`
      <div class="container">
        <div class="header">
          ${this.label ? html`<label id="label">${this.label}</label>` : nothing}
        </div>
        ${this._renderPicker()}
      </div>
      ${
        this.helper
          ? html`<ha-input-helper-text>${this.helper}</ha-input-helper-text>`
          : nothing
      }
    `;
  }

  private _renderRestoreButton() {
    if (this.value === undefined || this.disabled) {
      return nothing;
    }
    return html`
      <ha-icon-button
        class="restore"
        .path=${mdiRestore}
        .label=${this._localize(
          "ui.components.entity.entity-content-picker.restore"
        )}
        @click=${this._restore}
      ></ha-icon-button>
    `;
  }

  private _renderPicker() {
    const parts = this._parts;
    const partKeys = this._partKeys(parts);
    const textEdit = this._textEdit;

    return html`
      <ha-generic-picker
        aria-label=${ifDefined(this.label)}
        .disabled=${this.disabled}
        .required=${this.required && !parts.length}
        .getItems=${this._getFilteredItems}
        .searchFn=${this._searchFn}
        .sections=${this._sections()}
        .rowRenderer=${rowRenderer}
        .value=${this._getPickerValue()}
        no-sort
        .emptyLabel=${this._localize(
          "ui.components.entity.entity-content-picker.nothing_left"
        )}
        .searchLabel=${this._localize(
          "ui.components.entity.entity-content-picker.search"
        )}
        @value-changed=${this._pickerValueChanged}
      >
        <div slot="field" class="field">
          <ha-sortable
            no-style
            @item-moved=${this._movePart}
            @item-added=${this._partAdded}
            @item-removed=${this._partRemoved}
            .group=${this._sortableGroupOptions(this.dragGroup)}
            .disabled=${this.disabled}
            handle-selector="button.primary.action"
            filter=".add"
          >
            <ha-chip-set
              aria-labelledby=${ifDefined(this.label ? "label" : undefined)}
            >
              ${repeat(
                parts,
                (_part, idx) => partKeys[idx],
                (part, idx) => this._renderPart(part, idx)
              )}
              ${textEdit && !textEdit.replace ? this._renderTextEdit("") : nothing}
              <ha-button
                class="add"
                size="s"
                appearance="filled"
                .disabled=${this.disabled}
                @click=${this._addPart}
              >
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${this._localize("ui.common.add")}
              </ha-button>
            </ha-chip-set>
          </ha-sortable>
          ${this._renderRestoreButton()}
        </div>
      </ha-generic-picker>
    `;
  }

  private _renderPart(part: EntityContentPart, idx: number) {
    const textEdit = this._textEdit;
    if (textEdit?.replace && textEdit.index === idx) {
      return this._renderTextEdit(part.type === "text" ? part.text : "");
    }
    const label = this._formatPart(part);
    const isValid = this._isValidPart(part);
    return html`
      <ha-input-chip
        data-idx=${idx}
        .sortableData=${part}
        @remove=${this._removePart}
        @click=${this._editPart}
        .label=${label}
        .selected=${!this.disabled}
        .disabled=${this.disabled}
        class=${!isValid ? "invalid" : ""}
      >
        <ha-svg-icon
          slot="icon"
          .path=${mdiDragHorizontalVariant}
        ></ha-svg-icon>
        <span>${label}</span>
      </ha-input-chip>
    `;
  }

  private _renderTextEdit(text: string) {
    return html`
      <span
        class="text-edit"
        @keydown=${this._textEditKeydown}
        @focusout=${this._textEditFocusOut}
      >
        <ha-svg-icon
          class="handle"
          .path=${mdiDragHorizontalVariant}
        ></ha-svg-icon>
        <span class="label">
          <input
            type="text"
            .value=${text}
            placeholder=${this._localize(
              "ui.components.entity.entity-content-picker.text_placeholder"
            )}
            aria-label=${this._localize(
              "ui.components.entity.entity-content-picker.text"
            )}
          />
        </span>
        <ha-icon-button
          class="confirm"
          .path=${mdiCheck}
          .label=${this._localize("ui.common.save")}
          @click=${this._confirmTextEdit}
        ></ha-icon-button>
      </span>
    `;
  }

  private get _allowedTypes(): Set<EntityContentType> {
    return this._computeAllowedTypes(this.types);
  }

  private _computeAllowedTypes = memoizeOne(
    (types?: readonly EntityContentType[]) =>
      new Set<EntityContentType>(types ?? ENTITY_CONTENT_TYPES)
  );

  private get _parts(): EntityContentPart[] {
    if (Array.isArray(this.value)) {
      return this._listParts(this.value);
    }
    if (this.value !== undefined) {
      return this._textParts(this.value || "");
    }
    return this._defaultParts(
      this.defaultContent,
      this._stateObj,
      this._registries
    );
  }

  private _listParts = memoizeOne(removeEmptyEntityContentParts);

  private _partKeys = memoizeOne((parts: EntityContentPart[]): string[] => {
    const counts = new Map<string, number>();
    return parts.map((part) => {
      const optionValue = formatOptionValue(part);
      const count = counts.get(optionValue) ?? 0;
      counts.set(optionValue, count + 1);
      return `${optionValue}:${count}`;
    });
  });

  private _textParts = memoizeOne((text: string): EntityContentPart[] => {
    if (!text) {
      return [];
    }
    return [{ type: "text", text }];
  });

  private _defaultParts = memoizeOne(
    (
      defaultContent: EntityContentDefault | undefined,
      stateObj: HassEntityState | undefined,
      registries: ContextType<typeof registriesContext>
    ): EntityContentPart[] => {
      if (defaultContent === "name") {
        if (!stateObj) {
          return DEFAULT_NAME_WITHOUT_ENTITY;
        }
        const nameItems = computeDefaultEntityNameItems(stateObj, registries);
        return nameItems.map(entityNameItemToContentPart);
      }
      if (defaultContent === "state") {
        if (!stateObj) {
          return DEFAULT_STATE_WITHOUT_ENTITY;
        }
        const domain = computeStateDomain(stateObj);
        return getDefaultStateContentParts(domain);
      }
      return [];
    }
  );

  private _validNames = memoizeOne(
    (
      stateObj: HassEntityState | undefined,
      registries: ContextType<typeof registriesContext>
    ): Set<EntityNameType> => {
      if (!stateObj) {
        return new Set(ENTITY_NAME_TYPES);
      }
      const names = new Set<EntityNameType>(["entity"]);
      const context = getEntityContext(
        stateObj,
        registries.entities,
        registries.devices,
        registries.areas,
        registries.floors
      );
      if (context.device) names.add("device");
      if (context.parentDevice) names.add("parent_device");
      if (context.area) names.add("area");
      if (context.floor) names.add("floor");
      return names;
    }
  );

  private _isValidPart(part: EntityContentPart): boolean {
    const stateObj = this._stateObj;
    if (!stateObj) {
      return true;
    }
    if (part.type === "name") {
      return this._validNames(stateObj, this._registries).has(part.name);
    }
    if (part.type === "attribute") {
      return part.attribute in stateObj.attributes;
    }
    return isEntityContentPartSupported(part, computeStateDomain(stateObj));
  }

  private _formatPart(part: EntityContentPart): string {
    if (part.type === "text") {
      return `"${part.text}"`;
    }
    if (part.type === "name") {
      return this._localize(
        `ui.components.entity.entity-content-picker.parts.name.${part.name}`
      );
    }
    if (part.type === "state") {
      return this._localize(
        `ui.components.entity.entity-content-picker.parts.state.${part.state ?? "state"}`
      );
    }
    if (part.type === "attribute") {
      if (!this._stateObj) {
        return part.attribute;
      }
      return this._formatters.formatEntityAttributeName(
        this._stateObj,
        part.attribute
      );
    }
    return this._localize(
      "ui.components.entity.entity-content-picker.parts.entity_id"
    );
  }

  private _sections() {
    const groups = PICKER_GROUPS.filter((group) =>
      this._allowedTypes.has(group)
    );
    if (groups.length < 2) {
      return undefined;
    }
    return groups.map((group) => ({
      id: group,
      label: this._localize(
        `ui.components.entity.entity-content-picker.groups.${group}`
      ),
    }));
  }

  private _getGroups = memoizeOne(
    (
      stateObj: HassEntityState | undefined,
      registries: ContextType<typeof registriesContext>,
      localize: LocalizeFunc,
      formatters: HomeAssistantFormatters
    ): PickerGroups => {
      const validNames = this._validNames(stateObj, registries);

      const toPickerItem = (
        part: EntityContentPart,
        primary: string,
        secondary?: string,
        disabled = false
      ): PickerComboBoxItem => {
        const id = formatOptionValue(part);
        return {
          id,
          primary,
          secondary,
          disabled,
          search_labels: { primary, secondary: secondary || null, id },
          sorting_label: primary,
        };
      };

      const names = NAME_ORDER.filter(
        (name) => name !== "parent_device" || validNames.has(name)
      ).map((name) => {
        const isValid = validNames.has(name);
        const primary = localize(
          `ui.components.entity.entity-content-picker.parts.name.${name}`
        );
        if (!stateObj) {
          return toPickerItem({ type: "name", name }, primary);
        }
        const secondary = isValid
          ? formatters.formatEntityName(stateObj, { type: name })
          : localize(
              `ui.components.entity.entity-name-picker.types.${name}_missing` as LocalizeKeys
            );
        return toPickerItem(
          { type: "name", name },
          primary,
          secondary || "-",
          !isValid
        );
      });

      const domain = stateObj ? computeStateDomain(stateObj) : undefined;

      const states = [
        toPickerItem(
          { type: "state" },
          localize(
            "ui.components.entity.entity-content-picker.parts.state.state"
          ),
          stateObj ? formatters.formatEntityState(stateObj) : undefined
        ),
      ];
      ENTITY_CONTENT_STATE_VARIANTS.forEach((variant) => {
        const part: EntityContentPart = { type: "state", state: variant };
        if (domain && !isEntityContentPartSupported(part, domain)) {
          return;
        }
        states.push(
          toPickerItem(
            part,
            localize(
              `ui.components.entity.entity-content-picker.parts.state.${variant}`
            )
          )
        );
      });

      const attributes = Object.keys(stateObj?.attributes ?? {})
        .filter(
          (attribute) => !ENTITY_CONTENT_HIDDEN_ATTRIBUTES.includes(attribute)
        )
        .map((attribute) =>
          toPickerItem(
            { type: "attribute", attribute },
            formatters.formatEntityAttributeName(stateObj!, attribute),
            formatters.formatEntityAttributeValue(stateObj!, attribute)
          )
        );

      return { name: names, state: states, attribute: attributes };
    }
  );

  private _textOption = memoizeOne(
    (text: string, localize: LocalizeFunc): PickerComboBoxItem => {
      if (text) {
        return {
          id: formatOptionValue({ type: "text", text }),
          primary: localize(
            "ui.components.entity.entity-content-picker.add_text"
          ),
          secondary: `"${text}"`,
          icon_path: mdiPlus,
        };
      }
      return {
        id: NEW_TEXT_OPTION,
        primary: localize("ui.components.entity.entity-content-picker.text"),
        secondary: localize(
          "ui.components.entity.entity-content-picker.text_secondary"
        ),
        icon_path: mdiFormatText,
      };
    }
  );

  private _getPickerValue(): string | undefined {
    if (this._editIndex == null) {
      return undefined;
    }
    const part = this._parts[this._editIndex];
    return part ? formatOptionValue(part) : undefined;
  }

  private _getFilteredItems = (
    searchString?: string,
    section?: string
  ): (PickerComboBoxItem | string)[] => {
    const search = searchString?.trim().toLowerCase();
    const groups = this._getGroups(
      this._stateObj,
      this._registries,
      this._localize,
      this._formatters
    );
    const parts = this._parts;
    const currentPart =
      this._editIndex != null ? parts[this._editIndex] : undefined;
    const currentValue = currentPart ? formatOptionValue(currentPart) : "";

    const usedValues = new Set(parts.map(formatOptionValue));

    const visibleGroups = PICKER_GROUPS.filter(
      (group) =>
        this._allowedTypes.has(group) && (!section || section === group)
    );
    const showHeaders = !section && visibleGroups.length > 1;

    const filteredItems: (PickerComboBoxItem | string)[] = [];

    visibleGroups.forEach((group) => {
      const groupItems = groups[group].filter(
        (item) =>
          (!usedValues.has(item.id) || item.id === currentValue) &&
          matchesSearch(item, search)
      );
      if (!groupItems.length) {
        return;
      }
      if (showHeaders) {
        filteredItems.push(
          this._localize(
            `ui.components.entity.entity-content-picker.groups.${group}`
          )
        );
      }
      filteredItems.push(...groupItems);
    });

    const text = searchString?.trim() ?? "";
    if (this._allowedTypes.has("text") && (!section || text)) {
      if (showHeaders) {
        filteredItems.push(
          this._localize(
            "ui.components.entity.entity-content-picker.groups.other"
          )
        );
      }
      filteredItems.push(this._textOption(text, this._localize));
    }

    return filteredItems;
  };

  private _searchFn = (
    searchString: string,
    filteredItems: PickerComboBoxItem[]
  ): PickerComboBoxItem[] => {
    if (!this._allowedTypes.has("text")) {
      return filteredItems;
    }
    const matchingItems = filteredItems.filter(
      (item) => item.id !== NEW_TEXT_OPTION && item.id !== NO_ITEMS_AVAILABLE_ID
    );
    const textOption = this._textOption(searchString, this._localize);
    return [...matchingItems, textOption];
  };

  private _restore(ev: Event) {
    ev.stopPropagation();
    this._fireValue(undefined);
    this.focus();
  }

  private async _addPart(ev: Event) {
    ev.stopPropagation();
    this._editIndex = undefined;
    await this.updateComplete;
    await this._picker?.open();
  }

  private async _editPart(ev: Event) {
    ev.stopPropagation();
    const idx = parseInt(
      (ev.currentTarget as HTMLElement).dataset.idx || "",
      10
    );
    if (this._parts[idx]?.type === "text") {
      this._textEdit = { index: idx, replace: true };
      return;
    }
    this._editIndex = idx;
    await this.updateComplete;
    await this._picker?.open();
  }

  private _textEditKeydown(ev: KeyboardEvent) {
    ev.stopPropagation();
    if (ev.isComposing) {
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      this._textEdit = undefined;
      this.focus();
      return;
    }
    if (ev.key === "Enter" && ev.target === this._textEditInput) {
      ev.preventDefault();
      this._confirmTextEdit();
    }
  }

  private _textEditFocusOut(ev: FocusEvent) {
    const container = ev.currentTarget as HTMLElement;
    const nextFocused = ev.relatedTarget;
    if (nextFocused instanceof Node && container.contains(nextFocused)) {
      return;
    }
    this._commitTextEdit();
  }

  private _confirmTextEdit() {
    this._commitTextEdit();
    this.focus();
  }

  private _commitTextEdit() {
    const textEdit = this._textEdit;
    if (!textEdit) {
      return;
    }
    const value = this._textEditInput?.value ?? "";
    this._textEdit = undefined;
    const text = value.trim() ? value : "";
    const newParts = [...this._parts];
    const current = newParts[textEdit.index];

    if (!textEdit.replace) {
      if (!text) {
        return;
      }
      newParts.splice(textEdit.index, 0, { type: "text", text });
      this._fireValue(newParts);
      return;
    }
    if (text) {
      if (current?.type === "text" && current.text === text) {
        return;
      }
      newParts.splice(textEdit.index, 1, { type: "text", text });
      this._fireValue(newParts);
      return;
    }
    if (current?.type === "text") {
      newParts.splice(textEdit.index, 1);
      this._fireValue(newParts);
    }
  }

  private _movePart(ev: CustomEvent) {
    ev.stopPropagation();
    const { oldIndex, newIndex } = ev.detail;
    const newParts = [...this._parts];
    const moved = newParts.splice(oldIndex, 1)[0];
    if (!moved) {
      return;
    }
    newParts.splice(newIndex, 0, moved);
    this._fireValue(newParts);
  }

  private _sortableGroupOptions = memoizeOne((group?: string) => {
    if (!group) {
      return undefined;
    }
    return {
      name: group,
      put: (
        _to: SortableInstance,
        from: SortableInstance,
        dragged: HTMLElement
      ) => {
        const fromGroup = from.options.group;
        const fromGroupName =
          typeof fromGroup === "string" ? fromGroup : fromGroup?.name;
        if (fromGroupName !== group) {
          return false;
        }
        return this._canAddPart((dragged as SortableChip).sortableData);
      },
    };
  });

  private _canAddPart(part?: EntityContentPart): boolean {
    if (!part) {
      return false;
    }
    if (this.types && !this._allowedTypes.has(part.type as EntityContentType)) {
      return false;
    }
    if (part.type === "text") {
      return true;
    }
    const optionValue = formatOptionValue(part);
    return !this._parts.some(
      (existing) => formatOptionValue(existing) === optionValue
    );
  }

  private _partAdded(ev: HASSDomEvent<HASSDomEvents["item-added"]>) {
    ev.stopPropagation();
    const { index, data } = ev.detail;
    if (!data) {
      return;
    }
    const newParts = [...this._parts];
    newParts.splice(index, 0, data as EntityContentPart);
    this._fireValue(newParts);
  }

  private _partRemoved(ev: HASSDomEvent<HASSDomEvents["item-removed"]>) {
    ev.stopPropagation();
    const newParts = [...this._parts];
    newParts.splice(ev.detail.index, 1);
    this._fireValue(newParts);
  }

  private _removePart(ev: Event) {
    ev.stopPropagation();
    ev.preventDefault();
    const chip = ev.target as HTMLElement;
    const nextElement = chip.nextElementSibling as HTMLElement | null;
    nextElement?.focus();
    const newParts = [...this._parts];
    const idx = parseInt(chip.dataset.idx || "", 10);
    newParts.splice(idx, 1);
    this._fireValue(newParts);
  }

  private _pickerValueChanged(ev: ValueChangedEvent<string>): void {
    ev.stopPropagation();
    const value = ev.detail.value;

    if (this.disabled || !value) {
      return;
    }

    const editIndex = this._editIndex;
    this._editIndex = undefined;
    if (this._picker) {
      this._picker.value = undefined;
    }

    if (value === NEW_TEXT_OPTION) {
      if (editIndex != null) {
        this._textEdit = { index: editIndex, replace: true };
        return;
      }
      this._textEdit = { index: this._parts.length, replace: false };
      return;
    }

    const part = parseOptionValue(value);
    if (!part) {
      return;
    }
    const newParts = [...this._parts];
    if (editIndex != null) {
      newParts.splice(editIndex, 1, part);
    } else {
      newParts.push(part);
    }
    this._fireValue(newParts);
  }

  private _fireValue(value: EntityContent | undefined) {
    this.value = value;
    fireEvent(this, "value-changed", { value });
  }

  static styles = css`
    :host {
      position: relative;
      display: block;
      width: 100%;
    }

    .container {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
    }

    .header {
      display: flex;
      align-items: center;
      height: var(--ha-space-6);
    }

    label {
      display: block;
    }

    ha-generic-picker {
      width: 100%;
    }

    .field {
      position: relative;
      display: flex;
      align-items: center;
      background-color: var(--ha-color-form-background);
      border-radius: var(--ha-border-radius-sm);
      border-end-end-radius: var(--ha-border-radius-square);
      border-end-start-radius: var(--ha-border-radius-square);
    }

    .field:after {
      display: block;
      content: "";
      position: absolute;
      pointer-events: none;
      bottom: 0;
      left: 0;
      right: 0;
      height: 1px;
      width: 100%;
      background-color: var(--ha-color-border-neutral-loud);
    }

    .field:focus-within:after {
      height: 2px;
      background-color: var(--primary-color);
    }

    .field ha-sortable {
      flex: 1;
      min-width: 0;
    }

    ha-chip-set {
      padding: var(--ha-space-3);
    }

    .restore {
      --ha-icon-button-size: 36px;
      --mdc-icon-size: 20px;
    }

    .field .restore {
      margin-inline-end: var(--ha-space-2);
    }

    .add {
      order: 1;
    }

    .text-edit {
      display: inline-flex;
      align-items: center;
      height: 32px;
      padding-inline-start: var(--ha-space-2);
      border-radius: var(--ha-border-radius-pill);
      background-color: var(--card-background-color);
      box-shadow: inset 0 0 0 1px var(--primary-color);
    }

    .text-edit .handle {
      flex: none;
      margin-inline-end: var(--ha-space-2);
      --mdc-icon-size: 18px;
      color: var(--disabled-text-color);
    }

    .text-edit .label {
      display: inline-flex;
      align-items: center;
      font-size: var(--ha-chip-label-size, 0.875rem);
      line-height: var(--ha-chip-label-line-height, 1.25rem);
    }

    .text-edit .label::before,
    .text-edit .label::after {
      content: '"';
      visibility: hidden;
    }

    .text-edit input {
      width: 10ch;
      padding: 0;
      border: none;
      outline: none;
      background: none;
      color: var(--primary-text-color);
      font: inherit;
    }

    @supports (field-sizing: content) {
      .text-edit input {
        field-sizing: content;
        width: auto;
        min-width: 1ch;
      }
    }

    .text-edit .confirm {
      --ha-icon-button-size: 32px;
      --mdc-icon-size: 18px;
      margin-inline: 1px;
      color: var(--primary-color);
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
      padding: 0;
      margin: var(--ha-space-1) 0 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-content-picker": HaEntityContentPicker;
  }
}
