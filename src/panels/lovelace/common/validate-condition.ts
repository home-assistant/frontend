import type { HassEntityState } from "home-assistant-js-websocket";
import { ensureArray } from "../../../common/array/ensure-array";
import {
  checkTimeInRange,
  isValidTimeString,
} from "../../../common/datetime/check_time";
import {
  WEEKDAYS_SHORT,
  type WeekdayShort,
} from "../../../common/datetime/weekday";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { EntityStatesLookup } from "../../../common/entity/entity_state_lookup";
import {
  getEntityState,
  hasEntityState,
} from "../../../common/entity/entity_state_lookup";
import { isValidEntityId } from "../../../common/entity/valid_entity_id";
import type {
  NumericStateCondition as CoreNumericStateCondition,
  PlatformCondition as CorePlatformCondition,
  StateCondition as CoreStateCondition,
  SunCondition,
  TemplateCondition,
  ZoneCondition,
} from "../../../data/automation";
import type { DeviceCondition } from "../../../data/device/device_automation";
import { UNKNOWN } from "../../../data/entity/entity";
import { getUserPerson } from "../../../data/person";
import { resolveEntityIDs } from "../../../data/selector";
import type { HassServiceTargetWithExclude } from "../../../data/target";
import type { HomeAssistant } from "../../../types";

export type Condition =
  | ViewColumnsCondition
  | LocationCondition
  | NumericStateCondition
  | StateCondition
  | ScreenCondition
  | TimeCondition
  | UserCondition
  | OrCondition
  | AndCondition
  | NotCondition;

// Legacy conditional card condition
export interface LegacyCondition {
  entity?: string;
  state?: string | string[];
  state_not?: string | string[];
}

interface BaseCondition {
  condition: string;
}

export interface ConditionContext {
  max_columns?: number;
  entity_id?: string;
}

export interface ViewColumnsCondition extends BaseCondition {
  condition: "view_columns";
  min?: number;
  max?: number;
}

export const LOCATION_MATCH_MODES = ["any_zone", "active_zone"] as const;

export type LocationMatchMode = (typeof LOCATION_MATCH_MODES)[number];

export interface LocationCondition extends BaseCondition {
  condition: "location";
  /** Legacy: matches the person state (active zone name). */
  locations?: string[];
  /** Zones selected directly or through a label, area or floor. */
  target?: HassServiceTargetWithExclude;
  /**
   * `any_zone` (default) matches the zones in the person `in_zones`.
   * `active_zone` matches only the zone shown as the person state, like
   * `locations`, so passive zones never match. Both match the state when
   * `in_zones` is empty, as it is for legacy device trackers.
   */
  match_mode?: LocationMatchMode;
  /** Matches the person state `not_home`, which passive zones don't change. */
  away?: boolean;
}

export interface NumericStateCondition extends BaseCondition {
  condition: "numeric_state";
  entity?: string;
  attribute?: string;
  below?: string | number;
  above?: string | number;
}

export interface StateCondition extends BaseCondition {
  condition: "state";
  entity?: string;
  attribute?: string;
  state?: string | string[];
  state_not?: string | string[];
}

export interface ScreenCondition extends BaseCondition {
  condition: "screen";
  media_query?: string;
}

export interface TimeCondition extends BaseCondition {
  condition: "time";
  after?: string;
  before?: string;
  weekdays?: WeekdayShort[];
}

export interface UserCondition extends BaseCondition {
  condition: "user";
  users?: string[];
}

export interface OrCondition extends BaseCondition {
  condition: "or";
  conditions?: Condition[];
}

export interface AndCondition extends BaseCondition {
  condition: "and";
  conditions?: Condition[];
}

export interface NotCondition extends BaseCondition {
  condition: "not";
  conditions?: Condition[];
}

/**
 * Dashboard visibility: client-only lovelace types (`screen`, `user`,
 * `view_columns`, `location`, `time`) plus core automation conditions.
 * Lovelace `state`/`numeric_state` (`entity`) and core (`entity_id`) both
 * exist; existing dashboards keep the old shape until edited.
 * See `common/condition/translate.ts`.
 */
export type VisibilityCondition =
  | ScreenCondition
  | UserCondition
  | ViewColumnsCondition
  | LocationCondition
  | TimeCondition
  | StateCondition
  | NumericStateCondition
  | LegacyCondition
  | CoreVisibilityCondition
  | VisibilityLogicalCondition;

/**
 * Core conditions used for dashboard visibility. Omits client `time` and
 * `trigger`. `PlatformCondition` also covers core `state` / `numeric_state`.
 */
