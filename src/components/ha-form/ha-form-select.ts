import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { fireEvent } from "../../common/dom/fire_event";
import type { SelectOption, SelectSelector } from "../../data/selector";
import type { ValueChangedEvent } from "../../types";
import "../ha-selector/ha-selector-select";
import type {
  HaFormElement,
  HaFormSelectData,
  HaFormSelectSchema,
} from "./types";

export const getSelectOptions = (options: HaFormSelectSchema["options"]) => {
  const byValue = new Map<string, SelectOption>();
  for (const [rawValue, label] of options) {
    // Radio groups compare strings. Keep the first match, like matchSelectOptionValue.
    const value = String(rawValue);
    if (!byValue.has(value)) {
      byValue.set(value, { value, label });
    }
  }
  return [...byValue.values()];
};

/**
 * The underlying select returns option values as strings. Map a selected value
 * back to its original option value so the source type is retained (for example
 * a number coming from a backend `vol.In` schema), falling back to the value
 * itself when no option matches.
 */
export const matchSelectOptionValue = (
  options: HaFormSelectSchema["options"],
  value: string
): HaFormSelectData => {
  const option = options.find((opt) => String(opt[0]) === String(value));
  return option ? option[0] : value;
};

@customElement("ha-form-select")
export class HaFormSelect extends LitElement implements HaFormElement {
  @property({ attribute: false }) public schema!: HaFormSelectSchema;

  @property({ attribute: false }) public data!: HaFormSelectData;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ attribute: false })
  public localizeValue?: (key: string) => string;

  @property({ type: Boolean }) public disabled = false;

  private _selectSchema = memoizeOne(
    (schema: HaFormSelectSchema): SelectSelector => ({
      select: {
        translation_key: schema.name,
        options: getSelectOptions(schema.options),
      },
    })
  );

  public reportValidity(): boolean {
    // Options can be numbers from the backend, so 0 is a valid value.
    return (
      !this.schema.required ||
      (this.data !== undefined && this.data !== null && this.data !== "")
    );
  }

  protected render(): TemplateResult {
    return html`
      <ha-selector-select
        .value=${this.data?.toString()}
        .label=${this.label}
        .helper=${this.helper}
        .disabled=${this.disabled}
        .required=${this.schema.required || false}
        .selector=${this._selectSchema(this.schema)}
        .localizeValue=${this.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-selector-select>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<string>) {
    ev.stopPropagation();
    let value: HaFormSelectData | undefined = ev.detail.value;

    if (value === "") {
      value = undefined;
    } else if (value != null) {
      value = matchSelectOptionValue(this.schema.options, value);
    }

    if (value === this.data) {
      return;
    }

    fireEvent(this, "value-changed", {
      value,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-form-select": HaFormSelect;
  }
}
