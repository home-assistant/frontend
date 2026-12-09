// Match Core's entity ID format. Only the domain disallows repeated underscores.
const ENTITY_ID = /^[a-z\d]+(?:_[a-z\d]+)*\.[a-z\d](?:[a-z\d_]*[a-z\d])?$/i;
const ENTITY_REGISTRY_ID = /^[a-f\d]{32}$/;

const isEntityReference = (value: unknown): boolean =>
  typeof value === "string" &&
  (ENTITY_ID.test(value) || ENTITY_REGISTRY_ID.test(value));

export const hasInvalidConditionEntityId = (condition: unknown): boolean => {
  if (Array.isArray(condition)) {
    return condition.some(hasInvalidConditionEntityId);
  }
  if (!condition || typeof condition !== "object") {
    return false;
  }

  const config = condition as Record<string, unknown>;
  switch (config.condition) {
    case "state":
    case "numeric_state": {
      const ids =
        typeof config.entity_id === "string"
          ? config.entity_id.split(",").map((id) => id.trim())
          : config.entity_id;
      return !Array.isArray(ids) || ids.some((id) => !isEntityReference(id));
    }
    case "and":
    case "or":
    case "not":
      return hasInvalidConditionEntityId(config.conditions);
    default:
      if (config.condition !== undefined) {
        return (
          Array.isArray(config.condition) &&
          hasInvalidConditionEntityId(config.condition)
        );
      }
      return (
        hasInvalidConditionEntityId(config.and) ||
        hasInvalidConditionEntityId(config.or) ||
        hasInvalidConditionEntityId(config.not)
      );
  }
};
