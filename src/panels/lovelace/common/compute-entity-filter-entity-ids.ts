import { ensureArray } from "../../../common/array/ensure-array";
import type { ConditionStateReads } from "../../../common/condition/extract";
import type { EntityFilterEntityConfig } from "../entity-rows/types";
import type { Condition, LegacyCondition } from "./validate-condition";
import { extractConditionEntityIds } from "./validate-condition";

/** Entity IDs whose states an entity filter reads. */
export const computeEntityFilterEntityIds = (
  configEntities: EntityFilterEntityConfig[],
  conditions: Condition[] | undefined
): string[] => {
  const entityIds = extractConditionEntityIds(conditions);
  for (const entityConf of configEntities) {
    entityIds.add(entityConf.entity);
    extractConditionEntityIds(entityConf.conditions).forEach((entityId) =>
      entityIds.add(entityId)
    );
  }
  return [...entityIds];
};

const hasLocationCondition = (
  conditions: (Condition | LegacyCondition)[] | Condition | undefined
): boolean =>
  ensureArray(conditions)?.some(
    (condition) =>
      "condition" in condition &&
      (condition.condition === "location" ||
        ("conditions" in condition &&
          hasLocationCondition(condition.conditions)))
  ) ?? false;

/** The states an entity filter reads, see {@link computeEntityFilterEntityIds}. */
export const computeEntityFilterStateReads = (
  configEntities: EntityFilterEntityConfig[],
  conditions: Condition[] | undefined
): ConditionStateReads => ({
  entityIds: computeEntityFilterEntityIds(configEntities, conditions),
  location:
    hasLocationCondition(conditions) ||
    configEntities.some((entityConf) =>
      hasLocationCondition(entityConf.conditions)
    ),
});
