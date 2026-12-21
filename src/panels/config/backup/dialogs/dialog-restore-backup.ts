import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-spinner";
import "../../../../components/input/ha-input";

import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import "../../../../components/ha-alert";
import "../../../../components/ha-dialog";
import "../../../../components/ha-svg-icon";
import type { RestoreBackupParams } from "../../../../data/backup";
import {
  fetchBackupConfig,
  getPreferredAgentForDownload,
  restoreBackup,
} from "../../../../data/backup";
import type {
  RestoreBackupStage,
  RestoreBackupState,
} from "../../../../data/backup_manager";
import { subscribeBackupEvents } from "../../../../data/backup_manager";
import {
  apiContext,
  configContext,
  connectionContext,
} from "../../../../data/context";
import { waitForIntegrationSetup } from "../../../../data/integration";
import type { HassDialog } from "../../../../dialogs/make-dialog-manager";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
} from "../../../../types";
import type { RestoreBackupDialogParams } from "./show-dialog-restore-backup";

interface FormData {
  encryption_key_type: "config" | "custom";
  custom_encryption_key: string;
}

interface RestoreBackupDirtyState {
  userPassword: string;
}

const INITIAL_DATA: FormData = {
  encryption_key_type: "config",
  custom_encryption_key: "",
};

const STEPS = ["confirm", "encryption", "progress"] as const;

