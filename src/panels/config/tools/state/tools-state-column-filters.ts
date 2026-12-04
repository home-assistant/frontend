import type { ContextType } from "@lit/context";
import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
} from "../../../../common/dom/fire_event";
import "../../../../components/ha-generic-picker";
import type { PickerComboBoxItem } from "../../../../components/ha-picker-combo-box";
import "../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../components/input/ha-input-search";
import type { LocalizeKeys } from "../../../../common/translations/localize";
import { internationalizationContext } from "../../../../data/context";
import {
  STATE_COLUMN_FILTER_KEYS,
  type StateColumnFilters,
} from "./tools-state-filter";

/** The values in the list, offered by the State, Device and Area pickers. */
export interface StateColumnFilterOptions {
  state: string[];
  device: string[];
  area: string[];
}

export type StateColumnFilterField = keyof StateColumnFilters | "spacer";

const PICKER_FIELDS = ["state", "device", "area"] as const;

type PickerField = (typeof PICKER_FIELDS)[number];

const isPickerField = (field: StateColumnFilterField): field is PickerField =>
  PICKER_FIELDS.some((picker) => picker === field);

/**
 * The States tool's Columns mode filters. Entity and Attributes take typed
 * text; State, Device and Area offer the values in the list and still take
 * typed text, so `*` wildcards keep working.
 *
 * @fires tools-state-column-filters-changed - With all the filters, when one changes.
 */
@customElement("tools-state-column-filters")
export class ToolsStateColumnFilters extends LitElement {
  @property({ attribute: false }) public filters: StateColumnFilters = {};

  @property({ attribute: false }) public options: StateColumnFilterOptions = {
    state: [],
    device: [],
    area: [],
  };

  /** The fields to show, in order. `spacer` leaves an empty grid cell. */
  @property({ attribute: false }) public fields: StateColumnFilterField[] = [
    "entity",
    "state",
    "device",
    "area",
    "attribute",
  ];

  /**
   * `grid` places each field in the parent's grid, `line` puts them in a row,
   * and `vertical` stacks them.
   */
  @property({ reflect: true }) public layout: "grid" | "line" | "vertical" =
    "vertical";

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  private _toItems = (values: string[]): PickerComboBoxItem[] =>
    values.map((value) => ({ id: value, primary: value }));

  // One memoised list per picker, so each keeps its items between renders
  private _items: Record<
    PickerField,
    (values: string[]) => PickerComboBoxItem[]
  > = {
    state: memoizeOne(this._toItems),
    device: memoizeOne(this._toItems),
    area: memoizeOne(this._toItems),
  };

  private _getItems: Record<PickerField, () => PickerComboBoxItem[]> = {
    state: () => this._items.state(this.options.state),
    device: () => this._items.device(this.options.device),
    area: () => this._items.area(this.options.area),
  };

  private _label(field: keyof StateColumnFilters): string {
    const labels: Record<keyof StateColumnFilters, LocalizeKeys> = {
      entity: "ui.panel.config.tools.tabs.states.entity",
      state: "ui.panel.config.tools.tabs.states.state",
      device: "ui.components.entity_details.device",
      area: "ui.components.entity_details.area",
      attribute: "ui.panel.config.tools.tabs.states.filter_attributes",
    };

    return this._i18n.localize(labels[field]);
  }

  protected render() {
    return this.fields.map((field) => {
      if (field === "spacer") {
        return html`<div></div>`;
      }

      if (isPickerField(field)) {
        return html`<ha-generic-picker
          allow-custom-value
          .label=${this._label(field)}
          .value=${this.filters[field] || undefined}
          .getItems=${this._getItems[field]}
          .customValueLabel=${this._i18n.localize(
            "ui.panel.config.tools.tabs.states.filter_custom_value"
          )}
          data-field=${field}
          @value-changed=${this._pickerChanged}
        ></ha-generic-picker>`;
      }

      return html`<ha-input-search
        .label=${this._label(field)}
        .value=${this.filters[field] ?? ""}
        data-field=${field}
        @input=${this._inputChanged}
      ></ha-input-search>`;
    });
  }

  private _setFilter(field: string | undefined, value: string | undefined) {
    const key = STATE_COLUMN_FILTER_KEYS.find((filter) => filter === field);

    if (!key) {
      return;
    }

    fireEvent(this, "tools-state-column-filters-changed", {
      filters: { ...this.filters, [key]: value || undefined },
    });
  }

  private _inputChanged(ev: HASSDomCurrentTargetEvent<HaInputSearch>) {
    this._setFilter(ev.currentTarget.dataset.field, ev.currentTarget.value);
  }

  private _pickerChanged(
    ev: HASSDomCurrentTargetEvent<HTMLElement> & CustomEvent<{ value?: string }>
  ) {
    ev.stopPropagation();
    this._setFilter(ev.currentTarget.dataset.field, ev.detail.value);
  }

  static styles = css`
    :host([layout="grid"]) {
      display: contents;
    }

    :host([layout="line"]) {
      display: flex;
      flex-wrap: wrap;
      gap: var(--ha-space-2);
    }

    :host([layout="line"]) > * {
      flex: 1 1 200px;
    }

    :host([layout="vertical"]) {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-3);
    }

    ha-input-search {
      --ha-input-padding-bottom: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-column-filters": ToolsStateColumnFilters;
  }

  interface HASSDomEvents {
    "tools-state-column-filters-changed": { filters: StateColumnFilters };
  }
}
