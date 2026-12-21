import type {
  HassConfig,
  HassEntityState,
  HassEntityStateAttributeBase,
  HassEntityStates,
  MessageBase,
} from "home-assistant-js-websocket";
import { computeDomain } from "../common/entity/compute_domain";
import { getEntityAreaId } from "../common/entity/context/get_entity_context";
import { DEFAULT_ENTITY_NAME } from "../common/entity/compute_entity_name_display";
import type { EntityNameItem } from "../common/entity/entity_name_config";
import { computeStateDisplayFromEntityAttributes } from "../common/entity/compute_state_display";
import { computeStateNameFromEntityAttributes } from "../common/entity/compute_state_name";
import type { EntityStatesLookup } from "../common/entity/entity_state_lookup";
import { getEntityState } from "../common/entity/entity_state_lookup";
import type { FormatEntityNameFunc } from "../common/translations/entity-state";
import type { LocalizeFunc } from "../common/translations/localize";
import type { HomeAssistant } from "../types";
import { isNumericSensorDeviceClass } from "./sensor";
import type { FrontendLocaleData } from "./translation";
import {
  isExternalStatistic,
  type Statistics,
  type StatisticsMetaData,
} from "./recorder";

const DOMAINS_USE_LAST_UPDATED = ["climate", "humidifier", "water_heater"];
const NEED_ATTRIBUTE_DOMAINS = [
  "climate",
  "humidifier",
  "input_datetime",
  "water_heater",
  "person",
  "device_tracker",
];
const LINE_ATTRIBUTES_TO_KEEP = [
  "temperature",
  "current_temperature",
  "target_temp_low",
  "target_temp_high",
  "hvac_action",
  "humidity",
  "mode",
  "action",
  "current_humidity",
];

export interface LineChartState {
  state: string;
  last_changed: number;
  attributes?: Record<string, any>;
}

export interface LineChartEntity {
  domain: string;
  name: string;
  entity_id: string;
  states: LineChartState[];
  statistics?: LineChartState[];
}

export interface LineChartUnit {
  unit: string;
  device_class?: string;
  identifier: string;
  data: LineChartEntity[];
}

export interface TimelineState {
  state_localize: string;
  state: string;
  last_changed: number;
}

export interface TimelineEntity {
  name: string;
  entity_id: string;
  data: TimelineState[];
}

export interface HistoryResult {
  line: LineChartUnit[];
  timeline: TimelineEntity[];
}

export type HistoryStates = Record<string, EntityHistoryState[]>;

export interface EntityHistoryState {
  /** state */
  s: string;
  /** attributes */
  a?: Record<string, any>;
  /** last_changed; if set, also applies to lu */
  lc?: number;
  /** last_updated */
  lu: number;
}

export interface HistoryStreamMessage {
  states: HistoryStates;
  start_time?: number; // Start time of this historical chunk
  end_time?: number; // End time of this historical chunk
}

export const entityIdHistoryNeedsAttributes = (
  states: EntityStatesLookup,
  entityId: string
) =>
  !getEntityState(states, entityId) ||
  NEED_ATTRIBUTE_DOMAINS.includes(computeDomain(entityId));

export const fetchDateWS = (
  callWS: HomeAssistant["callWS"],
  states: EntityStatesLookup,
  startTime: Date,
  endTime: Date,
  entityIds: string[],
  options: {
    minimalResponse?: boolean;
  } = {}
) => {
  const params = {
    type: "history/history_during_period",
    start_time: startTime.toISOString(),
    end_time: endTime.toISOString(),
    minimal_response: options.minimalResponse ?? true,
    no_attributes: !entityIds.some((entityId) =>
      entityIdHistoryNeedsAttributes(states, entityId)
    ),
  };
  if (entityIds.length !== 0) {
    return callWS<HistoryStates>({ ...params, entity_ids: entityIds });
  }
  return callWS<HistoryStates>(params);
};

// Rebuilding the charts for this many states takes tens of milliseconds
const LARGE_HISTORY_STATES = 100_000;
const MIN_LARGE_HISTORY_UPDATE_DELAY = 1000;

export const countHistoryStates = (history: HistoryStates): number => {
  let count = 0;
  for (const states of Object.values(history)) {
    count += states.length;
  }
  return count;
};

