import { TZDate } from "@date-fns/tz";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import { ensureArray } from "../common/array/ensure-array";
import { createDurationData } from "../common/datetime/create_duration_data";
import { durationDataToSeconds } from "../common/datetime/duration_to_seconds";
import {
  formatDurationDigital,
  formatDurationLong,
  formatNumericDuration,
} from "../common/datetime/format_duration";
import {
  formatTime,
  formatTimeWithSeconds,
} from "../common/datetime/format_time";
import { normalizeDuration } from "../common/datetime/normalize_duration";
import { sortWeekdays } from "../common/datetime/sort_weekdays";
import { computeAttributeNameDisplay } from "../common/entity/compute_attribute_display";
import { isValidEntityId } from "../common/entity/valid_entity_id";
import {
  formatListWithAnds,
  formatListWithOrs,
} from "../common/string/format-list";
import { hasTemplate } from "../common/string/has-template";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../types";
import type {
  Condition,
  ForDict,
  LegacyCondition,
  LegacyTrigger,
  Trigger,
} from "./automation";
import { getConditionDomain, getConditionObjectId } from "./condition";
import type {
  DeviceCondition,
  DeviceTrigger,
} from "./device/device_automation";
import {
  localizeDeviceAutomationCondition,
  localizeDeviceAutomationTrigger,
} from "./device/device_automation";
import type { EntityRegistryEntry } from "./entity/entity_registry";
import type { FrontendLocaleData } from "./translation";
import { getTriggerDomain, getTriggerObjectId, isTriggerList } from "./trigger";

const triggerTranslationBaseKey =
  "ui.panel.config.automation.editor.triggers.type";
const conditionsTranslationBaseKey =
  "ui.panel.config.automation.editor.conditions.type";

export const describeDuration = (
  locale: FrontendLocaleData,
  forTime: number | string | ForDict
) => {
  let duration: string | null;
  if (typeof forTime === "number") {
    // Split up like a dict, so durations under a minute keep their unit
    const normalized = normalizeDuration(
      { seconds: forTime },
      { enableDay: false, enableSecond: true, enableMillisecond: false }
    );
    duration = formatNumericDuration(locale, normalized.duration);
    if (duration && normalized.negative) {
      duration = `-${duration}`;
    }
  } else if (typeof forTime === "string") {
    duration = forTime;
  } else {
    duration = formatNumericDuration(locale, forTime);
  }
  return duration;
};

const localizeTimeString = (
  time: string,
  locale: FrontendLocaleData,
  config: HassConfig
) => {
  const chunks = time.split(":");
  if (chunks.length < 2 || chunks.length > 3) {
    return time;
  }
  try {
    const hours = Number(chunks[0]);
    const minutes = Number(chunks[1]);
    const seconds = chunks.length > 2 ? Number(chunks[2]) : 0;
    // Create date in the server timezone so formatTime converts correctly
    // when the user's browser timezone differs from the HA server timezone.
    const now = new Date();
    const dt = new TZDate(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours,
      minutes,
      seconds,
      config.time_zone
    );
    if (chunks.length === 2 || seconds === 0) {
      return formatTime(dt, locale, config);
    }
    return formatTimeWithSeconds(dt, locale, config);
  } catch {
    return time;
  }
};

// Seconds since midnight for a literal `HH:MM(:SS)` time, undefined for
// anything else (entity ids contain a dot, and malformed input is ignored).
const literalTimeToSeconds = (value: unknown): number | undefined => {
  if (typeof value !== "string" || value.includes(".")) {
    return undefined;
  }
  const chunks = value.split(":");
  if (chunks.length < 2 || chunks.length > 3) {
    return undefined;
  }
  const hours = Number(chunks[0]);
  const minutes = Number(chunks[1]);
  const seconds = chunks.length > 2 ? Number(chunks[2]) : 0;
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds)
  ) {
    return undefined;
  }
  return hours * 3600 + minutes * 60 + seconds;
};

const numericThresholdSuffix = (config: {
  above?: number | string;
  below?: number | string;
}): "above" | "below" | "above_below" | undefined => {
  if (config.above !== undefined && config.below !== undefined) {
    return "above_below";
  }
  if (config.above !== undefined) {
    return "above";
  }
  if (config.below !== undefined) {
    return "below";
  }
  return undefined;
};

export type DescribeHass = Pick<
  HomeAssistant,
  | "localize"
  | "locale"
  | "states"
  | "entities"
  | "config"
  | "formatEntityName"
  | "formatEntityState"
  | "formatEntityAttributeValue"
>;

