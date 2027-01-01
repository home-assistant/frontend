import type { HassEntityState } from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { html } from "lit";
import { TIMESTAMP_STATE_DOMAINS } from "../../common/const";
import { computeDomain } from "../../common/entity/compute_domain";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import type {
  EntityContentPart,
  EntityContentStateVariant,
} from "../../common/entity/entity_content";
import {
  hasDateState,
  parseDateState,
} from "../../common/entity/parse_date_state";
import { UNAVAILABLE, UNKNOWN } from "../../data/entity/entity";
import {
  SENSOR_DEVICE_CLASS_UPTIME,
  SENSOR_TIMESTAMP_DEVICE_CLASSES,
} from "../../data/sensor";
import type { UpdateEntity } from "../../data/update";
import { computeUpdateStateDisplay } from "../../data/update";
import "../../panels/lovelace/components/hui-timestamp-display";
import type { TimestampRenderingFormat } from "../../panels/lovelace/components/types";
import type {
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../types";

// Attributes that should not be shown if their value is 0 */
const HIDDEN_ZERO_ATTRIBUTES_DOMAINS: Record<string, string[]> = {
  valve: ["current_position"],
  cover: ["current_position"],
  fan: ["percentage"],
  light: ["brightness"],
};

export const TIMESTAMP_ATTRIBUTES = ["last_triggered"];

type TimestampDomainContent =
  string | { attribute: string; format: TimestampRenderingFormat };

const TIMESTAMP_DOMAIN_CONTENTS: Record<
  string,
  TimestampDomainContent[] | undefined
> = {
  calendar: ["start_time", "end_time"],
  input_datetime: ["timestamp"],
  sun: [
    "next_dawn",
    "next_dusk",
    "next_midnight",
    "next_noon",
    "next_rising",
    "next_setting",
  ],
  timer: [{ attribute: "finishes_at", format: "datetime" }],
};

export const findTimestampDomainContent = (
  domain: string,
  content: string
): TimestampDomainContent | undefined =>
  TIMESTAMP_DOMAIN_CONTENTS[domain]?.find(
    (c) => (typeof c === "string" ? c : c.attribute) === content
  );

type EntityStateVariant = "state" | EntityContentStateVariant;

export type EntityValue = TemplateResult | string;

export interface EntityValueOptions {
  formatters: HomeAssistantFormatters;
  i18n: HomeAssistantInternationalization;
  timeFormat?: string;
  timestampTooltip?: boolean;
  dashUnavailable?: boolean;
}

const renderState = (
  stateObj: HassEntityState,
  options: EntityValueOptions
): EntityValue => {
  const domain = computeStateDomain(stateObj);
  const noValue = stateObj.state === UNAVAILABLE || stateObj.state === UNKNOWN;
  if (options.dashUnavailable && noValue) {
    return "—";
  }
  const date = options.timeFormat ? parseDateState(stateObj) : undefined;
  const isTimestamp =
    date ||
    SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
      stateObj.attributes.device_class
    ) ||
    TIMESTAMP_STATE_DOMAINS.has(domain);
  if (!isTimestamp || noValue) {
    return options.formatters.formatEntityState(stateObj);
  }
  const defaultFormat =
    stateObj.attributes.device_class === SENSOR_DEVICE_CLASS_UPTIME
      ? "total"
      : "relative";
  return html`
    <hui-timestamp-display
      .ts=${date ?? new Date(stateObj.state)}
      .dateOnly=${!!date}
      .format=${options.timeFormat || defaultFormat}
      capitalize
      .tooltip=${options.timestampTooltip}
    ></hui-timestamp-display>
  `;
};