export type CoreVisibilityCondition =
  | CoreStateCondition
  | CoreNumericStateCondition
  | SunCondition
  | ZoneCondition
  | TemplateCondition
  | DeviceCondition
  | CorePlatformCondition;

/**
 * Mixed `and` / `or` / `not`. `conditions` may be one item or a list.
 */
export interface VisibilityLogicalCondition extends BaseCondition {
  condition: "and" | "or" | "not";
  conditions?: VisibilityCondition | VisibilityCondition[];
}

/** The parts of `hass` the condition checks read. */
export type ConditionHass = Pick<
  HomeAssistant,
  "user" | "locale" | "config" | "entities" | "devices" | "areas"
> & { states: EntityStatesLookup };

function getValueFromEntityId(
  hass: ConditionHass,
  value: string
): string | undefined {
  return isValidEntityId(value)
    ? getEntityState(hass.states, value)?.state
    : undefined;
}

function checkStateCondition(
  condition: StateCondition | LegacyCondition,
  hass: ConditionHass,
  context: ConditionContext
) {
  // Prefer core `entity_id` over lovelace `entity` / the host entity.
  const entityId =
    ("entity_id" in condition
      ? (condition as { entity_id?: string }).entity_id
      : undefined) ||
    condition.entity ||
    context.entity_id;
  const stateObj = entityId ? getEntityState(hass.states, entityId) : undefined;
  const attribute = "attribute" in condition ? condition.attribute : undefined;
  let state: string;
  if (!stateObj) {
    state = UNKNOWN;
  } else if (attribute) {
    const attrValue = stateObj.attributes[attribute];
    state = attrValue == null ? UNKNOWN : String(attrValue);
  } else {
    state = stateObj.state;
  }
  let value = condition.state ?? condition.state_not;

  // Guard against invalid/incomplete condition configuration
  if (value === undefined) {
    return false;
  }

  // Handle entity_id, UI should be updated for conditional card (filters does not have UI for now)
  if (Array.isArray(value)) {
    const entityValues = value
      .map((v) => getValueFromEntityId(hass, v))
      .filter((v): v is string => v !== undefined);
    value = [...value, ...entityValues];
  } else if (typeof value === "string") {
    const entityValue = getValueFromEntityId(hass, value);
    value = [value];
    if (entityValue) {
      value.push(entityValue);
    }
  }

  return condition.state != null
    ? ensureArray(value).includes(state)
    : !ensureArray(value).includes(state);
}

function checkStateNumericCondition(
  condition: NumericStateCondition,
  hass: ConditionHass,
  context: ConditionContext
) {
  // Prefer core `entity_id` over lovelace `entity` / the host entity.
  const entityId =
    ("entity_id" in condition
      ? (condition as { entity_id?: string }).entity_id
      : undefined) ||
    condition.entity ||
    context.entity_id;
  const stateObj = entityId ? getEntityState(hass.states, entityId) : undefined;
  const state = condition.attribute
    ? stateObj?.attributes[condition.attribute]
    : stateObj?.state;
  let above = condition.above;
  let below = condition.below;

  // Handle entity_id, UI should be updated for conditional card (filters does not have UI for now)
  if (typeof above === "string") {
    above = getValueFromEntityId(hass, above) ?? above;
  }
  if (typeof below === "string") {
    below = getValueFromEntityId(hass, below) ?? below;
  }

  // Number() turns null and blank strings into 0, which is not a reading
  if (state == null || (typeof state === "string" && !state.trim())) {
    return false;
  }

  const numericState = Number(state);
  const numericAbove = Number(above);
  const numericBelow = Number(below);

  if (isNaN(numericState)) {
    return false;
  }

  return (
    (condition.above == null ||
      isNaN(numericAbove) ||
      numericAbove < numericState) &&
    (condition.below == null ||
      isNaN(numericBelow) ||
      numericBelow > numericState)
  );
}

function checkViewColumnsCondition(
  condition: ViewColumnsCondition,
  context: ConditionContext
) {
  if (!context.max_columns) return true;
  return (
    (condition.min == null || context.max_columns >= condition.min) &&
    (condition.max == null || context.max_columns <= condition.max)
  );
}

function checkScreenCondition(condition: ScreenCondition, _: ConditionHass) {
  return condition.media_query
    ? matchMedia(condition.media_query).matches
    : false;
}

function checkTimeCondition(
  condition: Omit<TimeCondition, "condition">,
  hass: ConditionHass
) {
  return checkTimeInRange(hass, condition);
}