export const describeHassFromContexts = memoizeOne(
  (
    i18n: HomeAssistantInternationalization,
    states: HomeAssistant["states"],
    entities: HomeAssistant["entities"],
    config: HomeAssistantConfig,
    formatters: HomeAssistantFormatters
  ): DescribeHass => ({
    localize: i18n.localize,
    locale: i18n.locale,
    states,
    entities,
    config: config.config,
    formatEntityName: formatters.formatEntityName,
    formatEntityState: formatters.formatEntityState,
    formatEntityAttributeValue: formatters.formatEntityAttributeValue,
  })
);

const formatNumericLimitValue = (
  hass: DescribeHass,
  value?: number | string
) => {
  if (typeof value !== "string" || !isValidEntityId(value)) {
    return value;
  }

  return hass.states[value]
    ? hass.formatEntityName(hass.states[value]) || value
    : value;
};

export interface DescribeOptions {
  // Skip the user defined alias and describe the underlying config.
  ignoreAlias?: boolean;
}

export const describeTrigger = (
  trigger: Trigger,
  hass: DescribeHass,
  entityRegistry: EntityRegistryEntry[],
  options?: DescribeOptions
): string => {
  try {
    const description = tryDescribeTrigger(
      trigger,
      hass,
      entityRegistry,
      options
    );
    if (typeof description !== "string") {
      throw new Error(String(description));
    }
    return description;
  } catch (error: any) {
    // eslint-disable-next-line no-console
    console.error(error);

    return hass.localize(
      "ui.panel.config.automation.editor.triggers.describe_error",
      { error: error?.message || String(error) }
    );
  }
};

const tryDescribeTrigger = (
  trigger: Trigger,
  hass: DescribeHass,
  entityRegistry: EntityRegistryEntry[],
  options?: DescribeOptions
) => {
  if (isTriggerList(trigger)) {
    const triggers = ensureArray(trigger.triggers);

    if (!triggers || triggers.length === 0) {
      return hass.localize(
        `${triggerTranslationBaseKey}.list.description.no_trigger`
      );
    }
    const count = triggers.length;
    return hass.localize(`${triggerTranslationBaseKey}.list.description.full`, {
      count: count,
    });
  }

  if (trigger.alias && !options?.ignoreAlias) {
    return trigger.alias;
  }

  const description = describeLegacyTrigger(
    trigger as LegacyTrigger,
    hass,
    entityRegistry
  );

  if (description) {
    return description;
  }

  const triggerType = trigger.trigger;

  const domain = getTriggerDomain(trigger.trigger);
  const type = getTriggerObjectId(trigger.trigger);

  return (
    hass.localize(`component.${domain}.triggers.${type}.name`) ||
    hass.localize(
      `ui.panel.config.automation.editor.triggers.type.${triggerType as LegacyTrigger["trigger"]}.label`
    ) ||
    hass.localize(`ui.panel.config.automation.editor.triggers.unknown_trigger`)
  );
};

