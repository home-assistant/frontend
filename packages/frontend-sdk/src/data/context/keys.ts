/**
 * Keys of the contexts the Home Assistant frontend provides. They are part of
 * the public API of the frontend and must match `src/data/context/index.ts`.
 */
export const CONTEXT_KEYS = {
  entities: "entities",
  entityStatesHub: "entityStatesHub",
  states: "states",
} as const;
