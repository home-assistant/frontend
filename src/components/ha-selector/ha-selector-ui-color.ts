import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { fireEvent } from "../../common/dom/fire_event";
import type { UiColorExtraOption, UiColorSelector } from "../../data/selector";
import "../ha-color-picker";

@customElement("ha-selector-ui_color")
export class HaSelectorUiColor extends LitElement {
  @property({ attribute: false }) public selector!: UiColorSelector;

  @property() public value?: string;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public disabled = false;

  @property({ attribute: false })
  public localizeValue?: (key: string) => string;

  private _extraOptions = memoizeOne(
    (
      selector: UiColorSelector,
      localizeValue?: (key: string) => string
    ): UiColorExtraOption[] | undefined => {
      const translationKey = selector.ui_color?.translation_key;
      return selector.ui_color?.extra_options?.map((option) => {
        const localizedLabel =
          translationKey && localizeValue
            ? localizeValue(`${translationKey}.options.${option.value}`)
            : undefined;
        return {
          ...option,
          label: localizedLabel || option.label || option.value,
        };
      });
    }
  );

  protected render() {
    return html`
      <ha-color-picker
        .label=${this.label}
        .value=${this.value}
        .helper=${this.helper}
        .disabled=${this.disabled}
        .includeNone=${this.selector.ui_color?.include_none}
        .includeState=${this.selector.ui_color?.include_state}
        .defaultColor=${this.selector.ui_color?.default_color}
        .extraOptions=${this._extraOptions(this.selector, this.localizeValue)}
        @value-changed=${this._valueChanged}
      ></ha-color-picker>
    `;
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    fireEvent(this, "value-changed", { value: ev.detail.value });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-ui_color": HaSelectorUiColor;
  }
}