const describeLegacyTrigger = (
  trigger: LegacyTrigger,
  hass: DescribeHass,
  entityRegistry: EntityRegistryEntry[]
) => {
  // Event Trigger
  if (trigger.trigger === "event" && trigger.event_type) {
    const eventTypes: string[] = [];

    if (Array.isArray(trigger.event_type)) {
      for (const state of trigger.event_type.values()) {
        eventTypes.push(state);
      }
    } else {
      eventTypes.push(trigger.event_type);
    }

    const eventTypesString = formatListWithOrs(hass.locale, eventTypes);
    return hass.localize(
      `${triggerTranslationBaseKey}.event.description.full`,
      { eventTypes: eventTypesString }
    );
  }

  // Home Assistant Trigger
  if (trigger.trigger === "homeassistant" && trigger.event) {
    return hass.localize(
      trigger.event === "start"
        ? `${triggerTranslationBaseKey}.homeassistant.description.started`
        : `${triggerTranslationBaseKey}.homeassistant.description.shutdown`
    );
  }

  // Numeric State Trigger
  if (trigger.trigger === "numeric_state") {
    const stateObj = Array.isArray(trigger.entity_id)
      ? hass.states[trigger.entity_id[0]]
      : (hass.states[trigger.entity_id] as HassEntityState | undefined);

    const attribute = trigger.attribute
      ? stateObj
        ? computeAttributeNameDisplay(
            hass.localize,
            stateObj,
            hass.entities,
            trigger.attribute
          )
        : trigger.attribute
      : undefined;

    const duration =
      (trigger.for && describeDuration(hass.locale, trigger.for)) || undefined;

    const suffix = numericThresholdSuffix(trigger);
    if (!suffix) {
      return hass.localize(`${triggerTranslationBaseKey}.numeric_state.label`);
    }
    return hass.localize(
      `${triggerTranslationBaseKey}.numeric_state.description.crossed_${suffix}`,
      {
        attribute: attribute,
        above: formatNumericLimitValue(hass, trigger.above),
        below: formatNumericLimitValue(hass, trigger.below),
        duration: duration,
      }
    );
  }

  // State Trigger
  if (trigger.trigger === "state") {
    const entityArray: string[] = ensureArray(trigger.entity_id);

    const stateObj = hass.states[entityArray?.[0]] as
      HassEntityState | undefined;

    let attribute = "";
    if (trigger.attribute) {
      attribute = stateObj
        ? computeAttributeNameDisplay(
            hass.localize,
            stateObj,
            hass.entities,
            trigger.attribute
          )
        : trigger.attribute;
    }

    let fromChoice = "other";
    let fromString = "";
    const fromNegated = trigger.not_from !== undefined;
    const fromValue = fromNegated ? trigger.not_from : trigger.from;
    if (fromValue !== undefined) {
      if (fromValue === null) {
        if (!trigger.attribute) {
          fromChoice = "null";
        }
      } else {
        const fromArray = ensureArray(fromValue);

        const from: string[] = [];
        for (const state of fromArray) {
          from.push(
            stateObj
              ? trigger.attribute
                ? hass
                    .formatEntityAttributeValue(
                      stateObj,
                      trigger.attribute,
                      state
                    )
                    .toString()
                : hass.formatEntityState(stateObj, state)
              : state
          );
        }
        if (from.length !== 0) {
          fromString = fromNegated
            ? formatListWithAnds(hass.locale, from)
            : formatListWithOrs(hass.locale, from);
          fromChoice = fromNegated ? "fromNotUsed" : "fromUsed";
        }
      }
    }

    let toChoice = "other";
    let toString = "";
    const toNegated = trigger.not_to !== undefined;
    const toValue = toNegated ? trigger.not_to : trigger.to;
    if (toValue !== undefined) {
      if (toValue === null) {
        if (!trigger.attribute) {
          toChoice = "null";
        }
      } else {
        const toArray = ensureArray(toValue);

        const to: string[] = [];
        for (const state of toArray) {
          to.push(
            stateObj
              ? trigger.attribute
                ? hass
                    .formatEntityAttributeValue(
                      stateObj,
                      trigger.attribute,
                      state
                    )
                    .toString()
                : hass.formatEntityState(stateObj, state).toString()
              : state
          );
        }
        if (to.length !== 0) {
          toString = toNegated
            ? formatListWithAnds(hass.locale, to)
            : formatListWithOrs(hass.locale, to);
          toChoice = toNegated ? "toNotUsed" : "toUsed";
        }
      }
    }

    if (
      !trigger.attribute &&
      trigger.from === undefined &&
      trigger.not_from === undefined &&
      trigger.to === undefined &&
      trigger.not_to === undefined
    ) {
      toChoice = "special";
    }

    let duration = "";
    if (trigger.for) {
      duration = describeDuration(hass.locale, trigger.for) ?? "";
    }

    return hass.localize(
      `${triggerTranslationBaseKey}.state.description.changed`,
      {
        hasAttribute: attribute !== "" ? "true" : "false",
        attribute: attribute,
        anyChange: toChoice === "special" ? "true" : "false",
        fromChoice: fromChoice,
        fromString: fromString,
        toChoice: toChoice,
        toString: toString,
        hasDuration: duration !== "" ? "true" : "false",
        duration: duration,
      }
    );
  }

  // Sun Trigger
  if (trigger.trigger === "sun" && trigger.event) {
    const duration = formatSunOffset(hass, trigger.offset);

    return hass.localize(
      trigger.event === "sunset"
        ? `${triggerTranslationBaseKey}.sun.description.sets`
        : `${triggerTranslationBaseKey}.sun.description.rises`,
      { hasDuration: duration !== "" ? "true" : "false", duration: duration }
    );
  }

  // Tag Trigger
  if (trigger.trigger === "tag") {
    const entity = Object.values(hass.states).find(
      (state) =>
        state.entity_id.startsWith("tag.") &&
        state.attributes.tag_id === trigger.tag_id
    );
    return entity
      ? hass.localize(
          `${triggerTranslationBaseKey}.tag.description.known_tag`,
          { tag_name: hass.formatEntityName(entity) }
        )
      : hass.localize(`${triggerTranslationBaseKey}.tag.description.full`);
  }

  // Time Trigger
  if (trigger.trigger === "time" && trigger.at) {
    const result = ensureArray(trigger.at).map((at) => {
      if (typeof at === "string") {
        if (isValidEntityId(at)) {
          return `entity ${hass.states[at] ? hass.formatEntityName(hass.states[at]) : at}`;
        }
        return localizeTimeString(at, hass.locale, hass.config);
      }
      const entityStr = `entity ${hass.states[at.entity_id] ? hass.formatEntityName(hass.states[at.entity_id]) : at.entity_id}`;
      const offsetStr = at.offset
        ? " " +
          hass.localize(`${triggerTranslationBaseKey}.time.offset_by`, {
            offset: describeDuration(hass.locale, at.offset),
          })
        : "";
      return `${entityStr}${offsetStr}`;
    });

    // Handle weekday information if present
    let weekdays: string[] = [];
    if (trigger.weekday) {
      const weekdayArray = sortWeekdays(
        hass.locale,
        ensureArray(trigger.weekday)
      );
      if (weekdayArray.length > 0) {
        weekdays = weekdayArray.map((day) =>
          hass.localize(
            `ui.panel.config.automation.editor.triggers.type.time.weekdays.${day}` as any
          )
        );
      }
    }

    return hass.localize(`${triggerTranslationBaseKey}.time.description.full`, {
      time: formatListWithOrs(hass.locale, result),
      hasWeekdays: weekdays.length > 0 ? "true" : "false",
      weekdays: formatListWithOrs(hass.locale, weekdays),
    });
  }

  // Time Pattern Trigger
  if (trigger.trigger === "time_pattern") {
    // 0 is a value, e.g. `minutes: 0` in YAML for every hour on the hour
    const isUnset = (value?: number | string) => value == null || value === "";
    if (
      isUnset(trigger.seconds) &&
      isUnset(trigger.minutes) &&
      isUnset(trigger.hours)
    ) {
      return hass.localize(
        `${triggerTranslationBaseKey}.time_pattern.description.initial`
      );
    }

    const invalidParts: ("seconds" | "minutes" | "hours")[] = [];

    let secondsChoice: "every" | "every_interval" | "on_the_xth" | "other" =
      "other";
    let minutesChoice:
      "every" | "every_interval" | "on_the_xth" | "other" | "has_seconds" =
      "other";
    let hoursChoice:
      | "every"
      | "every_interval"
      | "on_the_xth"
      | "other"
      | "has_seconds_or_minutes";

    let seconds = 0;
    let minutes = 0;
    let hours = 0;

    if (trigger.seconds !== undefined) {
      const seconds_all = trigger.seconds === "*";
      const seconds_interval =
        typeof trigger.seconds === "string" && trigger.seconds.startsWith("/");
      seconds = seconds_all
        ? 0
        : typeof trigger.seconds === "number"
          ? trigger.seconds
          : seconds_interval
            ? parseInt(trigger.seconds.substring(1))
            : parseInt(trigger.seconds);

      if (
        isNaN(seconds) ||
        seconds > 59 ||
        seconds < 0 ||
        (seconds_interval && seconds === 0)
      ) {
        invalidParts.push("seconds");
      }

      if (seconds_all || (seconds_interval && seconds === 1)) {
        secondsChoice = "every";
      } else if (seconds_interval) {
        secondsChoice = "every_interval";
      } else {
        secondsChoice = "on_the_xth";
      }
    }
    if (trigger.minutes !== undefined) {
      const minutes_all = trigger.minutes === "*";
      const minutes_interval =
        typeof trigger.minutes === "string" && trigger.minutes.startsWith("/");
      minutes = minutes_all
        ? 0
        : typeof trigger.minutes === "number"
          ? trigger.minutes
          : minutes_interval
            ? parseInt(trigger.minutes.substring(1))
            : parseInt(trigger.minutes);

      if (
        isNaN(minutes) ||
        minutes > 59 ||
        minutes < 0 ||
        (minutes_interval && minutes === 0)
      ) {
        invalidParts.push("minutes");
      }

      if (minutes_all || (minutes_interval && minutes === 1)) {
        minutesChoice = "every";
      } else if (minutes_interval) {
        minutesChoice = "every_interval";
      } else {
        minutesChoice =
          trigger.seconds !== undefined ? "has_seconds" : "on_the_xth";
      }
    } else if (trigger.seconds !== undefined) {
      if (trigger.hours !== undefined) {
        minutes = 0;
        minutesChoice = "has_seconds";
      } else {
        minutesChoice = "every";
      }
    }
    if (trigger.hours !== undefined) {
      const hours_all = trigger.hours === "*";
      const hours_interval =
        typeof trigger.hours === "string" && trigger.hours.startsWith("/");
      hours = hours_all
        ? 0
        : typeof trigger.hours === "number"
          ? trigger.hours
          : hours_interval
            ? parseInt(trigger.hours.substring(1))
            : parseInt(trigger.hours);

      if (
        isNaN(hours) ||
        hours > 23 ||
        hours < 0 ||
        (hours_interval && hours === 0)
      ) {
        invalidParts.push("hours");
      }

      if (hours_all || (hours_interval && hours === 1)) {
        hoursChoice = "every";
      } else if (hours_interval) {
        hoursChoice = "every_interval";
      } else {
        hoursChoice =
          trigger.seconds !== undefined || trigger.minutes !== undefined
            ? "has_seconds_or_minutes"
            : "on_the_xth";
      }
    } else {
      hoursChoice = "every";
    }

    if (invalidParts.length !== 0) {
      return hass.localize(
        `${triggerTranslationBaseKey}.time_pattern.description.invalid`,
        {
          parts: formatListWithAnds(
            hass.locale,
            invalidParts.map((invalidPart) =>
              hass.localize(
                `${triggerTranslationBaseKey}.time_pattern.${invalidPart}`
              )
            )
          ),
        }
      );
    }

    return hass.localize(
      `${triggerTranslationBaseKey}.time_pattern.description.full`,
      {
        secondsChoice: secondsChoice,
        minutesChoice: minutesChoice,
        hoursChoice: hoursChoice,
        seconds: seconds,
        minutes: minutes,
        hours: hours,
        secondsWithOrdinal: hass.localize(
          `${triggerTranslationBaseKey}.time_pattern.description.ordinal`,
          {
            part: seconds,
          }
        ),
        minutesWithOrdinal: hass.localize(
          `${triggerTranslationBaseKey}.time_pattern.description.ordinal`,
          {
            part: minutes,
          }
        ),
        hoursWithOrdinal: hass.localize(
          `${triggerTranslationBaseKey}.time_pattern.description.ordinal`,
          {
            part: hours,
          }
        ),
      }
    );
  }

  // Zone Trigger
  if (trigger.trigger === "zone" && trigger.entity_id && trigger.zone) {
    const entities: string[] = [];
    const zones: string[] = [];

    const states = hass.states;

    if (Array.isArray(trigger.entity_id)) {
      for (const entity of trigger.entity_id.values()) {
        if (states[entity]) {
          entities.push(hass.formatEntityName(states[entity]) || entity);
        }
      }
    } else {
      entities.push(
        states[trigger.entity_id]
          ? hass.formatEntityName(states[trigger.entity_id])
          : trigger.entity_id
      );
    }

    if (Array.isArray(trigger.zone)) {
      for (const zone of trigger.zone.values()) {
        if (states[zone]) {
          zones.push(hass.formatEntityName(states[zone]) || zone);
        }
      }
    } else {
      zones.push(
        states[trigger.zone]
          ? hass.formatEntityName(states[trigger.zone])
          : trigger.zone
      );
    }

    return hass.localize(`${triggerTranslationBaseKey}.zone.description.full`, {
      entity: formatListWithOrs(hass.locale, entities),
      event: trigger.event.toString(),
      zone: formatListWithOrs(hass.locale, zones),
      numberOfZones: zones.length,
    });
  }

  // Geo Location Trigger
  if (trigger.trigger === "geo_location" && trigger.source && trigger.zone) {
    const sources: string[] = [];
    const zones: string[] = [];
    const states = hass.states;

    if (Array.isArray(trigger.source)) {
      for (const source of trigger.source.values()) {
        sources.push(source);
      }
    } else {
      sources.push(trigger.source);
    }

    if (Array.isArray(trigger.zone)) {
      for (const zone of trigger.zone.values()) {
        if (states[zone]) {
          zones.push(hass.formatEntityName(states[zone]) || zone);
        }
      }
    } else {
      zones.push(
        states[trigger.zone]
          ? hass.formatEntityName(states[trigger.zone])
          : trigger.zone
      );
    }

    return hass.localize(
      `${triggerTranslationBaseKey}.geo_location.description.full`,
      {
        source: formatListWithOrs(hass.locale, sources),
        event: trigger.event.toString(),
        zone: formatListWithOrs(hass.locale, zones),
        numberOfZones: zones.length,
      }
    );
  }

  // MQTT Trigger
  if (trigger.trigger === "mqtt") {
    return hass.localize(`${triggerTranslationBaseKey}.mqtt.description.full`);
  }

  // Template Trigger
  if (trigger.trigger === "template") {
    let duration = "";
    if (trigger.for) {
      duration = describeDuration(hass.locale, trigger.for) ?? "";
    }

    return hass.localize(
      `${triggerTranslationBaseKey}.template.description.full`,
      { hasDuration: duration !== "" ? "true" : "false", duration: duration }
    );
  }

  // Webhook Trigger
  if (trigger.trigger === "webhook") {
    return hass.localize(
      `${triggerTranslationBaseKey}.webhook.description.full`
    );
  }

  // Conversation Trigger
  if (trigger.trigger === "conversation") {
    if (!trigger.command || !trigger.command.length) {
      return hass.localize(
        `${triggerTranslationBaseKey}.conversation.description.empty`
      );
    }

    const commands = ensureArray(trigger.command);

    if (commands.length === 1) {
      return hass.localize(
        `${triggerTranslationBaseKey}.conversation.description.single`,
        {
          sentence: commands[0],
        }
      );
    }
    return hass.localize(
      `${triggerTranslationBaseKey}.conversation.description.multiple`,
      {
        sentence: commands[0],
        count: commands.length - 1,
      }
    );
  }

  // Persistent Notification Trigger
  if (trigger.trigger === "persistent_notification") {
    return hass.localize(
      `${triggerTranslationBaseKey}.persistent_notification.description.full`
    );
  }

  // Device Trigger
  if (trigger.trigger === "device" && trigger.device_id) {
    const config = trigger as DeviceTrigger;
    const localized = localizeDeviceAutomationTrigger(
      hass.localize,
      hass.states,
      hass.formatEntityName,
      entityRegistry,
      config
    );
    if (localized) {
      return localized;
    }
    const stateObj = hass.states[config.entity_id as string] as
      HassEntityState | undefined;
    return `${stateObj ? hass.formatEntityName(stateObj) : config.entity_id} ${
      config.type
    }`;
  }

  // Calendar Trigger
  if (trigger.trigger === "calendar") {
    const calendarEntity = hass.states[trigger.entity_id]
      ? hass.formatEntityName(hass.states[trigger.entity_id])
      : trigger.entity_id;

    let offsetChoice = "other";
    let offset = "";
    const duration = createDurationData(trigger.offset);
    if (duration) {
      const normalized = normalizeDuration(duration, {
        enableDay: true,
        enableSecond: true,
        enableMillisecond: true,
      });
      offset = formatDurationLong(hass.locale, normalized.duration);
      if (offset) {
        offsetChoice = normalized.negative ? "before" : "after";
      }
    }

    return hass.localize(
      `${triggerTranslationBaseKey}.calendar.description.full`,
      {
        eventChoice: trigger.event,
        offsetChoice: offsetChoice,
        offset: offset,
        hasCalendar: trigger.entity_id ? "true" : "false",
        calendar: calendarEntity,
      }
    );
  }
  return undefined;
};

