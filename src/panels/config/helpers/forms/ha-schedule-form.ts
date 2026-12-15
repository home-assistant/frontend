import type {
  CalendarOptions,
  DateSelectInfo,
  EventClickInfo,
  EventInput,
} from "fullcalendar";
import { Calendar } from "fullcalendar";
import allLocales from "fullcalendar/locales-all";
import interactionPlugin from "fullcalendar/interaction";
import timeGridPlugin from "fullcalendar/timegrid";
import type { Day } from "date-fns";
import type { HassConfig } from "home-assistant-js-websocket";
import { addDays, isSameDay, isSameWeek, nextDay } from "date-fns";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { firstWeekdayIndex } from "../../../../common/datetime/first_weekday";
import { formatTime24h } from "../../../../common/datetime/format_time";
import { useAmPm } from "../../../../common/datetime/use_am_pm";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-icon-picker";
import "../../../../components/input/ha-input";
import {
  configContext,
  internationalizationContext,
} from "../../../../data/context";
import type { Schedule, ScheduleDay } from "../../../../data/schedule";
import { weekdays } from "../../../../data/schedule";
import { TimeZone } from "../../../../data/translation";
import { fullCalendarLocale } from "../../../../resources/fullcalendar-locale";
import {
  fullCalendarStyles,
  fullCalendarTheme,
} from "../../../../resources/fullcalendar-theme";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../../types";
import { showScheduleBlockInfoDialog } from "./show-dialog-schedule-block-info";

const defaultFullCalendarConfig: CalendarOptions = {
  plugins: [fullCalendarTheme, timeGridPlugin, interactionPlugin],
  headerToolbar: false,
  initialView: "timeGridWeek",
  editable: true,
  selectable: true,
  selectMirror: true,
  selectOverlap: false,
  eventOverlap: false,
  allDaySlot: false,
  slotMinHeight: 24,
  height: 450,
  locales: allLocales,
  firstDay: 1,
  dayHeaderFormat: { weekday: "short", month: undefined, day: undefined },
  dayLaneInnerClass: "ha-fc-lane",
  columnEventClass: "ha-fc-block",
  columnEventTimeClass: ({ isShort }) => (isShort ? "" : "ha-fc-block-time"),
};

