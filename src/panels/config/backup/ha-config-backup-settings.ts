import { mdiDotsVertical, mdiHarddisk, mdiOpenInNew } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import { replaceCurrentUrl } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { debounce } from "../../../common/util/debounce";
import { nextRender } from "../../../common/util/render-status";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-icon-next";
import "../../../components/ha-svg-icon";
import type { BackupAgent, BackupConfig } from "../../../data/backup";
import { saveBackupConfig } from "../../../data/backup";
import type { CloudStatus } from "../../../data/cloud";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../data/context";
import {
  getSupervisorUpdateConfig,
  updateSupervisorUpdateConfig,
  type SupervisorUpdateConfig,
} from "../../../data/supervisor/update";
import "../../../layouts/hass-subpage";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantUI,
} from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { documentationUrl } from "../../../util/documentation-url";
import "./components/config/ha-backup-config-agents";
import "./components/config/ha-backup-config-data";
import type { BackupConfigData } from "./components/config/ha-backup-config-data";
import "./components/config/ha-backup-config-schedule";
import type { BackupConfigSchedule } from "./components/config/ha-backup-config-schedule";
import { showLocalBackupLocationDialog } from "./dialogs/show-dialog-local-backup-location";

@customElement("ha-config-backup-settings")
class HaConfigBackupSettings extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public config?: BackupConfig;

  @property({ attribute: false }) public agents: BackupAgent[] = [];

  @state() private _config?: BackupConfig;

  @state() private _supervisorUpdateConfig?: SupervisorUpdateConfig;

  @state() private _supervisorUpdateConfigError?: string;

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);
    if (changedProperties.has("config") && !this._config) {
      this._config = this.config;
    }

    if (
      !this.hasUpdated &&
      isComponentLoaded(this._hassConfig.config, "hassio")
    ) {
      this._getSupervisorUpdateConfig();
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._scrollToSection();
    // Update config the page is displayed (e.g. when coming back from a location detail page)
    this._config = this.config;
  }

  private async _getSupervisorUpdateConfig() {
    try {
      this._supervisorUpdateConfig = await getSupervisorUpdateConfig(
        this._api.callWS
      );
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error(err);
      this._supervisorUpdateConfigError = this._localize(
        "ui.panel.config.backup.settings.schedule.error_load",
        {
          error: err?.message || err,
        }
      );
    }
  }

  private async _scrollToSection() {
    const hash = window.location.hash.substring(1);
    if (
      hash === "locations" &&
      isComponentLoaded(this._hassConfig.config, "hassio") &&
      !this._config?.create_backup.include_all_addons &&
      this._config?.create_backup.include_addons?.length
    ) {
      // Wait for the apps to be loaded before scrolling because the height can change and location section is below apps.
      this.addEventListener("backup-addons-fetched", async () => {
        await nextRender();
        this._scrolltoHash();
      });
      // Clear hash to cancel the scroll after 500ms if apps doesn't load
      setTimeout(() => {
        this._clearHash();
      }, 500);
      return;
    }
    await nextRender();
    this._scrolltoHash();
  }

  private _scrolltoHash() {
    const hash = window.location.hash.substring(1);
    if (hash) {
      const element = this.shadowRoot!.getElementById(hash);
      element?.scrollIntoView();
      this._clearHash();
    }
  }

  private _clearHash() {
    replaceCurrentUrl(window.location.pathname);
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const supervisor = isComponentLoaded(this._hassConfig.config, "hassio");

    return html`
      <hass-subpage
        back-path="/config/backup"
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.backup.settings.header")}
      >
        ${
          supervisor
            ? html`
                <ha-dropdown
                  slot="toolbar-icon"
                  @wa-select=${this._handleDropdownSelect}
                >
                  <ha-icon-button
                    slot="trigger"
                    .label=${this._localize("ui.common.menu")}
                    .path=${mdiDotsVertical}
                  ></ha-icon-button>
                  <ha-dropdown-item value="change_local_location">
                    <ha-svg-icon slot="icon" .path=${mdiHarddisk}></ha-svg-icon>
                    ${this._localize(
                      "ui.panel.config.backup.settings.menu.change_default_location"
                    )}
                  </ha-dropdown-item>
                </ha-dropdown>
              `
            : nothing
        }

        <div class="content">
          <ha-card id="schedule">
            <div class="card-header">
              ${this._localize(
                "ui.panel.config.backup.settings.schedule.title"
              )}
            </div>
            <div class="card-content">
              <p>
                ${this._localize(
                  "ui.panel.config.backup.settings.schedule.description"
                )}
              </p>
              ${
                this._supervisorUpdateConfigError
                  ? html`<ha-alert alert-type="error">
                      ${this._supervisorUpdateConfigError}
                    </ha-alert>`
                  : nothing
              }
              <ha-backup-config-schedule
                .value=${this._config}
                .supervisor=${supervisor}
                .supervisorUpdateConfig=${this._supervisorUpdateConfig}
                @update-config-changed=${this._supervisorUpdateConfigChanged}
                @value-changed=${this._scheduleConfigChanged}
              ></ha-backup-config-schedule>
            </div>
          </ha-card>
          <ha-card id="data">
            <div class="card-header">
              ${this._localize("ui.panel.config.backup.settings.data.title")}
            </div>
            <div class="card-content">
              <ha-backup-config-data
                .value=${this._dataConfig}
                @value-changed=${this._dataConfigChanged}
                force-home-assistant
                hide-addon-version
              ></ha-backup-config-data>
            </div>
          </ha-card>

          <ha-card class="agents" id="locations">
            <div class="card-header">
              ${this._localize(
                "ui.panel.config.backup.settings.locations.title"
              )}
            </div>
            <div class="card-content">
              <p>
                ${this._localize(
                  "ui.panel.config.backup.settings.locations.description"
                )}
              </p>
              <ha-backup-config-agents
                .value=${this._config.create_backup.agent_ids}
                .agentsConfig=${this._config.agents}
                .cloudStatus=${this.cloudStatus}
                .agents=${this.agents}
                @value-changed=${this._agentsConfigChanged}
                show-settings
              ></ha-backup-config-agents>
              ${
                !this._config.create_backup.agent_ids.length
                  ? html`
                      <ha-alert
                        alert-type="warning"
                        .title=${this._localize(
                          "ui.panel.config.backup.settings.locations.no_location"
                        )}
                      >
                        ${this._localize(
                          "ui.panel.config.backup.settings.locations.no_location_description"
                        )}
                      </ha-alert>
                      <br />
                    `
                  : nothing
              }
            </div>
            ${
              !this.cloudStatus?.logged_in &&
              isComponentLoaded(this._hassConfig.config, "cloud")
                ? html`<ha-card class="cloud-info">
                    <div class="cloud-header">
                      <img
                        .src=${brandsUrl(
                          {
                            domain: "cloud",
                            type: "icon",
                            darkOptimized: this._darkMode,
                          },
                          this._hassConfig.auth.data.hassUrl
                        )}
                        crossorigin="anonymous"
                        referrerpolicy="no-referrer"
                        alt="Nabu Casa logo"
                        slot="start"
                      />
                      <span
                        >${this._localize(
                          "ui.panel.config.backup.settings.locations.ha_cloud_backup",
                          {
                            home_assistant_cloud: "Home Assistant Link",
                          }
                        )}</span
                      >
                    </div>
                    <div class="card-content">
                      ${this._localize(
                        "ui.panel.config.backup.settings.locations.ha_cloud_description"
                      )}
                    </div>
                    <div class="card-actions">
                      <ha-button appearance="plain" href="/config/cloud/login">
                        ${this._localize(
                          "ui.panel.config.voice_assistants.assistants.cloud.sign_in"
                        )}
                      </ha-button>
                      <ha-button
                        href="/config/cloud/register"
                        appearance="filled"
                      >
                        ${this._localize(
                          "ui.panel.config.voice_assistants.assistants.cloud.try_one_month"
                        )}
                      </ha-button>
                    </div>
                  </ha-card>`
                : nothing
            }
            <div class="card-actions">
              <ha-button
                size="s"
                href=${documentationUrl(this._hassConfig, "/integrations/#backup")}
                target="_blank"
                rel="noreferrer"
                appearance="plain"
              >
                <ha-svg-icon slot="start" .path=${mdiOpenInNew}></ha-svg-icon>
                ${this._localize(
                  "ui.panel.config.backup.settings.locations.more_locations"
                )}
              </ha-button>
              ${
                supervisor
                  ? html`<ha-button
                      size="s"
                      appearance="plain"
                      href="/config/storage"
                    >
                      ${this._localize(
                        "ui.panel.config.backup.settings.locations.manage_network_storage"
                      )}
                    </ha-button>`
                  : nothing
              }
            </div>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _changeLocalLocation = () => {
    showLocalBackupLocationDialog(this, {});
  };

  private async _supervisorUpdateConfigChanged(ev) {
    const config = ev.detail.value as SupervisorUpdateConfig;
    this._supervisorUpdateConfig = {
      ...this._supervisorUpdateConfig!,
      ...config,
    };
    this._debounceSaveSupervisorUpdateConfig();
  }

  private _scheduleConfigChanged(ev) {
    const value = ev.detail.value as BackupConfigSchedule;
    this._config = {
      ...this._config!,
      schedule: value.schedule,
      retention: value.retention,
    };
    this._debounceSave();
  }

  private get _dataConfig(): BackupConfigData {
    const {
      include_addons,
      include_all_addons,
      include_database,
      include_folders,
    } = this._config!.create_backup;

    return {
      include_homeassistant: true,
      include_database,
      include_folders: include_folders || undefined,
      include_all_addons,
      include_addons: include_addons || undefined,
    };
  }

  private _dataConfigChanged(ev) {
    const data = ev.detail.value as BackupConfigData;
    this._config = {
      ...this._config!,
      create_backup: {
        ...this.config!.create_backup,
        include_database: data.include_database,
        include_folders: data.include_folders || null,
        include_all_addons: data.include_all_addons,
        include_addons: data.include_addons || null,
      },
    };
    this._debounceSave();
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
    this._debounceSave();
  }

  private _debounceSaveSupervisorUpdateConfig = debounce(
    () => this._saveSupervisorUpdateConfig(),
    500
  );

  private async _saveSupervisorUpdateConfig() {
    if (!this._supervisorUpdateConfig) {
      return;
    }
    try {
      await updateSupervisorUpdateConfig(
        this._api.callWS,
        this._supervisorUpdateConfig
      );
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error(err);
      this._supervisorUpdateConfigError = this._localize(
        "ui.panel.config.backup.settings.schedule.error_save",
        {
          error: err?.message || err?.toString(),
        }
      );
    }
  }

  private _debounceSave = debounce(() => this._save(), 500);

  private async _save() {
    await saveBackupConfig(this._api.callWS, this._config!);
    fireEvent(this, "ha-refresh-backup-config");
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    if (action === "change_local_location") {
      this._changeLocalLocation();
    }
  }

  static styles = css`
    ha-card {
      scroll-margin-top: 16px;
    }
    p {
      color: var(--secondary-text-color);
    }
    p.error {
      color: var(--error-color);
    }
    .content {
      padding: 28px var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
      gap: var(--ha-space-6);
      display: flex;
      flex-direction: column;
      margin-bottom: 24px;
    }
    .alert {
      --mdc-theme-primary: var(--error-color);
    }
    .card-header {
      padding-bottom: 8px;
    }
    .card-content {
      padding-bottom: 0;
    }
    a {
      text-decoration: none;
    }
    .cloud-info {
      margin: 0 16px 16px;
    }
    .cloud-info .cloud-header {
      display: flex;
      gap: var(--ha-space-4);
      font-size: var(--ha-font-size-xl);
      align-items: center;
      padding: 16px;
    }
    .cloud-info .cloud-header img {
      width: 48px;
    }
    .cloud-info .card-content {
      padding-bottom: 16px;
    }
    .cloud-info .card-actions {
      display: flex;
      justify-content: space-between;
    }

    ha-button[size="s"] ha-svg-icon {
      --mdc-icon-size: 16px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-backup-settings": HaConfigBackupSettings;
  }
}
