import type { ContextType } from "@lit/context";
import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import { mdiPlus } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { LitElement, html, nothing } from "lit";
import type { TemplateResult, PropertyValues } from "lit";
import {
  customElement,
  property,
  query,
  queryAssignedElements,
  state,
} from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import { computeCssColor } from "../common/color/compute-color";
import { fireEvent } from "../common/dom/fire_event";
import {
  apiContext,
  internationalizationContext,
  labelsContext,
  registriesContext,
  statesContext,
} from "../data/context";
import {
  getLabels,
  labelComboBoxKeys,
  type LabelComboBoxItem,
} from "../data/label/label_picker";
import {
  createLabelRegistryEntry,
  type LabelRegistryEntry,
} from "../data/label/label_registry";
import { showAlertDialog } from "../dialogs/generic/show-dialog-box";
import { showLabelDetailDialog } from "../panels/config/labels/show-dialog-label-detail";
import type { ValueChangedEvent } from "../types";
import type { HaDevicePickerDeviceFilterFunc } from "./device/ha-device-picker";
import "./ha-generic-picker";
import type { HaGenericPicker } from "./ha-generic-picker";
import {
  DEFAULT_ROW_RENDERER_CONTENT,
  type PickerComboBoxItem,
} from "./ha-picker-combo-box";
import "./ha-svg-icon";

const ADD_NEW_ID = "___ADD_NEW___";

export const renderLabelColorBadge = (color: string | undefined) =>
  html`<div
    style=${styleMap({
      backgroundColor: color ? computeCssColor(color) : undefined,
      borderRadius: "var(--ha-border-radius-md)",
      border: "1px solid var(--outline-color)",
      boxSizing: "border-box",
      width: "var(--ha-space-5)",
      height: "var(--ha-space-5)",
    })}
  ></div>`;

@customElement("ha-label-picker")
export class HaLabelPicker extends LitElement {
  @property() public label?: string;

  @property() public value?: string;

  @property() public helper?: string;

  @property() public placeholder?: string;

  @property({ type: Boolean, attribute: "no-add" })
  public noAdd = false;

  /**
   * Show only labels with entities from specific domains.
   * @type {Array}
   * @attr include-domains
   */
  @property({ type: Array, attribute: "include-domains" })
  public includeDomains?: string[];

  /**
   * Show no labels with entities of these domains.
   * @type {Array}
   * @attr exclude-domains
   */
  @property({ type: Array, attribute: "exclude-domains" })
  public excludeDomains?: string[];

  /**
   * Show only labels with entities of these device classes.
   * @type {Array}
   * @attr include-device-classes
   */
  @property({ type: Array, attribute: "include-device-classes" })
  public includeDeviceClasses?: string[];

  /**
   * List of labels to be excluded.
   * @type {Array}
   * @attr exclude-labels
   */
  @property({ type: Array, attribute: "exclude-label" })
  public excludeLabels?: string[];

  @property({ attribute: false })
  public deviceFilter?: HaDevicePickerDeviceFilterFunc;

  @property({ attribute: false })
  public entityFilter?: (entity: HassEntityState) => boolean;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = false;

  @consume({ context: labelsContext, subscribe: true })
  @state()
  private _labels?: LabelRegistryEntry[];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @consume({ context: registriesContext, subscribe: true })
  private _registries?: ContextType<typeof registriesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @queryAssignedElements({ flatten: true })
  private _slotNodes?: NodeListOf<HTMLElement>;

  @query("ha-generic-picker") private _picker?: HaGenericPicker;

  @state() private _pendingLabelId?: string;

  protected willUpdate(changedProperties: PropertyValues) {
    if (
      this._pendingLabelId &&
      changedProperties.has("_labels") &&
      this._labels?.some((l) => l.label_id === this._pendingLabelId)
    ) {
      this._setValue(this._pendingLabelId);
      this._pendingLabelId = undefined;
    }
  }

  public async open() {
    await this.updateComplete;
    await this._picker?.open();
  }

  private _rowRenderer: RenderItemFunction<LabelComboBoxItem> = (item) =>
    html`<ha-combo-box-item>
      ${DEFAULT_ROW_RENDERER_CONTENT(item)}
      ${
        item.id !== ADD_NEW_ID
          ? html`<div slot="trailing-supporting-text">
              ${renderLabelColorBadge(item.color)}
            </div>`
          : nothing
      }
    </ha-combo-box-item>`;

