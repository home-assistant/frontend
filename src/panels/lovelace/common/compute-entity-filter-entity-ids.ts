import type { EntityFilterEntityConfig } from "../entity-rows/types";
import type { Condition } from "./validate-condition";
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
