import { css, html, LitElement } from "lit";
import { customElement, property, query } from "lit/decorators";
import type { EntityContent } from "../../common/entity/entity_content";
import type { UiEntityContentSelector } from "../../data/selector";
import "../entity/ha-entity-content-picker";
import type { HaEntityContentPicker } from "../entity/ha-entity-content-picker";

@customElement("ha-selector-ui_entity_content")
export class HaSelectorUiEntityContent extends LitElement {
  @property({ attribute: false }) public selector!: UiEntityContentSelector;

  @property({ attribute: false }) public value?: EntityContent;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = true;

  @property({ attribute: false }) public context?: {
    entity?: string;
  };

  @query("ha-entity-content-picker") private _picker?: HaEntityContentPicker;

  public async focus() {
    await this.updateComplete;
    await this._picker?.focus();
  }

  protected render() {
    const config = this.selector.ui_entity_content;
    return html`
      <ha-entity-content-picker
        .entityId=${config?.entity_id || this.context?.entity}
        .value=${this.value}
        .types=${config?.types}
        .defaultContent=${config?.default_content}
        .dragGroup=${config?.drag_group}
        .label=${this.label}
        .helper=${this.helper}
        .disabled=${this.disabled}
        .required=${this.required}
      ></ha-entity-content-picker>
    `;
  }

  static styles = css`
    :host {
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-ui_entity_content": HaSelectorUiEntityContent;
  }
}
