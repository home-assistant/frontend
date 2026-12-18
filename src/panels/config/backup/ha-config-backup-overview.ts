import { mdiDotsVertical, mdiPlus, mdiUpload } from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import { debounce } from "../../../common/util/debounce";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon";
import "../../../components/ha-icon-next";
import "../../../components/ha-spinner";
import "../../../components/ha-svg-icon";
import type {
  BackupAgent,
  BackupConfig,
  BackupContent,
  BackupInfo,
} from "../../../data/backup";
import {
  computeBackupAgentName,
  generateBackup,
  generateBackupWithAutomaticSettings,
  localizeBackupAgentError,
  saveBackupConfig,
} from "../../../data/backup";
import type { ManagerStateEvent } from "../../../data/backup_manager";
import type { CloudStatus } from "../../../data/cloud";
import {
  apiContext,
  configContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import "../../../layouts/hass-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistantApi, Route } from "../../../types";
import { showAlertDialog } from "../../lovelace/custom-card-helpers";
import "./components/overview/ha-backup-overview-backups";
import "./components/overview/ha-backup-overview-app-update-backup";
import "./components/overview/ha-backup-overview-onboarding";
import "./components/overview/ha-backup-overview-progress";
import "./components/overview/ha-backup-overview-settings";
import "./components/overview/ha-backup-overview-summary";
import "./components/config/ha-backup-config-encryption-key";
import { showBackupOnboardingDialog } from "./dialogs/show-dialog-backup_onboarding";
import { showGenerateBackupDialog } from "./dialogs/show-dialog-generate-backup";
import { showNewBackupDialog } from "./dialogs/show-dialog-new-backup";
import { showUploadBackupDialog } from "./dialogs/show-dialog-upload-backup";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";

@customElement("ha-config-backup-overview")
class HaConfigBackupOverview extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => isComponentLoaded(config, "hassio"),
  })
  private _isHassio!: boolean;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public manager!: ManagerStateEvent;

  @property({ attribute: false }) public info?: BackupInfo;

  @property({ attribute: false }) public backups: BackupContent[] = [];

  @property({ attribute: false }) public fetching = false;

  @property({ attribute: false }) public config?: BackupConfig;

  @property({ attribute: false }) public agents: BackupAgent[] = [];

  @property({ attribute: false }) public uploadProgress: Record<
    string,
    { uploaded_bytes: number; total_bytes: number }
  > = {};

  @state() private _config?: BackupConfig;

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);
    if (changedProperties.has("config") && !this._config) {
      this._config = this.config;
    }
    if (changedProperties.has("info") && this.info) {
      const domains = new Set(
        Object.values(this.info.agent_error_translations).map(
          (translation) => translation.translation_domain
        )
      );
      if (domains.size) {
        this._i18n.loadBackendTranslation("exceptions", [...domains]);
      }
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    // Update config when the page is displayed (e.g. when coming back from a settings page)
    this._config = this.config;
  }

  private _uploadBackup = async () => {
    await showUploadBackupDialog(this, {});
  };

  private _encryptionKeyChanged(ev) {
    if (!this._config) {
      return;
    }

    const password = ev.detail.value as string;
    this._config = {
      ...this._config,
      create_backup: {
        ...this._config.create_backup,
        password,
      },
    };

    this._debounceSaveConfig();
  }

  private _debounceSaveConfig = debounce(() => this._saveConfig(), 500);

  private async _saveConfig() {
    if (!this._config) {
      return;
    }

    await saveBackupConfig(this._api.callWS, this._config);

    fireEvent(this, "ha-refresh-backup-config");
  }

  private _handleOnboardingButtonClick(ev) {
    ev.stopPropagation();
    this._setupAutomaticBackup(true);
  }

  private async _setupAutomaticBackup(skipWelcome = false) {
    const success = await showBackupOnboardingDialog(this, {
      config: this.config!,
      cloudStatus: this.cloudStatus,
      skipWelcome,
    });
    if (!success) {
      return;
    }

    fireEvent(this, "ha-refresh-backup-config");
    try {
      await generateBackupWithAutomaticSettings(this._api.callWS);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.backup.overview.create_backup_failed"
        ),
        text: err.message,
      });
      return;
    }
    fireEvent(this, "ha-refresh-backup-info");
  }

  private async _newBackup(): Promise<void> {
    if (this._needsOnboarding) {
      this._setupAutomaticBackup();
      return;
    }

    if (!this.config) {
      return;
    }

    const config = this.config;

    const type = await showNewBackupDialog(this, { config });

    if (!type) {
      return;
    }

    try {
      if (type === "manual") {
        const params = await showGenerateBackupDialog(this, {
          cloudStatus: this.cloudStatus,
        });

        if (!params) {
          return;
        }

        await generateBackup(this._api.callWS, params);
      } else if (type === "automatic") {
        await generateBackupWithAutomaticSettings(this._api.callWS);
      }
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.backup.overview.create_backup_failed"
        ),
        text: err.message,
      });
      return;
    }
    fireEvent(this, "ha-refresh-backup-info");
  }

  private get _needsOnboarding() {
    return this.config && !this.config.automatic_backups_configured;
  }

  protected render(): TemplateResult {
    const backupInProgress =
      "state" in this.manager && this.manager.state === "in_progress";

    return html`
      <hass-subpage
        back-path="/config/system"
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.backup.caption")}
      >
        <ha-dropdown
          slot="toolbar-icon"
          placement="bottom-end"
          @wa-select=${this._handleDropdownSelect}
        >
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          <ha-dropdown-item value="upload_backup">
            <ha-svg-icon slot="icon" .path=${mdiUpload}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.backup.overview.menu.upload_backup"
            )}
          </ha-dropdown-item>
        </ha-dropdown>
        <div class="content">
          ${
            this.info && Object.keys(this.info.agent_errors).length
              ? html`
                  ${Object.keys(this.info.agent_errors).map(
                    (agentId) => html`
                      <ha-alert
                        alert-type="error"
                        .title=${this._i18n.localize(
                          "ui.panel.config.backup.overview.agent_error",
                          {
                            name: computeBackupAgentName(
                              this._i18n.localize,
                              agentId,
                              this.agents
                            ),
                          }
                        )}
                      >
                        ${localizeBackupAgentError(
                          this._i18n.localize,
                          this.info!,
                          agentId
                        )}
                      </ha-alert>
                    `
                  )}
                `
              : nothing
          }
          ${
            backupInProgress
              ? html`
                  <ha-backup-overview-progress
                    .manager=${this.manager}
                    .agents=${this.agents}
                    .uploadProgress=${this.uploadProgress}
                  >
                  </ha-backup-overview-progress>
                `
              : this._needsOnboarding
                ? html`
                    <ha-backup-overview-onboarding
                      @button-click=${this._handleOnboardingButtonClick}
                    >
                    </ha-backup-overview-onboarding>
                  `
                : this.config
                  ? html`
                      <ha-backup-overview-summary
                        .backups=${this.backups}
                        .config=${this.config}
                        .fetching=${this.fetching}
                      >
                      </ha-backup-overview-summary>
                    `
                  : nothing
          }

          <ha-backup-overview-backups
            .backups=${this.backups}
          ></ha-backup-overview-backups>

          ${
            !this._needsOnboarding && this._config
              ? html`
                  <ha-card>
                    <div class="card-header">
                      ${this._i18n.localize(
                        "ui.panel.config.backup.settings.encryption_key.title"
                      )}
                    </div>
                    <div class="card-content">
                      <p>
                        ${this._i18n.localize(
                          "ui.panel.config.backup.settings.encryption_key.description"
                        )}
                      </p>
                      <ha-backup-config-encryption-key
                        .value=${this._config.create_backup.password}
                        @value-changed=${this._encryptionKeyChanged}
                      ></ha-backup-config-encryption-key>
                    </div>
                  </ha-card>

                  <ha-backup-overview-settings
                    .config=${this._config}
                    .agents=${this.agents}
                  ></ha-backup-overview-settings>

                  ${
                    this._isHassio
                      ? html`
                          <ha-backup-overview-app-update-backup></ha-backup-overview-app-update-backup>
                        `
                      : nothing
                  }
                `
              : nothing
          }
        </div>

        <ha-button
          slot="fab"
          id="fab"
          size="l"
          .loading=${backupInProgress}
          @click=${this._newBackup}
        >
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.backup.overview.new_backup")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-subpage>
    `;
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item.value;

    if (action === "upload_backup") {
      this._uploadBackup();
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        p {
          color: var(--secondary-text-color);
        }

        .content {
          padding: 28px var(--ha-content-gutter) 0;
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
          gap: var(--ha-space-6);
          display: flex;
          flex-direction: column;
          margin-bottom: calc(var(--safe-area-inset-bottom) + 72px);
        }
        .card-actions {
          display: flex;
          justify-content: flex-end;
        }
        .loading {
          display: flex;
        }
        ha-spinner {
          --ha-spinner-indicator-color: var(--mdc-theme-on-secondary);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-backup-overview": HaConfigBackupOverview;
  }
}