@customElement("ha-schedule-form")
class HaScheduleForm extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @property({ type: Boolean }) public new = false;

  @property({ type: Boolean }) public disabled = false;

  @state() private _name!: string;

  @state() private _icon!: string;

  @state() private _monday!: ScheduleDay[];

  @state() private _tuesday!: ScheduleDay[];

  @state() private _wednesday!: ScheduleDay[];

  @state() private _thursday!: ScheduleDay[];

  @state() private _friday!: ScheduleDay[];

  @state() private _saturday!: ScheduleDay[];

  @state() private _sunday!: ScheduleDay[];

  @state() private calendar?: Calendar;

  @query("[dialogInitialFocus]") private _focusElement?: HTMLElement;

  private _item?: Schedule;

  set item(item: Schedule) {
    this._item = item;
    if (item) {
      this._name = item.name || "";
      this._icon = item.icon || "";
      this._monday = item.monday || [];
      this._tuesday = item.tuesday || [];
      this._wednesday = item.wednesday || [];
      this._thursday = item.thursday || [];
      this._friday = item.friday || [];
      this._saturday = item.saturday || [];
      this._sunday = item.sunday || [];
    } else {
      this._name = "";
      this._icon = "";
      this._monday = [];
      this._tuesday = [];
      this._wednesday = [];
      this._thursday = [];
      this._friday = [];
      this._saturday = [];
      this._sunday = [];
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this.calendar?.destroy();
    this.calendar = undefined;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated && !this.calendar) {
      this._setupCalendar();
    }
  }

  public focus() {
    this.updateComplete.then(() => this._focusElement?.focus());
  }

  protected render() {
    if (!this._i18n) {
      return nothing;
    }

    return html`
      <div class="form">
        <ha-input
          .value=${this._name}
          .configValue=${"name"}
          @input=${this._valueChanged}
          .label=${this._i18n.localize(
            "ui.dialogs.helper_settings.generic.name"
          )}
          auto-validate
          required
          .validationMessage=${this._i18n.localize(
            "ui.dialogs.helper_settings.required_error_msg"
          )}
          dialogInitialFocus
          .disabled=${this.disabled}
        ></ha-input>
        <ha-icon-picker
          .value=${this._icon}
          .configValue=${"icon"}
          @value-changed=${this._valueChanged}
          .label=${this._i18n.localize(
            "ui.dialogs.helper_settings.generic.icon"
          )}
          .disabled=${this.disabled}
        ></ha-icon-picker>
        ${!this.disabled ? html`<div id="calendar"></div>` : nothing}
      </div>
    `;
  }

  public willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (!this.calendar) {
      return;
    }

    if (
      changedProps.has("_sunday") ||
      changedProps.has("_monday") ||
      changedProps.has("_tuesday") ||
      changedProps.has("_wednesday") ||
      changedProps.has("_thursday") ||
      changedProps.has("_friday") ||
      changedProps.has("_saturday") ||
      changedProps.has("calendar")
    ) {
      this.calendar.removeAllEventSources();
      this.calendar.addEventSource(this._events);
    }

    const oldI18n = changedProps.get("_i18n") as
      HomeAssistantInternationalization | undefined;

    if (oldI18n && oldI18n.language !== this._i18n.language) {
      this.calendar.setOption(
        "locale",
        fullCalendarLocale(this._i18n.language)
      );
    }
  }

  protected firstUpdated(): void {
    if (!this.disabled) {
      this._setupCalendar();
    }
  }

  private _setupCalendar(): void {
    const config: CalendarOptions = {
      ...defaultFullCalendarConfig,
      locale: fullCalendarLocale(this._i18n.language),
      firstDay: firstWeekdayIndex(this._i18n.locale),
      slotHeaderFormat: {
        hour: "numeric",
        minute: undefined,
        hour12: useAmPm(this._i18n.locale),
        meridiem: useAmPm(this._i18n.locale) ? "narrow" : false,
      },
      eventTimeFormat: {
        hour: useAmPm(this._i18n.locale) ? "numeric" : "2-digit",
        minute: useAmPm(this._i18n.locale) ? "numeric" : "2-digit",
        hour12: useAmPm(this._i18n.locale),
        meridiem: useAmPm(this._i18n.locale) ? "narrow" : false,
      },
    };

    config.eventClick = (info) => this._handleEventClick(info);
    config.select = (info) => this._handleSelect(info);
    config.eventResize = (info) => this._handleEventResize(info);
    config.eventDrop = (info) => this._handleEventDrop(info);

    this.calendar = new Calendar(
      this.shadowRoot!.getElementById("calendar")!,
      config
    );

    this.calendar!.render();
  }

  private get _events() {
    const events: EventInput[] = [];

    for (const [i, day] of weekdays.entries()) {
      if (!this[`_${day}`].length) {
        continue;
      }

      this[`_${day}`].forEach((item: ScheduleDay, index: number) => {
        let date = nextDay(new Date(), i as Day);
        if (
          !isSameWeek(date, new Date(), {
            weekStartsOn: firstWeekdayIndex(this._i18n.locale),
          })
        ) {
          date = addDays(date, -7);
        }
        const start = new Date(date);
        const start_tokens = item.from.split(":");
        start.setHours(
          parseInt(start_tokens[0]),
          parseInt(start_tokens[1]),
          0,
          0
        );

        const end = new Date(date);
        const end_tokens = item.to.split(":");
        end.setHours(parseInt(end_tokens[0]), parseInt(end_tokens[1]), 0, 0);

        events.push({
          id: `${day}-${index}`,
          start: start.toISOString(),
          end: end.toISOString(),
        });
      });
    }

    return events;
  }

  private _handleSelect(info: DateSelectInfo) {
    const { start, end } = info;

    const day = weekdays[start.getDay()];
    const value = [...this[`_${day}`]];
    const newValue = { ...this._item };

    // Schedule is timezone unaware, we need to format it in local time
    const endFormatted = formatTime24h(
      end,
      { ...this._i18n.locale, time_zone: TimeZone.local },
      this._hassConfig
    );
    value.push({
      from: formatTime24h(
        start,
        { ...this._i18n.locale, time_zone: TimeZone.local },
        this._hassConfig
      ),
      to:
        !isSameDay(start, end) || endFormatted === "0:00"
          ? "24:00"
          : endFormatted,
    });

    newValue[day] = value;

    fireEvent(this, "value-changed", {
      value: newValue,
    });

    if (!isSameDay(start, end)) {
      this.calendar!.unselect();
    }
  }

  private _handleEventResize(info: any) {
    const { id, start, end } = info.event;

    const [day, index] = id.split("-");
    const value = this[`_${day}`][parseInt(index)];
    const newValue = { ...this._item };

    const endFormatted = formatTime24h(
      end,
      this._i18n.locale,
      this._hassConfig
    );
    newValue[day] = [...newValue[day]];
    newValue[day][index] = {
      ...newValue[day][index],
      from: value.from,
      to:
        !isSameDay(start, end) || endFormatted === "0:00"
          ? "24:00"
          : endFormatted,
    };

    fireEvent(this, "value-changed", {
      value: newValue,
    });

    if (!isSameDay(start, end)) {
      this.requestUpdate(`_${day}`);
      info.revert();
    }
  }

  private _handleEventDrop(info: any) {
    const { id, start, end } = info.event;

    const [day, index] = id.split("-");
    const newDay = weekdays[start.getDay()];
    const newValue = { ...this._item };

    const endFormatted = formatTime24h(
      end,
      this._i18n.locale,
      this._hassConfig
    );
    const event = {
      ...newValue[day][index],
      from: formatTime24h(start, this._i18n.locale, this._hassConfig),
      to:
        !isSameDay(start, end) || endFormatted === "0:00"
          ? "24:00"
          : endFormatted,
    };

    if (newDay === day) {
      newValue[day] = [...newValue[day]];
      newValue[day][index] = event;
    } else {
      newValue[day].splice(index, 1);
      const value = [...this[`_${newDay}`]];
      value.push(event);
      newValue[newDay] = value;
    }

    fireEvent(this, "value-changed", {
      value: newValue,
    });

    if (!isSameDay(start, end)) {
      this.requestUpdate(`_${day}`);
      info.revert();
    }
  }

  private async _handleEventClick(info: EventClickInfo) {
    const [day, index] = info.event.id.split("-");
    const item = [...this[`_${day}`]][index];
    showScheduleBlockInfoDialog(this, {
      block: item,
      updateBlock: (newBlock) => this._updateBlock(day, index, newBlock),
      deleteBlock: () => this._deleteBlock(day, index),
    });
  }

  private _updateBlock(day, index, newBlock) {
    const [fromH, fromM, _fromS] = newBlock.from.split(":");
    newBlock.from = `${fromH}:${fromM}`;
    const [toH, toM, _toS] = newBlock.to.split(":");
    newBlock.to = `${toH}:${toM}`;
    if (Number(toH) === 0 && Number(toM) === 0) {
      newBlock.to = "24:00";
    }
    const newValue = { ...this._item };
    newValue[day] = [...this._item![day]];
    newValue[day][index] = newBlock;

    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  private _deleteBlock(day, index) {
    const value = [...this[`_${day}`]];
    const newValue = { ...this._item };
    value.splice(parseInt(index), 1);
    newValue[day] = value;

    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  private _valueChanged(ev: CustomEvent) {
    if (!this.new && !this._item) {
      return;
    }

    ev.stopPropagation();
    const configValue = (ev.target as any).configValue;
    const value = ev.detail?.value || (ev.target as any).value;
    if (this[`_${configValue}`] === value) {
      return;
    }
    const newValue = { ...this._item };
    if (!value) {
      delete newValue[configValue];
    } else {
      newValue[configValue] = value;
    }
    fireEvent(this, "value-changed", {
      value: newValue,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      fullCalendarStyles,
      css`
        :host {
          --fc-classic-background: var(
            --ha-dialog-surface-background,
            var(--mdc-theme-surface, #fff)
          );
        }

        .form {
          color: var(--primary-text-color);
        }

        ha-input {
          margin: var(--ha-space-2) 0;
          --ha-input-padding-bottom: 0;
        }

        #calendar {
          margin: var(--ha-space-2) 0;
          width: 100%;
          user-select: none;
        }

        .ha-fc-block {
          border-color: var(--divider-color);
        }

        .ha-fc-block-time {
          white-space: normal;
        }

        /* Older browsers drop the inline logical insets that place blocks.
           Blocks never overlap, so each one fills its day. */
        @supports not (inset-inline-start: 0) {
          .ha-fc-lane > * {
            left: 0;
            right: 0;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-schedule-form": HaScheduleForm;
  }
}
