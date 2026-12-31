import { isSameDay } from "date-fns";
import type { HassEntityState } from "home-assistant-js-websocket";
import { bidiIsolate } from "../../common/bidi";
import { computeDomain } from "../../common/entity/compute_domain";
import { computeEntityNameParts } from "../../common/entity/compute_entity_name_display";
import type { EntityStatesLookup } from "../../common/entity/entity_state_lookup";
import { getEntityState } from "../../common/entity/entity_state_lookup";
import { stateColorCss } from "../../common/entity/state_color";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../common/translations/localize";
import { domainToName } from "../../data/integration";
import type { LogbookEntry, LogbookStateFormatters } from "../../data/logbook";
import {
  createHistoricState,
  logbookUserCauseKey,
  localizeStateMessage,
  parseTriggerSource,
} from "../../data/logbook";
import type { TraceContexts } from "../../data/trace";
import { getTraceUrl } from "../../data/trace";
import type { HomeAssistantRegistries } from "../../types";

export type LogbookEntryCategory = "entity" | "automation" | "integration";

const TRIGGER_DOMAINS = ["automation", "script"];

// The fixed messages core uses to describe a run: "triggered" (optionally
// "by" a source) for automations, "started" for scripts.
const isRunMessage = (domain: string, message: string | undefined) =>
  message === undefined ||
  (domain === "script"
    ? message === "started"
    : message === "triggered" || message.startsWith("triggered by "));

const stripEntityId = (message: string, entityId?: string) =>
  entityId ? message.replace(entityId, " ") : message;

export const classifyLogbookEntry = (
  item: LogbookEntry
): LogbookEntryCategory => {
  // State changes win even for automation/script entities (e.g. toggling an
  // automation on/off is a state change, not a run).
  if (item.entity_id && (item.state !== undefined || item.attribute_changes)) {
    return "entity";
  }
  if (item.domain && TRIGGER_DOMAINS.includes(item.domain)) {
    return "automation";
  }
  return "integration";
};

// A run row is the acting automation or script; every other row is an effect.
export const isRunRow = (item: LogbookEntry): boolean =>
  classifyLogbookEntry(item) === "automation";

// How much naming detail an entity row shows, from least to most. The value is
// the broadest part shown: `none` (name hidden), `entity`, `device` (parent
// device ▸ device ▸ entity), `area` (area ▸ parent device ▸ device ▸ entity).
export type LogbookNameDetail = "none" | "entity" | "device" | "area";

export interface EntityDisplay {
  primary?: string;
  secondary?: string;
}

const entityPrimaryName = (
  stateObj: HassEntityState | undefined,
  registries: HomeAssistantRegistries
): string | undefined => {
  if (!stateObj) {
    return undefined;
  }
  const { entity, device } = computeEntityNameParts(stateObj, registries);
  return entity || device || stateObj.entity_id;
};

export const entityDisplay = (
  stateObj: HassEntityState | undefined,
  registries: HomeAssistantRegistries,
  isRTL: boolean,
  nameDetail?: LogbookNameDetail
): EntityDisplay => {
  if (!stateObj) {
    return {};
  }

  const {
    entity: entityName,
    device: deviceName,
    parent_device: parentDeviceName,
    area: areaName,
  } = computeEntityNameParts(stateObj, registries);

  const primary = entityName || deviceName || stateObj.entity_id;

  // Show the device only when the entity has its own name; otherwise the
  // device name is the subject and repeating it would duplicate it.
  const deviceQualifier = entityName ? deviceName : undefined;

  let parts: (string | undefined)[];
  switch (nameDetail) {
    case "none":
    case "entity":
      parts = [];
      break;
    case "device":
      parts = [parentDeviceName, deviceQualifier];
      break;
    case "area":
    default:
      parts = [areaName, parentDeviceName, deviceQualifier];
  }

  const filtered = parts.filter(Boolean) as string[];
  const secondary = filtered.length
    ? filtered.join(isRTL ? " ◂ " : " ▸ ")
    : undefined;

  return { primary, secondary };
};

const hasContext = (item: LogbookEntry) =>
  item.context_event_type || item.context_state || item.context_message;

export const sameDay = (a?: LogbookEntry, b?: LogbookEntry) =>
  !!a?.when && !!b?.when && isSameDay(a.when * 1000, b.when * 1000);

export const isSameLogbookEntry = (a: LogbookEntry, b: LogbookEntry) =>
  a.when === b.when &&
  a.entity_id === b.entity_id &&
  a.state === b.state &&
  a.message === b.message &&
  a.name === b.name;

