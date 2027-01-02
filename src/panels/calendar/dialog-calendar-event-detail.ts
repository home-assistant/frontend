import { mdiCalendarClock, mdiCalendarSync } from "@mdi/js";
import { TZDate } from "@date-fns/tz";
import type { ContextType } from "@lit/context";
import { addDays, isSameDay } from "date-fns";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { formatDate } from "../../common/datetime/format_date";
import { formatDateTime } from "../../common/datetime/format_date_time";
import { formatTime } from "../../common/datetime/format_time";
import { consume } from "../../common/decorators/consume";
import { consumeEntityState } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { isDate } from "../../common/string/is_date";
import "../../components/entity/state-info";
import "../../components/ha-alert";
import "../../components/ha-button";
import "../../components/ha-dialog-footer";
import "../../components/ha-dialog";
import type { CalendarEventMutableParams } from "../../data/calendar";
import { deleteCalendarEvent } from "../../data/calendar";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../data/context";
import { haStyleDialog } from "../../resources/styles";
import { getCalendarEventTitle } from "./event-title";
import { renderRRuleAsText } from "./recurrence";
import { showConfirmEventDialog } from "./show-confirm-event-dialog-box";
import type { CalendarEventDetailDialogParams } from "./show-dialog-calendar-event-detail";
import { showCalendarEventEditDialog } from "./show-dialog-calendar-event-editor";
import { resolveTimeZone } from "../../common/datetime/resolve-time-zone";

@customElement("dialog-calendar-event-detail")
class DialogCalendarEventDetail extends LitElement {
  @state() private _params?: CalendarEventDetailDialogParams;

  @state() private _open = false;

  @state() private _calendarId?: string;

