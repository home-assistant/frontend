import { mdiPuzzle } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-nav";
import { apiContext } from "../../../../../data/context";
import {
  getSupervisorUpdateConfig,
  type SupervisorUpdateConfig,
} from "../../../../../data/supervisor/update";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantApi } from "../../../../../types";

@customElement("ha-backup-overview-app-update-backup")
class HaBackupOverviewAppUpdateBackup extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _supervisorUpdateConfig?: SupervisorUpdateConfig;

  protected firstUpdated() {
    this._fetchSupervisorUpdateConfig();
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._fetchSupervisorUpdateConfig();
    }
  }

  private async _fetchSupervisorUpdateConfig() {
    try {
      this._supervisorUpdateConfig = await getSupervisorUpdateConfig(
        this._api.callWS
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(err);
    }
  }

  private _appUpdateBackupDescription() {
    if (!this._supervisorUpdateConfig) {
      return this._localize(
        "ui.panel.config.backup.settings.app_update_backup.local_only"
      );
    }

    if (!this._supervisorUpdateConfig.add_on_backup_before_update) {
      return this._localize(
        "ui.panel.config.backup.schedule.update_preference.skip_backups"
      );
    }

    const copies =
      this._supervisorUpdateConfig.add_on_backup_retain_copies || 1;

    return `${this._localize(
      "ui.panel.config.backup.schedule.update_preference.backup_before_update"
    )} ${this._localize(
      "ui.panel.config.backup.overview.settings.schedule_copies_backups",
      { count: copies }
    )}`;
  }

  protected render() {
    return html`
      <ha-card>
        <div class="card-header">
          ${this._localize(
            "ui.panel.config.backup.overview.app_update_backup.title"
          )}
        </div>
        <div class="card-content">
          <ha-list-nav>
            <ha-list-item-button href="/config/backup/app-update-backups">
              <ha-svg-icon slot="start" .path=${mdiPuzzle}></ha-svg-icon>
              <div slot="headline">${this._appUpdateBackupDescription()}</div>
              <div slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.backup.overview.app_update_backup.description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .card-header {
          padding-bottom: 8px;
        }

        .card-content {
          padding-left: 0;
          padding-right: 0;
          padding-top: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-overview-app-update-backup": HaBackupOverviewAppUpdateBackup;
  }
}
