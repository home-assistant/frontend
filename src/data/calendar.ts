import type { Connection, HassEntityStates } from "home-assistant-js-websocket";
import {
  computeCssColor,
  isValidColorString,
  resolveThemeColor,
} from "../common/color/compute-color";
import { getColorByIndex } from "../common/color/colors";
import { getContrastedColorHex, isOpaqueColor } from "../common/color/rgb";
import { computeDomain } from "../common/entity/compute_domain";
import { isDate, isDateOrDateTime } from "../common/string/is_date";
import type { HomeAssistant, HomeAssistantFormatters } from "../types";
import { UNAVAILABLE } from "./entity/entity";
import type { EntityRegistryEntry } from "./entity/entity_registry";

export interface Calendar {
  entity_id: string;
  name?: string;
  backgroundColor?: string;
  textColor?: string;
}

/** Object used to render a calendar event in fullcalendar. */
export interface CalendarEvent {
  title: string;
  start: string;
  end?: string;
  color?: string;
  contrastColor?: string;
  className?: string;
  calendar: string;
  eventData: CalendarEventData;
  [key: string]: any;
}

/** Data returned from the core APIs. */
export interface CalendarEventData {
  uid?: string;
  recurrence_id?: string;
  summary: string;
  dtstart: string;
  dtend: string;
  rrule?: string;
  description?: string;
  location?: string;
  // No status means none was reported, which is not the same as confirmed
  status?: "confirmed" | "tentative";
}

export interface CalendarEventMutableParams {
  summary: string;
  dtstart: string;
  dtend: string;
  rrule?: string;
  description?: string;
  location?: string;
}

// The scope of a delete/update for a recurring event
export enum RecurrenceRange {
  THISEVENT = "",
  THISANDFUTURE = "THISANDFUTURE",
}

export enum CalendarEntityFeature {
  CREATE_EVENT = 1,
  DELETE_EVENT = 2,
  UPDATE_EVENT = 4,
}

/** Type for date values that can come from REST API or subscription */
type CalendarDateValue = string | { dateTime: string } | { date: string };

export const fetchCalendarEvents = async (
  hass: HomeAssistant,
  start: Date,
  end: Date,
  calendars: Calendar[]
): Promise<{ events: CalendarEvent[]; errors: string[] }> => {
  const params = encodeURI(
    `?start=${start.toISOString()}&end=${end.toISOString()}`
  );

  const calEvents: CalendarEvent[] = [];
  const errors: string[] = [];
  const promises: Promise<CalendarEventApiData[]>[] = [];

  calendars.forEach((cal) => {
    promises.push(
      hass.callApi<CalendarEventApiData[]>(
        "GET",
        `calendars/${cal.entity_id}${params}`
      )
    );
  });

  for (const [idx, promise] of promises.entries()) {
    let result: CalendarEventApiData[];
    try {
      // eslint-disable-next-line no-await-in-loop
      result = await promise;
    } catch (_err) {
      errors.push(calendars[idx].entity_id);
      continue;
    }
    const cal = calendars[idx];
    result.forEach((ev) => {
      const normalized = normalizeSubscriptionEventData(ev, cal);
      if (normalized) {
        calEvents.push(normalized);
      }
    });
  }

  return { events: calEvents, errors };
};

export const getCalendarColors = (
  color: string | null | undefined,
  index: number,
  computedStyles: CSSStyleDeclaration
): { backgroundColor: string; textColor?: string } => {
  // Fall back to a color by index when the entity has none set
  const resolved =
    color && isValidColorString(color)
      ? color
      : getColorByIndex(index, computedStyles);
  // A theme color stays a CSS variable in the background, so the text color
  // comes from what that variable holds for this element.
  const background = resolveThemeColor(resolved, computedStyles);
  return {
    backgroundColor: computeCssColor(resolved),
    // A background we cannot measure keeps the color fullcalendar picks itself
    textColor: isOpaqueColor(background)
      ? getContrastedColorHex(background)
      : undefined,
  };
};

export const getCalendars = (
  states: HassEntityStates,
  formatEntityName: HomeAssistantFormatters["formatEntityName"],
  element: Element,
  entityRegistry: EntityRegistryEntry[]
): Calendar[] => {
  const computedStyles = getComputedStyle(element);
  const entries = new Map(
    entityRegistry.map((entry) => [entry.entity_id, entry])
  );
  return Object.keys(states)
    .filter(
      (eid) =>
        computeDomain(eid) === "calendar" &&
        states[eid].state !== UNAVAILABLE &&
        !entries.get(eid)?.hidden_by
    )
    .sort()
    .map((eid, idx) => {
      const stateObj = states[eid];
      const entityColor = entries.get(eid)?.options?.calendar?.color;
      return {
        ...stateObj,
        name: formatEntityName(stateObj),
        ...getCalendarColors(entityColor, idx, computedStyles),
      };
    });
};

