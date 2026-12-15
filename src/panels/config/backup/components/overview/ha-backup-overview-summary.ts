import { mdiBackupRestore, mdiCalendar, mdiInformationOutline } from "@mdi/js";
import { addHours, differenceInDays, isToday, isTomorrow } from "date-fns";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  formatDate,
  formatDateWeekday,
} from "../../../../../common/datetime/format_date";
import { relativeTime } from "../../../../../common/datetime/relative_time";
import { consume } from "../../../../../common/decorators/consume";
import { transform } from "../../../../../common/decorators/transform";
import type { LocalizeKeys } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import "../../../../../components/skeleton/ha-skeleton-text";
import { skeletonOr } from "../../../../../components/skeleton/skeleton-arrival";
import type { BackupConfig, BackupContent } from "../../../../../data/backup";
import {
  BACKUP_OVERDUE_MARGIN_HOURS,
  BackupScheduleRecurrence,
  getFormattedBackupTime,
} from "../../../../../data/backup";
import {
  configContext,
  internationalizationContext,
} from "../../../../../data/context";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConfig } from "../../../../../types";
import { showAlertDialog } from "../../../../lovelace/custom-card-helpers";
import "../ha-backup-summary-card";

@customElement("ha-backup-overview-summary")
class HaBackupOverviewBackups extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HomeAssistantConfig["config"];

  @property({ attribute: false }) public backups: BackupContent[] = [];

  @property({ attribute: false }) public config!: BackupConfig;

  @property({ type: Boolean }) public fetching = false;

  private _interval?: number;

  public connectedCallback(): void {
    super.connectedCallback();
    // Relative times, day labels and the overdue state depend on the current time
    this._interval = window.setInterval(() => this.requestUpdate(), 60000);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearInterval(this._interval);
    this._interval = undefined;
  }

  private _sortedBackups = memoizeOne((backups: BackupContent[]) =>
    backups
      .filter((backup) => backup.with_automatic_settings)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  );

  private _lastBackup = memoizeOne((backups: BackupContent[]) => {
    const sortedBackups = this._sortedBackups(backups);
    return sortedBackups[0] as BackupContent | undefined;
  });

  private _lastUploadedBackup = memoizeOne((backups: BackupContent[]) => {
    const sortedBackups = this._sortedBackups(backups);
    return sortedBackups.find(
      (backup) => backup.failed_agent_ids?.length === 0
    );
  });

  private _renderSummaryCard(
    heading: string,
    status: "error" | "info" | "warning" | "loading" | "success" | "none",
    headline: string | null,
    description?: string | null,
    lastCompletedDate?: Date
  ) {
    return html`
      <ha-backup-summary-card .heading=${heading} .status=${status}>
        <ha-list-base>
          <ha-list-item-base wrap-headline>
            <ha-svg-icon slot="start" .path=${mdiBackupRestore}></ha-svg-icon>
            ${skeletonOr(
              headline === null,
              html`<ha-skeleton-text slot="headline"></ha-skeleton-text>`,
              () => html`<span slot="headline">${headline}</span>`
            )}
          </ha-list-item-base>
          ${
            description || description === null
              ? html`
                  <ha-list-item-base wrap-headline>
                    <ha-svg-icon
                      slot="start"
                      .path=${mdiCalendar}
                    ></ha-svg-icon>
                    ${skeletonOr(
                      description === null,
                      html`<ha-skeleton-text
                        slot="headline"
                      ></ha-skeleton-text>`,
                      () => html`<span slot="headline">${description}</span>`
                    )}
                    ${
                      lastCompletedDate
                        ? html`
                            <ha-icon-button
                              slot="end"
                              @click=${this._createAdditionalBackupDescription(
                                lastCompletedDate
                              )}
                              .path=${mdiInformationOutline}
                              .label=${this._i18n.localize(
                                "ui.common.more_info"
                              )}
                            ></ha-icon-button>
                          `
                        : nothing
                    }
                  </ha-list-item-base>
                `
              : nothing
          }
        </ha-list-base>
      </ha-backup-summary-card>
    `;
  }

  protected render() {
    const now = new Date();

    if (this.fetching) {
      return this._renderSummaryCard(
        this._i18n.localize("ui.panel.config.backup.overview.summary.loading"),
        "none",
        null,
        null
      );
    }

    const lastBackup = this._lastBackup(this.backups);

    const lastAttemptDate = this.config.last_attempted_automatic_backup
      ? new Date(this.config.last_attempted_automatic_backup)
      : new Date(0);

    const lastCompletedDate = this.config.last_completed_automatic_backup
      ? new Date(this.config.last_completed_automatic_backup)
      : new Date(0);

    const nextAutomaticDate = this.config.next_automatic_backup
      ? new Date(this.config.next_automatic_backup)
      : undefined;

    const backupTime = getFormattedBackupTime(
      this._i18n.locale,
      this._hassConfig,
      nextAutomaticDate || this.config.schedule.time
    );

    const showAdditionalBackupDescription =
      this.config.next_automatic_backup_additional;

    const nextBackupDescription =
      this.config.schedule.recurrence === BackupScheduleRecurrence.NEVER ||
      (this.config.schedule.recurrence ===
        BackupScheduleRecurrence.CUSTOM_DAYS &&
        this.config.schedule.days.length === 0)
        ? this._i18n.localize(
            `ui.panel.config.backup.overview.summary.no_automatic_backup`
          )
        : nextAutomaticDate
          ? this._i18n.localize(
              `ui.panel.config.backup.overview.summary.next_automatic_backup`,
              {
                day: isTomorrow(nextAutomaticDate)
                  ? this._i18n.localize(
                      "ui.panel.config.backup.overview.summary.tomorrow"
                    )
                  : isToday(nextAutomaticDate)
                    ? this._i18n.localize(
                        "ui.panel.config.backup.overview.summary.today"
                      )
                    : formatDateWeekday(
                        nextAutomaticDate,
                        this._i18n.locale,
                        this._hassConfig
                      ),
                time: backupTime,
              }
            )
          : "";

    // If last attempt is after last completed backup, show error
    if (lastAttemptDate > lastCompletedDate) {
      const lastUploadedBackup = this._lastUploadedBackup(this.backups);

      return this._renderSummaryCard(
        this._i18n.localize(
          "ui.panel.config.backup.overview.summary.last_backup_failed_heading"
        ),
        "error",
        this._i18n.localize(
          "ui.panel.config.backup.overview.summary.last_backup_failed_description",
          {
            relative_time: relativeTime(
              lastAttemptDate,
              this._i18n.locale,
              now,
              true
            ),
          }
        ),
        lastUploadedBackup || nextBackupDescription
          ? lastUploadedBackup
            ? this._i18n.localize(
                "ui.panel.config.backup.overview.summary.last_successful_backup_description",
                {
                  relative_time: relativeTime(
                    new Date(lastUploadedBackup.date),
                    this._i18n.locale,
                    now,
                    true
                  ),
                  count: Object.keys(lastUploadedBackup.agents).length,
                }
              )
            : nextBackupDescription
          : undefined
      );
    }

    // If no backups yet, show warning
    if (!lastBackup) {
      return this._renderSummaryCard(
        this._i18n.localize(
          "ui.panel.config.backup.overview.summary.no_backup_heading"
        ),
        "warning",
        this._i18n.localize(
          "ui.panel.config.backup.overview.summary.no_backup_description"
        ),
        nextBackupDescription,
        showAdditionalBackupDescription ? lastCompletedDate : undefined
      );
    }

    const lastBackupDate = new Date(lastBackup.date);

    // if parts of the last backup failed
    if (
      lastBackup.failed_agent_ids?.length ||
      lastBackup.failed_addons?.length ||
      lastBackup.failed_folders?.length
    ) {
      const lastUploadedBackup = this._lastUploadedBackup(this.backups);

      const failedTypes: string[] = [];

      if (lastBackup.failed_agent_ids?.length) {
        failedTypes.push("locations");
      }
      if (lastBackup.failed_addons?.length) {
        failedTypes.push("addons");
      }
      if (lastBackup.failed_folders?.length) {
        failedTypes.push("folders");
      }

      const type = failedTypes.join("_");

      return this._renderSummaryCard(
        this._i18n.localize(
          "ui.panel.config.backup.overview.summary.last_backup_failed_heading"
        ),
        "error",
        this._i18n.localize(
          `ui.panel.config.backup.overview.summary.last_backup_failed_${type}_description` as LocalizeKeys,
          {
            relative_time: relativeTime(
              lastAttemptDate,
              this._i18n.locale,
              now,
              true
            ),
          }
        ),
        lastUploadedBackup
          ? this._i18n.localize(
              "ui.panel.config.backup.overview.summary.last_successful_backup_description",
              {
                relative_time: relativeTime(
                  new Date(lastUploadedBackup.date),
                  this._i18n.locale,
                  now,
                  true
                ),
                count: Object.keys(lastUploadedBackup.agents).length,
              }
            )
          : nextBackupDescription,
        showAdditionalBackupDescription ? lastCompletedDate : undefined
      );
    }

    const lastSuccessfulBackupDescription = this._i18n.localize(
      "ui.panel.config.backup.overview.summary.last_successful_backup_description",
      {
        relative_time: relativeTime(
          new Date(lastBackup.date),
          this._i18n.locale,
          now,
          true
        ),
        count: Object.keys(lastBackup.agents).length,
      }
    );

    const numberOfDays = differenceInDays(
      // Subtract a few hours to avoid showing as overdue if it's just a few hours (e.g. daylight saving)
      addHours(now, -BACKUP_OVERDUE_MARGIN_HOURS),
      lastBackupDate
    );

    const isOverdue =
      (numberOfDays >= 1 &&
        this.config.schedule.recurrence === BackupScheduleRecurrence.DAILY) ||
      numberOfDays >= 7;

    return this._renderSummaryCard(
      this._i18n.localize(
        `ui.panel.config.backup.overview.summary.${isOverdue ? "backup_too_old_heading" : "backup_success_heading"}`,
        { count: numberOfDays }
      ),
      isOverdue ? "warning" : "success",
      lastSuccessfulBackupDescription,
      nextBackupDescription,
      showAdditionalBackupDescription ? lastCompletedDate : undefined
    );
  }

  private _createAdditionalBackupDescription =
    (lastCompletedDate: Date) => () => {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.backup.overview.summary.additional_backup_description",
          {
            date: formatDate(
              lastCompletedDate,
              this._i18n.locale,
              this._hassConfig
            ),
          }
        ),
      });
    };

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .card-header {
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: var(--ha-space-4);
        }
        p {
          margin: 0;
        }
        ha-svg-icon {
          flex: none;
        }
        .card-actions {
          display: flex;
          justify-content: flex-end;
          border-top: none;
        }
        ha-list-base {
          --ha-list-padding: 0 0 var(--ha-space-2);
        }
        ha-list-item-base {
          --ha-row-item-padding-block: var(--ha-space-2);
          --ha-row-item-min-height: 40px;
        }
        ha-list-item-base::part(start) {
          color: var(--ha-color-text-secondary);
        }
        ha-skeleton-text {
          --ha-skeleton-text-width: 160px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-overview-summary": HaBackupOverviewBackups;
  }
}
