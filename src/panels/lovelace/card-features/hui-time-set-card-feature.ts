import { TZDate } from "@date-fns/tz";
import type { HassEntity } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { resolveTimeZone } from "../../../common/datetime/resolve-time-zone";
import { useAmPm } from "../../../common/datetime/use_am_pm";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-control-select-menu";
import type { SelectOption } from "../../../components/ha-control-select-menu";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../data/context";
import { setDateTimeValue } from "../../../data/datetime";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import { setInputDateTimeValue } from "../../../data/input_datetime";
import { setTimeValue } from "../../../data/time";
import type { FrontendLocaleData, TimeFormat } from "../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../types";
import type { LovelaceCardFeature, LovelaceCardFeatureEditor } from "../types";
import { cardFeatureStyles } from "./common/card-feature-styles";
import type {
  LovelaceCardFeatureContext,
  TimeSetCardFeatureConfig,
} from "./types";

interface TimeParts {
  hours: number;
  minutes: number;
  seconds: number;
}

type Period = "AM" | "PM";

const TIME_REGEX = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/;

const supportsTimeSetCardFeatureFromState = (stateObj: HassEntity) => {
  const domain = computeDomain(stateObj.entity_id);

  return (
    domain === "time" ||
    domain === "datetime" ||
    (domain === "input_datetime" && Boolean(stateObj.attributes.has_time))
  );
};

export const supportsTimeSetCardFeature = (
  hass: HomeAssistant,
  context: LovelaceCardFeatureContext
) => {
  const stateObj = context.entity_id
    ? hass.states[context.entity_id]
    : undefined;

  if (!stateObj) return false;

  return supportsTimeSetCardFeatureFromState(stateObj);
};

// A datetime is shown in the time zone picked in the user's profile, like the
// tile's state, so the time is read and changed in that time zone too.
const toZonedDate = (value: string, timeZone?: string): Date => {
  const date = new Date(value);

  if (!timeZone) {
    return date;
  }

  const zoned = new TZDate(date, timeZone);

  // TZDate is invalid where Intl lacks "longOffset" (Chrome < 95, Safari < 15.4)
  return isNaN(zoned.getHours()) ? date : zoned;
};

const parseTime = (
  stateObj: HassEntity,
  timeZone?: string
): TimeParts | undefined => {
  if (stateObj.state === UNKNOWN || stateObj.state === UNAVAILABLE) {
    return undefined;
  }

  if (computeDomain(stateObj.entity_id) === "datetime") {
    const dateObj = toZonedDate(stateObj.state, timeZone);

    if (isNaN(dateObj.getTime())) {
      return undefined;
    }

    return {
      hours: dateObj.getHours(),
      minutes: dateObj.getMinutes(),
      seconds: dateObj.getSeconds(),
    };
  }

  // input_datetime with a date has a "YYYY-MM-DD HH:MM:SS" state
  const match = TIME_REGEX.exec(stateObj.state.split(" ").pop() ?? "");

  if (!match) {
    return undefined;
  }

  return {
    hours: Number(match[1]),
    minutes: Number(match[2]),
    seconds: match[3] ? Number(match[3]) : 0,
  };
};

const pad = (value: number) => value.toString().padStart(2, "0");

// Seconds are kept as they are, so a time is matched on hours and minutes
const timeKey = (time: TimeParts) => `${time.hours}:${time.minutes}`;

// Each write has its own id, as the same time can be sent more than once
interface Write {
  id: number;
  key: string;
}

const MINUTE_OPTIONS: SelectOption[] = Array.from({ length: 60 }, (_, i) => ({
  value: i.toString(),
  label: pad(i),
}));

const HOUR_OPTIONS_24: SelectOption[] = Array.from({ length: 24 }, (_, i) => ({
  value: i.toString(),
  label: pad(i),
}));

const HOUR_OPTIONS_12: SelectOption[] = [
  12,
  ...Array.from({ length: 11 }, (_, i) => i + 1),
].map((hour) => ({ value: hour.toString(), label: hour.toString() }));