export const createCalendarEvent = (
  callWS: HomeAssistant["callWS"],
  entityId: string,
  event: CalendarEventMutableParams
) =>
  callWS<undefined>({
    type: "calendar/event/create",
    entity_id: entityId,
    event: event,
  });

export const updateCalendarEvent = (
  callWS: HomeAssistant["callWS"],
  entityId: string,
  uid: string,
  event: CalendarEventMutableParams,
  recurrence_id?: string,
  recurrence_range?: RecurrenceRange
) =>
  callWS<undefined>({
    type: "calendar/event/update",
    entity_id: entityId,
    uid,
    recurrence_id,
    recurrence_range,
    event,
  });

export const deleteCalendarEvent = (
  callWS: HomeAssistant["callWS"],
  entityId: string,
  uid: string,
  recurrence_id?: string,
  recurrence_range?: RecurrenceRange
) =>
  callWS<undefined>({
    type: "calendar/event/delete",
    entity_id: entityId,
    uid,
    recurrence_id,
    recurrence_range,
  });

/**
 * Calendar event data from both REST API and WebSocket subscription.
 * Both APIs use the same data format.
 */
export interface CalendarEventApiData {
  summary: string;
  start: CalendarDateValue;
  end: CalendarDateValue;
  description?: string | null;
  location?: string | null;
  uid?: string | null;
  recurrence_id?: string | null;
  rrule?: string | null;
  status?: "confirmed" | "tentative" | null;
  all_day?: boolean;
}

export interface CalendarEventSubscription {
  events: CalendarEventApiData[] | null;
}

export const subscribeCalendarEvents = (
  connection: Connection,
  entity_id: string,
  start: Date,
  end: Date,
  callback: (update: CalendarEventSubscription) => void
) =>
  connection.subscribeMessage<CalendarEventSubscription>(callback, {
    type: "calendar/event/subscribe",
    entity_id,
    start: start.toISOString(),
    end: end.toISOString(),
  });

const getCalendarDate = (dateObj: CalendarDateValue): string | undefined => {
  if (typeof dateObj === "string") {
    return dateObj;
  }

  if ("dateTime" in dateObj) {
    return dateObj.dateTime;
  }

  if ("date" in dateObj) {
    return dateObj.date;
  }

  return undefined;
};

/**
 * Normalize calendar event data from API format to internal format.
 * Handles both REST API format (with dateTime/date objects) and subscription format (strings).
 * Converts to internal format with { dtstart, dtend, ... }
 */
export const normalizeSubscriptionEventData = (
  eventData: CalendarEventApiData,
  calendar: Calendar
): CalendarEvent | null => {
  const eventStart = getCalendarDate(eventData.start);
  const eventEnd = getCalendarDate(eventData.end);

  if (!eventStart || !eventEnd) {
    return null;
  }

  const normalizedEventData: CalendarEventData = {
    summary: eventData.summary,
    dtstart: eventStart,
    dtend: eventEnd,
    description: eventData.description ?? undefined,
    location: eventData.location ?? undefined,
    uid: eventData.uid ?? undefined,
    recurrence_id: eventData.recurrence_id ?? undefined,
    rrule: eventData.rrule ?? undefined,
    status: eventData.status ?? undefined,
  };

  return {
    start: eventStart,
    end: eventEnd,
    title: eventData.summary,
    color: calendar.backgroundColor,
    // FullCalendar reads undefined as the text "undefined", and empty as unset
    contrastColor: calendar.textColor ?? "",
    // Only a tentative event is drawn differently. A confirmed event and one
    // without a status look the same, as most integrations report none.
    className: eventData.status === "tentative" ? "tentative" : undefined,
    calendar: calendar.entity_id,
    eventData: normalizedEventData,
  };
};

// An all-day end is a date and exclusive, a timed end a date and time
const endsAfter = (start: string, end: string): boolean =>
  isDate(start)
    ? isDate(end) && end > start
    : !isDate(end) && new Date(end) > new Date(start);

/**
 * The new event an add event link fills in. A start that isn't valid is left
 * out, and so is an end that isn't valid, isn't the same kind as the start (a
 * date or a date and time) or isn't after it, so the editor uses its defaults.
 * A rule loses an RRULE: prefix, so the rule shown is the rule saved.
 */
export const calendarEventFromQueryParams = ({
  summary,
  start,
  end,
  description,
  location,
  rrule,
}: {
  summary?: string;
  start?: string;
  end?: string;
  description?: string;
  location?: string;
  rrule?: string;
}): Partial<CalendarEventMutableParams> => {
  const dtstart = start && isDateOrDateTime(start) ? start : undefined;
  return {
    summary,
    dtstart,
    dtend:
      dtstart && end && isDateOrDateTime(end) && endsAfter(dtstart, end)
        ? end
        : undefined,
    rrule: rrule?.replace(/^RRULE:/i, ""),
    description,
    location,
  };
};
