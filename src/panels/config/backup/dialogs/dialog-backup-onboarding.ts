import { mdiClose, mdiContentCopy, mdiDownload } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, query, state } from "lit/decorators";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-icon-button-prev";
import "../../../../components/ha-icon-next";
import "../../../../components/ha-svg-icon";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/item/ha-row-item";
import "../../../../components/list/ha-list-base";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import type {
  BackupConfig,
  BackupMutableConfig,
} from "../../../../data/backup";
import {
  BackupScheduleRecurrence,
  CLOUD_AGENT,
  CORE_LOCAL_AGENT,
  downloadEmergencyKit,
  generateEncryptionKey,
  HASSIO_LOCAL_AGENT,
  updateBackupConfig,
} from "../../../../data/backup";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../data/context";
import type { HassDialog } from "../../../../dialogs/make-dialog-manager";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { HomeAssistantApi, HomeAssistantConfig } from "../../../../types";
import { showToast } from "../../../../util/toast";
import "../components/config/ha-backup-config-agents";
import "../components/config/ha-backup-config-data";
import type { BackupConfigData } from "../components/config/ha-backup-config-data";
import "../components/config/ha-backup-config-schedule";
import type { BackupConfigSchedule } from "../components/config/ha-backup-config-schedule";
import type { BackupOnboardingDialogParams } from "./show-dialog-backup_onboarding";

const STEPS = [
  "welcome",
  "key",
  "setup",
  "schedule",
  "data",
  "locations",
] as const;

type Step = (typeof STEPS)[number];

const FULL_DIALOG_STEPS = new Set<Step>(["setup"]);

const SAVE_STEPS = new Set<Step>(["schedule", "data", "locations"]);

const RECOMMENDED_CONFIG: BackupConfig = {
  automatic_backups_configured: false,
  create_backup: {
    agent_ids: [],
    include_folders: [],
    include_database: true,
    include_addons: [],
    include_all_addons: true,
    password: null,
    name: null,
  },
  retention: {
    copies: 3,
    days: null,
  },
  schedule: {
    recurrence: BackupScheduleRecurrence.DAILY,
    time: null,
    days: [],
  },
  agents: {},
  last_attempted_automatic_backup: null,
  last_completed_automatic_backup: null,
  next_automatic_backup: null,
  next_automatic_backup_additional: false,
};

