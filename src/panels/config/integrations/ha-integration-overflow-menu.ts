import { mdiDotsVertical } from "@mdi/js";
import { css, html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";

@customElement("ha-integration-overflow-menu")
export class HaIntegrationOverflowMenu extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  protected render() {
    return html`
      <ha-dropdown>
        <ha-icon-button
          slot="trigger"
          .label=${this._localize("ui.common.menu")}
          .path=${mdiDotsVertical}
        ></ha-icon-button>
        <a href="/config/application_credentials">
          <ha-dropdown-item>
            ${this._localize("ui.panel.config.application_credentials.caption")}
          </ha-dropdown-item>
        </a>
      </ha-dropdown>
    `;
  }

  static styles = css`
    :host {
      display: flex;
    }
    a {
      text-decoration: none;
    }
  `;
}
declare global {
  interface HTMLElementTagNameMap {
    "ha-integration-overflow-menu": HaIntegrationOverflowMenu;
  }
}