/** How long a live update may wait: none for a small history, else the time one chart pixel covers (1 s to `maxDelay`) */
export const computeHistoryUpdateDelay = (
  stateCount: number,
  timespanMs: number,
  chartPixels: number,
  maxDelay: number
): number =>
  stateCount < LARGE_HISTORY_STATES
    ? 0
    : Math.min(
        Math.max(timespanMs / chartPixels, MIN_LARGE_HISTORY_UPDATE_DELAY),
        maxDelay
      );

export const subscribeHistory = (
  connection: HomeAssistant["connection"],
  getStates: () => HomeAssistant["states"],
  callbackFunction: (data: HistoryStates) => void,
  startTime: Date,
  endTime: Date,
  entityIds: string[]
): Promise<() => Promise<void>> =>
  subscribeHistoryStream(connection, callbackFunction, () => ({
    type: "history/stream",
    entity_ids: entityIds,
    start_time: startTime.toISOString(),
    end_time: endTime.toISOString(),
    minimal_response: true,
    no_attributes: !entityIds.some((entityId) =>
      entityIdHistoryNeedsAttributes(getStates(), entityId)
    ),
  }));

export class HistoryStream {
  hoursToShow?: number;

  combinedHistory: HistoryStates;

  constructor(hoursToShow?: number) {
    this.hoursToShow = hoursToShow;
    this.combinedHistory = {};
  }

  processMessage(streamMessage: HistoryStreamMessage): HistoryStates {
    if (!this.combinedHistory || !Object.keys(this.combinedHistory).length) {
      this.combinedHistory = streamMessage.states;
      return this.combinedHistory;
    }
    if (!Object.keys(streamMessage.states).length) {
      // Empty messages are still sent to
      // indicate no more historical events
      return this.combinedHistory;
    }
    const purgeBeforePythonTime = this.hoursToShow
      ? (new Date().getTime() - 60 * 60 * this.hoursToShow * 1000) / 1000
      : undefined;
    const newHistory: HistoryStates = {};
    // Build the union of entity ids (existing first, then new ones) in a
    // single pass and process each entity inline. The per-entity slot is
    // always assigned below before being read, so there is no need to
    // pre-seed every key with an empty array first.
    const streamStates = streamMessage.states;
    const processEntity = (entityId: string) => {
      const inCombined = entityId in this.combinedHistory;
      const inStream = entityId in streamStates;
      if (inCombined && inStream) {
        const entityCombinedHistory = this.combinedHistory[entityId];
        const lastEntityCombinedHistory =
          entityCombinedHistory[entityCombinedHistory.length - 1];
        newHistory[entityId] = entityCombinedHistory.concat(
          streamStates[entityId]
        );
        if (streamStates[entityId][0].lu < lastEntityCombinedHistory.lu) {
          // If the history is out of order we have to sort it.
          newHistory[entityId] = newHistory[entityId].sort(
            (a, b) => a.lu - b.lu
          );
        }
      } else if (inCombined) {
        newHistory[entityId] = this.combinedHistory[entityId];
      } else {
        newHistory[entityId] = streamStates[entityId];
        return;
      }
      // Remove old history (only entities present in combinedHistory reach
      // here without an early return).
      if (purgeBeforePythonTime) {
        // Single pass: split into kept (lu >= cutoff, preserving order) and
        // track the last expired state (lu < cutoff) without allocating a
        // second array.
        const states = newHistory[entityId];
        const kept: EntityHistoryState[] = [];
        let lastExpiredState: EntityHistoryState | undefined;
        for (const state of states) {
          if (state.lu < purgeBeforePythonTime) {
            lastExpiredState = state;
          } else {
            kept.push(state);
          }
        }
        if (!lastExpiredState) {
          return;
        }
        newHistory[entityId] = kept;
        if (kept.length && kept[0].lu === purgeBeforePythonTime) {
          return;
        }
        // Update the first entry to the start time state
        // as we need to preserve the start time state and
        // only expire the rest of the history as it ages.
        lastExpiredState.lu = purgeBeforePythonTime;
        delete lastExpiredState.lc;
        kept.unshift(lastExpiredState);
      }
    };
    for (const entityId of Object.keys(this.combinedHistory)) {
      processEntity(entityId);
    }
    for (const entityId of Object.keys(streamStates)) {
      if (!(entityId in this.combinedHistory)) {
        processEntity(entityId);
      }
    }
    this.combinedHistory = newHistory;
    return this.combinedHistory;
  }
}