  private _getLabelsMemoized = memoizeOne(getLabels);

  private _getItems = () => {
    const { areas, devices, entities } = this._registries ?? {};
    if (!this._states || !areas || !devices || !entities) {
      return [];
    }
    return this._getLabelsMemoized(
      this._states,
      areas,
      devices,
      entities,
      this._labels,
      this.includeDomains,
      this.excludeDomains,
      this.includeDeviceClasses,
      this.deviceFilter,
      this.entityFilter,
      this.excludeLabels
    );
  };

  private _allLabelNames = memoizeOne((labels?: LabelRegistryEntry[]) => {
    if (!labels) {
      return [];
    }
    return [
      ...new Set(
        labels
          .map((label) => label.name.toLowerCase())
          .filter(Boolean) as string[]
      ),
    ];
  });

  private _getAdditionalItems = (
    searchString?: string
  ): PickerComboBoxItem[] => {
    if (this.noAdd) {
      return [];
    }

    const allLabelNames = this._allLabelNames(this._labels);

    if (searchString && !allLabelNames.includes(searchString.toLowerCase())) {
      return [
        {
          id: ADD_NEW_ID + searchString,
          primary: this._i18n.localize(
            "ui.components.label-picker.add_new_suggestion",
            {
              name: searchString,
            }
          ),
          icon_path: mdiPlus,
        },
      ];
    }

    return [
      {
        id: ADD_NEW_ID,
        primary: this._i18n.localize("ui.components.label-picker.add_new"),
        icon_path: mdiPlus,
      },
    ];
  };

  protected render(): TemplateResult {
    const placeholder =
      this.placeholder ??
      this._i18n.localize("ui.components.label-picker.label");

    return html`
      <ha-generic-picker
        .disabled=${this.disabled}
        .autofocus=${this.autofocus}
        .label=${this.label}
        .helper=${this.helper}
        .notFoundLabel=${this._notFoundLabel}
        .emptyLabel=${this._i18n.localize(
          "ui.components.label-picker.no_labels"
        )}
        .addButtonLabel=${this._i18n.localize("ui.components.label-picker.add")}
        .placeholder=${placeholder}
        .value=${this.value}
        .getItems=${this._getItems}
        .getAdditionalItems=${this._getAdditionalItems}
        .rowRenderer=${this._rowRenderer}
        .searchKeys=${labelComboBoxKeys}
        @value-changed=${this._valueChanged}
      >
        <slot
          @slotchange=${this._handleSlotChange}
          .slot=${this._slotNodes?.length ? "field" : undefined}
        ></slot>
      </ha-generic-picker>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<string>) {
    ev.stopPropagation();

    const value = ev.detail.value;

    if (!value) {
      this._setValue(undefined);
      return;
    }

    if (value.startsWith(ADD_NEW_ID)) {
      this._i18n.loadFragmentTranslation("config");

      const suggestedName = value.substring(ADD_NEW_ID.length);

      showLabelDetailDialog(this, {
        suggestedName: suggestedName,
        createEntry: async (values) => {
          try {
            const label = await createLabelRegistryEntry(
              this._api.callWS,
              values
            );
            if (this._labels?.some((l) => l.label_id === label.label_id)) {
              this._setValue(label.label_id);
            } else {
              this._pendingLabelId = label.label_id;
            }
          } catch (err: any) {
            showAlertDialog(this, {
              title: this._i18n.localize(
                "ui.components.label-picker.failed_create_label"
              ),
              text: err.message,
            });
          }
        },
      });
      return;
    }

    this._setValue(value);
  }

  private _setValue(value?: string) {
    this.value = value;
    setTimeout(() => {
      fireEvent(this, "value-changed", { value });
      fireEvent(this, "change");
    }, 0);
  }

  private _notFoundLabel = (search: string) =>
    this._i18n.localize("ui.components.label-picker.no_match", {
      term: html`<b>‘${search}’</b>`,
    });

  private _handleSlotChange() {
    this.requestUpdate();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-label-picker": HaLabelPicker;
  }
}
