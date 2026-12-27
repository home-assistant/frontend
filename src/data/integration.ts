import type { Connection } from "home-assistant-js-websocket";
import { createCollection } from "home-assistant-js-websocket";
import type { LocalizeFunc } from "../common/translations/localize";
import { GITHUB_CORE_ISSUES_URL } from "../common/url/github";
import {
  createQueryString,
  type QueryParamConfig,
} from "../common/url/query-params";
import { sanitizeHttpUrl } from "../common/url/sanitize-http-url";
import { debounce } from "../common/util/debounce";
import type { HomeAssistant } from "../types";

export const integrationsWithPanel = {
  bluetooth: "config/bluetooth",
  dhcp: "config/dhcp",
  infrared: "config/infrared",
  lorawan: "config/lorawan",
  matter: "config/matter",
  modbus: "config/modbus",
  mqtt: "config/mqtt",
  radio_frequency: "config/radio-frequency",
  ssdp: "config/ssdp",
  thread: "config/thread",
  usb: "config/serial",
  zeroconf: "config/zeroconf",
  zha: "config/zha/dashboard",
  zwave_js: "config/zwave_js/dashboard",
};

/**
 * The panel an integration is configured in, if it has one of its own.
 *
 * An integration can register a panel at runtime; the built-in ones above are
 * the fallback for those that do not.
 */
export const getConfigPanelPath = (
  domain: string,
  panels: HomeAssistant["panels"]
): string | undefined =>
  Object.values(panels).find((panel) => panel.config_panel_domain === domain)
    ?.url_path || integrationsWithPanel[domain];

export type IntegrationType =
  | "device"
  | "helper"
  | "hub"
  | "service"
  | "hardware"
  | "entity"
  | "system"
  | "virtual";

export type InstallationType = "built_in" | "marketplace" | "custom";
export type DomainManifestLookup = Record<string, IntegrationManifest>;

export interface IntegrationManifest {
  is_built_in: boolean;
  overwrites_built_in?: boolean;
  installation_type?: InstallationType;
  domain: string;
  name: string;
  config_flow?: boolean;
  documentation?: string;
  issue_tracker?: string;
  dependencies?: string[];
  after_dependencies?: string[];
  codeowners?: string[];
  requirements?: string[];
  ssdp?: { manufacturer?: string; modelName?: string; st?: string }[];
  zeroconf?: (
    | string
    | {
        type: string;
        macaddress?: string;
        manufacturer?: string;
        model?: string;
        name?: string;
        properties?: Record<string, string>;
      }
  )[];
  homekit?: { models?: string[] };
  integration_type?: IntegrationType;
  // Categories like `energy` or subcategories like `energy.ev_charging`
  categories?: string[];
  loggers?: string[];
  quality_scale?:
    | "bronze"
    | "silver"
    | "gold"
    | "platinum"
    | "no_score"
    | "internal"
    | "legacy"
    | "custom";
  iot_class?:
    | "assumed_state"
    | "calculated"
    | "cloud_polling"
    | "cloud_push"
    | "local_polling"
    | "local_push";
  single_config_entry?: boolean;
  version?: string;
}
export interface IntegrationSetup {
  domain: string;
  seconds?: number;
}

export interface IntegrationLogInfo {
  domain: string;
  level?: number;
}

export enum LogSeverity {
  CRITICAL = 50,
  ERROR = 40,
  WARNING = 30,
  INFO = 20,
  DEBUG = 10,
  NOTSET = 0,
}

export type IntegrationLogPersistance = "none" | "once" | "permanent";

/**
 * A custom integration supplies its own manifest, so its URLs are untrusted
 * input. Strip them here, where manifests enter the frontend, so no consumer can
 * turn one into a link that runs script.
 */
const sanitizeManifest = <T extends IntegrationManifest | undefined>(
  manifest: T
): T =>
  manifest
    ? ({
        ...manifest,
        documentation: sanitizeHttpUrl(manifest.documentation),
        issue_tracker: sanitizeHttpUrl(manifest.issue_tracker),
      } as T)
    : manifest;

const integrationIssuesQueryParams = {
  string: ["q"],
} as const satisfies QueryParamConfig;

export const integrationIssuesUrl = (
  domain: string,
  manifest: IntegrationManifest
) =>
  sanitizeHttpUrl(manifest.issue_tracker) ||
  `${GITHUB_CORE_ISSUES_URL}?${createQueryString(
    { q: `is:issue is:open label:"integration: ${domain}"` },
    integrationIssuesQueryParams
  )}`;

export const domainToName = (
  localize: LocalizeFunc,
  domain: string,
  manifest?: IntegrationManifest
) => localize(`component.${domain}.title`) || manifest?.name || domain;

export const fetchIntegrationManifests = (
  callWS: HomeAssistant["callWS"],
  integrations?: string[]
) => {
  const params: any = {
    type: "manifest/list",
  };
  if (integrations) {
    params.integrations = integrations;
  }
  return callWS<IntegrationManifest[]>(params).then((manifests) =>
    manifests.map(sanitizeManifest)
  );
};

export const fetchIntegrationManifestsCollection = async (
  connection: Connection,
  setValue: (value: DomainManifestLookup) => void
): Promise<() => void> => {
  const fetched = await connection.sendMessagePromise<IntegrationManifest[]>({
    type: "manifest/list",
  });
  const manifests: DomainManifestLookup = {};
  for (const manifest of fetched) {
    manifests[manifest.domain] = sanitizeManifest(manifest);
  }
  setValue(manifests);
  // One-time fetch — nothing to unsubscribe from
  return () => {
    // noop
  };
};

export const fetchIntegrationManifest = (
  hass: Pick<HomeAssistant, "callWS">,
  integration: string
) =>
  hass
    .callWS<IntegrationManifest>({ type: "manifest/get", integration })
    .then(sanitizeManifest);

export const fetchIntegrationSetups = (callWS: HomeAssistant["callWS"]) =>
  callWS<IntegrationSetup[]>({ type: "integration/setup_info" });

export const fetchIntegrationLogInfo = (conn) =>
  conn.sendMessagePromise({
    type: "logger/log_info",
  });

export const setIntegrationLogLevel = (
  callWS: HomeAssistant["callWS"],
  integration: string,
  level: string,
  persistence: IntegrationLogPersistance
) =>
  callWS({
    type: "logger/integration_log_level",
    integration,
    level,
    persistence,
  });

const subscribeLogInfoUpdates = (conn, store) =>
  conn.subscribeEvents(
    debounce(
      () =>
        fetchIntegrationLogInfo(conn).then((log_infos) =>
          store.setState(log_infos, true)
        ),
      200,
      true
    ),
    "logging_changed"
  );

export const subscribeLogInfo = (
  conn: Connection,
  onChange: (devices: IntegrationLogInfo[]) => void
) =>
  createCollection<IntegrationLogInfo[]>(
    "_integration_log_info",
    fetchIntegrationLogInfo,
    subscribeLogInfoUpdates,
    conn,
    onChange
  );

export const waitForIntegrationSetup = (
  callWS: HomeAssistant["callWS"],
  domain: string
) =>
  callWS<{ integration_loaded: boolean }>({
    type: "integration/wait",
    domain,
  });