export const subscribeHistoryStatesTimeWindow = (
  connection: HomeAssistant["connection"],
  getStates: () => EntityStatesLookup,
  callbackFunction: (data: HistoryStates) => void,
  hoursToShow: number,
  entityIds: string[],
  noAttributes?: boolean,
  minimalResponse = true,
  significantChangesOnly = true
): Promise<() => Promise<void>> =>
  subscribeHistoryStream(
    connection,
    callbackFunction,
    () => ({
      type: "history/stream",
      entity_ids: entityIds,
      // Recomputed on every (re)subscribe so the replay window stays anchored
      // to "now" after a reconnect instead of replaying a stale window.
      start_time: new Date(
        new Date().getTime() - 60 * 60 * hoursToShow * 1000
      ).toISOString(),
      minimal_response: minimalResponse,
      significant_changes_only: significantChangesOnly,
      no_attributes:
        noAttributes ??
        !entityIds.some((entityId) =>
          entityIdHistoryNeedsAttributes(getStates(), entityId)
        ),
    }),
    hoursToShow
  );

/**
 * Subscribe to a history stream with transparent reconnect handling.
 *
 * Auto-resubscribe in home-assistant-js-websocket replays the original
 * `subscribeMessage` call, which reuses the `HistoryStream` (its
 * `combinedHistory` would merge stale state with the replayed stream) and the
 * original `start_time` (which is stale after a disconnect for time-window
 * subscriptions). Instead, we disable the library's auto-resubscribe and
 * reimplement it here: on every `ready` event we build fresh params and start
 * a fresh `HistoryStream`, so consumers don't need to listen for reconnects.
 */
const subscribeHistoryStream = async (
  connection: HomeAssistant["connection"],
  callbackFunction: (data: HistoryStates) => void,
  buildParams: () => MessageBase,
  hoursToShow?: number
): Promise<() => Promise<void>> => {
  let currentUnsub: (() => Promise<void>) | undefined;
  let disposed = false;

  const doSubscribe = async () => {
    const stream = new HistoryStream(hoursToShow);
    const unsub = await connection.subscribeMessage<HistoryStreamMessage>(
      (message) => callbackFunction(stream.processMessage(message)),
      buildParams(),
      { resubscribe: false }
    );
    if (disposed) {
      unsub().catch(() => undefined);
      return;
    }
    currentUnsub = unsub;
  };

  const onReady = () => {
    if (disposed) return;
    currentUnsub = undefined;
    // Reconnect failures (e.g. history component not yet loaded) are swallowed;
    // consumers retry via their own component-availability logic.
    doSubscribe().catch(() => undefined);
  };

  await doSubscribe();
  connection.addEventListener("ready", onReady);

  return async () => {
    disposed = true;
    connection.removeEventListener("ready", onReady);
    if (currentUnsub) {
      await currentUnsub();
    }
  };
};

const equalState = (obj1: LineChartState, obj2: LineChartState) =>
  obj1.state === obj2.state &&
  // Only compare attributes if both states have an attributes object.
  // When `minimal_response` is sent, only the first and last state
  // will have attributes except for domains in DOMAINS_USE_LAST_UPDATED.
  (!obj1.attributes ||
    !obj2.attributes ||
    LINE_ATTRIBUTES_TO_KEEP.every(
      (attr) => obj1.attributes![attr] === obj2.attributes![attr]
    ));

const getHistoryEntityName = (
  entityIds: string[],
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"]
): EntityNameItem[] => {
  const areaIds = new Set(
    entityIds
      .map((entityId) => getEntityAreaId(entityId, entities, devices))
      .filter((areaId): areaId is string => !!areaId)
  );

  return areaIds.size > 1
    ? [
        { type: "area" },
        { type: "parent_device" },
        { type: "device" },
        { type: "entity" },
      ]
    : DEFAULT_ENTITY_NAME;
};