  @state()
  @consumeEntityState({ entityIdPath: ["_calendarId"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _config!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _submitting = false;

  @state() private _error?: string;

  @state() private _data!: CalendarEventMutableParams;

  public async showDialog(
    params: CalendarEventDetailDialogParams
  ): Promise<void> {
    this._params = params;
    this._open = true;
    if (params.entry) {
      const entry = params.entry!;
      this._data = entry;
      this._calendarId = params.calendarId;
    }
  }

  public closeDialog(): void {
    this._open = false;
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }
    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${getCalendarEventTitle(
          this._data.summary,
          this._i18n.localize("ui.components.calendar.event.untitled")
        )}
        @closed=${this._dialogClosed}
      >
        <div class="content">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : ""
          }
          <div class="field">
            <ha-svg-icon .path=${mdiCalendarClock}></ha-svg-icon>
            <div class="value">
              ${this._formatDateRange()}<br />
              ${
                this._data!.rrule
                  ? this._renderRRuleAsText(this._data.rrule)
                  : ""
              }
              ${
                this._params.entry.status === "tentative"
                  ? html`<div class="status">
                      ${this._i18n.localize(
                        "ui.components.calendar.event.tentative"
                      )}
                    </div>`
                  : nothing
              }
              ${
                this._data.location
                  ? html`${this._data.location} <br />`
                  : nothing
              }
              ${
                this._data.description
                  ? html`<br />
                      <div class="description">${this._data.description}</div>`
                  : nothing
              }
            </div>
          </div>
          ${
            this._params.alternateDates?.length
              ? html`<div class="field">
                  <ha-svg-icon .path=${mdiCalendarSync}></ha-svg-icon>
                  <div class="value">
                    ${this._params.alternateDates.map(
                      (date) =>
                        html`<div dir="auto" title=${date.name}>
                          ${date.text}
                        </div>`
                    )}
                  </div>
                </div>`
              : nothing
          }

          <div class="attribute">
            <state-info
              .stateObj=${this._stateObj}
              .color=${this._params.color}
              in-dialog
            ></state-info>
          </div>
        </div>
        <ha-dialog-footer slot="footer">
          ${
            this._params.canDelete
              ? html`
                  <ha-button
                    slot="secondaryAction"
                    variant="danger"
                    appearance="plain"
                    @click=${this._deleteEvent}
                    .disabled=${this._submitting}
                  >
                    ${this._i18n.localize("ui.components.calendar.event.delete")}
                  </ha-button>
                `
              : ""
          }
          ${
            this._params.canEdit
              ? html`<ha-button
                  slot="primaryAction"
                  @click=${this._editEvent}
                  .disabled=${this._submitting}
                >
                  ${this._i18n.localize("ui.components.calendar.event.edit")}
                </ha-button>`
              : ""
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _dialogClosed(): void {
    this._calendarId = undefined;
    this._params = undefined;
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _renderRRuleAsText(value: string) {
    if (!value) {
      return "";
    }
    try {
      const ruleText = renderRRuleAsText(
        this._i18n.localize,
        this._i18n.locale,
        this._config,
        value
      );
      if (ruleText !== undefined) {
        return html`<div id="text">${ruleText}</div>`;
      }
      return html`<div id="text">Cannot convert recurrence rule</div>`;
    } catch (_e) {
      return "Error while processing the rule";
    }
  }

  private _formatDateRange() {
    const timeZone = resolveTimeZone(
      this._i18n.locale.time_zone,
      this._config.time_zone
    );
    // For all-day events (date-only strings), parse without timezone to avoid offset issues
    const start = isDate(this._data!.dtstart)
      ? new Date(this._data!.dtstart + "T00:00:00")
      : new TZDate(this._data!.dtstart, timeZone);
    const endValue = isDate(this._data!.dtend)
      ? new Date(this._data!.dtend + "T00:00:00")
      : new TZDate(this._data!.dtend, timeZone);
    // All day event end dates are exclusive in iCalendar format, subtract one day for display
    const end = isDate(this._data.dtend) ? addDays(endValue, -1) : endValue;
    // The range can be shortened when the start and end are on the same day.
    if (isSameDay(start, end)) {
      if (isDate(this._data.dtstart)) {
        // Single date string only
        return formatDate(start, this._i18n.locale, this._config);
      }
      // Single day with a start/end time range
      return `${formatDate(
        start,
        this._i18n.locale,
        this._config
      )} ${formatTime(
        start,
        this._i18n.locale,
        this._config
      )} - ${formatTime(end, this._i18n.locale, this._config)}`;
    }
    // An event across multiple dates, optionally with a time range
    return `${
      isDate(this._data.dtstart)
        ? formatDate(start, this._i18n.locale, this._config)
        : formatDateTime(start, this._i18n.locale, this._config)
    } - ${
      isDate(this._data.dtend)
        ? formatDate(end, this._i18n.locale, this._config)
        : formatDateTime(end, this._i18n.locale, this._config)
    }`;
  }

  private async _editEvent() {
    showCalendarEventEditDialog(this, this._params!);
    this.closeDialog();
  }

  private async _deleteEvent() {
    this._submitting = true;
    const entry = this._params!.entry!;
    const range = await showConfirmEventDialog(this, {
      title: this._i18n.localize(
        "ui.components.calendar.event.confirm_delete.delete"
      ),
      text: entry.recurrence_id
        ? this._i18n.localize(
            "ui.components.calendar.event.confirm_delete.recurring_prompt"
          )
        : this._i18n.localize(
            "ui.components.calendar.event.confirm_delete.prompt"
          ),
      confirmText: this._i18n.localize("ui.common.delete"),
      recurring: !!entry.recurrence_id,
      destructive: true,
    });
    if (range === undefined) {
      // Cancel
      this._submitting = false;
      return;
    }
    try {
      await deleteCalendarEvent(
        this._api.callWS,
        this._calendarId!,
        entry.uid!,
        entry.recurrence_id || "",
        range!
      );
    } catch (err: any) {
      this._error = err ? err.message : "Unknown error";
      return;
    } finally {
      this._submitting = false;
    }
    await this._params!.updated();
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        state-info {
          margin-top: 24px;
        }
        ha-svg-icon {
          width: 40px;
          margin-right: 8px;
          margin-inline-end: 8px;
          margin-inline-start: initial;
          direction: var(--direction);
          vertical-align: top;
        }
        .field {
          display: flex;
        }
        .description {
          color: var(--secondary-text-color);
          max-width: 300px;
          overflow-wrap: break-word;
          white-space: pre-line;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-calendar-event-detail": DialogCalendarEventDetail;
  }
}
