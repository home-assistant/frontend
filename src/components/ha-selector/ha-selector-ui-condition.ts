import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { internationalizationContext } from "../../data/context";
import type { UiConditionSelector } from "../../data/selector";
import "../../panels/lovelace/editor/conditions/ha-card-conditions-editor";
import type { VisibilityCondition } from "../../panels/lovelace/common/validate-condition";
import type { HomeAssistant } from "../../types";

@customElement("ha-selector-ui_condition")
export class HaUiConditionSelector extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false })
  public selector!: UiConditionSelector;

  @property({ attribute: false }) public value?: VisibilityCondition[];

  @property() public label?: string;

  @property({ type: Boolean }) public disabled = false;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  protected firstUpdated() {
    // The editor's labels come from the dashboard translations, which only
    // load with a dashboard; this selector can show anywhere.
    this._i18n?.loadFragmentTranslation("lovelace");
  }

  protected render() {
    return html`
      ${this.label ? html`<label>${this.label}</label>` : nothing}
      <ha-card-conditions-editor
        .hass=${this.hass}
        .conditions=${this.value ?? []}
        .disabled=${this.disabled}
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
    "ha-selector-ui_condition": HaUiConditionSelector;
  }
}