const processTimelineEntity = (
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  config: HassConfig,
  entities: HomeAssistant["entities"],
  formatEntityName: FormatEntityNameFunc,
  nameSeparator: string,
  entityName: EntityNameItem[],
  entityId: string,
  states: EntityHistoryState[],
  current_state: HassEntityState | undefined
): TimelineEntity => {
  const data: TimelineState[] = [];
  const first: EntityHistoryState = states[0];
  for (const state of states) {
    if (data.length > 0 && state.s === data[data.length - 1].state) {
      continue;
    }

    const currentAttributes: HassEntityStateAttributeBase = {};
    if (current_state?.attributes.device_class) {
      currentAttributes.device_class = current_state?.attributes.device_class;
    }

    data.push({
      state_localize: computeStateDisplayFromEntityAttributes(
        localize,
        locale,
        config,
        entities[entityId],
        entityId,
        {
          ...(state.a || first.a),
          ...currentAttributes,
        },
        state.s
      ),
      state: state.s,
      // lc (last_changed) may be omitted if its the same
      // as lu (last_updated).
      last_changed: (state.lc ? state.lc : state.lu) * 1000,
    });
  }

  return {
    name: current_state
      ? formatEntityName(current_state, entityName, {
          separator: nameSeparator,
        }) || current_state.entity_id
      : computeStateNameFromEntityAttributes(entityId, first.a ?? {}),
    entity_id: entityId,
    data,
  };
};

const processLineChartEntities = (
  unit: string,
  device_class: string | undefined,
  entities: HistoryStates,
  currentStates: HassEntityStates,
  formatEntityName: FormatEntityNameFunc,
  nameSeparator: string,
  entityName: EntityNameItem[]
): LineChartUnit => {
  const data: LineChartEntity[] = [];

  const entityIds = Object.keys(entities);

  entityIds.forEach((entityId) => {
    const states = entities[entityId];
    const first: EntityHistoryState = states[0];
    const domain = computeDomain(entityId);
    const useLastUpdated = DOMAINS_USE_LAST_UPDATED.includes(domain);
    const processedStates: LineChartState[] = [];

    for (const state of states) {
      let processedState: LineChartState;

      if (useLastUpdated) {
        processedState = {
          state: state.s,
          last_changed: state.lu * 1000,
          attributes: {},
        };

        for (const attr of LINE_ATTRIBUTES_TO_KEEP) {
          if (state.a && attr in state.a) {
            processedState.attributes![attr] = state.a[attr];
          }
        }
      } else {
        processedState = {
          state: state.s,
          // lc (last_changed) may be omitted if its the same
          // as lu (last_updated).
          last_changed: (state.lc ? state.lc : state.lu) * 1000,
          attributes: {},
        };
      }

      const len = processedStates.length;
      if (
        len > 1 &&
        equalState(processedState, processedStates[len - 1]) &&
        equalState(processedState, processedStates[len - 2])
      ) {
        continue;
      }

      processedStates.push(processedState);
    }

    const name =
      entityId in currentStates
        ? formatEntityName(currentStates[entityId], entityName, {
            separator: nameSeparator,
          }) || entityId
        : computeStateNameFromEntityAttributes(
            entityId,
            first.a && "friendly_name" in first.a ? first.a : {}
          );

    data.push({
      domain,
      name,
      entity_id: entityId,
      states: processedStates,
    });
  });

  return {
    unit,
    device_class,
    identifier: entityIds.join(""),
    data,
  };
};

const SPECIAL_DOMAIN_CLASSES: Record<string, string | undefined> = {
  climate: "temperature",
  humidifier: "humidity",
  water_heater: "temperature",
};

const NUMERICAL_DOMAINS = ["counter", "input_number", "number"];

const isNumericFromDomain = (domain: string) =>
  NUMERICAL_DOMAINS.includes(domain);

const isNumericFromAttributes = (attributes: Record<string, any>) =>
  "unit_of_measurement" in attributes || "state_class" in attributes;

const BLANK_UNIT = " ";

/**
 * Attributes for an external statistic, which has no entity. Without them the
 * history names the series after its ID and shows it without a unit.
 */
const statisticAttributes = (
  metadata: StatisticsMetaData | undefined
): Record<string, string> => {
  const attributes: Record<string, string> = {};
  if (metadata?.name) {
    attributes.friendly_name = metadata.name;
  }
  if (metadata?.statistics_unit_of_measurement) {
    attributes.unit_of_measurement = metadata.statistics_unit_of_measurement;
  }
  return attributes;
};

