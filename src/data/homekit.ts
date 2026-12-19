import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { getCollection } from "home-assistant-js-websocket";
import type { Store } from "home-assistant-js-websocket/dist/store";
import type { HomeAssistant } from "../types";

/** Pages pass `hass`, dialogs the `apiContext` value */
export type HomeKitApi = Pick<HomeAssistant, "callWS">;

export type HomeKitManagement = "auto" | "manual";

export type HomeKitUnmatched = "keep" | "remove";

export interface HomeKitRules {
  /** `null` means the default domains */
  domains: string[] | null;
  /** `null` means the whole home */
  where: { areas: string[]; floors: string[]; labels: string[] } | null;
  always: string[];
  never: string[];
  always_globs: string[];
  never_globs: string[];
}

/** "paused" is set up but not started while Apple Home is switched off */
export type HomeKitStatus = "stopped" | "starting" | "running" | "paused";

interface HomeKitEntryStatus {
  entry_id: string;
  title: string;
  name: string;
  port: number;
  ip_address: string | null;
  advertise_ip: string[];
  disabled: boolean;
  status: HomeKitStatus;
  paired: boolean;
  setup_code: string | null;
  pairing_qr_url: string | null;
}

export interface HomeKitBridge extends HomeKitEntryStatus {
  main: boolean;
  devices: string[];
  /** Only set while the user manages the bridges */
  rules: HomeKitRules | null;
  entity_count: number;
  capacity: number;
  no_longer_matching: string[];
  waiting: string[];
  /** Entities the bridge should share but failed to add */
  not_added: string[];
}

export interface HomeKitAccessory extends HomeKitEntryStatus {
  /** Null for one from YAML whose filter names no entity */
  entity_id: string | null;
}

export interface HomeKitSuggestion {
  entity_id: string;
  reason: "not_shared" | "on_bridge";
}

export interface HomeKitOverview {
  enabled: boolean;
  management: HomeKitManagement;
  rules: HomeKitRules;
  bridges: HomeKitBridge[];
  accessories: HomeKitAccessory[];
  suggestions: HomeKitSuggestion[];
  waiting: string[];
}

export interface HomeKitEntityInfo {
  entry_id: string | null;
  /** Every bridge that shares it; bridges from before Apple Home can overlap */
  entry_ids: string[];
  kind: "bridge" | "accessory" | "waiting" | "not_added";
  show_as: string | null;
}

export interface HomeKitDomainInfo {
  id: string;
  default: boolean;
  /** Entities of this domain */
  count: number;
  /** Entities Apple Home has no accessory for */
  unsupported: number;
  unsupported_entities: string[];
}

export interface HomeKitCatalog {
  /** In the order the Types page lists them */
  domains: HomeKitDomainInfo[];
  /** Shareable entities per area, floor and label */
  areas: Record<string, number>;
  floors: Record<string, number>;
  labels: Record<string, number>;
}

export interface HomeKitPreview {
  added: string[];
  no_longer_matching: string[];
  /** Paired entities that move to another bridge */
  moved: string[];
  /** Bridges that go away */
  removed_bridges: string[];
  /** Shared by other bridges, kept as exceptions when they merge */
  exceptions: string[];
  /** Shared by two bridges, whose extra copy goes away when they merge */
  removed_duplicates: string[];
  /** Buttons and doorbells that move to another bridge when they merge */
  moved_devices: string[];
  /** Confirms this preview when applying, which is refused once it changed */
  token: string;
}

export type HomeKitEntityOptionGroup = "options" | "linked" | "video_stream";

export interface HomeKitEntityOptionField {
  name: string;
  // Selector configs as Home Assistant serializes them
  selector: Record<string, Record<string, unknown>>;
  group: HomeKitEntityOptionGroup;
}

export interface HomeKitEntityOptions {
  entry_id: string | null;
  fields: HomeKitEntityOptionField[];
  /** Without secrets, like a lock code, which are never sent back */
  values: Record<string, unknown>;
  /** The secrets that are set; leaving one out of an update keeps it */
  set_secrets: string[];
  defaults: Record<string, unknown>;
  detected: Record<string, unknown>;
  /** Bridges from before Apple Home use different options; chosen in Repairs */
  conflict: boolean;
}

export interface HomeKitEntryUpdate {
  name?: string;
  port?: number;
  ip_address?: string | null;
  advertise_ip?: string[];
  devices?: string[];
  main?: true;
}

/** Domains with a "Show as" option */
export const HOMEKIT_SHOW_AS_DOMAINS = ["switch", "valve", "climate", "fan"];

export const emptyHomeKitRules = (): HomeKitRules => ({
  domains: null,
  where: null,
  always: [],
  never: [],
  always_globs: [],
  never_globs: [],
});

export const defaultHomeKitDomains = (catalog: HomeKitCatalog): string[] =>
  catalog.domains.filter((domain) => domain.default).map((domain) => domain.id);

export const effectiveHomeKitDomains = (
  rules: HomeKitRules,
  catalog: HomeKitCatalog
): string[] => rules.domains ?? defaultHomeKitDomains(catalog);

