import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import type { UiTimeFormatSelector } from "../../data/selector";
import "../ha-time-format-picker";

@customElement("ha-selector-ui_time_format")
export class HaSelectorUiTimeFormat extends LitElement {
  @property({ attribute: false }) public selector?: UiTimeFormatSelector;

  @property() public value?: string;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public disabled = false;

  protected render() {
    return html`
      <ha-time-format-picker
        .dateOnly=${this.selector?.ui_time_format?.date_only ?? false}
        .label=${this.label}
        .value=${this.value}
        .helper=${this.helper}
        .disabled=${this.disabled}
      >
      </ha-time-format-picker>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-ui_time_format": HaSelectorUiTimeFormat;
  }
}