@customElement("hui-time-set-card-feature")
class HuiTimeSetCardFeature extends LitElement implements LovelaceCardFeature {
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntity;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, FrontendLocaleData>({
    transformer: ({ locale }) => locale,
  })
  private _locale?: FrontendLocaleData;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string>({
    transformer: ({ config }) => config.time_zone,
  })
  private _serverTimeZone?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _config?: TimeSetCardFeatureConfig;

  // The newest selection and the write that sent it, shown instead of the
  // entity's time until every write is confirmed, so reports from earlier
  // writes don't overwrite it
  @state() private _selection?: {
    entityId: string;
    time: TimeParts;
    writeId: number;
  };

  // Writes the entity hasn't reported back yet, oldest first
  private _unconfirmed: Write[] = [];

  private _nextWriteId = 0;

  // The entity and time last reported, to skip updates that don't change it
  private _reported?: string;

  private get _timeZone(): string | undefined {
    return this._locale && this._serverTimeZone
      ? resolveTimeZone(this._locale.time_zone, this._serverTimeZone)
      : undefined;
  }

  static getStubConfig(): TimeSetCardFeatureConfig {
    return {
      type: "time-set",
    };
  }

  public static async getConfigElement(): Promise<LovelaceCardFeatureEditor> {
    await import("../editor/config-elements/hui-time-set-card-feature-editor");

    return document.createElement("hui-time-set-card-feature-editor");
  }

  public setConfig(config: TimeSetCardFeatureConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }

    this._config = config;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    if (!changedProps.has("_stateObj") || !this._stateObj) {
      return;
    }

    const current = parseTime(this._stateObj, this._timeZone);
    const key = current ? timeKey(current) : undefined;
    const reported = `${this._stateObj.entity_id} ${key}`;

    if (reported === this._reported) {
      return;
    }

    this._reported = reported;

    if (!this._selection) {
      return;
    }

    // Home Assistant applies writes in order, so a report confirms the oldest
    // unconfirmed write with that time, and any written before it
    const index = key
      ? this._unconfirmed.findIndex((write) => write.key === key)
      : -1;

    this._unconfirmed = index === -1 ? [] : this._unconfirmed.slice(index + 1);

