import type { Connection } from "home-assistant-js-websocket";
import { getCollection } from "home-assistant-js-websocket";
import type { Store } from "home-assistant-js-websocket/dist/store";
import { debounce } from "../common/util/debounce";
import { deepEqual } from "../common/util/deep-equal";
import { preserveUnchangedItems } from "../common/util/preserve-unchanged-record";
import type { FloorRegistryEntry } from "./floor_registry";

const fetchFloorRegistry = (conn: Connection) =>
  conn.sendMessagePromise<FloorRegistryEntry[]>({
    type: "config/floor_registry/list",
  });

const fetchFloorRegistryKeepingUnchanged = (conn: Connection) =>
  fetchFloorRegistry(conn).then((floors) =>
    preserveUnchangedItems(
      getFloorRegistryCollection(conn).state,
      floors,
      (floor) => floor.floor_id,
      deepEqual
    )
  );

const subscribeFloorRegistryUpdates = (
  conn: Connection,
  store: Store<FloorRegistryEntry[]>
) =>
  conn.subscribeEvents(
    debounce(
      () =>
        fetchFloorRegistryKeepingUnchanged(conn).then((floors) =>
          store.setState(floors, true)
        ),
      500,
      true
    ),
    "floor_registry_updated"
  );

const getFloorRegistryCollection = (conn: Connection) =>
  getCollection<FloorRegistryEntry[]>(
    conn,
    "_floorRegistry",
    fetchFloorRegistryKeepingUnchanged,
    subscribeFloorRegistryUpdates
  );

export const subscribeFloorRegistry = (
  conn: Connection,
  onChange: (floors: FloorRegistryEntry[]) => void
) => getFloorRegistryCollection(conn).subscribe(onChange);
