import { mdiDotsVertical, mdiPuzzle } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";

@customElement("ha-integration-group-actions")
export class HaIntegrationGroupActions extends LitElement {
  @property() public domain?: string;

  // The group's name, the integration's title
  @property() public name?: string;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  protected render() {
    if (!this.domain) {
      return nothing;
    }
    return html`<ha-dropdown @wa-select=${this._openIntegration}>
      <ha-icon-button
        slot="trigger"
        .label=${this._localize("ui.common.overflow_menu_for", {
          name: this.name || this.domain,
        })}
        .path=${mdiDotsVertical}
      ></ha-icon-button>
      <ha-dropdown-item value="open">
        <ha-svg-icon slot="icon" .path=${mdiPuzzle}></ha-svg-icon>
        ${this._localize("ui.panel.config.integrations.open_integration")}
      </ha-dropdown-item>
    </ha-dropdown>`;
  }

  private _openIntegration() {
    navigate(`/config/integrations/integration/${this.domain}`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-integration-group-actions": HaIntegrationGroupActions;
  }
}