@customElement("ha-dialog-backup-onboarding")
class DialogBackupOnboarding
  extends DirtyStateProviderMixin<BackupConfig>()(LitElement)
  implements HassDialog
{
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _open = false;

  @state() private _step?: Step;

  @state() private _params?: BackupOnboardingDialogParams;

  @state() private _config?: BackupConfig;

  @query("div") private _copyContainer?: HTMLElement;

  public showDialog(params: BackupOnboardingDialogParams): void {
    this._params = params;
    this._open = true;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._initConfig(this._params);
    }
  }

  private _initConfig(params: BackupOnboardingDialogParams) {
    if (params.config?.create_backup.password) {
      // onboarding wizard was started before, but not finished.
      this._config = params.config;
      this._step = "setup";
    } else {
      this._step = this._firstStep;
      this._config = {
        ...RECOMMENDED_CONFIG,
        create_backup: {
          ...RECOMMENDED_CONFIG.create_backup,
          agent_ids: this._defaultAgents,
          password: generateEncryptionKey(),
        },
      };
    }

    this._initDirtyTracking({ type: "deep" }, this._config!);
  }

  public closeDialog() {
    this._open = false;
    return true;
  }

  private _dialogClosed() {
    if (this._params?.cancel) {
      this._params.cancel();
    }
    this._step = undefined;
    this._config = undefined;
    this._params = undefined;
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private get _firstStep(): Step {
    return this._params?.skipWelcome ? STEPS[1] : STEPS[0];
  }

  private async _save(done = false) {
    if (!this._config) {
      return;
    }

    const params: BackupMutableConfig = {
      create_backup: {
        password: this._config.create_backup.password,
        include_database: this._config.create_backup.include_database,
        agent_ids: this._config.create_backup.agent_ids,
      },
      schedule: this._config.schedule,
      retention: this._config.retention,
      automatic_backups_configured: done,
    };

    if (isComponentLoaded(this._hassConfig.config, "hassio")) {
      params.create_backup!.include_folders =
        this._config.create_backup.include_folders || [];
      params.create_backup!.include_all_addons =
        this._config.create_backup.include_all_addons;
      params.create_backup!.include_addons =
        this._config.create_backup.include_addons || [];
    }

    await updateBackupConfig(this._api.callWS, params);
  }

  private async _done() {
    try {
      await this._save(true);
      this._params?.submit!(true);
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(err);
      showToast(this, { message: "Failed to save backup configuration" });
    }
  }

  private _previousStep() {
    const index = STEPS.indexOf(this._step!);
    if (index === 0) {
      return;
    }
    this._step = STEPS[index - 1];
  }

  private _nextStep() {
    if (this._step && SAVE_STEPS.has(this._step)) {
      this._save();
    }
    const index = STEPS.indexOf(this._step!);
    if (index === STEPS.length - 1) {
      return;
    }
    this._step = STEPS[index + 1];
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_step") && this._step === "key") {
      this._save();
    }
  }

  protected render() {
    if (!this._params || !this._step) {
      return nothing;
    }

    const isLastStep = this._step === STEPS[STEPS.length - 1];
    const isFirstStep = this._step === this._firstStep;

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._stepTitle}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          isFirstStep
            ? html`
                <ha-icon-button
                  slot="headerNavigationIcon"
                  data-dialog="close"
                  .label=${this._i18n.localize("ui.common.close")}
                  .path=${mdiClose}
                ></ha-icon-button>
              `
            : html`
                <ha-icon-button-prev
                  slot="headerNavigationIcon"
                  @click=${this._previousStep}
                ></ha-icon-button-prev>
              `
        }
        <div>${this._renderStepContent()}</div>
        ${
          !FULL_DIALOG_STEPS.has(this._step)
            ? html`
                <ha-dialog-footer slot="footer">
                  ${
                    isLastStep
                      ? html`
                          <ha-button
                            slot="primaryAction"
                            @click=${this._done}
                            .disabled=${!this._isStepValid()}
                          >
                            ${this._i18n.localize(
                              "ui.panel.config.backup.dialogs.onboarding.save_and_create"
                            )}
                          </ha-button>
                        `
                      : html`
                          <ha-button
                            slot="primaryAction"
                            @click=${this._nextStep}
                            .disabled=${!this._isStepValid()}
                          >
                            ${this._i18n.localize("ui.common.next")}
                          </ha-button>
                        `
                  }
                </ha-dialog-footer>
              `
            : nothing
        }
      </ha-dialog>
    `;
  }

  private get _defaultAgents(): string[] {
    const agents: string[] = [];
    // Enable local location by default
    if (isComponentLoaded(this._hassConfig.config, "hassio")) {
      agents.push(HASSIO_LOCAL_AGENT);
    } else {
      agents.push(CORE_LOCAL_AGENT);
    }
    // Enable cloud location if logged in
    if (this._params?.cloudStatus?.logged_in) {
      agents.push(CLOUD_AGENT);
    }
    return agents;
  }

  private _useRecommended() {
    if (!this._config?.create_backup.password) {
      // this should not happen, if there is no password set, restart the wizard
      this._initConfig(this._params!);
      return;
    }
    this._config = {
      ...RECOMMENDED_CONFIG,
      create_backup: {
        ...RECOMMENDED_CONFIG.create_backup,
        agent_ids: this._defaultAgents,
        password: this._config.create_backup.password,
      },
    };
    this._updateDirtyState(this._config);
    this._done();
  }

  private get _stepTitle(): string {
    switch (this._step) {
      case "key":
      case "setup":
      case "schedule":
      case "data":
      case "locations":
        return this._i18n.localize(
          `ui.panel.config.backup.dialogs.onboarding.${this._step}.title`
        );
      default:
        return "";
    }
  }

  private _isStepValid(): boolean {
    switch (this._step) {
      case "key":
        return true;
      case "setup":
        return true;
      case "schedule":
        return !!this._config?.schedule;
      case "data":
        return !!this._config?.schedule;
      case "locations":
        return !!this._config?.create_backup.agent_ids.length;
      default:
        return true;
    }
  }

  private _renderStepContent() {
    if (!this._config) {
      return nothing;
    }

    switch (this._step) {
      case "welcome":
        return html`
          <div class="welcome">
            <img
              src="/static/images/voice-assistant/hi.png"
              alt="Casita Home Assistant logo"
            />
            <h1>
              ${this._i18n.localize(
                "ui.panel.config.backup.dialogs.onboarding.welcome.title"
              )}
            </h1>
            <p class="secondary">
              ${this._i18n.localize(
                "ui.panel.config.backup.dialogs.onboarding.welcome.description"
              )}
            </p>
          </div>
        `;
      case "key":
        return html`
          <p>
            ${this._i18n.localize(
              "ui.panel.config.backup.dialogs.onboarding.key.description"
            )}
          </p>
          <div class="encryption-key">
            <p>${this._config.create_backup.password}</p>
            <ha-icon-button
              .path=${mdiContentCopy}
              .label=${this._i18n.localize("ui.common.copy")}
              @click=${this._copyKeyToClipboard}
            ></ha-icon-button>
          </div>
          <ha-row-item wrap-supporting-text>
            <span slot="headline">
              ${this._i18n.localize(
                "ui.panel.config.backup.encryption_key.download_emergency_kit"
              )}
            </span>
            <span slot="supporting-text">
              ${this._i18n.localize(
                "ui.panel.config.backup.encryption_key.download_emergency_kit_description"
              )}
            </span>
            <ha-button
              size="s"
              appearance="plain"
              slot="end"
              @click=${this._downloadKey}
            >
              <ha-svg-icon .path=${mdiDownload} slot="start"></ha-svg-icon>
              ${this._i18n.localize(
                "ui.panel.config.backup.encryption_key.download_emergency_kit_action"
              )}
            </ha-button>
          </ha-row-item>
        `;
      case "setup":
        return html`
          <ha-list-base class="full">
            <ha-list-item-button @click=${this._useRecommended}>
              <span slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.backup.dialogs.onboarding.setup.recommended_heading"
                )}
              </span>
              <span slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.backup.dialogs.onboarding.setup.recommended_description"
                )}
              </span>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button @click=${this._nextStep}>
              <span slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.backup.dialogs.onboarding.setup.custom_heading"
                )}
              </span>
              <span slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.backup.dialogs.onboarding.setup.custom_description"
                )}
              </span>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-base>
        `;
      case "schedule":
        return html`
          <p>
            ${this._i18n.localize(
              "ui.panel.config.backup.dialogs.onboarding.schedule.description"
            )}
          </p>
          <ha-backup-config-schedule
            .value=${this._config}
            @value-changed=${this._scheduleChanged}
          ></ha-backup-config-schedule>
        `;
      case "data":
        return html`
          <p>
            ${this._i18n.localize(
              "ui.panel.config.backup.dialogs.onboarding.data.description"
            )}
          </p>
          <ha-backup-config-data
            .value=${this._dataConfig(this._config)}
            @value-changed=${this._dataChanged}
            force-home-assistant
            hide-addon-version
          ></ha-backup-config-data>
        `;
      case "locations":
        return html`
          <p>
            ${this._i18n.localize(
              "ui.panel.config.backup.dialogs.onboarding.locations.description"
            )}
          </p>
          <ha-backup-config-agents
            .value=${this._config.create_backup.agent_ids}
            .cloudStatus=${this._params!.cloudStatus}
            @value-changed=${this._agentsConfigChanged}
          ></ha-backup-config-agents>
        `;
    }
    return nothing;
  }

  private _downloadKey() {
    const key = this._config?.create_backup.password;
    if (!key) {
      return;
    }
    downloadEmergencyKit(
      this._i18n.localize,
      this._i18n.locale,
      this._hassConfig.config,
      this._hassConfig.auth.data.hassUrl,
      key
    );
  }

  private async _copyKeyToClipboard() {
    await copyToClipboard(
      this._config!.create_backup.password!,
      this._copyContainer!
    );
    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _dataConfig(config: BackupConfig): BackupConfigData {
    const {
      include_addons,
      include_all_addons,
      include_database,
      include_folders,
    } = config.create_backup;

    return {
      include_homeassistant: true,
      include_database,
      include_folders: include_folders || undefined,
      include_all_addons,
      include_addons: include_addons || undefined,
    };
  }

  private _dataChanged(ev) {
    const data = ev.detail.value as BackupConfigData;
    this._config = {
      ...this._config!,
      create_backup: {
        ...this._config!.create_backup,
        include_database: data.include_database,
        include_folders: data.include_folders || null,
        include_all_addons: data.include_all_addons,
        include_addons: data.include_addons || null,
      },
    };
    this._updateDirtyState(this._config);
  }

  private _scheduleChanged(ev) {
    const value = ev.detail.value as BackupConfigSchedule;
    this._config = {
      ...this._config!,
      schedule: value.schedule,
      retention: value.retention,
    };
    this._updateDirtyState(this._config);
  }

  private _agentsConfigChanged(ev) {
    const agents = ev.detail.value as string[];
    this._config = {
      ...this._config!,
      create_backup: {
        ...this._config!.create_backup,
        agent_ids: agents,
      },
    };
    this._updateDirtyState(this._config);
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: var(--ha-space-2) var(--ha-space-6);
          --ha-dialog-max-height: min(605px, 100% - 48px);
        }
        ha-row-item {
          --ha-row-item-padding-inline: 0;
        }
        ha-list-base.full {
          --ha-row-item-padding-inline: var(--ha-space-6);
          margin: 0 calc(-1 * var(--ha-space-6));
        }
        p {
          margin-top: 0;
        }
        .welcome {
          text-align: center;
        }
        .encryption-key {
          border: 1px solid var(--divider-color);
          background-color: var(--primary-background-color);
          border-radius: var(--ha-border-radius-md);
          padding: 16px;
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: var(--ha-space-6);
        }
        .encryption-key p {
          margin: 0;
          flex: 1;
          font-size: var(--ha-font-size-xl);
          font-family: var(--ha-font-family-code);
          font-style: normal;
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          text-align: center;
        }
        .encryption-key ha-icon-button {
          flex: none;
          margin: -16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-backup-onboarding": DialogBackupOnboarding;
  }
}
