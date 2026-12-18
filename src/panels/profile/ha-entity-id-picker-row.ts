import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-alert";
import "../../components/ha-card";
import "../../components/item/ha-list-item-switch";
import { connectionContext } from "../../data/context";
import type { CoreFrontendUserData } from "../../data/frontend";
import { saveFrontendUserData } from "../../data/frontend";
import type { HomeAssistantConnection } from "../../types";

@customElement("ha-entity-id-picker-row")
class EntityIdPickerRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @property({ attribute: false }) public coreUserData?: CoreFrontendUserData;

  @state() private _error?: string;

  protected render(): TemplateResult {
    return html`${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
      <ha-list-item-switch
        haptic
        .checked=${
          !!this.coreUserData && !!this.coreUserData.showEntityIdPicker
        }
        .disabled=${this.coreUserData === undefined}
        @change=${this._toggled}
      >
        <span slot="headline"
          >${this._localize("ui.panel.profile.entity_id_picker.title")}</span
        >
        <span slot="supporting-text"
          >${this._localize(
            "ui.panel.profile.entity_id_picker.description"
          )}</span
        >
      </ha-list-item-switch>`;
  }

  private async _toggled(ev) {
    try {
      saveFrontendUserData(this._connection.connection, "core", {
        ...this.coreUserData,
        showEntityIdPicker: ev.currentTarget.checked,
      });
    } catch (err: any) {
      this._error = err.message || err;
    }
  }

  static styles = css`
    a {
      color: var(--primary-color);
    }
    ha-alert {
      margin: 0 16px;
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-id-picker-row": EntityIdPickerRow;
  }
}
