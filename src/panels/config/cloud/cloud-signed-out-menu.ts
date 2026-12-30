import { mdiDeleteForever, mdiDotsVertical, mdiDownload } from "@mdi/js";
import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import { apiContext } from "../../../data/context";
import type { HomeAssistantApi } from "../../../types";
import { showSupportPackageDialog } from "./account/show-dialog-cloud-support-package";
import { confirmDeleteCloudData } from "./delete-cloud-data";

// Recovery actions for the signed-out cloud pages, which all need to reach them
// — including while a registration is waiting on its email confirmation.
@customElement("cloud-signed-out-menu")
export class CloudSignedOutMenu extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  protected render(): TemplateResult {
    return html`
      <ha-dropdown @wa-select=${this._handleMenuAction}>
        <ha-icon-button
          slot="trigger"
          .label=${this._localize("ui.common.menu")}
          .path=${mdiDotsVertical}
        ></ha-icon-button>

        <ha-dropdown-item value="reset">
          ${this._localize("ui.panel.config.cloud.account.reset_cloud_data")}
          <ha-svg-icon slot="icon" .path=${mdiDeleteForever}></ha-svg-icon>
        </ha-dropdown-item>
        <ha-dropdown-item value="download">
          ${this._localize(
            "ui.panel.config.cloud.account.download_support_package"
          )}
          <ha-svg-icon slot="icon" .path=${mdiDownload}></ha-svg-icon>
        </ha-dropdown-item>
      </ha-dropdown>
    `;
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    switch (ev.detail.item.value) {
      case "reset":
        this._deleteCloudData();
        break;
      case "download":
        showSupportPackageDialog(this);
        break;
    }
  }

  private async _deleteCloudData() {
    await confirmDeleteCloudData(
      this,
      this._localize,
      this._api.callApi,
      this._api.callWS
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-signed-out-menu": CloudSignedOutMenu;
  }
}
