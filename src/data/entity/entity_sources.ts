import type { EntityStatesLookup } from "../../common/entity/entity_state_lookup";
import { timeCachePromiseFunc } from "../../common/util/time-cache-function-promise";
import type { HomeAssistant } from "../../types";

interface EntitySource {
  domain: string;
}

export type EntitySources = Record<string, EntitySource>;

const caches = new WeakMap<HomeAssistant["callWS"], Record<string, unknown>>();

export const fetchEntitySourcesWithCache = (
  callWS: HomeAssistant["callWS"],
  states: EntityStatesLookup
): Promise<EntitySources> => {
  let cache = caches.get(callWS);
  if (!cache) {
    cache = {};
    caches.set(callWS, cache);
  }
  const stateCount =
    states instanceof Map ? states.size : Object.keys(states).length;
  return timeCachePromiseFunc(
    "_entitySources",
    // cache for 30 seconds
    30000,
    () => callWS<EntitySources>({ type: "entity/source" }),
    // We base the cache on number of states. If number of states
    // changes we force a refresh
    () => stateCount,
    cache
  );
};
