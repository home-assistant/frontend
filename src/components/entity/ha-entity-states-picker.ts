import type { ContextType } from "@lit/context";
import type {
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { ensureArray } from "../../common/array/ensure-array";
import { consume } from "../../common/decorators/consume";
import { consumeEntityStates } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import {
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { SelectSelector } from "../../data/selector";
import type { HomeAssistantFormatters } from "../../types";
import type { PickerComboBoxItem } from "../ha-picker-combo-box";
import "../ha-selector/ha-selector-select";
import { ANY_STATE_VALUE } from "./const";
import {
  computeDefaultStateLabel,
  computeEntityStateItems,
} from "./ha-entity-state-picker";

@customElement("ha-entity-states-picker")
export class HaEntityStatesPicker extends LitElement {
  @property({ attribute: false }) public entityId?: string | string[];

  @property() public attribute?: string;

  @property({ attribute: false }) public extraOptions?: any[];

  @property({ type: Boolean, attribute: "allow-custom-value" })
  public allowCustomValue;

  @property() public label?: string;

  @property({ type: Array }) public value?: string[];

  @property() public helper?: string;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = false;

  @property({ attribute: false })
  public hideStates?: string[];

  @property({ type: Boolean }) public reorder = false;

  @state()
  @consumeEntityStates({ entityIdPath: ["entityId"] })
  private _stateObjs?: Record<string, HassEntityState> | null;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  private _chipsSelector = memoizeOne(
    (
      states: HassEntityStates | null | undefined,
      formatters: HomeAssistantFormatters,
      language: string,
      entityId: string | string[] | undefined,
      attribute: string | undefined,
      hideStates: string[] | undefined,
      extraOptions: PickerComboBoxItem[] | undefined,
      customValue: boolean,
      lockedValue: string[] | undefined
    ): SelectSelector => {
      const items = computeEntityStateItems(
        states,
        formatters,
        language,
        entityId,
        attribute,
        hideStates,
        extraOptions
      );
      const options = items
        .filter((item) => !lockedValue || lockedValue.includes(item.id))
        .map((item) => ({
          value: item.id,
          label: item.primary,
        }));
      return {
        select: {
          multiple: true,
          reorder: true,
          custom_value: customValue && !lockedValue,
          options,
        },
      };
    }
  );

  private _keys: string[] = [];

  private _getKey(index: number) {
    if (!this._keys[index]) {
      this._keys[index] = Math.random().toString();
    }
    return this._keys[index];
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (changedProps.has("value")) {
      this.value = ensureArray(this.value);
    }
  }

  private _renderChips() {
    const value = this.value ?? [];
    const anyStateSelected = value.includes(ANY_STATE_VALUE);
    const noEntity = !ensureArray(this.entityId)?.length;

    const selector = this._chipsSelector(
      this._states,
      this._formatters,
      this._i18n.locale.language,
      this.entityId,
      this.attribute,
      this.hideStates,
      this.extraOptions,
      Boolean(this.allowCustomValue),
      anyStateSelected ? value : undefined
    );

    const label =
      this.label ??
      computeDefaultStateLabel(
        this._i18n,
        this._formatters,
        this._stateObjs ?? undefined,
        this.entityId,
        this.attribute
      );

    return html`
      <ha-selector-select
        .selector=${selector}
        .value=${this.value}
        .label=${label}
        .helper=${this.helper}
        .disabled=${this.disabled || noEntity}
        .required=${this.required}
      ></ha-selector-select>
    `;
  }

  protected render() {
    if (this.reorder) {
      return this._renderChips();
    }

    const value = this.value || [];
    const hide = [...(this.hideStates || []), ...value];
    const hideValue = value.includes(ANY_STATE_VALUE);

    return html`
      ${repeat(
        value,
        (_item, index) => this._getKey(index),
        (item, index) => html`
          <div>
            <ha-entity-state-picker
              .index=${index}
              .entityId=${this.entityId}
              .attribute=${this.attribute}
              .extraOptions=${this.extraOptions}
              .hideStates=${hide.filter((v) => v !== item)}
              .allowCustomValue=${this.allowCustomValue}
              .label=${this.label}
              .value=${item}
              .disabled=${this.disabled}
              .helper=${
                this.disabled && index === value.length - 1
                  ? this.helper
                  : undefined
              }
              @value-changed=${this._valueChanged}
            ></ha-entity-state-picker>
          </div>
        `
      )}
      <div>
        ${
          (this.disabled && value.length) || hideValue
            ? nothing
            : keyed(
                value.length,
                html`<ha-entity-state-picker
                  .entityId=${this.entityId}
                  .attribute=${this.attribute}
                  .extraOptions=${this.extraOptions}
                  .hideStates=${hide}
                  .allowCustomValue=${this.allowCustomValue}
                  .label=${this.label}
                  .helper=${this.helper}
                  .disabled=${this.disabled}
                  .required=${this.required && !value.length}
                  @value-changed=${this._addValue}
                ></ha-entity-state-picker>`
              )
        }
      </div>
    `;
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const newState = ev.detail.value;
    const newValue = [...this.value!];
    const index = (ev.currentTarget as any)?.index;
    if (index == null) {
      return;
    }
    if (newState === undefined) {
      newValue.splice(index, 1);
      this._keys.splice(index, 1);
      fireEvent(this, "value-changed", {
        value: newValue,
      });
      return;
    }
    newValue[index] = newState;
    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  private _addValue(ev: CustomEvent) {
    ev.stopPropagation();
    fireEvent(this, "value-changed", {
      value: [...(this.value || []), ev.detail.value],
    });
  }

  static override styles = css`
    div {
      margin-top: 8px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-states-picker": HaEntityStatesPicker;
  }
}
