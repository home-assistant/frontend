import type {
  TimeCondition,
  VisibilityCondition,
} from "../../panels/lovelace/common/validate-condition";
import { extractConditionEntityIds } from "../../panels/lovelace/common/validate-condition";
import { ensureArray } from "../array/ensure-array";
import {
  isClientCondition,
  isDisabledCondition,
  isLogicalCondition,
  logicalChildren,
} from "./translate";

/**
 * Extract media queries from conditions recursively
 */
export function extractMediaQueries(
  conditions: VisibilityCondition[]
): string[] {
  return conditions.reduce<string[]>((array, c) => {
    if ("conditions" in c && c.conditions) {
      array.push(...extractMediaQueries(ensureArray(c.conditions)));
    }
    if (
      "condition" in c &&
      c.condition === "screen" &&
      "media_query" in c &&
      c.media_query
    ) {
      array.push(c.media_query);
    }
    return array;
  }, []);
}

/**
 * Extract time conditions from conditions recursively
 */
export function extractTimeConditions(
  conditions: VisibilityCondition[]
): TimeCondition[] {
  return conditions.reduce<TimeCondition[]>((array, c) => {
    if ("conditions" in c && c.conditions) {
      array.push(...extractTimeConditions(ensureArray(c.conditions)));
    }
    if ("condition" in c && c.condition === "time") {
      // Dashboard `time` is always the client lovelace shape.
      array.push(c as TimeCondition);
    }
    return array;
  }, []);
}

/** The entity states that the client-evaluated leaves of a tree read. */
export interface ConditionStateReads {
  entityIds: string[];
  /** `location` reads the user's person and the zones. */
  location: boolean;
}

/**
 * Find the states the client leaves read: `location`, and lovelace
 * `state` / `numeric_state` kept local. Server leaves are left out, since
 * core evaluates them. Returns `undefined` when no client leaf reads a state.
 */
export function extractConditionStateReads(
  conditions: VisibilityCondition[],
  contextEntityId?: string
): ConditionStateReads | undefined {
  const entityIds = new Set<string>();
  let location = false;
  const visit = (condition: VisibilityCondition) => {
    if (
      isDisabledCondition(condition) ||
      !isClientCondition(condition) ||
      ("enabled" in condition && typeof condition.enabled !== "boolean")
    ) {
      return;
    }
    if (isLogicalCondition(condition)) {
      logicalChildren(condition).forEach(visit);
      return;
    }
    const type = "condition" in condition ? condition.condition : "state";
    if (type === "location") {
      location = true;
      return;
    }
    if (type !== "state" && type !== "numeric_state") {
      return;
    }
    const leaf = condition as Parameters<typeof extractConditionEntityIds>[0];
    extractConditionEntityIds(leaf).forEach((id) => entityIds.add(id));
    if (!(condition as { entity?: string }).entity && contextEntityId) {
      entityIds.add(contextEntityId);
    }
  };
  conditions.forEach(visit);
  return entityIds.size || location
    ? { entityIds: [...entityIds].sort(), location }
    : undefined;
}