/** Whether the rules share the default domains, also when picked one by one */
export const isDefaultHomeKitDomains = (
  domains: string[] | null,
  catalog: HomeKitCatalog
): boolean => {
  if (domains === null) {
    return true;
  }
  const defaults = defaultHomeKitDomains(catalog);
  return (
    domains.length === defaults.length &&
    domains.every((domain) => defaults.includes(domain))
  );
};

export const homeKitExceptionCount = (rules: HomeKitRules): number =>
  rules.always.length +
  rules.never.length +
  rules.always_globs.length +
  rules.never_globs.length;

export const setHomeKitEnabled = (hass: HomeKitApi, enabled: boolean) =>
  hass.callWS<undefined>({ type: "homekit/set_enabled", enabled });

/** Everything the Apple Home pages show, kept up to date by the backend */
export interface HomeKitData {
  overview: HomeKitOverview;
  /** Where each shared entity is shared */
  entities: Record<string, HomeKitEntityInfo>;
  catalog: HomeKitCatalog;
}

// The catalog only comes when its counts changed
type HomeKitMessage = Omit<HomeKitData, "catalog"> & {
  catalog?: HomeKitCatalog;
};

const subscribeHomeKitUpdates = (conn: Connection, store: Store<HomeKitData>) =>
  conn.subscribeMessage<HomeKitMessage>(
    (message) =>
      store.setState(
        { ...message, catalog: message.catalog ?? store.state!.catalog },
        true
      ),
    { type: "homekit/subscribe" }
  );

/** One subscription per connection, shared by every page and dialog */
export const subscribeHomeKit = (
  conn: Connection,
  onChange: (data: HomeKitData) => void
): UnsubscribeFunc =>
  getCollection<HomeKitData>(
    conn,
    "_homekit",
    undefined,
    subscribeHomeKitUpdates
  ).subscribe(onChange);

export const fetchHomeKitEntities = (hass: HomeKitApi, entityIds?: string[]) =>
  hass.callWS<Record<string, HomeKitEntityInfo>>({
    type: "homekit/entities",
    ...(entityIds ? { entity_ids: entityIds } : {}),
  });

export const previewHomeKitRules = (
  hass: HomeKitApi,
  rules: HomeKitRules,
  entryId?: string
) =>
  hass.callWS<HomeKitPreview>({
    type: "homekit/rules/preview",
    rules,
    entry_id: entryId,
  });

export const updateHomeKitRules = (
  hass: HomeKitApi,
  rules: HomeKitRules,
  unmatched: HomeKitUnmatched,
  entryId?: string,
  preview?: string
) =>
  hass.callWS<undefined>({
    type: "homekit/rules/update",
    rules,
    unmatched,
    entry_id: entryId,
    preview,
  });

export const previewHomeKitManagement = (
  hass: HomeKitApi,
  management: HomeKitManagement
) =>
  hass.callWS<HomeKitPreview>({
    type: "homekit/management/preview",
    management,
  });

export const setHomeKitManagement = (
  hass: HomeKitApi,
  management: HomeKitManagement,
  preview?: string
) =>
  hass.callWS<undefined>({
    type: "homekit/management/set",
    management,
    preview,
  });

/** Whether a change was refused, as what its preview showed changed since */
export const isHomeKitPreviewOutdated = (err: unknown) =>
  (err as { code?: string } | undefined)?.code === "preview_outdated";

export const createHomeKitBridge = (
  hass: HomeKitApi,
  empty: boolean,
  name?: string
) =>
  hass.callWS<{ entry_id: string | null }>({
    type: "homekit/bridge/create",
    empty,
    ...(name ? { name } : {}),
  });

export const updateHomeKitEntry = (
  hass: HomeKitApi,
  entryId: string,
  update: HomeKitEntryUpdate
) =>
  hass.callWS<undefined>({
    type: "homekit/entry/update",
    entry_id: entryId,
    ...update,
  });

export const unpairHomeKitEntry = (hass: HomeKitApi, entryId: string) =>
  hass.callWS<undefined>({ type: "homekit/entry/unpair", entry_id: entryId });

export const createHomeKitAccessory = (hass: HomeKitApi, entityId: string) =>
  hass.callWS<{ entry_id: string | null }>({
    type: "homekit/accessory/create",
    entity_id: entityId,
  });

export const shareHomeKitEntity = (
  hass: HomeKitApi,
  entityId: string,
  share: boolean
) =>
  hass.callWS<HomeKitEntityInfo | null>({
    type: "homekit/entity/share",
    entity_id: entityId,
    share,
  });

export const fetchHomeKitEntityOptions = (hass: HomeKitApi, entityId: string) =>
  hass.callWS<HomeKitEntityOptions>({
    type: "homekit/entity_config/get",
    entity_id: entityId,
  });

/** Saves only the options given, so other changes saved meanwhile stay; null removes one */
export const updateHomeKitEntityOptions = (
  hass: HomeKitApi,
  entityId: string,
  changes: Record<string, unknown>
) =>
  hass.callWS<undefined>({
    type: "homekit/entity_config/update",
    entity_id: entityId,
    changes,
  });

export const fetchHomeKitTriggerDevices = (hass: HomeKitApi) =>
  hass.callWS<{ device_id: string; name: string }[]>({
    type: "homekit/trigger_devices",
  });
