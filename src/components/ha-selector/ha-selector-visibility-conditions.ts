import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import type { VisibilityConditionsSelector } from "../../data/selector";
import "../../panels/lovelace/editor/conditions/ha-card-conditions-editor";
import type { VisibilityCondition } from "../../panels/lovelace/common/validate-condition";
import type { HomeAssistant } from "../../types";

@customElement("ha-selector-visibility_conditions")
export class HaVisibilityConditionsSelector extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false })
  public selector!: VisibilityConditionsSelector;

  @property({ attribute: false }) public value?: VisibilityCondition[];

  @property() public label?: string;

  protected firstUpdated() {
    // The editor's labels come from the dashboard translations, which only
    // load with a dashboard; this selector can show anywhere.
    this.hass.loadFragmentTranslation("lovelace");
  }

  // The editor fires `value-changed` with the new list, which bubbles out
  // as this selector's own change.
  protected render() {
    return html`
      ${this.label ? html`<label>${this.label}</label>` : nothing}
      <ha-card-conditions-editor
        .hass=${this.hass}
        .conditions=${this.value ?? []}
      ></ha-card-conditions-editor>
    `;
  }

  static styles = css`
    label {
      display: block;
      margin-bottom: var(--ha-space-1);
      font-weight: var(--ha-font-weight-medium);
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-visibility_conditions": HaVisibilityConditionsSelector;
  }
}