export const renderEntityState = (
  stateObj: HassEntityState,
  variant: EntityStateVariant,
  options: EntityValueOptions
): EntityValue | undefined => {
  if (variant === "state") {
    return renderState(stateObj, options);
  }
  if (variant === "install_status") {
    return html`
      ${computeUpdateStateDisplay(
        stateObj as UpdateEntity,
        options.i18n.localize,
        options.i18n.locale,
        options.formatters.formatEntityState
      )}
    `;
  }
  if (variant === "remaining_time") {
    import("../../state-display/ha-timer-remaining-time");
    return html`
      <ha-timer-remaining-time .stateObj=${stateObj}></ha-timer-remaining-time>
    `;
  }
  const timestamp = stateObj[variant];
  if (!timestamp) {
    return undefined;
  }
  return html`<hui-timestamp-display
    .ts=${new Date(timestamp)}
    .format=${options.timeFormat || undefined}
    capitalize
    .tooltip=${options.timestampTooltip}
  ></hui-timestamp-display>`;
};

const computeAttributeTimestamp = (
  stateObj: HassEntityState,
  domain: string,
  attribute: string
): string | number | undefined => {
  if (domain === "input_datetime" && attribute === "timestamp") {
    return stateObj.attributes.timestamp * 1000;
  }
  if (
    TIMESTAMP_ATTRIBUTES.includes(attribute) ||
    findTimestampDomainContent(domain, attribute) !== undefined
  ) {
    return stateObj.attributes[attribute];
  }
  return undefined;
};

export const renderEntityAttribute = (
  stateObj: HassEntityState,
  attribute: string,
  options: EntityValueOptions
): EntityValue | undefined => {
  const domain = computeStateDomain(stateObj);
  const timestamp = computeAttributeTimestamp(stateObj, domain, attribute);

  if (timestamp || timestamp === 0) {
    const domainContent = findTimestampDomainContent(domain, attribute);
    const domainFormat =
      typeof domainContent === "object" ? domainContent.format : undefined;
    return html`<hui-timestamp-display
      .ts=${new Date(timestamp)}
      .format=${options.timeFormat || domainFormat}
      capitalize
      .tooltip=${options.timestampTooltip}
    ></hui-timestamp-display>`;
  }

  const value = stateObj.attributes[attribute];
  const hiddenWhenZero =
    HIDDEN_ZERO_ATTRIBUTES_DOMAINS[domain]?.includes(attribute);
  if (value == null || (hiddenWhenZero && !value)) {
    return undefined;
  }
  const formattedValue = options.formatters.formatEntityAttributeValue(
    stateObj,
    attribute
  );
  return formattedValue || undefined;
};

const TIMESTAMP_STATE_VARIANTS: EntityStateVariant[] = [
  "last_changed",
  "last_updated",
];

const isTimestampPart = (part: EntityContentPart): boolean => {
  if (part.type === "state") {
    return !!part.state && TIMESTAMP_STATE_VARIANTS.includes(part.state);
  }
  if (part.type === "attribute") {
    return TIMESTAMP_ATTRIBUTES.includes(part.attribute);
  }
  return false;
};

const showsState = (parts: EntityContentPart[]): boolean =>
  parts.some((part) => part.type === "state" && !part.state);

export const entityContentHasDate = (
  stateObj: HassEntityState | undefined,
  parts: EntityContentPart[]
): boolean => !!stateObj && hasDateState(stateObj) && showsState(parts);

export const entityContentHasTimestamp = (
  entityId: string | undefined,
  stateObj: HassEntityState | undefined,
  parts: EntityContentPart[]
): boolean => {
  if (parts.some(isTimestampPart)) {
    return true;
  }
  if (!entityId) {
    return false;
  }
  const domain = computeDomain(entityId);
  if (showsState(parts)) {
    if (TIMESTAMP_STATE_DOMAINS.has(domain)) {
      return true;
    }
    const deviceClass = stateObj?.attributes.device_class;
    if (
      domain === "sensor" &&
      SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(deviceClass)
    ) {
      return true;
    }
  }
  return parts.some(
    (part) =>
      part.type === "attribute" &&
      findTimestampDomainContent(domain, part.attribute) !== undefined
  );
};
