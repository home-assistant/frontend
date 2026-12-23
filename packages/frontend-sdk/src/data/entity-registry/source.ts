import type { EntityRegistryDisplayEntry } from "../../types";
import type { CollectionSource } from "../collection/source";
import { CONTEXT_KEYS } from "../context/keys";

export const ENTITY_REGISTRY: CollectionSource<EntityRegistryDisplayEntry> = {
  recordContext: CONTEXT_KEYS.entities,
};