@customElement("ha-dialog-restore-backup")
class DialogRestoreBackup
  extends DirtyStateProviderMixin<RestoreBackupDirtyState>()(LitElement)
  implements HassDialog
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _step?: "confirm" | "encryption" | "progress";

  @state() private _params?: RestoreBackupDialogParams;

  @state() private _formData?: FormData;

  @state() private _open = false;

  @state() private _backupEncryptionKey?: string;

  @state() private _userPassword?: string;

  @state() private _usedUserInput = false;

  @state() private _error?: string;

  @state() private _state?: RestoreBackupState;

  @state() private _stage?: RestoreBackupStage | null;

  @state() private _unsub?: Promise<UnsubscribeFunc>;

  public showDialog(params: RestoreBackupDialogParams): void {
    this._params = params;

    this._formData = INITIAL_DATA;
    this._userPassword = undefined;
    this._usedUserInput = false;
    this._error = undefined;
    this._state = undefined;
    this._stage = undefined;
    this._initDirtyTracking({ type: "deep" }, { userPassword: "" });
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._initStep(this._params);
    }
  }

  private async _initStep(params: RestoreBackupDialogParams) {
    const agentIds = Object.keys(params.backup.agents);
    const preferedAgent = getPreferredAgentForDownload(agentIds);
    const isProtected = params.backup.agents[preferedAgent]?.protected;

    if (isProtected) {
      const backupEncryptionKey = await this._fetchEncryptionKey();
      if (this._params !== params) {
        return;
      }
      this._backupEncryptionKey = backupEncryptionKey;
      if (!this._backupEncryptionKey) {
        this._step = STEPS[1];
      } else {
        this._step = STEPS[0];
      }
    } else {
      this._step = STEPS[0];
    }

    this._open = true;
  }

  public closeDialog() {
    this._open = false;
    return true;
  }

  private _dialogClosed() {
    this._formData = undefined;
    this._params = undefined;
    this._backupEncryptionKey = undefined;
    this._userPassword = undefined;
    this._usedUserInput = false;
    this._error = undefined;
    this._state = undefined;
    this._stage = undefined;
    this._step = undefined;
    this._unsubscribe();
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private async _fetchEncryptionKey() {
    try {
      const { config } = await fetchBackupConfig(this._api.callWS);
      return config.create_backup.password || undefined;
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
      return undefined;
    }
  }

  protected render() {
    if (!this._step || !this._params || !this._formData) {
      return nothing;
    }

    const dialogTitle = this._localize(
      "ui.panel.config.backup.dialogs.restore.title"
    );

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${dialogTitle}
        prevent-scrim-close
        @closed=${this._dialogClosed}
      >
        <div class="content">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : this._step === "confirm"
                ? this._renderConfirm()
                : this._step === "encryption"
                  ? this._renderEncryption()
                  : this._renderProgress()
          }
        </div>
        ${
          this._error
            ? html`
                <ha-dialog-footer slot="footer">
                  <ha-button slot="primaryAction" @click=${this.closeDialog}>
                    ${this._localize("ui.common.close")}
                  </ha-button>
                </ha-dialog-footer>
              `
            : this._step === "confirm" || this._step === "encryption"
              ? this._renderConfirmActions()
              : nothing
        }
      </ha-dialog>
    `;
  }

  private _renderConfirm() {
    return html`
      <p>
        ${this._localize(
          "ui.panel.config.backup.dialogs.restore.confirm.description"
        )}
      </p>
    `;
  }

  private _renderEncryptionIntro() {
    if (this._usedUserInput) {
      return html`
        ${this._localize(
          "ui.panel.config.backup.dialogs.restore.encryption.incorrect_key"
        )}
      `;
    }
    if (this._backupEncryptionKey) {
      return html`
        ${this._localize(
          "ui.panel.config.backup.dialogs.restore.encryption.different_key"
        )}
        ${
          this._params!.selectedData.homeassistant_included
            ? html`
                <ha-alert alert-type="warning">
                  ${this._localize(
                    "ui.panel.config.backup.dialogs.restore.encryption.warning"
                  )}
                </ha-alert>
              `
            : nothing
        }
      `;
    }
    return html`
      ${this._localize(
        "ui.panel.config.backup.dialogs.restore.encryption.description"
      )}
    `;
  }

  private _renderEncryption() {
    return html`
      ${this._renderEncryptionIntro()}

      <ha-input
        type="password"
        password-toggle
        autofocus
        @input=${this._passwordChanged}
        .label=${this._localize(
          "ui.panel.config.backup.dialogs.restore.encryption.input_label"
        )}
        .value=${this._userPassword || ""}
      ></ha-input>
    `;
  }

  private _renderConfirmActions() {
    return html`
      <ha-dialog-footer slot="footer">
        <ha-button
          slot="secondaryAction"
          appearance="plain"
          @click=${this.closeDialog}
        >
          ${this._localize("ui.common.cancel")}
        </ha-button>
        <ha-button
          slot="primaryAction"
          @click=${this._restoreBackup}
          variant="danger"
        >
          ${this._localize(
            "ui.panel.config.backup.dialogs.restore.actions.restore"
          )}
        </ha-button>
      </ha-dialog-footer>
    `;
  }

  private _renderProgress() {
    return html`<div class="centered">
      <ha-spinner></ha-spinner>
      <p>
        ${
          this._connection.connected
            ? this._restoreState()
            : this._localize(
                "ui.panel.config.backup.dialogs.restore.progress.restarting"
              )
        }
      </p>
    </div>`;
  }

  private _passwordChanged(ev): void {
    this._userPassword = ev.target.value;
    this._updateDirtyState({ userPassword: this._userPassword || "" });
  }

  private async _restoreBackup() {
    this._unsubscribe();
    this._state = undefined;
    this._stage = undefined;
    this._error = undefined;
    try {
      this._step = "progress";
      this._subscribeBackupEvents();
      await this._doRestoreBackup(
        this._userPassword || this._backupEncryptionKey
      );
    } catch (e: any) {
      await this._unsubscribe();
      if (e.code === "password_incorrect") {
        this._error = undefined;
        if (this._userPassword) {
          this._usedUserInput = true;
        }
        this._step = "encryption";
      } else {
        this._error = e.message;
      }
    }
  }

  private _subscribeBackupEvents() {
    this._unsub = subscribeBackupEvents(
      this._connection.connection,
      (event) => {
        if ("agent_id" in event) {
          return;
        }
        if (event.manager_state === "idle" && this._state === "in_progress") {
          this.closeDialog();
        }
        if (event.manager_state !== "restore_backup") {
          return;
        }
        this._state = event.state;
        if (event.state === "completed") {
          this.closeDialog();
        }
        if (event.state === "failed") {
          this._error = this._localize(
            "ui.panel.config.backup.dialogs.restore.restore_failed"
          );
        }
        if (event.state === "in_progress") {
          this._stage = event.stage;
        }
      },
      async () => {
        if (isComponentLoaded(this._hassConfig.config, "backup")) {
          return true;
        }
        return (await waitForIntegrationSetup(this._api.callWS, "backup"))
          .integration_loaded;
      }
    );
  }

  private _unsubscribe() {
    if (this._unsub) {
      const prom = this._unsub.then((unsub) => unsub());
      this._unsub = undefined;
      return prom;
    }
    return undefined;
  }

  private _restoreState() {
    if (!this._stage) {
      return this._localize(
        "ui.panel.config.backup.dialogs.restore.progress.restoring"
      );
    }
    return this._localize(
      `ui.panel.config.backup.overview.progress.description.restore_backup.${this._stage}`
    );
  }

  private async _doRestoreBackup(password?: string) {
    if (!this._params) {
      return;
    }

    const agentIds = Object.keys(this._params.backup.agents);
    const preferedAgent = getPreferredAgentForDownload(agentIds);

    const { addons, database_included, homeassistant_included, folders } =
      this._params.selectedData;

    const restoreParams: RestoreBackupParams = {
      backup_id: this._params.backup.backup_id,
      agent_id: preferedAgent,
      password,
      restore_database: database_included,
      restore_homeassistant: homeassistant_included,
    };

    if (isComponentLoaded(this._hassConfig.config, "hassio")) {
      restoreParams.restore_addons = addons.map((addon) => addon.slug);
      restoreParams.restore_folders = folders;
    }

    await restoreBackup(this._api.callWS, restoreParams);
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .content p {
          margin: 0 0 16px;
        }
        .centered {
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        ha-spinner {
          margin-bottom: 16px;
        }
        ha-alert[alert-type="warning"] {
          display: block;
          margin-top: 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-restore-backup": DialogRestoreBackup;
  }
}
