import type { Auth, Connection, HassConfig } from "home-assistant-js-websocket";
import {
  callService,
  ERR_CONNECTION_LOST,
  ERR_INVALID_AUTH,
  flushEntityStates,
  subscribeConfig,
  subscribeEntityStates,
  subscribeServices,
} from "home-assistant-js-websocket";
import { fireEvent } from "../common/dom/fire_event";
import { whenDocumentVisible } from "../common/dom/when-document-visible";
import { computeEntityNameDisplayWithoutContext } from "../common/entity/compute_entity_name_display";
import { promiseTimeout } from "../common/util/promise-timeout";
import type { AreaRegistryEntry } from "../data/area/area_registry";
import { subscribeAreaRegistry } from "../data/area/area_registry";
import { broadcastConnectionStatus } from "../data/connection-status";
import type { DeviceRegistryEntry } from "../data/device/device_registry";
import { subscribeDeviceRegistry } from "../data/device/device_registry";
import {
  subscribeFrontendSystemData,
  subscribeFrontendUserData,
} from "../data/frontend";
import { forwardHaptic } from "../data/haptics";
import {
  getServiceCallEntityIds,
  serviceCallWillDisconnect,
} from "../data/service";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../data/translation";
import type { EntityRegistryDisplayEntryResponse } from "../data/entity/entity_registry";
import { subscribeEntityRegistryDisplay } from "../data/ws-entity_registry_display";
import { deepEqual } from "../common/util/deep-equal";
import {
  preserveUnchangedItems,
  preserveUnchangedRecord,
} from "../common/util/preserve-unchanged-record";
import type { FloorRegistryEntry } from "../data/floor_registry";
import { subscribeFloorRegistry } from "../data/ws-floor_registry";
import type { WindowWithPreloads } from "../data/preloads";
import { subscribePanels } from "../data/ws-panels";
import { translationMetadata } from "../resources/translations-metadata";
import type {
  Constructor,
  HomeAssistant,
  ServiceCallRequest,
  ServiceCallResponse,
} from "../types";
import {
  addBrandsAuth,
  clearBrandsTokenRefresh,
  fetchAndScheduleBrandsAccessToken,
} from "../util/brands-url";
import { getLocalLanguage } from "../util/common-translation";
import { fetchWithAuth } from "../util/fetch-with-auth";
import { getState } from "../util/ha-pref-storage";
import hassCallApi, { hassCallApiRaw } from "../util/hass-call-api";
import { callWS, setDebugConnection } from "../util/websocket";
import { EntityStateThrottler } from "./entity-state-throttler";
import type { HassBaseEl } from "./hass-base-mixin";

