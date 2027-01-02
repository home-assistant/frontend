import { mdiDragHorizontalVariant, mdiPlus } from "@mdi/js";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { ensureArray } from "../../common/array/ensure-array";
import { fireEvent } from "../../common/dom/fire_event";
import { caseInsensitiveStringCompare } from "../../common/string/compare";
import { internationalizationContext } from "../../data/context";
import type { SelectOption, SelectSelector } from "../../data/selector";
import type { HomeAssistantInternationalization } from "../../types";
import "../chips/ha-chip-set";
import "../chips/ha-input-chip";
import "../ha-checkbox";
import "../ha-dropdown-item";
import "../ha-generic-picker";
import type { HaGenericPicker } from "../ha-generic-picker";
import "../ha-button";
import "../ha-input-helper-text";
import "../ha-select";
import "../ha-select-box";
import "../ha-sortable";
import "../ha-svg-icon";
import "../radio/ha-radio-group";
import "../radio/ha-radio-option";

const SEARCH_MIN_OPTIONS = 12;

const SEARCH_KEYS = [{ name: "primary", weight: 1 }];

// Every value gets the prefix, so "" has a non-empty ID and no value can
// collide with another value's ID.
const PICKER_ID_PREFIX = "option:";

export const toPickerId = (value: string | number) =>
  `${PICKER_ID_PREFIX}${value}`;

export const findPickerOption = (options: SelectOption[], id?: string) =>
  options.find((option) => toPickerId(option.value) === id);