const formatSunOffset = (
  hass: DescribeHass,
  offset?: number | string | ForDict
): string => {
  if (!offset) {
    return "";
  }
  if (typeof offset === "string") {
    return offset;
  }
  const duration = typeof offset === "number" ? { seconds: offset } : offset;
  if (!durationDataToSeconds(duration)) {
    return "";
  }
  try {
    const normalized = normalizeDuration(duration, {
      enableDay: false,
      enableSecond: true,
      enableMillisecond: true,
    });
    const formatted = formatDurationDigital(hass.locale, normalized.duration);
    return `${normalized.negative ? "-" : "+"}${formatted}`;
  } catch (_e) {
    return JSON.stringify(offset);
  }
};

export const describeCondition = (
  condition: Condition,
  hass: DescribeHass,
  entityRegistry: EntityRegistryEntry[],
  options?: DescribeOptions
): string => {
  try {
    const description = tryDescribeCondition(
      condition,
      hass,
      entityRegistry,
      options
    );
    if (typeof description !== "string") {
      throw new Error(String(description));
    }
    return description;
  } catch (error: any) {
    // eslint-disable-next-line no-console
    console.error(error);

    return hass.localize(
      "ui.panel.config.automation.editor.conditions.describe_error",
      { error: error?.message || String(error) }
    );
  }
};