export const connectionMixin = <T extends Constructor<HassBaseEl>>(
  superClass: T
) =>
  class extends superClass {
    private __backendPingInterval?: ReturnType<typeof setInterval>;

    private __stateThrottler?: EntityStateThrottler;

    private __cleanupStateThrottle?: () => void;

    public connectedCallback() {
      super.connectedCallback();
      if (this.hass?.connection && !this.__stateThrottler) {
        this._setupStateThrottle(this.hass.connection);
        if (!document.hidden) {
          flushEntityStates(this.hass.connection);
        }
      }
    }

    public disconnectedCallback() {
      super.disconnectedCallback();
      this.__cleanupStateThrottle?.();
    }

    protected initializeHass(auth: Auth, conn: Connection) {
      const language = getLocalLanguage();

      this.hass = {
        auth,
        connection: conn,
        connected: true,
        states: null as any,
        entities: null as any,
        devices: null as any,
        areas: null as any,
        floors: null as any,
        config: null as any,
        themes: null as any,
        selectedTheme: null,
        panels: null as any,
        services: null as any,
        user: null as any,
        userData: undefined,
        systemData: undefined,
        panelUrl: (this as any)._panelUrl,
        language,
        selectedLanguage: null,
        locale: {
          language,
          number_format: NumberFormat.language,
          time_format: TimeFormat.language,
          date_format: DateFormat.language,
          time_zone: TimeZone.local,
          first_weekday: FirstWeekday.language,
        },
        localize: () => "",
        translationMetadata,
        kioskMode: false,
        dockedSidebar: "docked",
        vibrate: true,
        debugConnection: __DEV__,
        suspendWhenHidden: true,
        enableShortcuts: true,
        hassUrl: (path = "") =>
          addBrandsAuth(
            new URL(path, auth.data.hassUrl).toString(),
            auth.data.hassUrl
          ),
        callService: async (
          domain,
          service,
          serviceData,
          target,
          notifyOnError = true,
          returnResponse = false
        ) => {
          if (this.hass?.debugConnection) {
            // eslint-disable-next-line no-console
            console.log(
              "Calling service",
              domain,
              service,
              serviceData,
              target
            );
          }
          try {
            this.__stateThrottler?.markUserAction();
            const response = (await callService(
              conn,
              domain,
              service,
              serviceData ?? {},
              target,
              returnResponse
            )) as ServiceCallResponse;
            this._reportEntityControlToExternalApp(
              domain,
              service,
              serviceData,
              target
            );
            return response;
          } catch (err: any) {
            if (
              err.error?.code === ERR_CONNECTION_LOST &&
              serviceCallWillDisconnect(domain, service, serviceData)
            ) {
              this._reportEntityControlToExternalApp(
                domain,
                service,
                serviceData,
                target
              );
              return { context: { id: "" } };
            }
            if (this.hass?.debugConnection) {
              // eslint-disable-next-line no-console
              console.error(
                "Error calling service",
                domain,
                service,
                serviceData,
                target
              );
            }
            if (notifyOnError) {
              forwardHaptic(this, "failure");
              const localize = await this.hass!.loadBackendTranslation(
                "exceptions",
                err.translation_domain
              );
              const localizedErrorMessage = localize(
                `component.${err.translation_domain}.exceptions.${err.translation_key}.message`,
                err.translation_placeholders
              );
              const message =
                localizedErrorMessage ||
                (this as any).hass.localize(
                  "ui.notification_toast.action_failed",
                  "service",
                  `${domain}/${service}`
                ) +
                  ` ${
                    err.message ||
                    (err.error?.code === ERR_CONNECTION_LOST
                      ? "connection lost"
                      : "unknown error")
                  }`;
              fireEvent(this as any, "hass-notification", {
                message,
                duration: 10000,
              });
            }
            throw err;
          }
        },
        callApi: async (method, path, parameters, headers) =>
          hassCallApi(auth, method, path, parameters, headers),
        // callApiRaw introduced in 2024.11
        callApiRaw: async (method, path, parameters, headers, signal) =>
          hassCallApiRaw(auth, method, path, parameters, headers, signal),
        fetchWithAuth: (
          path: string,
          init: Parameters<typeof fetchWithAuth>[2]
        ) => fetchWithAuth(auth, `${auth.data.hassUrl}${path}`, init),
        // For messages that do not get a response
        sendWS: (msg) => {
          if (this.hass?.debugConnection) {
            // eslint-disable-next-line no-console
            console.log("Sending", msg);
          }
          conn.sendMessage(msg);
        },
        // For messages that expect a response
        callWS: <R>(msg) => callWS<R>(conn, msg),
        loadBackendTranslation: (category, integration?, configFlow?) =>
          // @ts-ignore
          this._loadHassTranslations(
            this.hass?.language,
            category,
            integration,
            configFlow
          ),
        loadFragmentTranslation: (fragment) =>
          // @ts-ignore
          this._loadFragmentTranslations(this.hass?.language, fragment),
        formatEntityState: (stateObj, state) =>
          (state != null ? state : stateObj.state) ?? "",
        formatEntityStateToParts: (stateObj, state) => [
          {
            type: "value",
            value: (state != null ? state : stateObj.state) ?? "",
          },
        ],
        formatEntityAttributeName: (_stateObj, attribute) => attribute,
        formatEntityAttributeValue: (stateObj, attribute, value) =>
          value != null ? value : (stateObj.attributes[attribute] ?? ""),
        formatEntityAttributeValueToParts: (stateObj, attribute, value) => [
          {
            type: "value",
            value:
              value != null ? value : (stateObj.attributes[attribute] ?? ""),
          },
        ],
        formatEntityName: computeEntityNameDisplayWithoutContext,
        ...getState(),
        ...this._pendingHass,
      };

      setDebugConnection(this.hass.debugConnection);

      this.hassConnected();
    }

    protected hassConnected() {
      super.hassConnected();

      const conn = this.hass!.connection;

      broadcastConnectionStatus("connected");

      conn.addEventListener("ready", () => this.hassReconnected());
      conn.addEventListener("disconnected", () => this.hassDisconnected());
      // If we reconnect after losing connection and auth is no longer valid.
      conn.addEventListener("reconnect-error", (_conn, err) => {
        if (err === ERR_INVALID_AUTH) {
          broadcastConnectionStatus("auth-invalid");
          location.reload();
        }
      });

      const getThrottleMs = this._setupStateThrottle(conn);

      subscribeEntityStates(
        conn,
        (states) => {
          if (this.__stateThrottler) {
            this.__stateThrottler.measureUpdate(() =>
              this._updateHass({ states })
            );
          } else {
            this._updateHass({ states });
          }
        },
        "_ent" in conn ? undefined : { throttleMs: getThrottleMs }
      );
      // A refetch returns new objects for every entry. Putting the unchanged
      // previous ones back into the store's list keeps one copy, shared with
      // `hass`.
      let entityRegEntries:
        EntityRegistryDisplayEntryResponse["entities"] | undefined;
      let deviceRegEntries: DeviceRegistryEntry[] | undefined;
      let areaRegEntries: AreaRegistryEntry[] | undefined;
      let floorRegEntries: FloorRegistryEntry[] | undefined;
      subscribeEntityRegistryDisplay(conn, (entityReg) => {
        entityRegEntries = preserveUnchangedItems(
          entityRegEntries,
          entityReg.entities,
          (entity) => entity.ei,
          deepEqual
        );
        const entities: HomeAssistant["entities"] = {};
        for (const entity of entityReg.entities) {
          entities[entity.ei] = {
            entity_id: entity.ei,
            device_id: entity.di,
            area_id: entity.ai,
            next_name_part: entity.np,
            labels: entity.lb,
            translation_key: entity.tk,
            platform: entity.pl,
            entity_category:
              entity.ec !== undefined
                ? entityReg.entity_categories[entity.ec]
                : undefined,
            has_entity_name: entity.hn,
            name: entity.en,
            icon: entity.ic,
            hidden: entity.hb,
            display_precision: entity.dp,
          };
        }
        const updatedEntities = preserveUnchangedRecord(
          this.hass?.entities,
          entities,
          deepEqual
        );
        // When the display payload is unchanged (a registry event that doesn't
        // touch it), skip the update entirely instead of churning a new hass.
        if (updatedEntities !== this.hass?.entities) {
          this._updateHass({ entities: updatedEntities });
        }
      });
      subscribeDeviceRegistry(conn, (deviceReg) => {
        deviceRegEntries = preserveUnchangedItems(
          deviceRegEntries,
          deviceReg,
          (device) => device.id,
          deepEqual
        );
        const devices: HomeAssistant["devices"] = {};
        for (const device of deviceReg) {
          devices[device.id] = device;
        }
        const updatedDevices = preserveUnchangedRecord(
          this.hass?.devices,
          devices,
          deepEqual
        );
        if (updatedDevices !== this.hass?.devices) {
          this._updateHass({ devices: updatedDevices });
        }
      });
      subscribeAreaRegistry(conn, (areaReg) => {
        areaRegEntries = preserveUnchangedItems(
          areaRegEntries,
          areaReg,
          (area) => area.area_id,
          deepEqual
        );
        const areas: HomeAssistant["areas"] = {};
        for (const area of areaReg) {
          areas[area.area_id] = area;
        }
        const updatedAreas = preserveUnchangedRecord(
          this.hass?.areas,
          areas,
          deepEqual,
          true
        );
        if (updatedAreas !== this.hass?.areas) {
          this._updateHass({ areas: updatedAreas });
        }
      });
      subscribeFloorRegistry(conn, (floorReg) => {
        floorRegEntries = preserveUnchangedItems(
          floorRegEntries,
          floorReg,
          (floor) => floor.floor_id,
          deepEqual
        );
        const floors: HomeAssistant["floors"] = {};
        for (const floor of floorReg) {
          floors[floor.floor_id] = floor;
        }
        const updatedFloors = preserveUnchangedRecord(
          this.hass?.floors,
          floors,
          deepEqual,
          true
        );
        if (updatedFloors !== this.hass?.floors) {
          this._updateHass({ floors: updatedFloors });
        }
      });
      subscribeConfig(conn, (config) => this._updateHass({ config }));
      subscribeServices(conn, (services) => this._updateHass({ services }));
      subscribePanels(conn, (panels) => this._updateHass({ panels }));
      // Catch errors to userData and systemData subscription (e.g. if the
      // backend isn't up to date) and set to null so frontend can continue
      subscribeFrontendUserData(conn, "core", ({ value: userData }) =>
        this._updateHass({ userData: userData || {} })
      ).catch(() => {
        // eslint-disable-next-line no-console
        console.error(
          "Failed to subscribe to user data, setting to empty object"
        );
        this._updateHass({ userData: {} });
      });
      subscribeFrontendSystemData(conn, "core", ({ value: systemData }) =>
        this._updateHass({ systemData: systemData || {} })
      ).catch(() => {
        // eslint-disable-next-line no-console
        console.error(
          "Failed to subscribe to system data, setting to empty object"
        );
        this._updateHass({ systemData: {} });
      });

      this._refreshBrandsAccessToken();

      this._startBackendPing();
    }

    private _setupStateThrottle(conn: Connection): () => number {
      this.__cleanupStateThrottle?.();
      const throttler = new EntityStateThrottler(
        () => this.hass?.suspendWhenHidden !== false
      );
      this.__stateThrottler = throttler;
      const getThrottleMs = () => this.__stateThrottler?.getThrottleMs() ?? 0;
      const preloadWindow = window as WindowWithPreloads;
      preloadWindow.entityStateThrottleMs = getThrottleMs;

      let cancelVisibleCheck: (() => void) | undefined;
      const onVisibilityChange = () => {
        if (document.hidden) {
          throttler.onHidden();
          cancelVisibleCheck ??= whenDocumentVisible(() => {
            cancelVisibleCheck = undefined;
            throttler.onVisible();
            flushEntityStates(conn);
          });
        } else {
          cancelVisibleCheck?.();
          cancelVisibleCheck = undefined;
          throttler.onVisible();
          flushEntityStates(conn);
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      if (document.hidden) {
        onVisibilityChange();
      }
      this.__cleanupStateThrottle = () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
        cancelVisibleCheck?.();
        cancelVisibleCheck = undefined;
        throttler.destroy();
        if (preloadWindow.entityStateThrottleMs === getThrottleMs) {
          preloadWindow.entityStateThrottleMs = undefined;
        }
        if (this.__stateThrottler === throttler) {
          this.__stateThrottler = undefined;
        }
        this.__cleanupStateThrottle = undefined;
      };

      return getThrottleMs;
    }

    protected hassReconnected() {
      super.hassReconnected();

      this._updateHass({ connected: true });
      broadcastConnectionStatus("connected");

      this._refreshBrandsAccessToken();

      this._startBackendPing();

      // on reconnect always fetch config as we might miss an update while we were disconnected
      // @ts-ignore
      this.hass!.callWS({ type: "get_config" }).then((config: HassConfig) => {
        if (config.safe_mode) {
          location.reload();
        }
        this._updateHass({ config });
        this.checkDataBaseMigration();
        this.checkHttpPendingConfig();
      });
    }

    protected hassDisconnected() {
      super.hassDisconnected();
      this._updateHass({ connected: false });
      broadcastConnectionStatus("disconnected");
      clearInterval(this.__backendPingInterval);
      clearBrandsTokenRefresh();
    }

    private _startBackendPing() {
      clearInterval(this.__backendPingInterval);

      this.__backendPingInterval = setInterval(() => {
        if (this.hass?.connected) {
          // If the backend is busy, or the connection is latent,
          // it can take more than 10 seconds for the ping to return.
          // We give it a 15 second timeout to be safe.
          promiseTimeout(15000, this.hass?.connection.ping()).catch(() => {
            if (!this.hass?.connected) {
              return;
            }

            // eslint-disable-next-line no-console
            console.log("Websocket died, forcing reconnect...");
            this.hass?.connection.reconnect(true);
          });
        }
      }, 30000);
    }

    private async _refreshBrandsAccessToken() {
      // The brands WS handler may not be registered yet after a server restart;
      // fetchAndScheduleBrandsAccessToken retries internally. If the token
      // changed, re-render so any brand <img> elements that rendered against a
      // different (or missing) token recompute their src and re-fetch.
      const changed = await fetchAndScheduleBrandsAccessToken(
        this.hass!.callWS
      );
      if (changed) {
        this._updateHass({});
      }
    }

    private _reportEntityControlToExternalApp(
      domain: string,
      service: string,
      serviceData?: ServiceCallRequest["serviceData"],
      target?: ServiceCallRequest["target"]
    ) {
      const external = this.hass?.auth.external;
      if (!external) {
        return;
      }
      const entityIds = getServiceCallEntityIds(serviceData, target);
      if (!entityIds.length) {
        return;
      }
      try {
        external.fireMessage({
          type: "entity/controlled",
          payload: { entity_ids: entityIds, domain, service },
        });
      } catch (_err) {
        // Reporting is best effort and must not fail the service call.
      }
    }
  };