export const convertStatisticsToHistory = (
  states: HassEntityStates,
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  config: HassConfig,
  locale: FrontendLocaleData,
  localize: LocalizeFunc,
  formatEntityName: FormatEntityNameFunc,
  rtl: boolean,
  statistics: Statistics,
  statisticIds: string[],
  splitDeviceClasses = false,
  statisticsMetadata?: Record<string, StatisticsMetaData>
): HistoryResult => {
  // Maintain the statistic id ordering
  const orderedStatistics: Statistics = {};
  statisticIds.forEach((id) => {
    if (id in statistics) {
      orderedStatistics[id] = statistics[id];
    }
  });

  // Convert statistics to HistoryResult format
  const statsHistoryStates: HistoryStates = {};
  Object.entries(orderedStatistics).forEach(([key, value]) => {
    // Other statistics keep a blank unit, so that they merge into the history
    // line of their entity even after the entity was removed.
    const attributes = isExternalStatistic(key)
      ? statisticAttributes(statisticsMetadata?.[key])
      : {};
    const entityHistoryStates: EntityHistoryState[] = value.map((e) => ({
      s: e.mean != null ? e.mean.toString() : e.state!.toString(),
      lc: e.end / 1000,
      a: attributes,
      lu: e.end / 1000,
    }));
    statsHistoryStates[key] = entityHistoryStates;
  });

  const statisticsHistory = computeHistory(
    states,
    entities,
    devices,
    config,
    locale,
    localize,
    formatEntityName,
    rtl,
    statsHistoryStates,
    [],
    splitDeviceClasses,
    true
  );

  // remap states array to statistics array
  (statisticsHistory?.line || []).forEach((item) => {
    item.data.forEach((data) => {
      data.statistics = data.states;
      data.states = [];
    });
  });

  return statisticsHistory;
};

export const limitedHistoryFromStateObj = (
  state: HassEntityState
): EntityHistoryState[] => [
  {
    s: state.state,
    a: state.attributes,
    lu: new Date(state.last_updated).getTime() / 1000,
  },
];
export const computeHistory = (
  states: HassEntityStates,
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  config: HassConfig,
  locale: FrontendLocaleData,
  localize: LocalizeFunc,
  formatEntityName: FormatEntityNameFunc,
  rtl: boolean,
  stateHistory: HistoryStates,
  entityIds: string[],
  splitDeviceClasses = false,
  forceNumeric = false
): HistoryResult => {
  const nameSeparator = rtl ? " ◂ " : " ▸ ";
  const lineChartDevices: Record<string, HistoryStates> = {};
  const timelineDevices: TimelineEntity[] = [];

  const localStateHistory: HistoryStates = {};

  // Create a limited history from stateObj if entity has no recorded history.
  const allEntities = new Set([...entityIds, ...Object.keys(stateHistory)]);
  allEntities.forEach((entity) => {
    if (entity in stateHistory) {
      localStateHistory[entity] = stateHistory[entity];
    } else if (states[entity]) {
      localStateHistory[entity] = limitedHistoryFromStateObj(states[entity]);
    }
  });

  const entityName = getHistoryEntityName(
    Object.keys(localStateHistory).filter(
      (entityId) => localStateHistory[entityId].length > 0
    ),
    entities,
    devices
  );

  if (!localStateHistory) {
    return { line: [], timeline: [] };
  }
  Object.keys(localStateHistory).forEach((entityId) => {
    const stateInfo = localStateHistory[entityId];
    if (stateInfo.length === 0) {
      return;
    }

    const domain = computeDomain(entityId);

    const currentState = entityId in states ? states[entityId] : undefined;
    const numericStateFromHistory =
      currentState || isNumericFromDomain(domain)
        ? undefined
        : stateInfo.find(
            (state) => state.a && isNumericFromAttributes(state.a)
          );

    let unit: string | undefined;

    const isNumeric = isNumericEntity(
      domain,
      currentState,
      numericStateFromHistory,
      forceNumeric
    );

    if (isNumeric) {
      unit =
        currentState?.attributes.unit_of_measurement ||
        numericStateFromHistory?.a?.unit_of_measurement ||
        BLANK_UNIT;
    } else {
      unit = {
        zone: localize("ui.dialogs.more_info_control.zone.graph_unit"),
        climate: config.unit_system.temperature,
        humidifier: "%",
        water_heater: config.unit_system.temperature,
      }[domain];
    }

    const deviceClass: string | undefined =
      SPECIAL_DOMAIN_CLASSES[domain] ||
      (currentState?.attributes || numericStateFromHistory?.a)?.device_class;

    const key = computeGroupKey(unit, deviceClass, splitDeviceClasses);

    if (!unit) {
      timelineDevices.push(
        processTimelineEntity(
          localize,
          locale,
          config,
          entities,
          formatEntityName,
          nameSeparator,
          entityName,
          entityId,
          stateInfo,
          currentState
        )
      );
    } else if (
      key &&
      key in lineChartDevices &&
      entityId in lineChartDevices[key]
    ) {
      lineChartDevices[key][entityId].push(...stateInfo);
    } else if (key) {
      if (!(key in lineChartDevices)) {
        lineChartDevices[key] = {};
      }
      lineChartDevices[key][entityId] = stateInfo;
    }
  });

  const unitStates = Object.keys(lineChartDevices).map((key) => {
    const splitKey = key.split("_");
    const unit = splitKey[0];
    const deviceClass = splitKey.slice(1).join("_") || undefined;
    return processLineChartEntities(
      unit,
      deviceClass,
      lineChartDevices[key],
      states,
      formatEntityName,
      nameSeparator,
      entityName
    );
  });

  return { line: unitStates, timeline: timelineDevices };
};