const tryDescribeCondition = (
  condition: Condition,
  hass: DescribeHass,
  entityRegistry: EntityRegistryEntry[],
  options?: DescribeOptions
) => {
  if (typeof condition === "string" && hasTemplate(condition)) {
    return hass.localize(
      `${conditionsTranslationBaseKey}.template.description.full`
    );
  }

  if (condition.alias && !options?.ignoreAlias) {
    return condition.alias;
  }

  if (condition.condition === "trigger") {
    return hass.localize(
      `${conditionsTranslationBaseKey}.trigger.description.summary`
    );
  }

  if (!condition.condition) {
    const shorthands: ("and" | "or" | "not")[] = ["and", "or", "not"];
    for (const key of shorthands) {
      if (!(key in condition)) {
        continue;
      }
      if (ensureArray(condition[key])) {
        condition = {
          condition: key,
          conditions: condition[key],
        };
      }
    }
  }

  const description = describeLegacyCondition(
    condition as LegacyCondition,
    hass,
    entityRegistry
  );

  if (description) {
    return description;
  }

  const conditionType = condition.condition;

  const domain = getConditionDomain(condition.condition);
  const type = getConditionObjectId(condition.condition);

  return (
    hass.localize(`component.${domain}.conditions.${type}.name`) ||
    hass.localize(
      `ui.panel.config.automation.editor.conditions.type.${conditionType as LegacyCondition["condition"]}.label`
    ) ||
    hass.localize(
      `ui.panel.config.automation.editor.conditions.unknown_condition`
    )
  );
};

