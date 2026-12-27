import type { HassEntityStates } from "home-assistant-js-websocket";
import type { ActionConfig } from "../../../data/lovelace/config/action";
import type { LovelaceConfig } from "../../../data/lovelace/config/types";

export const EXCLUDED_DOMAINS = ["zone", "persistent_notification"];

const addFromAction = (entities: Set<string>, actionConfig: ActionConfig) => {
  if (
    actionConfig.action !== "call-service" ||
    (!actionConfig.target?.entity_id &&
      !actionConfig.service_data?.entity_id &&
      !actionConfig.data?.entity_id)
  ) {
    return;
  }
  let entityIds =
    actionConfig.service_data?.entity_id ??
    actionConfig.data?.entity_id ??
    actionConfig.target?.entity_id;
  if (!Array.isArray(entityIds)) {
    entityIds = [entityIds];
  }
  for (const entityId of entityIds as string[]) {
    entities.add(entityId);
  }
};

const addEntityId = (entities: Set<string>, entity) => {
  if (!entity) {
    return;
  }
  if (typeof entity === "string") {
    entities.add(entity);
    return;
  }

  if (entity.entity) {
    entities.add(entity.entity);
  }
  if (entity.camera_image) {
    entities.add(entity.camera_image);
  }
  if (entity.tap_action) {
    addFromAction(entities, entity.tap_action);
  }
  if (entity.hold_action) {
    addFromAction(entities, entity.hold_action);
  }
};

const addEntities = (entities: Set<string>, obj) => {
  if (!obj) {
    return;
  }
  if (obj.entity) {
    addEntityId(entities, obj.entity);
  }
  if (obj.entities && Array.isArray(obj.entities)) {
    obj.entities.forEach((entity) => addEntityId(entities, entity));
  }
  if (obj.card) {
    addEntities(entities, obj.card);
  }
  if (obj.cards && Array.isArray(obj.cards)) {
    obj.cards.forEach((card) => addEntities(entities, card));
  }
  if (obj.elements && Array.isArray(obj.elements)) {
    obj.elements.forEach((card) => addEntities(entities, card));
  }
  if (obj.badges && Array.isArray(obj.badges)) {
    obj.badges.forEach((badge) => addEntityId(entities, badge));
  }
  if (obj.sections && Array.isArray(obj.sections)) {
    obj.sections.forEach((section) => addEntities(entities, section));
  }
};

export const computeUsedEntities = (config: LovelaceConfig): Set<string> => {
  const entities = new Set<string>();
  config.views.forEach((view) => {
    addEntities(entities, view);
  });
  return entities;
};

export const calcUnusedEntities = (
  states: HassEntityStates,
  usedEntities: Set<string>
): Set<string> => {
  const unusedEntities = new Set<string>();

  for (const entity of Object.keys(states)) {
    if (
      !usedEntities.has(entity) &&
      !EXCLUDED_DOMAINS.includes(entity.split(".", 1)[0])
    ) {
      unusedEntities.add(entity);
    }
  }

  return unusedEntities;
};

export const computeUnusedEntities = (
  states: HassEntityStates,
  config: LovelaceConfig
): Set<string> => {
  const usedEntities = computeUsedEntities(config);
  const unusedEntities = calcUnusedEntities(states, usedEntities);
  return unusedEntities;
};
