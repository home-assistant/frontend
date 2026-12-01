import type { Connection } from "home-assistant-js-websocket";
import { getCollection } from "home-assistant-js-websocket";
import type { Store } from "home-assistant-js-websocket/dist/store";
import { debounce } from "../common/util/debounce";
import { deepEqual } from "../common/util/deep-equal";
import { preserveUnchangedItems } from "../common/util/preserve-unchanged-record";
import type { AreaRegistryEntry } from "./area/area_registry";

const fetchAreaRegistry = (conn: Connection) =>
  conn.sendMessagePromise<AreaRegistryEntry[]>({
    type: "config/area_registry/list",
  });

const fetchAreaRegistryKeepingUnchanged = (conn: Connection) =>
  fetchAreaRegistry(conn).then((areas) =>
    preserveUnchangedItems(
      getAreaRegistryCollection(conn).state,
      areas,
      (area) => area.area_id,
      deepEqual
    )
  );

const subscribeAreaRegistryUpdates = (
  conn: Connection,
  store: Store<AreaRegistryEntry[]>
) =>
  conn.subscribeEvents(
    debounce(
      () =>
        fetchAreaRegistryKeepingUnchanged(conn).then((areas) =>
          store.setState(areas, true)
        ),
      500,
      true
    ),
    "area_registry_updated"
  );

const getAreaRegistryCollection = (conn: Connection) =>
  getCollection<AreaRegistryEntry[]>(
    conn,
    "_areaRegistry",
    fetchAreaRegistryKeepingUnchanged,
    subscribeAreaRegistryUpdates
  );

export const subscribeAreaRegistry = (
  conn: Connection,
  onChange: (areas: AreaRegistryEntry[]) => void
) => getAreaRegistryCollection(conn).subscribe(onChange);
