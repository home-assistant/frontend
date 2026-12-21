import {
  mdiClose,
  mdiDelete,
  mdiDragHorizontalVariant,
  mdiPencil,
} from "@mdi/js";
import deepClone from "deep-clone-simple";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { ensureArray } from "../../common/array/ensure-array";
import { renderColorBadge } from "../../common/color/render-color-badge";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import {
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../data/context";
import type { ObjectSelector } from "../../data/selector";
import { computeObjectSelectorItemColor } from "../../data/selector/compute_object_selector_item_color";
import {
  formatSelectorValue,
  type FormatSelectorValueOptions,
} from "../../data/selector/format_selector_value";
import { showFormDialog } from "../../dialogs/form/show-form-dialog";
import type {
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../types";
import { computeInitialHaFormData } from "../ha-form/compute-initial-ha-form-data";
import type { HaFormSchema } from "../ha-form/types";
import "../ha-input-helper-text";
import "../ha-sortable";
import "../ha-yaml-editor";
import "../item/ha-list-item-base";
import "../list/ha-list-base";
import type { HaYamlEditor } from "../ha-yaml-editor";
import { deepEqual } from "../../common/util/deep-equal";

@customElement("ha-selector-object")
export class HaObjectSelector extends LitElement {
  @property({ attribute: false }) public selector!: ObjectSelector;

  @property() public value?: any;

  @property() public label?: string;

  @property() public helper?: string;

  @property() public placeholder?: string;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = true;

  @property({ attribute: false }) public localizeValue?: (
    key: string,
    values?: Record<string, string>
  ) => string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (formatters) => formatters?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @query("ha-yaml-editor", true) private _yamlEditor?: HaYamlEditor;

  private _valueChangedFromChild = false;

  private _computeLabel = (schema: HaFormSchema): string => {
    const translationKey = this.selector.object?.translation_key;

    if (this.localizeValue && translationKey) {
      const label =
        this.localizeValue(`${translationKey}.fields.${schema.name}.name`) ||
        // Fallback for backward compatibility
        this.localizeValue(`${translationKey}.fields.${schema.name}`);
      if (label) {
        return label;
      }
    }
    return this.selector.object?.fields?.[schema.name]?.label || schema.name;
  };

  private _computeHelper = (schema: HaFormSchema): string => {
    const translationKey = this.selector.object?.translation_key;

    if (this.localizeValue && translationKey) {
      const helper = this.localizeValue(
        `${translationKey}.fields.${schema.name}.description`
      );
      if (helper) {
        return helper;
      }
    }
    return this.selector.object?.fields?.[schema.name]?.description || "";
  };

  private _formatField(item: any, field: string): string {
    const fields = this.selector.object!.fields!;
    const value = formatSelectorValue(
      this._formatOptions(
        this._i18n,
        this._registries,
        this._states,
        this._formatEntityName
      ),
      item[field],
      fields[field]?.selector
    );
    const translationKey = this.selector.object!.translation_key;
    if (!value || !this.localizeValue || !translationKey) {
      return value;
    }
    return (
      this.localizeValue(`${translationKey}.fields.${field}.overview_label`, {
        value,
      }) || value
    );
  }

  private _renderItem(item: any, index: number) {
    const fields = this.selector.object!.fields!;
    const preferredLabel = this.selector.object!.label_field;
    const hasValidLabelField = preferredLabel && preferredLabel in fields;

    const label = hasValidLabelField
      ? this._formatField(item, preferredLabel!)
      : Object.keys(fields)
          .map((key) => this._formatField(item, key))
          .filter(Boolean)
          .join(" · ");

    let description = "";

    const descriptionField = this.selector.object!.description_field;
    if (
      descriptionField &&
      descriptionField in fields &&
      fields[descriptionField]?.selector
    ) {
      description = this._formatField(item, descriptionField);
    }

    const color = computeObjectSelectorItemColor(this.selector, item);

    const reorderable = this._reorderable;
    const multiple = this.selector.object!.multiple || false;
    return html`
      <ha-list-item-base class="item">
        ${
          reorderable
            ? html`
                <ha-svg-icon
                  class="handle"
                  .path=${mdiDragHorizontalVariant}
                  slot="start"
                ></ha-svg-icon>
              `
            : nothing
        }
        ${
          color
            ? html`<span class="color" slot="start" aria-hidden="true">
                ${renderColorBadge(color)}
              </span>`
            : nothing
        }
        <div slot="headline" class="label">${label}</div>
        ${
          description
            ? html`<div slot="supporting-text" class="description">
                ${description}
              </div>`
            : nothing
        }
        <ha-icon-button
          slot="end"
          .item=${item}
          .index=${index}
          .label=${this._i18n.localize("ui.common.edit")}
          .path=${mdiPencil}
          @click=${this._editItem}
        ></ha-icon-button>
        <ha-icon-button
          slot="end"
          .index=${index}
          .label=${this._i18n.localize("ui.common.delete")}
          .path=${multiple ? mdiDelete : mdiClose}
          @click=${this._deleteItem}
        ></ha-icon-button>
      </ha-list-item-base>
    `;
  }

  protected render() {
    if (this.selector.object?.fields) {
      if (this.selector.object.multiple) {
        const items = ensureArray(this.value ?? []);
        return html`
          ${this.label ? html`<label>${this.label}</label>` : nothing}
          <div class="items-container">
            <ha-sortable
              .disabled=${!this._reorderable}
              handle-selector=".handle"
              draggable-selector=".item"
              @item-moved=${this._itemMoved}
            >
              <ha-list-base>
                ${items.map((item, index) => this._renderItem(item, index))}
              </ha-list-base>
            </ha-sortable>
            <ha-button appearance="filled" @click=${this._addItem}>
              ${this._i18n.localize("ui.common.add")}
            </ha-button>
          </div>
        `;
      }

      return html`
        ${this.label ? html`<label>${this.label}</label>` : nothing}
        <div class="items-container">
          ${
            this.value
              ? html`<ha-list-base>
                  ${this._renderItem(this.value, 0)}
                </ha-list-base>`
              : html`
                  <ha-button appearance="filled" @click=${this._addItem}>
                    ${this._i18n.localize("ui.common.add")}
                  </ha-button>
                `
          }
        </div>
      `;
    }

    return html`<ha-yaml-editor
        .readonly=${this.disabled}
        .label=${this.label}
        .required=${this.required}
        .placeholder=${this.placeholder}
        .defaultValue=${this.value}
        @value-changed=${this._handleChange}
      ></ha-yaml-editor>
      ${
        this.helper
          ? html`<ha-input-helper-text>${this.helper}</ha-input-helper-text>`
          : ""
      } `;
  }

  private _formatOptions = memoizeOne(
    (
      i18n: HomeAssistantInternationalization,
      registries: HomeAssistantRegistries,
      states: HassEntityStates,
      formatEntityName: HomeAssistantFormatters["formatEntityName"]
    ): FormatSelectorValueOptions => ({
      locale: i18n.locale,
      localize: i18n.localize,
      states,
      devices: registries.devices,
      areas: registries.areas,
      floors: registries.floors,
      formatEntityName,
    })
  );

  private _schema = memoizeOne((selector: ObjectSelector) => {
    if (!selector.object || !selector.object.fields) {
      return [];
    }
    return Object.entries(selector.object.fields).map(([key, field]) => ({
      name: key,
      selector: field.selector,
      required: field.required ?? false,
      ...("default" in field
        ? { default: field.default as HaFormSchema["default"] }
        : {}),
    }));
  });

  private get _reorderable(): boolean {
    return (
      (this.selector.object?.multiple ?? false) &&
      this.selector.object?.reorder !== false
    );
  }

  private _itemMoved(ev) {
    ev.stopPropagation();
    const newIndex = ev.detail.newIndex;
    const oldIndex = ev.detail.oldIndex;
    if (!this._reorderable) {
      return;
    }
    const newValue = ensureArray(this.value ?? []).concat();
    const item = newValue.splice(oldIndex, 1)[0];
    newValue.splice(newIndex, 0, item);
    fireEvent(this, "value-changed", { value: newValue });
  }

  private async _addItem(ev) {
    ev.stopPropagation();

    const schema = this._schema(this.selector);
    const data = {
      ...computeInitialHaFormData(schema, {
        skipUnsupportedSelectors: true,
      }),
      ...Object.fromEntries(
        schema
          .filter((field) => "default" in field)
          .map((field) => [field.name, deepClone(field.default)])
      ),
    };

    const newItem = await showFormDialog(this, {
      title: this._i18n.localize("ui.common.add"),
      schema,
      data,
      computeLabel: this._computeLabel,
      computeHelper: this._computeHelper,
      submitText: this._i18n.localize("ui.common.add"),
    });

    if (newItem === null) {
      return;
    }

    if (!this.selector.object!.multiple) {
      fireEvent(this, "value-changed", { value: newItem });
      return;
    }

    const newValue = ensureArray(this.value ?? []).concat();
    newValue.push(newItem);
    fireEvent(this, "value-changed", { value: newValue });
  }

  private async _editItem(ev) {
    ev.stopPropagation();
    const item = ev.currentTarget.item;
    const index = ev.currentTarget.index;

    const updatedItem = await showFormDialog(this, {
      title: this._i18n.localize("ui.common.edit"),
      schema: this._schema(this.selector),
      data: item,
      computeLabel: this._computeLabel,
      computeHelper: this._computeHelper,
      submitText: this._i18n.localize("ui.common.save"),
    });

    if (updatedItem === null) {
      return;
    }

    if (!this.selector.object!.multiple) {
      fireEvent(this, "value-changed", { value: updatedItem });
      return;
    }

    const newValue = ensureArray(this.value ?? []).concat();
    newValue[index] = updatedItem;
    fireEvent(this, "value-changed", { value: newValue });
  }

  private _deleteItem(ev) {
    ev.stopPropagation();
    const index = ev.currentTarget.index;

    if (!this.selector.object!.multiple) {
      fireEvent(this, "value-changed", { value: "" });
      return;
    }

    const newValue = ensureArray(this.value ?? []).concat();
    newValue.splice(index, 1);
    fireEvent(this, "value-changed", { value: newValue });
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (
      changedProps.has("value") &&
      !this._valueChangedFromChild &&
      this._yamlEditor &&
      !deepEqual(this.value, changedProps.get("value"))
    ) {
      this._yamlEditor.setValue(this.value);
    }
    this._valueChangedFromChild = false;
  }

  private _handleChange(ev) {
    ev.stopPropagation();
    this._valueChangedFromChild = true;
    const value = ev.target.value;
    if (!ev.target.isValid) {
      return;
    }
    if (this.value === value) {
      return;
    }
    fireEvent(this, "value-changed", { value });
  }

  static get styles() {
    return [
      css`
        ha-list-base {
          --ha-list-gap: var(--ha-space-2);
          --ha-list-padding: var(--ha-space-2) 0;
        }
        ha-list-item-base {
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-border-radius-md);
          --ha-row-item-gap: 0;
          --ha-row-item-padding-block: 0;
          --ha-row-item-padding-inline: var(--ha-space-3) var(--ha-space-1);
        }
        ha-list-item-base::part(start),
        ha-list-item-base::part(end) {
          color: var(--ha-color-text-secondary);
        }
        .handle {
          cursor: move;
          padding: 8px;
          margin-inline-start: -8px;
        }
        .color {
          display: flex;
          margin-inline-end: var(--ha-space-3);
        }
        label {
          margin-bottom: 8px;
          display: block;
        }
        ha-list-item-base .label,
        ha-list-item-base .description {
          text-overflow: ellipsis;
          overflow: hidden;
          white-space: nowrap;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-object": HaObjectSelector;
  }
}