export const computeGroupKey = (
  unit: string | undefined,
  device_class: string | undefined,
  splitDeviceClasses: boolean
) => (splitDeviceClasses ? `${unit}_${device_class || ""}` : unit);

export const isNumericEntity = (
  domain: string,
  currentState: HassEntityState | undefined,
  numericStateFromHistory: EntityHistoryState | undefined,
  forceNumeric = false
): boolean =>
  forceNumeric ||
  isNumericFromDomain(domain) ||
  (currentState != null && isNumericFromAttributes(currentState.attributes)) ||
  (currentState != null &&
    domain === "sensor" &&
    isNumericSensorDeviceClass(currentState.attributes.device_class)) ||
  numericStateFromHistory != null;

// Non-numeric domains that computeHistory gives a unit, so they get a line chart
const LINE_CHART_DOMAINS = ["climate", "humidifier", "water_heater", "zone"];

export const isTimelineEntity = (
  domain: string,
  currentState: HassEntityState | undefined
): boolean =>
  !isNumericEntity(domain, currentState, undefined) &&
  !LINE_CHART_DOMAINS.includes(domain);

export interface ExpectedHistoryCharts {
  lines: number;
  timelineRows: number;
}

/* How many line charts and timeline rows `computeHistory` will draw these
   entities' history in, guessed from their current states, so their space
   can be held while it loads */
export const expectedHistoryCharts = (
  entityIds: string[],
  states: HassEntityStates,
  temperatureUnit: string,
  splitDeviceClasses = false
): ExpectedHistoryCharts => {
  const lineGroups = new Set<string | undefined>();

  let timelineRows = 0;

  // computeHistory draws each entity once, however often it's listed
  new Set(entityIds).forEach((entityId) => {
    const domain = computeDomain(entityId);

    const stateObj: HassEntityState | undefined = states[entityId];

    if (isTimelineEntity(domain, stateObj)) {
      timelineRows++;

      return;
    }

    const unit = isNumericEntity(domain, stateObj, undefined)
      ? stateObj?.attributes.unit_of_measurement || BLANK_UNIT
      : ({
          climate: temperatureUnit,
          humidifier: "%",
          water_heater: temperatureUnit,
        }[domain] ?? domain);

    const deviceClass =
      SPECIAL_DOMAIN_CLASSES[domain] || stateObj?.attributes.device_class;

    lineGroups.add(computeGroupKey(unit, deviceClass, splitDeviceClasses));
  });

  return { lines: lineGroups.size, timelineRows };
};

