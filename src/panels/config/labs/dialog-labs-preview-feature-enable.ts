import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { relativeTime } from "../../../common/datetime/relative_time";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../components/item/ha-list-item-switch";
import type { BackupConfig } from "../../../data/backup";
import { fetchBackupConfig } from "../../../data/backup";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../data/context";
import { getSupervisorUpdateConfig } from "../../../data/supervisor/update";
import type { HassDialog } from "../../../dialogs/make-dialog-manager";
import type { LabsPreviewFeatureEnableDialogParams } from "./show-dialog-labs-preview-feature-enable";

@customElement("dialog-labs-preview-feature-enable")
export class DialogLabsPreviewFeatureEnable
  extends LitElement
  implements HassDialog<LabsPreviewFeatureEnableDialogParams>
{
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state() private _params?: LabsPreviewFeatureEnableDialogParams;

  @state() private _backupConfig?: BackupConfig;

  @state() private _createBackup = false;

  @state() private _open = false;

  public async showDialog(
    params: LabsPreviewFeatureEnableDialogParams
  ): Promise<void> {
    this._params = params;
    this._createBackup = false;
    this._open = true;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._fetchBackupConfig();
      if (isComponentLoaded(this._config.config, "hassio")) {
        this._fetchUpdateBackupConfig();
      }
    }
  }

  public closeDialog(): boolean {
    this._open = false;
    return true;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    this._backupConfig = undefined;
    this._createBackup = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private async _fetchBackupConfig() {
    try {
      const { config } = await fetchBackupConfig(this._api.callWS);
      this._backupConfig = config;
    } catch (err) {
      // Ignore error, user will get manual backup option
      // eslint-disable-next-line no-console
      console.error(err);
    }
  }

  private async _fetchUpdateBackupConfig() {
    try {
      const config = await getSupervisorUpdateConfig(this._api.callWS);
      this._createBackup = config.core_backup_before_update;
    } catch (err) {
      // Ignore error, user can still toggle the switch manually
      // eslint-disable-next-line no-console
      console.error(err);
    }
  }

  private _computeCreateBackupTexts():
    { title: string; description?: string } | undefined {
    if (
      !this._backupConfig ||
      !this._backupConfig.automatic_backups_configured ||
      !this._backupConfig.create_backup.password ||
      this._backupConfig.create_backup.agent_ids.length === 0
    ) {
      return {
        title: this._i18n.localize("ui.panel.config.labs.create_backup.manual"),
        description: this._i18n.localize(
          "ui.panel.config.labs.create_backup.manual_description"
        ),
      };
    }

    const lastAutomaticBackupDate = this._backupConfig
      .last_completed_automatic_backup
      ? new Date(this._backupConfig.last_completed_automatic_backup)
      : null;
    const now = new Date();

    return {
      title: this._i18n.localize(
        "ui.panel.config.labs.create_backup.automatic"
      ),
      description: lastAutomaticBackupDate
        ? this._i18n.localize(
            "ui.panel.config.labs.create_backup.automatic_description_last",
            {
              relative_time: relativeTime(
                lastAutomaticBackupDate,
                this._i18n.locale,
                now,
                true
              ),
            }
          )
        : this._i18n.localize(
            "ui.panel.config.labs.create_backup.automatic_description_none"
          ),
    };
  }

  private _createBackupChanged(ev: HASSDomTargetEvent<HaListItemSwitch>): void {
    this._createBackup = ev.target.checked;
  }

  private _handleCancel(): void {
    this.closeDialog();
  }

  private _handleConfirm(): void {
    if (this._params) {
      this._params.onConfirm(this._createBackup);
    }
    this.closeDialog();
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const createBackupTexts = this._computeCreateBackupTexts();

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._i18n.localize("ui.panel.config.labs.enable_title")}
        @closed=${this._dialogClosed}
      >
        <p>
          ${
            this._i18n.localize(
              `component.${this._params.preview_feature.domain}.preview_features.${this._params.preview_feature.preview_feature}.enable_confirmation`
            ) || this._i18n.localize("ui.panel.config.labs.enable_confirmation")
          }
        </p>
        ${
          createBackupTexts
            ? html`
                <ha-list-item-switch
                  .checked=${this._createBackup}
                  @change=${this._createBackupChanged}
                >
                  <span slot="headline">${createBackupTexts.title}</span>
                  ${
                    createBackupTexts.description
                      ? html`
                          <span slot="supporting-text">
                            ${createBackupTexts.description}
                          </span>
                        `
                      : nothing
                  }
                </ha-list-item-switch>
              `
            : nothing
        }
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._handleCancel}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            appearance="filled"
            variant="brand"
            @click=${this._handleConfirm}
          >
            ${this._i18n.localize("ui.panel.config.labs.enable")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static readonly styles = css`
    ha-dialog {
      --dialog-content-padding: 0;
    }

    p {
      margin: 0 var(--ha-space-6) var(--ha-space-6);
      color: var(--secondary-text-color);
    }

    ha-list-item-switch {
      --ha-row-item-padding-inline: var(--ha-space-6);
      margin: 0;
      padding: 0;
      border-top: var(--ha-border-width-sm) solid var(--divider-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-labs-preview-feature-enable": DialogLabsPreviewFeatureEnable;
  }
}
