import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { formatTime } from "../../../../../common/datetime/format_time";
import { consume } from "../../../../../common/decorators/consume";
import { transform } from "../../../../../common/decorators/transform";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-checkbox";
import type { HaCheckbox } from "../../../../../components/ha-checkbox";
import "../../../../../components/ha-expansion-panel";
import "../../../../../components/ha-select";
import "../../../../../components/ha-time-input";
import "../../../../../components/ha-tip";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/item/ha-row-item";
import "../../../../../components/list/ha-list-base";
import type {
  BackupConfig,
  BackupDay,
  Retention,
} from "../../../../../data/backup";
import {
  BACKUP_DAYS,
  BackupScheduleRecurrence,
  DEFAULT_OPTIMIZED_BACKUP_END_TIME,
  DEFAULT_OPTIMIZED_BACKUP_START_TIME,
  sortWeekdays,
} from "../../../../../data/backup";
import {
  configContext,
  internationalizationContext,
} from "../../../../../data/context";
import type { SupervisorUpdateConfig } from "../../../../../data/supervisor/update";
import type {
  HomeAssistantConfig,
  ValueChangedEvent,
} from "../../../../../types";
import { documentationUrlForVersion } from "../../../../../util/documentation-url";
import "./ha-backup-config-retention";

export type BackupConfigSchedule = Pick<BackupConfig, "schedule" | "retention">;

enum BackupScheduleTime {
  DEFAULT = "default",
  CUSTOM = "custom",
}

const SCHEDULE_OPTIONS = [
  BackupScheduleRecurrence.NEVER,
  BackupScheduleRecurrence.DAILY,
  BackupScheduleRecurrence.CUSTOM_DAYS,
] as const satisfies BackupScheduleRecurrence[];

const SCHEDULE_TIME_OPTIONS = [
  BackupScheduleTime.DEFAULT,
  BackupScheduleTime.CUSTOM,
] as const satisfies BackupScheduleTime[];

interface FormData {
  recurrence: BackupScheduleRecurrence;
  time_option: BackupScheduleTime;
  time?: string | null;
  days: BackupDay[];
  retention: Retention;
}

const INITIAL_FORM_DATA: FormData = {
  recurrence: BackupScheduleRecurrence.NEVER,
  time_option: BackupScheduleTime.DEFAULT,
  days: [],
  retention: {
    copies: 3,
  },
};