// Every entry of a run shares the run's context id, so effect rows resolve
// to their cause's trace too.
export const computeTraceLink = (
  traceContexts: TraceContexts,
  contextId?: string
): string | undefined => {
  const traceContext = contextId ? traceContexts[contextId] : undefined;
  return traceContext ? getTraceUrl(traceContext) : undefined;
};

// An automation and the scripts it calls share their context, so a run row
// links the run it names itself. Entries recorded before core added the run
// fall back to the context. Trace contexts are only loaded for admins and
// only hold stored traces, so without its context a row gets no link.
export const computeRunTraceLink = (
  traceContexts: TraceContexts,
  row: LogbookEntry
): string | undefined => {
  if (!row.context_id || !traceContexts[row.context_id]) {
    return undefined;
  }
  return row.domain && row.item_id && row.run_id
    ? getTraceUrl({
        domain: row.domain,
        item_id: row.item_id,
        run_id: row.run_id,
      })
    : computeTraceLink(traceContexts, row.context_id);
};

export const transitionArrow = (isRTL: boolean) => (isRTL ? "←" : "→");

// Unavailable is flagged with an orange badge by the row, not a color change.
// An attribute change has no state to take the color from.
export const nodeColor = (
  category: LogbookEntryCategory,
  historicStateObj: HassEntityState | undefined
): string | undefined => {
  if (category !== "entity" || historicStateObj?.state === undefined) {
    return undefined;
  }
  return stateColorCss(historicStateObj);
};

export type LogbookCauseType =
  | "user"
  | "automation"
  | "script"
  | "state"
  | "scheduled"
  | "homeassistant"
  | "integration";

export interface LogbookCause {
  type: LogbookCauseType;
  name: string;
  userId?: string;
  systemUser?: boolean;
  entityId?: string;
  brandDomain?: string;
}

export const computeUserCause = (
  item: LogbookEntry,
  userIdToName: Record<string, string>,
  systemUserIds?: Set<string>
): LogbookCause | undefined => {
  const userName = item.context_user_id
    ? userIdToName[item.context_user_id]
    : undefined;
  if (!userName) {
    return undefined;
  }
  return {
    type: "user",
    name: userName,
    userId: item.context_user_id,
    systemUser: systemUserIds?.has(item.context_user_id!),
  };
};

export const computeContextCause = (
  states: EntityStatesLookup,
  registries: HomeAssistantRegistries,
  localize: LocalizeFunc,
  item: LogbookEntry
): LogbookCause | undefined => {
  if (
    item.context_event_type === "automation_triggered" ||
    item.context_event_type === "script_started"
  ) {
    const name =
      (item.context_entity_id
        ? entityPrimaryName(
            getEntityState(states, item.context_entity_id),
            registries
          )
        : undefined) ?? item.context_name;
    if (name) {
      return {
        type:
          item.context_event_type === "script_started"
            ? "script"
            : "automation",
        name,
        entityId: item.context_entity_id,
      };
    }
  }

  if (item.context_event_type === "call_service" && item.context_domain) {
    return {
      type: "integration",
      brandDomain: item.context_domain,
      name: domainToName(localize, item.context_domain),
    };
  }

  if (item.context_state && item.context_entity_id) {
    const name =
      entityPrimaryName(
        getEntityState(states, item.context_entity_id),
        registries
      ) ?? item.context_entity_id_name;
    if (name) {
      return { type: "state", name, entityId: item.context_entity_id };
    }
  }

  if (
    item.domain &&
    TRIGGER_DOMAINS.includes(item.domain) &&
    !hasContext(item) &&
    item.source
  ) {
    const { platform, entityId } = parseTriggerSource(item.source);
    if (platform === "state" || platform === "numeric_state") {
      const name = entityId
        ? (entityPrimaryName(getEntityState(states, entityId), registries) ??
          entityId)
        : localize(
            `ui.components.logbook.trigger_type.${platform}` as LocalizeKeys
          ) || platform;
      return { type: "state", name, entityId };
    }
    if (platform === "time" || platform === "time_pattern") {
      return { type: "scheduled", name: "" };
    }
    if (platform === "homeassistant") {
      const key = item.source.startsWith("Home Assistant starting")
        ? "homeassistant_starting"
        : "homeassistant_stopping";
      return {
        type: "homeassistant",
        name:
          localize(`ui.components.logbook.${key}` as LocalizeKeys) ||
          item.source,
      };
    }
    if (platform) {
      return {
        type: "integration",
        name:
          localize(
            `ui.components.logbook.trigger_type.${platform}` as LocalizeKeys
          ) || platform,
      };
    }
  }

  if (item.context_name) {
    return item.context_domain
      ? {
          type: "integration",
          brandDomain: item.context_domain,
          name: item.context_name,
        }
      : { type: "integration", name: item.context_name };
  }

  return undefined;
};