    // Once every write is confirmed, or the time changed elsewhere, show the
    // entity's time
    if (this._unconfirmed.length === 0) {
      this._selection = undefined;
    }
  }

  // Worked out from the current entity on each use, as the entity can change
  // after willUpdate when the card switches to another one
  private get _time(): TimeParts | undefined {
    if (!this._stateObj) {
      return undefined;
    }

    return this._selection?.entityId === this._stateObj.entity_id
      ? this._selection.time
      : parseTime(this._stateObj, this._timeZone);
  }

  private _useAmPm = memoizeOne(
    (locale: FrontendLocaleData, timeFormat?: TimeFormat) =>
      useAmPm(timeFormat ? { ...locale, time_format: timeFormat } : locale)
  );

  private _periodOptions = memoizeOne((language: string): SelectOption[] => {
    const formatter = new Intl.DateTimeFormat(language, {
      hour: "numeric",
      hourCycle: "h12",
    });

    const periodLabel = (hours: number, fallback: Period) =>
      formatter
        .formatToParts(new Date(2000, 0, 1, hours))
        .find((part) => part.type === "dayPeriod")?.value ?? fallback;

    return [
      { value: "AM", label: periodLabel(0, "AM") },
      { value: "PM", label: periodLabel(12, "PM") },
    ];
  });

  private _hourSelected(ev: HaDropdownSelectEvent): void {
    const hour = Number(ev.detail.item.value);

    if (
      !this._locale ||
      !this._useAmPm(this._locale, this._config?.time_format)
    ) {
      this._setTime({ hours: hour });

      return;
    }

    const isPm = (this._time?.hours ?? 0) >= 12;

    this._setTime({ hours: (hour % 12) + (isPm ? 12 : 0) });
  }

  private _minuteSelected(ev: HaDropdownSelectEvent): void {
    this._setTime({ minutes: Number(ev.detail.item.value) });
  }

  private _periodSelected(ev: HaDropdownSelectEvent<Period>): void {
    const hours = (this._time?.hours ?? 0) % 12;

    this._setTime({
      hours: ev.detail.item.value === "PM" ? hours + 12 : hours,
    });
  }

  private async _setTime(change: Partial<TimeParts>) {
    if (!this._stateObj) return;

    const stateObj = this._stateObj;
    const oldTime = this._time;

    const time: TimeParts = {
      hours: 0,
      minutes: 0,
      seconds: 0,
      ...oldTime,
      ...change,
    };

    if (
      oldTime &&
      time.hours === oldTime.hours &&
      time.minutes === oldTime.minutes
    ) {
      return;
    }

    const writeId = this._nextWriteId++;

    this._selection = { entityId: stateObj.entity_id, time, writeId };
    this._unconfirmed = [
      ...this._unconfirmed,
      { id: writeId, key: timeKey(time) },
    ];

    const domain = computeDomain(stateObj.entity_id);
    const value = `${pad(time.hours)}:${pad(time.minutes)}:${pad(time.seconds)}`;

    try {
      if (domain === "datetime") {
        const dateObj = toZonedDate(stateObj.state, this._timeZone);

        dateObj.setHours(time.hours, time.minutes, time.seconds);

        await setDateTimeValue(
          this._api.callService,
          stateObj.entity_id,
          new Date(dateObj.getTime())
        );
      } else if (domain === "input_datetime") {
        await setInputDateTimeValue(
          this._api.callService,
          stateObj.entity_id,
          value,
          stateObj.attributes.has_date
            ? stateObj.state.split(" ")[0]
            : undefined
        );
      } else {
        await setTimeValue(this._api.callService, stateObj.entity_id, value);
      }
    } catch {
      this._unconfirmed = this._unconfirmed.filter(
        (write) => write.id !== writeId
      );

      // When the write behind the shown selection fails, show the entity's
      // time again
      if (this._selection?.writeId === writeId) {
        this._selection = undefined;
      }
    }
  }

  protected render() {
    if (
      !this._config ||
      !this.context ||
      !this._stateObj ||
      !this._locale ||
      !supportsTimeSetCardFeatureFromState(this._stateObj)
    ) {
      return nothing;
    }

    const disabled = [UNAVAILABLE, UNKNOWN].includes(this._stateObj.state);
    const useAMPM = this._useAmPm(this._locale, this._config.time_format);
    const time = this._time;

    const hour = time
      ? (useAMPM ? time.hours % 12 || 12 : time.hours).toString()
      : undefined;

    return html`
      <ha-control-select-menu
        ?hide-label=${hour !== undefined}
        .label=${this._localize("ui.card.time.hour")}
        .value=${hour}
        .options=${useAMPM ? HOUR_OPTIONS_12 : HOUR_OPTIONS_24}
        .disabled=${disabled}
        @wa-select=${this._hourSelected}
      ></ha-control-select-menu>
      <span class="separator" aria-hidden="true">:</span>
      <ha-control-select-menu
        ?hide-label=${time !== undefined}
        .label=${this._localize("ui.card.time.minute")}
        .value=${time?.minutes.toString()}
        .options=${MINUTE_OPTIONS}
        .disabled=${disabled}
        @wa-select=${this._minuteSelected}
      ></ha-control-select-menu>
      ${
        useAMPM
          ? html`
              <ha-control-select-menu
                ?hide-label=${time !== undefined}
                .label=${this._localize("ui.card.time.period")}
                .value=${time ? (time.hours >= 12 ? "PM" : "AM") : undefined}
                .options=${this._periodOptions(this._locale.language)}
                .disabled=${disabled}
                @wa-select=${this._periodSelected}
              ></ha-control-select-menu>
            `
          : nothing
      }
    `;
  }

  static styles = [
    cardFeatureStyles,
    css`
      :host {
        display: flex;
        align-items: center;
        gap: var(--ha-space-1);
        /* Times read hour first in every language, like ha-base-time-input */
        direction: ltr;
      }
      ha-control-select-menu {
        flex: 1;
        min-width: 0;
        /* Leave room for "12" or "PM" when the card is narrow */
        --control-select-menu-padding: 6px var(--ha-space-1);
      }
      .separator {
        color: var(--secondary-text-color);
        font-size: var(--ha-font-size-l);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-time-set-card-feature": HuiTimeSetCardFeature;
  }
}
