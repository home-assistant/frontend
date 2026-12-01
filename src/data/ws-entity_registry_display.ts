import type { Connection } from "home-assistant-js-websocket";
import { getCollection } from "home-assistant-js-websocket";
import type { Store } from "home-assistant-js-websocket/dist/store";
import { debounce } from "../common/util/debounce";
import { deepEqual } from "../common/util/deep-equal";
import { preserveUnchangedItems } from "../common/util/preserve-unchanged-record";
import type { EntityRegistryDisplayEntryResponse } from "./entity/entity_registry";
import { fetchEntityRegistryDisplay } from "./entity/entity_registry";

// Unchanged entries stay the ones `hass.entities` was built from, so both share
// their strings and label arrays.
const fetchEntityRegistryDisplayKeepingUnchanged = (conn: Connection) =>
  fetchEntityRegistryDisplay(conn).then((registry) => {
    preserveUnchangedItems(
      getEntityRegistryDisplayCollection(conn).state?.entities,
      registry.entities,
      (entity) => entity.ei,
      deepEqual
    );
    return registry;
  });

const subscribeEntityRegistryDisplayUpdates = (
  conn: Connection,
  store: Store<EntityRegistryDisplayEntryResponse>
) =>
  conn.subscribeEvents(
    debounce(
      () =>
        fetchEntityRegistryDisplayKeepingUnchanged(conn).then((entities) =>
          store.setState(entities, true)
        ),
      500,
      true
    ),
    "entity_registry_updated"
  );

const getEntityRegistryDisplayCollection = (conn: Connection) =>
  getCollection<EntityRegistryDisplayEntryResponse>(
    conn,
    "_entityRegistryDisplay",
    fetchEntityRegistryDisplayKeepingUnchanged,
    subscribeEntityRegistryDisplayUpdates
  );

export const subscribeEntityRegistryDisplay = (
  conn: Connection,
  onChange: (entities: EntityRegistryDisplayEntryResponse) => void
) => getEntityRegistryDisplayCollection(conn).subscribe(onChange);