const describeLegacyCondition = (
  condition: LegacyCondition,
  hass: DescribeHass,
  entityRegistry: EntityRegistryEntry[]
) => {
  if (condition.condition === "or") {
    const conditions = ensureArray(condition.conditions);

    if (!conditions || conditions.length === 0) {
      return hass.localize(
        `${conditionsTranslationBaseKey}.or.description.no_conditions`
      );
    }
    const count = conditions.length;
    return hass.localize(
      `${conditionsTranslationBaseKey}.or.description.full`,
      {
        count: count,
      }
    );
  }

  if (condition.condition === "and") {
    const conditions = ensureArray(condition.conditions);

    if (!conditions || conditions.length === 0) {
      return hass.localize(
        `${conditionsTranslationBaseKey}.and.description.no_conditions`
      );
    }
    const count = conditions.length;
    return hass.localize(
      `${conditionsTranslationBaseKey}.and.description.full`,
      {
        count: count,
      }
    );
  }

  if (condition.condition === "not") {
    const conditions = ensureArray(condition.conditions);

    if (!conditions || conditions.length === 0) {
      return hass.localize(
        `${conditionsTranslationBaseKey}.not.description.no_conditions`
      );
    }
    if (conditions.length === 1) {
      return hass.localize(
        `${conditionsTranslationBaseKey}.not.description.one_condition`
      );
    }
    return hass.localize(
      `${conditionsTranslationBaseKey}.not.description.full`,
      { count: conditions.length }
    );
  }

  // State Condition
  if (condition.condition === "state") {
    const stateObj = hass.states[
      Array.isArray(condition.entity_id)
        ? condition.entity_id[0]
        : condition.entity_id
    ] as HassEntityState | undefined;

    let attribute = "";
    if (condition.attribute) {
      attribute = stateObj
        ? computeAttributeNameDisplay(
            hass.localize,
            stateObj,
            hass.entities,
            condition.attribute
          )
        : condition.attribute;
    }

    const states: string[] = [];
    if (Array.isArray(condition.state)) {
      for (const state of condition.state.values()) {
        states.push(
          stateObj
            ? condition.attribute
              ? hass
                  .formatEntityAttributeValue(
                    stateObj,
                    condition.attribute,
                    state
                  )
                  .toString()
              : hass.formatEntityState(stateObj, state)
            : state
        );
      }
    } else if (condition.state != null && condition.state !== "") {
      states.push(
        stateObj
          ? condition.attribute
            ? hass
                .formatEntityAttributeValue(
                  stateObj,
                  condition.attribute,
                  condition.state
                )
                .toString()
            : hass.formatEntityState(stateObj, condition.state.toString())
          : condition.state.toString()
      );
    }

    let duration = "";
    if (condition.for) {
      duration = describeDuration(hass.locale, condition.for) || "";
    }

    if (states.length === 0) {
      return hass.localize(`${conditionsTranslationBaseKey}.state.label`);
    }
    return hass.localize(
      `${conditionsTranslationBaseKey}.state.description.is`,
      {
        hasAttribute: attribute !== "" ? "true" : "false",
        attribute: attribute,
        states: formatListWithOrs(hass.locale, states),
        hasDuration: duration !== "" ? "true" : "false",
        duration: duration,
      }
    );
  }

  // Numeric State Condition
  if (condition.condition === "numeric_state") {
    const entity_ids = condition.entity_id
      ? ensureArray(condition.entity_id)
      : [];
    const stateObj = hass.states[entity_ids[0]] as HassEntityState | undefined;

    const attribute = condition.attribute
      ? stateObj
        ? computeAttributeNameDisplay(
            hass.localize,
            stateObj,
            hass.entities,
            condition.attribute
          )
        : condition.attribute
      : undefined;

    const suffix = numericThresholdSuffix(condition);
    if (!suffix) {
      return hass.localize(
        `${conditionsTranslationBaseKey}.numeric_state.label`
      );
    }
    return hass.localize(
      `${conditionsTranslationBaseKey}.numeric_state.description.is_${suffix}`,
      {
        attribute,
        above: formatNumericLimitValue(hass, condition.above),
        below: formatNumericLimitValue(hass, condition.below),
      }
    );
  }

  // Time condition
  if (condition.condition === "time") {
    const weekdaysArray = ensureArray(condition.weekday);
    const validWeekdays =
      weekdaysArray && weekdaysArray.length > 0 && weekdaysArray.length < 7;
    if (condition.before || condition.after || validWeekdays) {
      const before =
        typeof condition.before !== "string"
          ? condition.before
          : condition.before.includes(".")
            ? `entity ${
                hass.states[condition.before]
                  ? hass.formatEntityName(hass.states[condition.before])
                  : condition.before
              }`
            : localizeTimeString(condition.before, hass.locale, hass.config);

      const after =
        typeof condition.after !== "string"
          ? condition.after
          : condition.after.includes(".")
            ? `entity ${
                hass.states[condition.after]
                  ? hass.formatEntityName(hass.states[condition.after])
                  : condition.after
              }`
            : localizeTimeString(condition.after, hass.locale, hass.config);

      let localizedDays: string[] = [];
      if (validWeekdays) {
        localizedDays = sortWeekdays(hass.locale, weekdaysArray).map((d) =>
          hass.localize(
            `ui.panel.config.automation.editor.conditions.type.time.weekdays.${d}`
          )
        );
      }

      let hasTime = "";
      if (after !== undefined && before !== undefined) {
        const afterSeconds = literalTimeToSeconds(condition.after);
        const beforeSeconds = literalTimeToSeconds(condition.before);
        if (beforeSeconds === 0) {
          // A window ending at midnight runs to the end of the day, so the
          // "before" boundary adds nothing to the summary.
          hasTime = "after";
        } else if (
          afterSeconds !== undefined &&
          beforeSeconds !== undefined &&
          afterSeconds > beforeSeconds
        ) {
          hasTime = "after_before_or";
        } else {
          hasTime = "after_before";
        }
      } else if (after !== undefined) {
        hasTime = "after";
      } else if (before !== undefined) {
        hasTime = "before";
      }

      return hass.localize(
        `${conditionsTranslationBaseKey}.time.description.full`,
        {
          hasTime: hasTime,
          hasTimeAndDay: (after || before) && validWeekdays ? "true" : "false",
          hasDay: validWeekdays ? "true" : "false",
          time_before: before,
          time_after: after,
          day: formatListWithOrs(hass.locale, localizedDays),
        }
      );
    }
  }

  // Sun condition
  if (condition.condition === "sun" && (condition.before || condition.after)) {
    const afterDuration = condition.after
      ? formatSunOffset(hass, condition.after_offset)
      : "";
    const beforeDuration = condition.before
      ? formatSunOffset(hass, condition.before_offset)
      : "";

    return hass.localize(
      `${conditionsTranslationBaseKey}.sun.description.${condition.before && condition.after ? "between" : condition.before ? "before" : "after"}`,
      {
        afterChoice: condition.after ?? "other",
        afterOffsetChoice: afterDuration !== "" ? "offset" : "other",
        afterOffset: afterDuration,
        beforeChoice: condition.before ?? "other",
        beforeOffsetChoice: beforeDuration !== "" ? "offset" : "other",
        beforeOffset: beforeDuration,
      }
    );
  }

  // Zone condition
  if (condition.condition === "zone" && condition.entity_id && condition.zone) {
    const entities: string[] = [];
    const zones: string[] = [];

    const states = hass.states;

    if (Array.isArray(condition.entity_id)) {
      for (const entity of condition.entity_id.values()) {
        if (states[entity]) {
          entities.push(hass.formatEntityName(states[entity]) || entity);
        }
      }
    } else {
      entities.push(
        states[condition.entity_id]
          ? hass.formatEntityName(states[condition.entity_id])
          : condition.entity_id
      );
    }

    if (Array.isArray(condition.zone)) {
      for (const zone of condition.zone.values()) {
        if (states[zone]) {
          zones.push(hass.formatEntityName(states[zone]) || zone);
        }
      }
    } else {
      zones.push(
        states[condition.zone]
          ? hass.formatEntityName(states[condition.zone])
          : condition.zone
      );
    }

    // The condition passes only when every entity is in one of the zones
    const entitiesString = formatListWithAnds(hass.locale, entities);
    const zonesString = formatListWithOrs(hass.locale, zones);
    return hass.localize(
      `${conditionsTranslationBaseKey}.zone.description.full`,
      {
        entity: entitiesString,
        numberOfEntities: entities.length,
        zone: zonesString,
        numberOfZones: zones.length,
      }
    );
  }

  if (condition.condition === "device" && condition.device_id) {
    const config = condition as DeviceCondition;
    const localized = localizeDeviceAutomationCondition(
      hass.localize,
      hass.states,
      hass.formatEntityName,
      entityRegistry,
      config
    );
    if (localized) {
      return localized;
    }
    const stateObj = hass.states[config.entity_id as string] as
      HassEntityState | undefined;
    return `${stateObj ? hass.formatEntityName(stateObj) : config.entity_id} ${
      config.type
    }`;
  }

  if (condition.condition === "template") {
    return hass.localize(
      `${conditionsTranslationBaseKey}.template.description.full`
    );
  }

  return undefined;
};