function checkLocationCondition(
  condition: LocationCondition,
  hass: ConditionHass
) {
  const stateObj = getUserPerson(hass.user?.id, hass.states);
  if (!stateObj) {
    return false;
  }
  if (condition.locations?.includes(stateObj.state)) {
    return true;
  }
  // Passive zones don't change the state, so this can match while `in_zones`
  // lists one.
  if (condition.away === true && stateObj.state === "not_home") {
    return true;
  }
  if (!isValidTarget(condition.target)) {
    return false;
  }
  const zones = resolveLocationZones(
    hass.states,
    hass.entities,
    hass.devices,
    hass.areas,
    condition.target
  );
  const inZones = stateObj.attributes.in_zones;
  // Legacy device trackers don't report `in_zones` (person only adds
  // zone.home for them), so their state, the active zone name, is all there
  // is. Trackers that do report it have an empty list only when `not_home`.
  if (!Array.isArray(inZones) || inZones.length === 0) {
    // A zone can be named "not_home", but that state means away.
    return (
      stateObj.state !== "not_home" &&
      zones.some((zoneId) => activeZoneState(hass, zoneId) === stateObj.state)
    );
  }
  if (condition.match_mode === "active_zone") {
    // Zone names aren't unique, so find the zone the person is in that set
    // their state, rather than comparing the selected zones' names.
    const activeZone = inZones.find(
      (zoneId) => activeZoneState(hass, zoneId) === stateObj.state
    );
    return activeZone !== undefined && zones.includes(activeZone);
  }
  return inZones.some((zone) => zones.includes(zone));
}

/**
 * The person state while a zone is their active zone: `home` for zone.home,
 * otherwise the zone name. Passive zones never become the state.
 */
function activeZoneState(
  hass: ConditionHass,
  zoneId: string
): string | undefined {
  const stateObj = getEntityState(hass.states, zoneId);
  if (!stateObj || stateObj.attributes.passive) {
    return undefined;
  }
  return zoneId === "zone.home" ? "home" : stateObj.attributes.friendly_name;
}

const TARGET_KEYS = [
  "entity_id",
  "device_id",
  "area_id",
  "floor_id",
  "label_id",
] as const;

const isIdList = (value: unknown): boolean =>
  typeof value === "string" ||
  (Array.isArray(value) && value.every((id) => typeof id === "string"));

const isTargetMapping = (
  target: unknown,
  allowExclude: boolean
): target is HassServiceTargetWithExclude =>
  typeof target === "object" &&
  target !== null &&
  !Array.isArray(target) &&
  Object.entries(target).every(([key, value]) =>
    key === "exclude"
      ? allowExclude && isTargetMapping(value, false)
      : (TARGET_KEYS as readonly string[]).includes(key) && isIdList(value)
  );

/**
 * YAML can hold anything here. Like `targetStruct`, only a mapping of target
 * keys to IDs, with an optional `exclude` of the same shape, is usable;
 * anything else would throw while resolving zones.
 */
const isValidTarget = (
  target: unknown
): target is HassServiceTargetWithExclude => isTargetMapping(target, true);

const ZONE_TARGET_SELECTOR = { target: { entity: { domain: "zone" } } };

interface ResolvedZones {
  entities: HomeAssistant["entities"];
  devices: HomeAssistant["devices"];
  areas: HomeAssistant["areas"];
  zones: string[];
}

// Keyed by target so each card keeps its own entry. Resolving scans the
// registries, so only redo it when one of them changes.
const resolvedZonesCache = new WeakMap<
  HassServiceTargetWithExclude,
  ResolvedZones
>();

/**
 * Zone entity IDs selected directly or through a label, area or floor, that
 * currently have a state.
 */
export function resolveLocationZones(
  states: EntityStatesLookup,
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  target: HassServiceTargetWithExclude
): string[] {
  // Checked on every call rather than cached, so a zone that loses its state
  // is dropped and a directly selected zone that appears later is picked up.
  return resolveTargetZones(states, entities, devices, areas, target).filter(
    (zoneId) => hasEntityState(states, zoneId)
  );
}

