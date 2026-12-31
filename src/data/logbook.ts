import type {
  Connection,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import { DOMAINS_WITH_DYNAMIC_PICTURE } from "../common/const";
import type { TimestampStateDomain } from "../common/const";
import { computeDomain } from "../common/entity/compute_domain";
import { computeStateDomain } from "../common/entity/compute_state_domain";
import type { LocalizeFunc } from "../common/translations/localize";
import type { HomeAssistant, HomeAssistantFormatters } from "../types";
import { UNAVAILABLE, UNKNOWN } from "./entity/entity";
import { isNumericEntity } from "./history";

const LOGBOOK_LOCALIZE_PATH = "ui.components.logbook.messages";
export const CONTINUOUS_DOMAINS = ["counter", "proximity"];

export interface LogbookStreamMessage {
  events: LogbookEntry[];
  start_time?: number; // Start time of this historical chunk
  end_time?: number; // End time of this historical chunk
  partial?: boolean; // Indicates more historical chunks are coming
}

export interface LogbookEntry {
  // Base data
  when: number; // Python timestamp. Do *1000 to get JS timestamp.
  name?: string; // Only sent when the backend resolves entity names
  message?: string;
  entity_id?: string;
  icon?: string;
  source?: string; // The trigger source (English phrase, parsed for the cause)
  domain?: string;
  item_id?: string; // The automation or script of a run row, with run_id
  run_id?: string; // The run of a run row, for its trace
  state?: string; // The state of the entity
  attributes?: { event_type?: string }; // Selected attributes the backend surfaces
  // Attributes the backend lists the changes of. Without a state, only these changed.
  // An attribute that had no value before has no old value.
  attribute_changes?: Record<string, { old?: unknown; new: unknown }>;
  // Context data
  context_id?: string;
  context_user_id?: string;
  context_event_type?: string;
  context_domain?: string;
  context_service?: string; // Service calls only
  context_entity_id?: string;
  context_entity_id_name?: string; // Legacy, not longer sent
  context_name?: string;
  context_state?: string; // The state of the entity
  context_source?: string; // The trigger source
  context_message?: string;
}

// A recorded action call, with the context fields of the call that made it.
export interface LogbookActionCall extends Pick<
  LogbookEntry,
  | "context_user_id"
  | "context_event_type"
  | "context_domain"
  | "context_service"
  | "context_entity_id"
  | "context_name"
  | "context_state"
  | "context_source"
  | "context_message"
> {
  when: number; // Python timestamp. Do *1000 to get JS timestamp.
  domain: string;
  service: string;
  service_data: Record<string, unknown>;
  context_id: string;
}

//
// Localization mapping for all the triggers in core
// in homeassistant.components.homeassistant.triggers
//
// Keys are the bare translation keys under `ui.components.logbook`.
//
type TriggerPhraseKey =
  | "numeric_state_of"
  | "state_of"
  | "event"
  | "time_pattern"
  | "time"
  | "homeassistant_stopping"
  | "homeassistant_starting";

// Order matters: "time pattern" must be tested before "time" because the
// source phrase is matched with `startsWith`.
const triggerPhrases: Record<TriggerPhraseKey, string> = {
  numeric_state_of: "numeric state of", // number state trigger
  state_of: "state of", // state trigger
  event: "event", // event trigger
  time_pattern: "time pattern", // time trigger
  time: "time", // time trigger
  homeassistant_stopping: "Home Assistant stopping", // stop event
  homeassistant_starting: "Home Assistant starting", // start event
};

export const getLogbookDataForContext = async (
  callWS: HomeAssistant["callWS"],
  startDate: string,
  contextId?: string
): Promise<LogbookEntry[]> =>
  getLogbookDataFromServer(callWS, startDate, undefined, undefined, contextId);

export const getLogbookDataFromServer = (
  callWS: HomeAssistant["callWS"],
  startDate: string,
  endDate?: string,
  entityIds?: string[],
  contextId?: string,
  deviceIds?: string[]
): Promise<LogbookEntry[]> => {
  // If all specified filters are empty lists, we can return an empty list.
  if (
    (entityIds || deviceIds) &&
    (!entityIds || entityIds.length === 0) &&
    (!deviceIds || deviceIds.length === 0)
  ) {
    return Promise.resolve([]);
  }

  const params: any = {
    type: "logbook/get_events",
    start_time: startDate,
  };
  if (endDate) {
    params.end_time = endDate;
  }
  if (entityIds?.length) {
    params.entity_ids = entityIds;
  }
  if (deviceIds?.length) {
    params.device_ids = deviceIds;
  }
  if (contextId) {
    params.context_id = contextId;
  }
  return callWS<LogbookEntry[]>(params);
};

export const getLogbookActionCalls = (
  callWS: HomeAssistant["callWS"],
  startDate: string,
  endDate: string
): Promise<LogbookActionCall[]> =>
  callWS({
    type: "logbook/get_action_calls",
    start_time: startDate,
    end_time: endDate,
  });

export const subscribeLogbook = (
  connection: Connection,
  callbackFunction: (
    message: LogbookStreamMessage,
    subscriptionId: number
  ) => void,
  startDate: string,
  endDate: string,
  subscriptionId: number,
  entityIds?: string[],
  deviceIds?: string[]
): Promise<UnsubscribeFunc> => {
  // If all specified filters are empty lists, we can return an empty list.
  if (
    (entityIds || deviceIds) &&
    (!entityIds || entityIds.length === 0) &&
    (!deviceIds || deviceIds.length === 0)
  ) {
    return Promise.reject("No entities or devices");
  }
  const params: any = {
    type: "logbook/event_stream",
    start_time: startDate,
    end_time: endDate,
  };
  if (entityIds?.length) {
    params.entity_ids = entityIds;
  }
  if (deviceIds?.length) {
    params.device_ids = deviceIds;
  }
  return connection.subscribeMessage<LogbookStreamMessage>(
    (message) => callbackFunction(message, subscriptionId),
    params,
    // Don't auto-resubscribe: the replay uses a stale start_time and ha-logbook
    // appends events without deduping, so it resubscribes on `ready` instead.
    { resubscribe: false }
  );
};

export const createHistoricState = (
  currentStateObj: HassEntityState,
  state?: string
): HassEntityState =>
  ({
    entity_id: currentStateObj.entity_id,
    state: state,
    attributes: {
      // Rebuild the historical state by copying static attributes only
      device_class: currentStateObj.attributes.device_class,
      unit_of_measurement: currentStateObj.attributes.unit_of_measurement,
      state_class: currentStateObj.attributes.state_class,
      options: currentStateObj.attributes.options,
      source_type: currentStateObj.attributes.source_type,
      has_date: currentStateObj.attributes.has_date,
      has_time: currentStateObj.attributes.has_time,
      // We do not want to use dynamic entity pictures (e.g., from media player) for the log book rendering,
      // as they would present a false state in the log (played media right now vs actual historic data).
      entity_picture_local: DOMAINS_WITH_DYNAMIC_PICTURE.has(
        computeDomain(currentStateObj.entity_id)
      )
        ? undefined
        : currentStateObj.attributes.entity_picture_local,
      entity_picture: DOMAINS_WITH_DYNAMIC_PICTURE.has(
        computeDomain(currentStateObj.entity_id)
      )
        ? undefined
        : currentStateObj.attributes.entity_picture,
    },
  }) as unknown as HassEntityState;

// Localize a backend trigger `source` phrase (e.g. "state of sensor.x") by
// translating the leading phrase while keeping the entity id. The automation
// trace timeline frames it with its own "triggered by" wording, so we only
// translate the bare description here.
export const localizeTriggerSource = (
  localize: LocalizeFunc,
  source: string | null
) => {
  if (!source) {
    return "";
  }
  for (const key of Object.keys(triggerPhrases) as TriggerPhraseKey[]) {
    const phrase = triggerPhrases[key];
    if (source.startsWith(phrase)) {
      return source.replace(phrase, localize(`ui.components.logbook.${key}`));
    }
  }
  return source;
};

export type TriggerPlatform =
  | "state"
  | "numeric_state"
  | "time"
  | "time_pattern"
  | "event"
  | "homeassistant";

// Maps the English `triggerPhrases` to automation trigger platforms, so the
// feed can reuse the editor's trigger-type labels instead of dedicated strings.
const triggerPlatform: Record<TriggerPhraseKey, TriggerPlatform> = {
  numeric_state_of: "numeric_state",
  state_of: "state",
  event: "event",
  time_pattern: "time_pattern",
  time: "time",
  homeassistant_stopping: "homeassistant",
  homeassistant_starting: "homeassistant",
};

export interface ParsedTriggerSource {
  platform?: TriggerPlatform;
  entityId?: string;
}

// Best-effort parse of the backend's English trigger `source` (e.g. "numeric
// state of sensor.x", "time pattern") into a platform + triggering entity.
// Temporary bridge until the backend sends the trigger structurally.
export const parseTriggerSource = (source: string): ParsedTriggerSource => {
  for (const key of Object.keys(triggerPhrases) as TriggerPhraseKey[]) {
    const phrase = triggerPhrases[key];
    if (!source.startsWith(phrase)) {
      continue;
    }
    const rest = source.slice(phrase.length).trim();
    const entityId = /^[a-z_]+\.[a-z0-9_]+$/.test(rest) ? rest : undefined;
    return { platform: triggerPlatform[key], entityId };
  }
  return {};
};

// Short label shown instead of the bare timestamp for each timestamp-state
// domain. Typed to TIMESTAMP_STATE_DOMAINS minus datetime (a real value) and
// event (handled separately via its event type), so a new timestamp domain
// won't compile until it gets a label here.
type LogbookActionMessage =
  | "pressed"
  | "activated"
  | "scanned"
  | "updated"
  | "sent"
  | "detected"
  | "transcribed"
  | "spoke"
  | "responded"
  | "ran"
  | "command_sent"
  | "command_received";

const STATE_ACTION_MESSAGES: Record<
  Exclude<TimestampStateDomain, "datetime" | "event">,
  LogbookActionMessage
> = {
  button: "pressed",
  input_button: "pressed",
  scene: "activated",
  tag: "scanned",
  image: "updated",
  notify: "sent",
  wake_word: "detected",
  stt: "transcribed",
  tts: "spoke",
  conversation: "responded",
  ai_task: "ran",
  infrared: "command_sent",
  radio_frequency: "command_sent",
};

const RESTORABLE_BUTTON_DOMAINS = new Set(["button", "input_button"]);

export type LogbookStateFormatters = Pick<
  HomeAssistantFormatters,
  | "formatEntityState"
  | "formatEntityAttributeName"
  | "formatEntityAttributeValue"
>;

export const localizeStateMessage = (
  localize: LocalizeFunc,
  formatters: LogbookStateFormatters,
  state: string,
  stateObj: HassEntityState,
  domain: string,
  entry?: LogbookEntry
): string => {
  if (state === UNKNOWN || state === UNAVAILABLE) {
    return formatters.formatEntityState(stateObj, state);
  }
  // Events show the triggered event type, falling back to a generic label when
  // the type is unknown (the timestamp state is meaningless on its own).
  if (domain === "event") {
    const eventType = entry?.attributes?.event_type;
    if (eventType != null) {
      return formatters.formatEntityAttributeValue(
        stateObj,
        "event_type",
        eventType
      );
    }
    return localize(`${LOGBOOK_LOCALIZE_PATH}.detected_event_no_type`);
  }
  let actionKey: LogbookActionMessage | undefined =
    STATE_ACTION_MESSAGES[domain as keyof typeof STATE_ACTION_MESSAGES];
  // Infrared and radio frequency receivers share their domain with the
  // emitters and transmitters; their timestamp marks a received command.
  if (
    actionKey === "command_sent" &&
    stateObj.attributes.device_class === "receiver"
  ) {
    actionKey = "command_received";
  }
  const stateTimestamp = Date.parse(state);
  const matchesEntryTime =
    entry === undefined ||
    (Number.isFinite(stateTimestamp) &&
      Math.abs(stateTimestamp - entry.when * 1000) < 1000);
  if (
    actionKey &&
    (!RESTORABLE_BUTTON_DOMAINS.has(domain) || matchesEntryTime)
  ) {
    return localize(`${LOGBOOK_LOCALIZE_PATH}.${actionKey}`);
  }
  // Every other domain reuses the backend state translation, so the logbook
  // speaks the same vocabulary as the rest of the UI.
  return formatters.formatEntityState(stateObj, state);
};

export const filterLogbookCompatibleEntities = (entity) => {
  const domain = computeStateDomain(entity);
  const continuous =
    CONTINUOUS_DOMAINS.includes(domain) ||
    (domain === "sensor" && isNumericEntity(domain, entity, undefined));
  return !continuous;
};

export type LogbookCauseGroup =
  "automation" | "script" | "integration" | "other";

export const LOGBOOK_CAUSE_GROUPS: LogbookCauseGroup[] = [
  "automation",
  "script",
  "integration",
  "other",
];

export const logbookUserCauseKey = (userId: string) => `user/${userId}`;