export const computeLogbookCause = (
  states: EntityStatesLookup,
  registries: HomeAssistantRegistries,
  localize: LocalizeFunc,
  item: LogbookEntry,
  userIdToName: Record<string, string>,
  systemUserIds?: Set<string>
): LogbookCause | undefined =>
  computeUserCause(item, userIdToName, systemUserIds) ??
  computeContextCause(states, registries, localize, item);

export const computeCausePhrase = (
  localize: LocalizeFunc,
  cause: LogbookCause
): string => {
  switch (cause.type) {
    case "user":
      return localize("ui.components.logbook.cause.by", {
        name: cause.name,
      });
    case "automation":
      return localize("ui.components.logbook.cause.by_automation", {
        name: cause.name,
      });
    case "script":
      return localize("ui.components.logbook.cause.by_script", {
        name: cause.name,
      });
    case "state":
      return localize("ui.components.logbook.cause.by_state_change", {
        name: cause.name,
      });
    case "scheduled":
      return localize("ui.components.logbook.cause.scheduled");
    case "homeassistant":
      return cause.name;
    case "integration":
      return localize("ui.components.logbook.cause.via", {
        name: cause.name,
      });
    default:
      return cause.name;
  }
};

export const isRunCause = (cause?: LogbookCause): boolean =>
  cause?.type === "automation" || cause?.type === "script";

// A row shows the run over the user who started it; the dialog shows both.
export const computeRowCause = (
  states: EntityStatesLookup,
  registries: HomeAssistantRegistries,
  localize: LocalizeFunc,
  item: LogbookEntry,
  userIdToName: Record<string, string>,
  systemUserIds?: Set<string>
): LogbookCause | undefined => {
  const contextCause = computeContextCause(states, registries, localize, item);
  if (isRunCause(contextCause)) {
    return contextCause;
  }
  return computeUserCause(item, userIdToName, systemUserIds) ?? contextCause;
};

// Only the users linked to a person can be picked. The other users are
// accounts for tools like Node-RED, so they count as integrations. A service
// call without a user carries the domain of the service, not the integration
// that acted, so it is left in other.
export const computeLogbookCauseKey = (
  item: LogbookEntry,
  cause: LogbookCause | undefined,
  personUserIds: Set<string>
): string => {
  if (cause?.type === "user") {
    return personUserIds.has(cause.userId!)
      ? logbookUserCauseKey(cause.userId!)
      : "integration";
  }
  if (cause?.type === "automation" || cause?.type === "script") {
    return cause.type;
  }
  if (
    cause?.type === "integration" &&
    item.context_event_type !== "call_service"
  ) {
    return "integration";
  }
  return "other";
};

export type LogbookGlyph =
  | { type: "state"; stateObj: HassEntityState; icon?: string }
  | { type: "automation"; script: boolean }
  | { type: "brand"; domain?: string; icon?: string };

export const computeLogbookGlyph = (
  item: LogbookEntry,
  category: LogbookEntryCategory,
  stateObj: HassEntityState | undefined,
  domain: string | undefined
): LogbookGlyph => {
  if (category === "automation") {
    return { type: "automation", script: domain === "script" };
  }
  if (stateObj) {
    return { type: "state", stateObj: stateObj, icon: item.icon };
  }
  return { type: "brand", domain, icon: item.icon };
};

export interface LogbookValue {
  text: string;
  type: "state" | "attribute" | "message";
}

export interface LogbookAttributeChange {
  name: string;
  shortName: string;
  oldValue?: string;
  newValue: string;
}

const computeAttributeChanges = (
  localize: LocalizeFunc,
  formatters: LogbookStateFormatters,
  item: LogbookEntry,
  domain: string | undefined,
  stateObj: HassEntityState | undefined
): LogbookAttributeChange[] =>
  stateObj
    ? Object.entries(item.attribute_changes ?? {}).map(
        ([attribute, change]) => {
          const name = formatters.formatEntityAttributeName(
            stateObj,
            attribute
          );
          return {
            name,
            shortName:
              localize(
                `ui.components.logbook.attribute_short_name.${domain}.${attribute}` as LocalizeKeys
              ) || name,
            oldValue:
              change.old === undefined
                ? undefined
                : bidiIsolate(
                    formatters.formatEntityAttributeValue(
                      stateObj,
                      attribute,
                      change.old
                    )
                  ),
            newValue: bidiIsolate(
              formatters.formatEntityAttributeValue(
                stateObj,
                attribute,
                change.new
              )
            ),
          };
        }
      )
    : [];