function resolveTargetZones(
  states: EntityStatesLookup,
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  target: HassServiceTargetWithExclude
): string[] {
  const cached = resolvedZonesCache.get(target);
  if (
    cached &&
    cached.entities === entities &&
    cached.devices === devices &&
    cached.areas === areas
  ) {
    return cached.zones;
  }
  // Resolving skips entities without a state, such as zones while they
  // reload. Give registered zones a placeholder state so the result only
  // depends on the registries; zones without a state are left out per check.
  let zoneStates: EntityStatesLookup = states;
  let placeholders: Map<string, HassEntityState> | undefined;
  for (const entityId of Object.keys(entities)) {
    if (
      computeDomain(entityId) === "zone" &&
      !hasEntityState(states, entityId)
    ) {
      if (!placeholders) {
        placeholders =
          states instanceof Map
            ? new Map(states)
            : new Map(Object.entries(states));
        zoneStates = placeholders;
      }
      placeholders.set(entityId, {
        entity_id: entityId,
        attributes: {},
      } as HassEntityState);
    }
  }
  const zones = resolveEntityIDs(
    zoneStates,
    target,
    entities,
    devices,
    areas,
    ZONE_TARGET_SELECTOR
  ).filter((entityId) => computeDomain(entityId) === "zone");
  resolvedZonesCache.set(target, { entities, devices, areas, zones });
  return zones;
}

function checkUserCondition(condition: UserCondition, hass: ConditionHass) {
  return condition.users && hass.user?.id
    ? condition.users.includes(hass.user.id)
    : false;
}

function checkAndCondition(
  condition: AndCondition,
  hass: ConditionHass,
  context: ConditionContext
) {
  if (!condition.conditions) return true;
  return checkConditionsMet(condition.conditions, hass, context);
}

function checkNotCondition(
  condition: NotCondition,
  hass: ConditionHass,
  context: ConditionContext
) {
  if (!condition.conditions) return true;
  return !condition.conditions.some((c) =>
    checkConditionsMet([c], hass, context)
  );
}

function checkOrCondition(
  condition: OrCondition,
  hass: ConditionHass,
  context: ConditionContext
) {
  if (!condition.conditions) return true;
  return condition.conditions.some((c) =>
    checkConditionsMet([c], hass, context)
  );
}

/**
 * Return the result of applying conditions
 * @param conditions conditions to apply
 * @param hass Home Assistant object
 * @param context optional context for conditions that need runtime information
 * @returns true if conditions are respected
 */
export function checkConditionsMet(
  conditions: (Condition | LegacyCondition)[],
  hass: ConditionHass,
  context: ConditionContext
): boolean {
  return conditions.every((c) => {
    if ("condition" in c) {
      switch (c.condition) {
        case "view_columns":
          return checkViewColumnsCondition(c, context);
        case "time":
          return checkTimeCondition(c, hass);
        case "screen":
          return checkScreenCondition(c, hass);
        case "user":
          return checkUserCondition(c, hass);
        case "location":
          return checkLocationCondition(c, hass);
        case "numeric_state":
          return checkStateNumericCondition(c, hass, context);
        case "and":
          return checkAndCondition(c, hass, context);
        case "not":
          return checkNotCondition(c, hass, context);
        case "or":
          return checkOrCondition(c, hass, context);
        default:
          return checkStateCondition(c, hass, context);
      }
    }
    return checkStateCondition(c, hass, context);
  });
}

/**
 * Collects every entity ID the conditions read, so a card can track only
 * those states. Accepts a single condition because logical groups may hold
 * one child instead of a list.
 */
export function extractConditionEntityIds(
  conditions:
    (Condition | LegacyCondition)[] | Condition | LegacyCondition | undefined
): Set<string> {
  const entityIds = new Set<string>();
  // Core format `entity_id` is checked before lovelace `entity`
  const addEntity = (condition: { entity?: string; entity_id?: string }) => {
    if (typeof condition.entity_id === "string") {
      entityIds.add(condition.entity_id);
    }
    if (condition.entity) {
      entityIds.add(condition.entity);
    }
  };
  for (const condition of ensureArray(conditions) ?? []) {
    if ("condition" in condition && condition.condition === "numeric_state") {
      addEntity(condition);
      if (
        typeof condition.above === "string" &&
        isValidEntityId(condition.above)
      ) {
        entityIds.add(condition.above);
      }
      if (
        typeof condition.below === "string" &&
        isValidEntityId(condition.below)
      ) {
        entityIds.add(condition.below);
      }
    } else if (!("condition" in condition) || condition.condition === "state") {
      addEntity(condition);
      [
        ...(ensureArray(condition.state) ?? []),
        ...(ensureArray(condition.state_not) ?? []),
      ].forEach((state) => {
        if (!!state && isValidEntityId(state)) {
          entityIds.add(state);
        }
      });
    } else if ("conditions" in condition && condition.conditions) {
      extractConditionEntityIds(condition.conditions).forEach((entityId) =>
        entityIds.add(entityId)
      );
    }
  }
  return entityIds;
}

