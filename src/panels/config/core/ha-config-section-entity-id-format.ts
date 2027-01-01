import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../layouts/hass-subpage";
import "./ha-config-entity-id-format";

@customElement("ha-config-section-entity-id-format")
export class HaConfigSectionEntityIdFormat extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ type: Boolean }) public narrow = false;

  protected render() {
    return html`
      <hass-subpage
        back-path="/config/system"
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.entity_id_format.caption")}
      >
        <div class="content">
          <ha-config-entity-id-format></ha-config-entity-id-format>
        </div>
      </hass-subpage>
    `;
  }

  static styles = css`
    .content {
      padding: var(--ha-space-7) var(--ha-content-gutter) var(--ha-space-6);
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-5);
    }
    ha-config-entity-id-format {
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-section-entity-id-format": HaConfigSectionEntityIdFormat;
  }
}