@customElement("ha-selector-select")
export class HaSelectSelector extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @property({ attribute: false }) public selector!: SelectSelector;

  @property() public value?: string | string[];

  @property({ attribute: false }) public placeholder?: string | string[];

  @property() public label?: string;

  @property() public helper?: string;

  @property({ attribute: false })
  public localizeValue?: (key: string) => string;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = true;

  @query("ha-generic-picker") private _picker?: HaGenericPicker;

  private _itemMoved(ev: CustomEvent): void {
    ev.stopPropagation();
    const { oldIndex, newIndex } = ev.detail;
    this._move(oldIndex!, newIndex);
  }

  private _move(index: number, newIndex: number) {
    const value = this.value as string[];
    const newValue = value.concat();
    const element = newValue.splice(index, 1)[0];
    newValue.splice(newIndex, 0, element);
    this.value = newValue;
    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  protected render() {
    const options = this._getOptions(
      this.selector,
      this.localizeValue,
      this._i18n
    );
    const shownValue = this._shownValue;

    if (
      !this.selector.select?.multiple &&
      !this.selector.select?.reorder &&
      !this.selector.select?.custom_value &&
      this._mode === "box"
    ) {
      return html`
        ${this.label ? html`<span class="label">${this.label}</span>` : nothing}
        <ha-select-box
          .options=${options}
          .value=${shownValue as string | undefined}
          .disabled=${this.disabled}
          @value-changed=${this._selectChanged}
          .maxColumns=${this.selector.select?.box_max_columns}
        ></ha-select-box>
        ${this._renderHelper()}
      `;
    }

    if (
      !this.selector.select?.custom_value &&
      !this.selector.select?.reorder &&
      this._mode === "list"
    ) {
      if (!this.selector.select?.multiple) {
        return html`
          <ha-radio-group
            .label=${this.label}
            .disabled=${this.disabled}
            .value=${shownValue}
            @change=${this._radioChanged}
          >
            ${options.map(
              (item: SelectOption) => html`
                <ha-radio-option
                  .value=${item.value}
                  .disabled=${!!item.disabled}
                >
                  ${item.label}
                </ha-radio-option>
              `
            )}
          </ha-radio-group>
          ${this._renderHelper()}
        `;
      }
      const value =
        !shownValue || shownValue === "" ? [] : ensureArray(shownValue);
      return html`
        <div class="checkbox-list">
          ${this.label} ${this._renderHelper()}
          ${options.map(
            (item: SelectOption) => html`
              <ha-checkbox
                .checked=${value.includes(item.value)}
                .value=${item.value}
                .disabled=${item.disabled || this.disabled}
                @change=${this._checkboxChanged}
              >
                ${item.label}
              </ha-checkbox>
            `
          )}
        </div>
      `;
    }

    if (this.selector.select?.multiple) {
      const value =
        !shownValue || shownValue === "" ? [] : ensureArray(shownValue);

      const addLabel = this._i18n.localize("ui.common.add");

      return html`
        ${
          this.label
            ? html`<span id="label" class="label chips-label"
                >${this.label}</span
              >`
            : nothing
        }
        <ha-generic-picker
          no-sort
          .label=${this.label}
          .disabled=${this.disabled}
          .required=${this.required && !value.length}
          .value=${""}
          .getItems=${this._getItems(options, value, true)}
          .allowCustomValue=${this.selector.select.custom_value ?? false}
          @value-changed=${this._comboBoxValueChanged}
        >
          <ha-sortable
            slot="field"
            no-style
            .disabled=${!this.selector.select.reorder || this.disabled}
            @item-moved=${this._itemMoved}
            draggable-selector="ha-input-chip"
            handle-selector="button.primary.action"
          >
            <ha-chip-set
              aria-labelledby=${ifDefined(this.label ? "label" : undefined)}
            >
              ${repeat(
                value,
                (item) => item,
                (item, idx) => {
                  const label =
                    options.find((option) => option.value === item)?.label ||
                    item;
                  return html`
                    <ha-input-chip
                      .idx=${idx}
                      @remove=${this._removeItem}
                      .disabled=${this.disabled}
                      .label=${label}
                      .title=${label}
                      selected
                    >
                      ${
                        this.selector.select?.reorder
                          ? html`
                              <ha-svg-icon
                                slot="icon"
                                .path=${mdiDragHorizontalVariant}
                              ></ha-svg-icon>
                            `
                          : nothing
                      }
                      ${label}
                    </ha-input-chip>
                  `;
                }
              )}
              <ha-button
                size="s"
                appearance="filled"
                .disabled=${this.disabled}
                @click=${this._openPicker}
              >
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${addLabel}
              </ha-button>
            </ha-chip-set>
          </ha-sortable>
        </ha-generic-picker>
        ${this._renderHelper()}
      `;
    }

    if (this.selector.select?.custom_value) {
      return html`
        <ha-generic-picker
          no-sort
          .label=${this.label}
          .helper=${this.helper}
          .disabled=${this.disabled}
          .required=${this.required}
          .getItems=${this._getItems(options)}
          .value=${typeof shownValue === "string" ? shownValue : undefined}
          .valueRenderer=${this._customValueRenderer(options)}
          @value-changed=${this._comboBoxValueChanged}
          allow-custom-value
        ></ha-generic-picker>
      `;
    }

    if (options.length > SEARCH_MIN_OPTIONS) {
      return html`
        <ha-generic-picker
          no-sort
          .label=${this.label}
          .helper=${this.helper}
          .disabled=${this.disabled}
          .required=${this.required}
          .getItems=${this._getSearchItems(options)}
          .value=${this._pickerValue(options, shownValue)}
          .valueRenderer=${this._valueRenderer(options)}
          .searchKeys=${SEARCH_KEYS}
          @value-changed=${this._searchPickerChanged}
        ></ha-generic-picker>
      `;
    }

    return html`
      <ha-select
        .label=${this.label ?? ""}
        .value=${
          ["string", "number"].includes(typeof shownValue)
            ? (shownValue as string | number)
            : ""
        }
        .helper=${this.helper ?? ""}
        .disabled=${this.disabled}
        .required=${this.required}
        clearable
        @selected=${this._selectChanged}
        .options=${options}
      >
      </ha-select>
    `;
  }

  // A disabled field shows the default it gets once it is enabled. An editable
  // field only shows its own value, so a default that isn't saved can't be
  // mistaken for a selected option.
  private get _shownValue() {
    return this.value ?? (this.disabled ? this.placeholder : undefined);
  }

  private _renderHelper() {
    return this.helper
      ? html`<ha-input-helper-text>${this.helper}</ha-input-helper-text>`
      : "";
  }

  private _openPicker(ev: Event) {
    ev.stopPropagation();
    this._picker?.open();
  }

  private _getOptions = memoizeOne(
    (
      selector: SelectSelector,
      localizeValue: ((key: string) => string) | undefined,
      i18n: HomeAssistantInternationalization
    ) => {
      const translationKey = selector.select?.translation_key;

      const options = (selector.select?.options ?? []).map((option) => {
        const baseOption =
          typeof option === "object"
            ? { ...option, label: option.label ?? option.value }
            : { value: String(option), label: option };

        if (!localizeValue || !translationKey) {
          return baseOption;
        }

        const localizedLabel = localizeValue(
          `${translationKey}.options.${baseOption.value}`
        );
        const localizedDescription = localizeValue(
          `${translationKey}.options_description.${baseOption.value}`
        );

        return {
          ...baseOption,
          label: localizedLabel || baseOption.label,
          description: localizedDescription || baseOption.description,
        };
      });

      if (selector.select?.sort) {
        options.sort((a, b) =>
          caseInsensitiveStringCompare(a.label, b.label, i18n.locale.language)
        );
      }

      return options;
    }
  );

  private _getItems = memoizeOne(
    (options: SelectOption[], value?: string[], multiple = false) => {
      const filteredOptions = options.filter((option) =>
        !option.disabled && !multiple ? true : !value?.includes(option.value)
      );

      return () =>
        filteredOptions.map((option) => ({
          id: option.value,
          primary: option.label,
          sorting_label: option.label,
        }));
    }
  );

  private _getSearchItems = memoizeOne(
    (options: SelectOption[]) => () =>
      options.map((option) => ({
        id: toPickerId(option.value),
        primary: option.label,
        sorting_label: option.label,
        disabled: option.disabled,
      }))
  );

  private _pickerValue(
    options: SelectOption[],
    value: string | number | string[] | undefined
  ): string | undefined {
    if (typeof value !== "string" && typeof value !== "number") {
      return undefined;
    }
    if (value === "" && !options.some((option) => option.value === "")) {
      return undefined;
    }
    return toPickerId(value);
  }

  private _valueRenderer = memoizeOne(
    (options: SelectOption[]) => (id: string) =>
      html`<span slot="headline"
        >${
          findPickerOption(options, id)?.label ??
          id.slice(PICKER_ID_PREFIX.length)
        }</span
      >`
  );

  private _customValueRenderer = memoizeOne(
    (options: SelectOption[]) => (value: string) => {
      const label =
        options.find((option) => option.value === value)?.label ?? value;
      return html`<span slot="headline">${label}</span>`;
    }
  );

  private get _mode(): "list" | "dropdown" | "box" {
    return (
      this.selector.select?.mode ||
      ((this.selector.select?.options?.length || 0) < 6 ? "list" : "dropdown")
    );
  }

  private _radioChanged(ev) {
    ev.stopPropagation();
    this._valueChanged(ev);
  }

  private _selectChanged(ev) {
    ev.stopPropagation();
    // Additional handling for reset of select elements
    if (ev.detail?.value === undefined && this.value !== undefined) {
      fireEvent(this, "value-changed", {
        value: undefined,
      });
      return;
    }
    this._valueChanged(ev);
  }

  private _valueChanged(ev) {
    const value = ev.detail?.value ?? ev.target.value;
    if (this.disabled || value === undefined || value === (this.value ?? "")) {
      return;
    }
    fireEvent(this, "value-changed", {
      value: value,
    });
  }

  private _checkboxChanged(ev) {
    ev.stopPropagation();
    if (this.disabled) {
      return;
    }

    let newValue: string[];
    const value: string = ev.target.value;
    const checked = ev.target.checked;

    const oldValue =
      !this.value || this.value === "" ? [] : ensureArray(this.value);

    if (checked) {
      if (oldValue.includes(value)) {
        return;
      }
      newValue = [...oldValue, value];
    } else {
      if (!oldValue?.includes(value)) {
        return;
      }
      newValue = oldValue.filter((v) => v !== value);
    }

    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  private async _removeItem(ev) {
    ev.stopPropagation();
    const value: string[] = [...ensureArray(this.value!)];
    value.splice(ev.target.idx, 1);

    fireEvent(this, "value-changed", {
      value,
    });
  }

  private _searchPickerChanged(ev: CustomEvent): void {
    ev.stopPropagation();

    if (this.disabled) {
      return;
    }

    const id: string | undefined = ev.detail.value;

    if (id === undefined) {
      if (this.value !== undefined) {
        fireEvent(this, "value-changed", { value: undefined });
      }
      return;
    }

    // Look the pick up in the current options: the open list can be older.
    const options = this._getOptions(
      this.selector,
      this.localizeValue,
      this._i18n
    );
    const option = findPickerOption(options, id);

    if (
      !option ||
      option.disabled ||
      (this.value != null && String(option.value) === String(this.value))
    ) {
      return;
    }

    fireEvent(this, "value-changed", { value: option.value });
  }

  private _comboBoxValueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const newValue = ev.detail.value;

    if (this.disabled || newValue === "") {
      return;
    }

    if (!this.selector.select?.multiple) {
      fireEvent(this, "value-changed", {
        value: newValue,
      });
      return;
    }

    const currentValue = !this.value ? [] : ensureArray(this.value);

    if (newValue !== undefined && currentValue.includes(newValue)) {
      return;
    }

    fireEvent(this, "value-changed", {
      value: [...currentValue, newValue],
    });
  }

  static styles = css`
    :host {
      position: relative;
    }
    ha-select {
      display: block;
    }

    ha-checkbox {
      display: flex;
      min-height: 40px;
      justify-content: center;
    }
    ha-dropdown-item[disabled] {
      --mdc-theme-text-primary-on-background: var(--disabled-text-color);
    }
    .label {
      display: block;
      margin: 0 0 8px;
    }

    .chips-label {
      font-weight: var(--ha-font-weight-medium);
    }

    ha-sortable ha-chip-set {
      background-color: var(--mdc-text-field-fill-color);
      border-bottom: 1px solid var(--ha-color-border-neutral-normal);
      border-top-right-radius: var(--ha-border-radius-sm);
      border-top-left-radius: var(--ha-border-radius-sm);
      padding: var(--ha-space-3);
    }

    ha-select-box + ha-input-helper-text {
      margin-top: 4px;
    }

    ha-generic-picker + ha-input-helper-text {
      padding: 0;
      margin-top: 4px;
    }

    .checkbox-list ha-input-helper-text {
      padding: 0;
      margin-top: 4px;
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
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-select": HaSelectSelector;
  }
}
