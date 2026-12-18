import { TZDate } from "@date-fns/tz";
import type { HassEntityState } from "home-assistant-js-websocket";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { UNAVAILABLE, UNKNOWN } from "../../../../data/entity/entity";

export interface TimeParts {
  hours: number;
  minutes: number;
  seconds: number;
}

// Each write has its own id, as the same time can be sent more than once
export interface TimeWrite {
  id: number;
  entityId: string;
  key: string;
}

const TIME_REGEX = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/;

// A datetime is shown in the time zone picked in the user's profile, like the
// tile's state, so the time is read and changed in that time zone too.
export const toZonedDate = (value: string, timeZone?: string): Date => {
  const date = new Date(value);

  if (!timeZone) {
    return date;
  }

  const zoned = new TZDate(date, timeZone);

  // TZDate is invalid where Intl lacks "longOffset": Chrome and Edge before 95,
  // Samsung before 17. Safari (15.4) and Firefox (91) have it at their [legacy]
  // floors. Remove when the [legacy] floors are Chrome 95, Edge 95 and
  // Samsung 17.
  return isNaN(zoned.getHours()) ? date : zoned;
};

export const parseTime = (
  stateObj: HassEntityState,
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

// Seconds are kept as they are, so a time is matched on hours and minutes
export const timeKey = (time: TimeParts) => `${time.hours}:${time.minutes}`;

// The writes still waiting after an entity reports a time. Writes to another
// entity are dropped, as the card has switched away from it. Home Assistant
// applies writes in order, so a report confirms the oldest waiting write with
// that time and any written before it. A time no write sent means it changed
// elsewhere, which leaves nothing waiting.
export const confirmTimeWrites = (
  unconfirmed: readonly TimeWrite[],
  entityId: string,
  key: string | undefined
): TimeWrite[] => {
  const pending = unconfirmed.filter((write) => write.entityId === entityId);
  const index =
    key === undefined ? -1 : pending.findIndex((write) => write.key === key);

  return index === -1 ? [] : pending.slice(index + 1);
};