function validateStateCondition(condition: StateCondition | LegacyCondition) {
  return condition.state != null || condition.state_not != null;
}

function validateScreenCondition(condition: ScreenCondition) {
  return condition.media_query != null;
}

function validateTimeCondition(condition: TimeCondition) {
  // Check if time strings are present and non-empty
  const hasAfter = condition.after != null && condition.after !== "";
  const hasBefore = condition.before != null && condition.before !== "";
  const hasTime = hasAfter || hasBefore;

  const hasWeekdays =
    condition.weekdays != null && condition.weekdays.length > 0;
  const weekdaysValid =
    !hasWeekdays ||
    condition.weekdays!.every((w: WeekdayShort) => WEEKDAYS_SHORT.includes(w));

  // Validate time string formats if present
  const timeStringsValid =
    (!hasAfter || isValidTimeString(condition.after!)) &&
    (!hasBefore || isValidTimeString(condition.before!));

  // Prevent after and before being identical (creates zero-length interval)
  const timeRangeValid =
    !hasAfter || !hasBefore || condition.after !== condition.before;

  return (
    (hasTime || hasWeekdays) &&
    weekdaysValid &&
    timeStringsValid &&
    timeRangeValid
  );
}

function validateUserCondition(condition: UserCondition) {
  return condition.users != null;
}

function validateLocationCondition(condition: LocationCondition) {
  if (condition.target != null && !isValidTarget(condition.target)) {
    return false;
  }
  if (condition.away != null && typeof condition.away !== "boolean") {
    return false;
  }
  if (
    condition.match_mode != null &&
    !LOCATION_MATCH_MODES.includes(condition.match_mode)
  ) {
    return false;
  }
  // `locations` matches the person state while `target` defaults to
  // `in_zones`, so mixing them can't keep both when the editor converts it.
  if (
    condition.locations != null &&
    (condition.target != null || condition.match_mode != null)
  ) {
    return false;
  }
  return (
    condition.locations != null ||
    condition.target != null ||
    condition.away === true
  );
}

function validateAndCondition(condition: AndCondition) {
  return condition.conditions != null;
}

function validateNotCondition(condition: NotCondition) {
  return condition.conditions != null;
}

function validateOrCondition(condition: OrCondition) {
  return condition.conditions != null;
}

function validateViewColumnsCondition(condition: ViewColumnsCondition) {
  return condition.min != null || condition.max != null;
}

function validateNumericStateCondition(condition: NumericStateCondition) {
  return condition.above != null || condition.below != null;
}
/**
 * Validate the conditions config for the UI
 * @param conditions conditions to apply
 * @returns true if conditions are validated
 */
export function validateConditionalConfig(
  conditions: VisibilityCondition[]
): boolean {
  return conditions.every((visibilityCondition) => {
    const c = visibilityCondition as Condition | LegacyCondition;
    if ("condition" in c) {
      switch (c.condition) {
        case "view_columns":
          return validateViewColumnsCondition(c);
        case "screen":
          return validateScreenCondition(c);
        case "time":
          return validateTimeCondition(c);
        case "user":
          return validateUserCondition(c);
        case "location":
          return validateLocationCondition(c);
        case "numeric_state":
          return validateNumericStateCondition(c);
        case "state":
          return validateStateCondition(c);
        case "and":
          return validateAndCondition(c);
        case "not":
          return validateNotCondition(c);
        case "or":
          return validateOrCondition(c);
        default:
          // template / sun / zone / device / integrations: core validates these.
          return true;
      }
    }
    return validateStateCondition(c);
  });
}

/**
 * Build a condition for filters
 * @param condition condition to apply
 * @param entityId base the condition on that entity
 * @returns a new condition with entity id
 */
export function addEntityToCondition<T extends VisibilityCondition>(
  condition: T,
  entityId: string
): T {
  if ("conditions" in condition && condition.conditions) {
    return {
      ...condition,
      conditions: ensureArray(
        condition.conditions as VisibilityCondition | VisibilityCondition[]
      ).map((c) => addEntityToCondition(c, entityId)),
    } as T;
  }

  // Entity-less lovelace state/numeric_state (including `{ entity, state }`)
  // target the host entity. Don't stamp `entity` onto a core `entity_id` leaf.
  const type = (condition as { condition?: string }).condition ?? "state";
  if (
    (type === "state" || type === "numeric_state") &&
    !("entity_id" in condition)
  ) {
    return {
      ...condition,
      entity: (condition as { entity?: string }).entity || entityId,
    };
  }
  return condition;
}