const computeLogbookValue = (
  localize: LocalizeFunc,
  formatters: LogbookStateFormatters,
  item: LogbookEntry,
  domain: string | undefined,
  stateObj: HassEntityState | undefined,
  attributeChanges: LogbookAttributeChange[],
  isRTL: boolean
): LogbookValue | undefined => {
  const changes = attributeChanges.map((change) =>
    change.oldValue === undefined
      ? localize("ui.components.logbook.attribute_set", {
          attribute: change.shortName,
          value: change.newValue,
        })
      : localize("ui.components.logbook.attribute_change", {
          attribute: change.shortName,
          old_value: change.oldValue,
          arrow: transitionArrow(isRTL),
          new_value: change.newValue,
        })
  );
  if (item.entity_id && item.state) {
    const stateText = stateObj
      ? localizeStateMessage(
          localize,
          formatters,
          item.state,
          stateObj,
          domain!,
          item
        )
      : item.state;
    return { text: [stateText, ...changes].join(" · "), type: "state" };
  }
  if (changes.length) {
    return { text: changes.join(" · "), type: "attribute" };
  }
  // Core sends run rows (carrying the automation/script entity) with a raw
  // English message; use our own label. Other messages, like logbook.log on an
  // automation or script, keep their custom text.
  const isAutomationRun =
    item.entity_id &&
    domain &&
    TRIGGER_DOMAINS.includes(domain) &&
    isRunMessage(domain, item.message);
  if (isAutomationRun) {
    return {
      text: localize(
        domain === "script"
          ? "ui.components.logbook.script_ran"
          : "ui.components.logbook.automation_triggered"
      ),
      type: "state",
    };
  }
  if (item.message) {
    return {
      text: hasContext(item)
        ? stripEntityId(item.message, item.context_entity_id)
        : item.message,
      type: "message",
    };
  }
  return undefined;
};

// `context` is the secondary location string (device ▸ area), distinct from
// the raw `context_*` fields on LogbookEntry.
export interface LogbookItem {
  category: LogbookEntryCategory;
  glyph: LogbookGlyph;
  entityId?: string;
  name?: string;
  context?: string;
  value?: LogbookValue;
  attributeChanges: LogbookAttributeChange[];
  cause?: LogbookCause;
  when: number;
}

export interface BuildLogbookItemOptions {
  nameDetail?: LogbookNameDetail;
  isRTL?: boolean;
  userIdToName?: Record<string, string>;
  systemUserIds?: Set<string>;
}

export const computeLogbookItem = (
  states: EntityStatesLookup,
  registries: HomeAssistantRegistries,
  localize: LocalizeFunc,
  formatters: LogbookStateFormatters,
  entry: LogbookEntry,
  opts: BuildLogbookItemOptions = {}
): LogbookItem => {
  const category = classifyLogbookEntry(entry);
  const domain = entry.entity_id
    ? computeDomain(entry.entity_id)
    : entry.domain;
  const currentStateObj = entry.entity_id
    ? getEntityState(states, entry.entity_id)
    : undefined;
  const historicStateObj = currentStateObj
    ? createHistoricState(currentStateObj, entry.state)
    : undefined;

  const display = entry.entity_id
    ? entityDisplay(
        currentStateObj,
        registries,
        opts.isRTL ?? false,
        opts.nameDetail
      )
    : undefined;

  const attributeChanges = computeAttributeChanges(
    localize,
    formatters,
    entry,
    domain,
    historicStateObj
  );

  return {
    category,
    glyph: computeLogbookGlyph(entry, category, historicStateObj, domain),
    entityId: entry.entity_id,
    name:
      category !== "entity" &&
      !(category === "automation" && isRunMessage(domain!, entry.message))
        ? entry.name || display?.primary
        : (display?.primary ?? entry.name),
    context: display?.secondary,
    value: computeLogbookValue(
      localize,
      formatters,
      entry,
      domain,
      historicStateObj,
      attributeChanges,
      opts.isRTL ?? false
    ),
    attributeChanges,
    cause: computeRowCause(
      states,
      registries,
      localize,
      entry,
      opts.userIdToName ?? {},
      opts.systemUserIds
    ),
    when: entry.when * 1000,
  };
};
