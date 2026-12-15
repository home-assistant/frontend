import { mdiCalendar, mdiDatabase, mdiPuzzle, mdiUpload } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import type { Connection } from "home-assistant-js-websocket";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../../../common/config/is_component_loaded";
import { consume } from "../../../../../common/decorators/consume";
import { transform } from "../../../../../common/decorators/transform";
import { navigate } from "../../../../../common/navigate";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-nav";
import type { BackupAgent, BackupConfig } from "../../../../../data/backup";
import {
  BackupScheduleRecurrence,
  computeBackupAgentName,
  getFormattedBackupTime,
  isLocalAgent,
} from "../../../../../data/backup";
import {
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../../../../data/context";
import { getRecorderInfo } from "../../../../../data/recorder";
import { haStyle } from "../../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantConnection,
} from "../../../../../types";

@customElement("ha-backup-overview-settings")
class HaBackupBackupsSummary extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HomeAssistantConfig["config"];

  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection!: Connection;

  @property({ attribute: false }) public config!: BackupConfig;

  @property({ attribute: false }) public agents!: BackupAgent[];

  @state() private _showDbOption = true;

  protected firstUpdated(changedProperties: PropertyValues<this>): void {
    super.firstUpdated(changedProperties);
    this._checkDbOption();
  }

  private _configure() {
    navigate("/config/backup/settings");
  }

  private async _checkDbOption() {
    if (isComponentLoaded(this._hassConfig, "recorder")) {
      const info = await getRecorderInfo(this._connection);
      this._showDbOption = info.db_in_default_location;
    } else {
      this._showDbOption = false;
    }
  }

  private _scheduleDescription(config: BackupConfig): string {
    const { copies, days } = config.retention;
    const { recurrence } = config.schedule;

    if (recurrence === BackupScheduleRecurrence.NEVER) {
      return this._i18n.localize(
        "ui.panel.config.backup.overview.settings.schedule_never"
      );
    }

    const time: string | undefined | null =
      this.config.schedule.time &&
      getFormattedBackupTime(
        this._i18n.locale,
        this._hassConfig,
        this.config.schedule.time
      );

    let scheduleText = this._i18n.localize(
      "ui.panel.config.backup.overview.settings.schedule_never"
    );

    const configDays = this.config.schedule.days;

    if (
      this.config.schedule.recurrence === BackupScheduleRecurrence.DAILY ||
      (this.config.schedule.recurrence ===
        BackupScheduleRecurrence.CUSTOM_DAYS &&
        configDays.length === 7)
    ) {
      scheduleText = this._i18n.localize(
        `ui.panel.config.backup.overview.settings.schedule_${!this.config.schedule.time ? "optimized_" : ""}daily`,
        {
          time,
        }
      );
    } else if (
      this.config.schedule.recurrence ===
        BackupScheduleRecurrence.CUSTOM_DAYS &&
      configDays.length !== 0
    ) {
      if (
        configDays.length === 2 &&
        configDays.includes("sat") &&
        configDays.includes("sun")
      ) {
        scheduleText = this._i18n.localize(
          `ui.panel.config.backup.overview.settings.schedule_${!this.config.schedule.time ? "optimized_" : ""}weekend`,
          {
            time,
          }
        );
      } else if (
        configDays.length === 5 &&
        !configDays.includes("sat") &&
        !configDays.includes("sun")
      ) {
        scheduleText = this._i18n.localize(
          `ui.panel.config.backup.overview.settings.schedule_${!this.config.schedule.time ? "optimized_" : ""}weekdays`,
          {
            time,
          }
        );
      } else {
        scheduleText = this._i18n.localize(
          `ui.panel.config.backup.overview.settings.schedule_${!this.config.schedule.time ? "optimized_" : ""}days`,
          {
            count: configDays.length,
            days: configDays
              .map((dayCode) =>
                this._i18n.localize(
                  `ui.panel.config.backup.overview.settings.${configDays.length > 2 ? "short_weekdays" : "weekdays"}.${dayCode}`
                )
              )
              .join(", "),
            time,
          }
        );
      }
    }

    let copiesText = this._i18n.localize(
      `ui.panel.config.backup.overview.settings.schedule_copies_all`
    );
    if (copies) {
      copiesText = this._i18n.localize(
        `ui.panel.config.backup.overview.settings.schedule_copies_backups`,
        { count: copies }
      );
    } else if (days) {
      copiesText = this._i18n.localize(
        `ui.panel.config.backup.overview.settings.schedule_copies_days`,
        { count: days }
      );
    }

    return scheduleText + " " + copiesText;
  }

  private _addonsDescription(config: BackupConfig): string {
    if (config.create_backup.include_all_addons) {
      return this._i18n.localize(
        "ui.panel.config.backup.overview.settings.apps_all"
      );
    }
    const count = config.create_backup.include_addons?.length;
    if (count) {
      return this._i18n.localize(
        "ui.panel.config.backup.overview.settings.apps_many",
        { count }
      );
    }

    return this._i18n.localize(
      "ui.panel.config.backup.overview.settings.apps_none"
    );
  }

  private _locationsDescription(config: BackupConfig): string {
    const hasLocal = config.create_backup.agent_ids.some((a) =>
      isLocalAgent(a)
    );

    const offsiteLocations = config.create_backup.agent_ids.filter(
      (a) => !isLocalAgent(a)
    );

    if (offsiteLocations.length) {
      if (offsiteLocations.length === 1) {
        const name = computeBackupAgentName(
          this._i18n.localize,
          offsiteLocations[0],
          this.agents
        );

        return this._i18n.localize(
          "ui.panel.config.backup.overview.settings.locations_one",
          { name }
        );
      }

      return this._i18n.localize(
        "ui.panel.config.backup.overview.settings.locations_many",
        { count: offsiteLocations.length }
      );
    }
    if (hasLocal) {
      return this._i18n.localize(
        "ui.panel.config.backup.overview.settings.locations_local_only"
      );
    }

    return this._i18n.localize(
      "ui.panel.config.backup.overview.settings.locations_none"
    );
  }

  render() {
    const isHassio = isComponentLoaded(this._hassConfig, "hassio");

    return html`
      <ha-card class="my-backups">
        <div class="card-header">
          ${this._i18n.localize(
            "ui.panel.config.backup.overview.settings.title"
          )}
        </div>
        <div class="card-content">
          <ha-list-nav>
            <ha-list-item-button href="/config/backup/settings#schedule">
              <ha-svg-icon slot="start" .path=${mdiCalendar}></ha-svg-icon>
              <div slot="headline">
                ${this._scheduleDescription(this.config)}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.backup.overview.settings.schedule"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button href="/config/backup/settings#data">
              <ha-svg-icon slot="start" .path=${mdiDatabase}></ha-svg-icon>
              <div slot="headline">
                ${
                  this._showDbOption &&
                  this.config.create_backup.include_database
                    ? this._i18n.localize(
                        "ui.panel.config.backup.overview.settings.data_settings_history"
                      )
                    : this._i18n.localize(
                        "ui.panel.config.backup.overview.settings.data_settings_only"
                      )
                }
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.backup.overview.settings.data"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            ${
              isHassio
                ? html`
                    <ha-list-item-button href="/config/backup/settings#data">
                      <ha-svg-icon
                        slot="start"
                        .path=${mdiPuzzle}
                      ></ha-svg-icon>
                      <div slot="headline">
                        ${this._addonsDescription(this.config)}
                      </div>
                      <div slot="supporting-text">
                        ${this._i18n.localize(
                          "ui.panel.config.backup.overview.settings.apps"
                        )}
                      </div>
                      <ha-icon-next slot="end"></ha-icon-next>
                    </ha-list-item-button>
                  `
                : nothing
            }
            <ha-list-item-button href="/config/backup/settings#locations">
              <ha-svg-icon slot="start" .path=${mdiUpload}></ha-svg-icon>
              <div slot="headline">
                ${this._locationsDescription(this.config)}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.backup.overview.settings.locations"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-nav>
        </div>
        <div class="card-actions">
          <ha-button @click=${this._configure} appearance="filled">
            ${this._i18n.localize(
              "ui.panel.config.backup.overview.settings.configure"
            )}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .content {
          padding: 28px var(--ha-content-gutter) 0;
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
          gap: var(--ha-space-6);
          display: flex;
          flex-direction: column;
          margin-bottom: 24px;
          margin-bottom: 72px;
        }
        .card-actions {
          display: flex;
          justify-content: flex-end;
        }
        .card-header {
          padding-bottom: 8px;
        }
        .card-content {
          padding-left: 0;
          padding-right: 0;
          padding-bottom: 0;
        }
        ha-list-item-button::part(start) {
          color: var(--ha-color-text-secondary);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-overview-settings": HaBackupBackupsSummary;
  }
}