@customElement("ha-backup-config-schedule")
class HaBackupConfigSchedule extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HomeAssistantConfig["config"];

  @property({ attribute: false }) public value?: BackupConfigSchedule;

  @property({ type: Boolean }) public supervisor = false;

  @property({ attribute: false })
  public supervisorUpdateConfig?: SupervisorUpdateConfig;

  private _getData = memoizeOne((value?: BackupConfigSchedule): FormData => {
    if (!value) {
      return INITIAL_FORM_DATA;
    }

    const config = value;

    return {
      recurrence: config.schedule.recurrence,
      time_option: config.schedule.time
        ? BackupScheduleTime.CUSTOM
        : BackupScheduleTime.DEFAULT,
      time: config.schedule.time,
      days:
        config.schedule.recurrence === BackupScheduleRecurrence.CUSTOM_DAYS
          ? config.schedule.days
          : [],
      retention: config.retention,
    };
  });

  private _setData(data: FormData) {
    this.value = {
      ...this.value,
      schedule: {
        recurrence: data.recurrence,
        time:
          data.time_option === BackupScheduleTime.CUSTOM
            ? (data.time ?? null)
            : null,
        days:
          data.recurrence === BackupScheduleRecurrence.CUSTOM_DAYS
            ? data.days
            : [],
      },
      retention: data.retention,
    };

    fireEvent(this, "value-changed", { value: this.value });
  }

  protected render() {
    const data = this._getData(this.value);

    return html`
      <ha-list-base>
        <ha-list-item-base wrap-headline wrap-supporting-text>
          <span slot="headline">
            ${this._i18n.localize(
              "ui.panel.config.backup.schedule.schedule"
            )}</span
          >
          <span slot="supporting-text">
            ${this._i18n.localize(
              "ui.panel.config.backup.schedule.schedule_description"
            )}
          </span>

          <ha-select
            slot="end"
            @selected=${this._scheduleChanged}
            .value=${data.recurrence}
            .options=${SCHEDULE_OPTIONS.map((option) => ({
              value: option,
              label: this._i18n.localize(
                `ui.panel.config.backup.schedule.schedule_options.${option}`
              ),
            }))}
          ></ha-select>
        </ha-list-item-base>
        ${
          data.recurrence === BackupScheduleRecurrence.CUSTOM_DAYS
            ? html`<ha-expansion-panel
                expanded
                .header=${this._i18n.localize(
                  "ui.panel.config.backup.schedule.custom_schedule"
                )}
                outlined
              >
                <ha-row-item wrap-headline class="days">
                  <span slot="headline">
                    ${this._i18n.localize(
                      "ui.panel.config.backup.schedule.backup_every"
                    )}
                  </span>
                  <div slot="end">
                    ${BACKUP_DAYS.map(
                      (day) => html`
                        <div>
                          <ha-checkbox
                            @change=${this._daysChanged}
                            .checked=${data.days.includes(day)}
                            .value=${day}
                          >
                            ${this._i18n.localize(
                              `ui.panel.config.backup.overview.settings.weekdays.${day}`
                            )}
                          </ha-checkbox>
                        </div>
                      `
                    )}
                  </div>
                </ha-row-item>
              </ha-expansion-panel>`
            : nothing
        }
        ${
          data.recurrence === BackupScheduleRecurrence.DAILY ||
          (data.recurrence === BackupScheduleRecurrence.CUSTOM_DAYS &&
            data.days.length > 0)
            ? html`
                <ha-list-item-base wrap-headline wrap-supporting-text>
                  <span slot="headline">
                    ${this._i18n.localize(
                      "ui.panel.config.backup.schedule.time"
                    )}</span
                  >
                  <span slot="supporting-text">
                    ${this._i18n.localize(
                      "ui.panel.config.backup.schedule.schedule_time_description",
                      {
                        time_range_start: formatTime(
                          DEFAULT_OPTIMIZED_BACKUP_START_TIME,
                          this._i18n.locale,
                          this._hassConfig
                        ),
                        time_range_end: formatTime(
                          DEFAULT_OPTIMIZED_BACKUP_END_TIME,
                          this._i18n.locale,
                          this._hassConfig
                        ),
                      }
                    )}
                  </span>

                  <ha-select
                    slot="end"
                    @selected=${this._scheduleTimeChanged}
                    .value=${data.time_option}
                    .options=${SCHEDULE_TIME_OPTIONS.map((option) => ({
                      value: option,
                      label: this._i18n.localize(
                        `ui.panel.config.backup.schedule.time_options.${option}`
                      ),
                    }))}
                  ></ha-select>
                </ha-list-item-base>
                ${
                  data.time_option === BackupScheduleTime.CUSTOM
                    ? html`<ha-expansion-panel
                        expanded
                        .header=${this._i18n.localize(
                          "ui.panel.config.backup.schedule.custom_time"
                        )}
                        outlined
                      >
                        <ha-row-item wrap-headline wrap-supporting-text>
                          <span slot="headline">
                            ${this._i18n.localize(
                              "ui.panel.config.backup.schedule.custom_time_label"
                            )}
                          </span>
                          <span slot="supporting-text">
                            ${this._i18n.localize(
                              "ui.panel.config.backup.schedule.custom_time_description",
                              {
                                time: formatTime(
                                  DEFAULT_OPTIMIZED_BACKUP_START_TIME,
                                  this._i18n.locale,
                                  this._hassConfig
                                ),
                              }
                            )}
                          </span>
                          <ha-time-input
                            slot="end"
                            @value-changed=${this._timeChanged}
                            .value=${data.time ?? undefined}
                            .locale=${this._i18n.locale}
                          >
                          </ha-time-input>
                        </ha-row-item>
                      </ha-expansion-panel>`
                    : nothing
                }
              `
            : nothing
        }
        ${
          this.supervisor
            ? html`
                <ha-list-item-base wrap-headline wrap-supporting-text>
                  <span slot="headline">
                    ${this._i18n.localize(
                      `ui.panel.config.backup.schedule.update_preference.label`
                    )}
                  </span>
                  <span slot="supporting-text">
                    ${this._i18n.localize(
                      `ui.panel.config.backup.schedule.update_preference.supporting_text`
                    )}
                  </span>
                  <ha-select
                    slot="end"
                    @selected=${this._updatePreferenceChanged}
                    .value=${
                      this.supervisorUpdateConfig?.core_backup_before_update?.toString() ||
                      "false"
                    }
                    .options=${[
                      {
                        value: "false",
                        label: this._i18n.localize(
                          `ui.panel.config.backup.schedule.update_preference.skip_backups`
                        ),
                      },
                      {
                        value: "true",
                        label: this._i18n.localize(
                          `ui.panel.config.backup.schedule.update_preference.backup_before_update`
                        ),
                      },
                    ]}
                  ></ha-select>
                </ha-list-item-base>
              `
            : nothing
        }

        <ha-backup-config-retention
          .retention=${data.retention}
          @value-changed=${this._retentionChanged}
        ></ha-backup-config-retention>
        <ha-tip
          >${this._i18n.localize("ui.panel.config.backup.schedule.tip", {
            backup_create: html`<a
              href=${documentationUrlForVersion(
                this._hassConfig.version,
                "/integrations/backup/#action-backupcreate_automatic"
              )}
              target="_blank"
              rel="noopener noreferrer"
              >backup.create_automatic</a
            >`,
          })}</ha-tip
        >
      </ha-list-base>
    `;
  }

  private _scheduleChanged(ev: ValueChangedEvent<BackupScheduleRecurrence>) {
    const value = ev.detail.value;
    const data = this._getData(this.value);
    let days = [...data.days];

    if (
      value === BackupScheduleRecurrence.CUSTOM_DAYS &&
      data.days.length === 0
    ) {
      days = [...BACKUP_DAYS];
    }

    this._setData({
      ...data,
      recurrence: value,
      days,
    });
  }

  private _scheduleTimeChanged(ev: ValueChangedEvent<BackupScheduleTime>) {
    const value = ev.detail.value;

    const data = this._getData(this.value);
    this._setData({
      ...data,
      time_option: value,
      time: value === BackupScheduleTime.CUSTOM ? "04:45:00" : undefined,
    });
  }

  private _timeChanged(ev) {
    ev.stopPropagation();
    const data = this._getData(this.value);

    this._setData({
      ...data,
      time: ev.detail.value,
    });
  }

  private _daysChanged(ev) {
    ev.stopPropagation();

    const target = ev.currentTarget as HaCheckbox;
    const value = target.value as BackupDay;
    const data = this._getData(this.value);
    const days = [...data.days];

    if (target.checked && !data.days.includes(value)) {
      days.push(value);
    } else if (!target.checked && data.days.includes(value)) {
      days.splice(days.indexOf(value), 1);
    }

    sortWeekdays(days);

    this._setData({
      ...data,
      days,
    });
  }

  private _updatePreferenceChanged(ev: ValueChangedEvent<"true" | "false">) {
    const core_backup_before_update = ev.detail.value === "true";
    fireEvent(this, "update-config-changed", {
      value: {
        core_backup_before_update,
      },
    });
  }

  private _retentionChanged(ev: ValueChangedEvent<Retention>) {
    ev.stopPropagation();
    const retention = ev.detail.value;

    const data = this._getData(this.value);

    const newData = {
      ...data,
      retention,
    };

    this._setData(newData);
  }

  static styles = css`
    ha-list-base {
      --ha-row-item-padding-inline: 0;
    }
    ha-select {
      min-width: 210px;
    }
    ha-time-input {
      min-width: 194px;
      --time-input-flex: 1;
    }
    @media all and (max-width: 450px) {
      ha-select {
        min-width: 160px;
        width: 160px;
      }
      ha-time-input {
        min-width: 145px;
        width: 145px;
      }
    }
    ha-expansion-panel {
      margin-bottom: 16px;
    }
    ha-tip {
      text-align: unset;
      margin: 16px 0;
    }
    ha-row-item-base.days::part(end) {
      align-items: flex-start;
    }
    a {
      color: var(--primary-color);
    }
    ha-checkbox {
      min-height: 40px;
      justify-content: center;
      padding-right: var(--ha-space-2);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-config-schedule": HaBackupConfigSchedule;
  }

  interface HASSDomEvents {
    "update-config-changed": {
      value: Partial<SupervisorUpdateConfig>;
    };
  }
}