export const mergeHistoryResults = (
  historyResult: HistoryResult,
  ltsResult: HistoryResult | undefined,
  states: HassEntityStates,
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  formatEntityName: FormatEntityNameFunc,
  rtl: boolean,
  splitDeviceClasses = true
): HistoryResult => {
  if (!ltsResult) {
    return historyResult;
  }
  const result: HistoryResult = { ...historyResult, line: [] };

  const entityIds = [
    ...historyResult.line.flatMap((item) =>
      item.data.map((data) => data.entity_id)
    ),
    ...ltsResult.line.flatMap((item) =>
      item.data.map((data) => data.entity_id)
    ),
    ...historyResult.timeline.map((item) => item.entity_id),
    ...ltsResult.timeline.map((item) => item.entity_id),
  ];

  const entityName = getHistoryEntityName(entityIds, entities, devices);

  const nameSeparator = rtl ? " ◂ " : " ▸ ";

  const lookup: Record<
    string,
    { historyItem?: LineChartUnit; ltsItem?: LineChartUnit }
  > = {};

  const historyItemByEntity = new Map<string, LineChartUnit>();
  for (const item of historyResult.line) {
    const key = computeGroupKey(
      item.unit,
      item.device_class,
      splitDeviceClasses
    );
    if (key) {
      lookup[key] = {
        historyItem: item,
      };
    }
    for (const { entity_id } of item.data) {
      historyItemByEntity.set(entity_id, item);
    }
  }

  const addLtsItem = (item: LineChartUnit) => {
    const key = computeGroupKey(
      item.unit,
      item.device_class,
      splitDeviceClasses
    );
    if (!key) {
      return;
    }
    const entry = (lookup[key] ??= {});
    if (entry.ltsItem) {
      entry.ltsItem.data.push(...item.data);
    } else {
      entry.ltsItem = { ...item, data: [...item.data] };
    }
  };

  for (const item of ltsResult.line) {
    if (item.unit !== BLANK_UNIT) {
      addLtsItem(item);
      continue;
    }
    // Entities missing from hass.states when statistics were fetched have no
    // unit, so each takes the unit of the history line it is in
    for (const data of item.data) {
      const { unit, device_class } =
        historyItemByEntity.get(data.entity_id) ?? item;
      addLtsItem({ ...item, unit, device_class, data: [data] });
    }
  }

  for (const { historyItem, ltsItem } of Object.values(lookup)) {
    if (!historyItem || !ltsItem) {
      // Only one result has data for this item, so just push it directly instead of merging.
      result.line.push(historyItem || ltsItem!);
      continue;
    }

    const newLineItem: LineChartUnit = { ...historyItem, data: [] };
    const historyDataByEntity = new Map(
      historyItem.data.map((d) => [d.entity_id, d])
    );
    const ltsDataByEntity = new Map(ltsItem.data.map((d) => [d.entity_id, d]));
    const entityIdsToMerge = new Set([
      ...historyDataByEntity.keys(),
      ...ltsDataByEntity.keys(),
    ]);

    for (const entity of entityIdsToMerge) {
      const historyDataItem = historyDataByEntity.get(entity);
      const ltsDataItem = ltsDataByEntity.get(entity);

      if (!historyDataItem || !ltsDataItem) {
        newLineItem.data.push(historyDataItem || ltsDataItem!);
        continue;
      }

      // Remove statistics that overlap with states
      const oldestState =
        historyDataItem.states[0]?.last_changed ||
        // If no state, fall back to the max last changed of the last statistics (so approve all)
        ltsDataItem.statistics![ltsDataItem.statistics!.length - 1]
          .last_changed + 1;

      const statistics: LineChartState[] = [];
      for (const s of ltsDataItem.statistics!) {
        if (s.last_changed >= oldestState) {
          break;
        }
        statistics.push(s);
      }

      newLineItem.data.push(
        statistics.length === 0
          ? // All statistics overlapped with states, so just push the states
            historyDataItem
          : {
              ...historyDataItem,
              statistics,
            }
      );
    }
    result.line.push(newLineItem);
  }

  result.line = result.line.map((item) => ({
    ...item,
    data: item.data.map((data) => {
      const state = states[data.entity_id];

      return {
        ...data,
        ...(state && {
          name:
            formatEntityName(state, entityName, {
              separator: nameSeparator,
            }) || data.entity_id,
        }),
      };
    }),
  }));

  result.timeline = result.timeline.map((item) => {
    const state = states[item.entity_id];

    return {
      ...item,
      ...(state && {
        name:
          formatEntityName(state, entityName, {
            separator: nameSeparator,
          }) || item.entity_id,
      }),
    };
  });

  return result;
};
