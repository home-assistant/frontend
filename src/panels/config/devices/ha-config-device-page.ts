import { startOfYesterday } from "date-fns";
import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiCog,
  mdiDelete,
  mdiDotsVertical,
  mdiDownload,
  mdiMicrophone,
  mdiOpenInNew,
  mdiPalette,
  mdiPencil,
  mdiPlus,
  mdiRestore,
  mdiRobot,
  mdiScriptText,
  mdiShapeOutline,
  mdiTextureBox,
  mdiTools,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../../common/entity/compute_device_name";
import { computeDomain } from "../../../common/entity/compute_domain";
import { computeEntityEntryName } from "../../../common/entity/compute_entity_name_display";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import { getDeviceArea } from "../../../common/entity/context/get_device_context";
import { goBack, navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { stringCompare } from "../../../common/string/compare";
import { slugify } from "../../../common/string/slugify";
import { computeRTL } from "../../../common/util/compute_rtl";
import { groupBy } from "../../../common/util/group-by";
import { createColumnsController } from "../../../common/util/responsive-columns";
import "../../../components/entity/ha-battery-icon";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon";
import "../../../components/ha-icon-button";
import "../../../components/ha-icon-button-next";
import "../../../components/ha-icon-next";
import "../../../components/item/ha-list-item-base";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-nav";
import "../../../components/ha-spinner";
import "../../../components/ha-svg-icon";
import "../../../components/ha-tooltip";
import { assistSatelliteSupportsSetupFlow } from "../../../data/assist_satellite";
import { getSignedPath } from "../../../data/auth";
import type {
  ConfigEntry,
  DisableConfigEntryResult,
} from "../../../data/config_entries";
import {
  disableConfigEntry,
  sortConfigEntries,
} from "../../../data/config_entries";
import {
  apiContext,
  areasContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  fireRelatedContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import {
  DEVICE_ENTITY_CATEGORIES,
  computeDeviceEntityCategory,
  type DeviceEntityCategory,
} from "../../../data/device/device_entity_category";
import type { DeviceRegistryEntry } from "../../../data/device/device_registry";
import {
  removeDeviceFromRegistry,
  updateDeviceRegistryEntry,
} from "../../../data/device/device_registry";
import type { DiagnosticInfo } from "../../../data/diagnostics";
import {
  fetchDiagnosticHandler,
  getConfigEntryDiagnosticsDownloadUrl,
  getDeviceDiagnosticsDownloadUrl,
} from "../../../data/diagnostics";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import {
  findBatteryChargingEntity,
  findBatteryEntity,
} from "../../../data/entity/entity_registry";
import type { IntegrationManifest } from "../../../data/integration";
import { domainToName } from "../../../data/integration";
import { regenerateEntityIds } from "../../../data/regenerate_entity_ids";
import type { RelatedResult } from "../../../data/search";
import { findRelated } from "../../../data/search";
import { filterAddToSceneEntityIds } from "../../../dialogs/add-to/add-to";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import { showVoiceAssistantSetupDialog } from "../../../dialogs/voice-assistant-setup/show-voice-assistant-setup-dialog";
import "../../../layouts/hass-error-screen";
import "../../../layouts/hass-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant, HomeAssistantFormatters } from "../../../types";
import { isHelperDomain } from "../helpers/const";
import {
  isHomeAssistantUrl,
  sanitizeLinkUrl,
} from "../../../common/url/sanitize-http-url";
import { createSearchParam } from "../../../common/url/search-params";
import { brandsUrl } from "../../../util/brands-url";
import { fileDownload } from "../../../util/file_download";
import { isWsErrorCode, getWsErrorMessage } from "../../../util/ws-error";
import "../../logbook/ha-logbook";
import "./device-detail/ha-device-child-devices-card";
import "./device-detail/ha-device-entities-card";
import "./device-detail/ha-device-info-card";
import type { ESPHomeSetupController } from "./device-detail/integration-elements/esphome/esphome-setup-controller";
import "./device-detail/ha-device-linked-devices-card";
import "./device-detail/ha-device-via-devices-card";
import { showDeviceAddToDialog } from "./device-detail/show-dialog-device-add-to";
import { addEntitiesToLovelaceView } from "../../lovelace/editor/add-entities-to-view";
import { showAddDeviceCardDialog } from "../../lovelace/editor/card-editor/show-add-device-card-dialog";
import {
  loadDeviceRegistryDetailDialog,
  showDeviceRegistryDetailDialog,
} from "./device-registry-detail/show-dialog-device-registry-detail";

type DeviceQuickLinkKey =
  "entities" | "helpers" | "automations" | "scenes" | "scripts";

const NAVIGATION_ACTIONS: {
  value: string;
  path: string;
  icon: string;
  countKey: DeviceQuickLinkKey;
}[] = [
  {
    value: "navigate-entities",
    path: "/config/entities",
    icon: mdiShapeOutline,
    countKey: "entities",
  },
  {
    value: "navigate-helpers",
    path: "/config/helpers",
    icon: mdiTools,
    countKey: "helpers",
  },
  {
    value: "navigate-automations",
    path: "/config/automation/dashboard",
    icon: mdiRobot,
    countKey: "automations",
  },
  {
    value: "navigate-scenes",
    path: "/config/scene/dashboard",
    icon: mdiPalette,
    countKey: "scenes",
  },
  {
    value: "navigate-scripts",
    path: "/config/script/dashboard",
    icon: mdiScriptText,
    countKey: "scripts",
  },
] as const;

export interface EntityRegistryStateEntry extends EntityRegistryEntry {
  stateName?: string | null;
}

export interface DeviceAction {
  href?: string;
  target?: string;
  action?: (ev: Event) => void;
  label: string;
  icon?: string;
  trailingIcon?: string;
  classes?: string;
}

export interface DeviceAlert {
  level: "warning" | "error" | "info";
  text: string;
}

const DEVICE_ALERTS_INTERVAL = 30000;

const MAX_COLUMNS = 3;

@customElement("ha-config-device-page")
export class HaConfigDevicePage extends LitElement {
  @property({ attribute: false }) public entries!: ConfigEntry[];

  @property({ attribute: false }) public manifests!: IntegrationManifest[];

  @property({ attribute: false }) public deviceId!: string;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _related?: RelatedResult;

  @state() private _diagnosticDownloadLinks: DeviceAction[] = [];

  @state() private _deleteButtons: DeviceAction[] = [];

  @state() private _deviceActions: DeviceAction[] = [];

  @state() private _deviceAlerts: DeviceAlert[] = [];

  private _deviceAlertsActionsTimeout?: number;

  private _esphomeSetup?: ESPHomeSetupController;

  private _esphomeSetupRequest = 0;

  private _deviceEntityIds = memoizeOne(
    (deviceId: string, entities: EntityRegistryEntry[]): string[] =>
      entities
        .filter((entity) => entity.device_id === deviceId)
        .map((entity) => entity.entity_id)
  );

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _displayEntities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HaConfigDevicePage, states) {
      const picked: HassEntityStates = {};
      if (states) {
        [
          ...this._deviceEntityIds(this.deviceId, this._entityReg ?? []),
          ...(this._related?.automation ?? []),
          ...(this._related?.scene ?? []),
          ...(this._related?.script ?? []),
        ].forEach((entityId) => {
          if (states[entityId]) {
            picked[entityId] = states[entityId];
          }
        });
      }
      return preserveUnchangedEntityStatesRecord(this._states, picked);
    },
    watch: ["deviceId", "_entityReg", "_related"],
  })
  private _states: HassEntityStates = {};

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  private _logbookTime = { recent: 86400 };

  private _columnsController = createColumnsController(this, MAX_COLUMNS);

  private _integrations = memoizeOne(
    (
      device: DeviceRegistryEntry,
      entries: ConfigEntry[],
      manifests: IntegrationManifest[]
    ): ConfigEntry[] => {
      const entryLookup: Record<string, ConfigEntry> = {};
      for (const entry of entries) {
        entryLookup[entry.entry_id] = entry;
      }
      const manifestLookup: Record<string, IntegrationManifest> = {};
      for (const manifest of manifests) {
        manifestLookup[manifest.domain] = manifest;
      }
      const deviceEntries = device.config_entries
        .filter((entId) => entId in entryLookup)
        .map((entry) => entryLookup[entry]);

      return sortConfigEntries(deviceEntries, device.primary_config_entry);
    }
  );

  private _entities = memoizeOne(
    (
      deviceId: string,
      entities: EntityRegistryEntry[],
      devices: HomeAssistant["devices"],
      localize: LocalizeFunc,
      language: string
    ): EntityRegistryStateEntry[] =>
      entities
        .filter((entity) => entity.device_id === deviceId)
        .map((entity) => ({
          ...entity,
          stateName: this._computeEntityName(entity, devices, localize),
        }))
        .sort((ent1, ent2) =>
          stringCompare(
            ent1.stateName || `zzz${ent1.entity_id}`,
            ent2.stateName || `zzz${ent2.entity_id}`,
            language
          )
        )
  );

  private _getRelated = memoizeOne(
    (
      related: RelatedResult | undefined,
      states: HassEntityStates,
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      language: string
    ) => {
      const sorted = (entityIds: string[] = []) =>
        entityIds
          .map((entityId) => states[entityId])
          .sort((ent1: HassEntityState, ent2: HassEntityState) =>
            stringCompare(
              formatEntityName(ent1) || `zzz${ent1.entity_id}`,
              formatEntityName(ent2) || `zzz${ent2.entity_id}`,
              language
            )
          );
      return {
        automation: sorted(related?.automation),
        scene: sorted(related?.scene),
        script: sorted(related?.script),
      };
    }
  );

  private _getQuickLinkCounts = memoizeOne(
    (entities: EntityRegistryEntry[], related?: RelatedResult) => ({
      entities: entities.length,
      helpers: entities.filter((entity) =>
        isHelperDomain(computeDomain(entity.entity_id))
      ).length,
      automations: related?.automation?.length ?? 0,
      scenes: related?.scene?.length ?? 0,
      scripts: related?.script?.length ?? 0,
    })
  );

  private _deviceIdInList = memoizeOne((deviceId: string) => [deviceId]);

  private _entityIds = memoizeOne(
    (entries: EntityRegistryStateEntry[]): string[] =>
      entries.map((entry) => entry.entity_id)
  );

  private _entitiesByCategory = memoizeOne(
    (entities: EntityRegistryEntry[]) => {
      const result = groupBy(entities, computeDeviceEntityCategory) as Record<
        DeviceEntityCategory,
        EntityRegistryStateEntry[]
      >;
      for (const key of DEVICE_ENTITY_CATEGORIES) {
        if (!(key in result)) {
          result[key] = [];
        }
      }

      return result;
    }
  );

  private _batteryEntity = memoizeOne(
    (
      entities: EntityRegistryEntry[],
      states: HassEntityStates
    ): EntityRegistryEntry | undefined => findBatteryEntity(states, entities)
  );

  private _batteryChargingEntity = memoizeOne(
    (
      entities: EntityRegistryEntry[],
      states: HassEntityStates
    ): EntityRegistryEntry | undefined =>
      findBatteryChargingEntity(states, entities)
  );

  public willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);

    if (changedProps.has("deviceId")) {
      this._related = undefined;
      this._deviceActions = [];
      this._deviceAlerts = [];
      this._deleteButtons = [];
      this._diagnosticDownloadLinks = [];
      this._esphomeSetup?.clear();
    }

    if (changedProps.has("deviceId") || changedProps.has("entries")) {
      this._fetchData();
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    loadDeviceRegistryDetailDialog();
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (changedProps.has("deviceId")) {
      this._findRelated();
      fireRelatedContext(this, {
        itemType: "device",
        itemId: this.deviceId,
      });
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._deviceAlertsActionsTimeout);
  }

  protected render() {
    if (!this.deviceId || !this._devices) {
      return nothing;
    }
    const device = this._devices[this.deviceId];

    if (!device) {
      return html`
        <hass-error-screen
          .error=${this._i18n.localize(
            "ui.panel.config.devices.device_not_found"
          )}
        ></hass-error-screen>
      `;
    }

    const deviceName = computeDeviceNameDisplay(device, this._i18n.localize);
    const integrations = this._integrations(
      device,
      this.entries,
      this.manifests
    );
    const entities = this._entities(
      this.deviceId,
      this._entityReg,
      this._devices,
      this._i18n.localize,
      this._i18n.locale.language
    );
    const sceneEntityIds = filterAddToSceneEntityIds(
      this._entityIds(entities),
      this._entityReg,
      this._states
    );
    const entitiesByCategory = this._entitiesByCategory(entities);
    const quickLinkCounts = this._getQuickLinkCounts(entities, this._related);
    const batteryEntity = this._batteryEntity(entities, this._states);
    const batteryChargingEntity = this._batteryChargingEntity(
      entities,
      this._states
    );
    const battery = batteryEntity
      ? this._states[batteryEntity.entity_id]
      : undefined;
    const batteryDomain = battery ? computeStateDomain(battery) : undefined;

    const batteryChargingState = batteryChargingEntity
      ? this._states[batteryChargingEntity.entity_id]
      : undefined;
    const area = getDeviceArea(device, this._areas, this._devices);

    const deviceInfo: TemplateResult[] = integrations.length
      ? [
          html`<ha-list-nav slot="actions">
            ${integrations.map(
              (integration) =>
                html`<ha-list-item-button
                  href=${`/config/integrations/integration/${integration.domain}#config_entry=${integration.entry_id}`}
                  .headline=${domainToName(
                    this._i18n.localize,
                    integration.domain
                  )}
                >
                  <img
                    slot="start"
                    alt=${domainToName(this._i18n.localize, integration.domain)}
                    src=${brandsUrl(
                      {
                        domain: integration.domain,
                        type: "icon",
                        darkOptimized: this._ui?.themes?.darkMode,
                      },
                      this._connection.hassUrl()
                    )}
                    crossorigin="anonymous"
                    referrerpolicy="no-referrer"
                    width="24"
                    height="24"
                    @error=${this._onImageError}
                    @load=${this._onImageLoad}
                  />
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>`
            )}
          </ha-list-nav>`,
        ]
      : [];

    const actions = [...(this._deviceActions || [])];
    if (Array.isArray(this._diagnosticDownloadLinks)) {
      actions.push(...this._diagnosticDownloadLinks);
    }
    if (this._deleteButtons) {
      actions.push(...this._deleteButtons);
    }

    // Move all warning actions to the end
    actions.sort((a, b) => {
      if (a.classes === "warning" && b.classes !== "warning") {
        return 1;
      }
      if (a.classes !== "warning" && b.classes === "warning") {
        return -1;
      }
      return 0;
    });

    const firstDeviceAction = actions.shift();

    if (device.disabled_by) {
      deviceInfo.push(html`
        <ha-alert alert-type="warning">
          ${this._i18n.localize("ui.panel.config.devices.enabled_cause", {
            type: this._i18n.localize(
              `ui.panel.config.devices.type.${device.entry_type || "device"}`
            ),
            cause: this._i18n.localize(
              `ui.panel.config.devices.disabled_by.${device.disabled_by}`
            ),
          })}
        </ha-alert>
        ${
          device.disabled_by === "user"
            ? html`
                <div class="card-actions" slot="actions">
                  <ha-button
                    variant="warning"
                    size="s"
                    @click=${this._enableDevice}
                  >
                    ${this._i18n.localize("ui.common.enable")}
                  </ha-button>
                </div>
              `
            : ""
        }
      `);
    }

    this._renderIntegrationInfo(device, integrations, deviceInfo);

    const add_prompt = device.disabled_by
      ? this._i18n.localize("ui.panel.config.devices.add_prompt_disabled")
      : this._i18n.localize("ui.panel.config.devices.add_prompt_enabled");

    const hasSceneSupport =
      isComponentLoaded(this._hassConfig.config, "scene") &&
      sceneEntityIds.length;

    const relatedCard = html`
      <ha-card outlined>
        <div class="card-header">
          <h1>
            ${this._i18n.localize(
              "ui.panel.config.devices.automation.related_heading"
            )}
          </h1>
          <ha-button
            appearance="filled"
            variant="brand"
            @click=${this._showAddToDialog}
            .disabled=${device.disabled_by}
          >
            <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
            ${this._i18n.localize("ui.dialogs.more_info_control.add_to.item")}
          </ha-button>
        </div>
        ${
          !this._related
            ? html`
                <div class="card-content loading">
                  <ha-spinner></ha-spinner>
                </div>
              `
            : this._related.automation?.length ||
                this._related.script?.length ||
                this._related.scene?.length
              ? html`
                  ${
                    isComponentLoaded(this._hassConfig.config, "automation") &&
                    this._related.automation?.length
                      ? html`
                          <h3 class="section-header">
                            ${this._i18n.localize(
                              "ui.panel.config.devices.automation.automations_heading"
                            )}
                          </h3>
                          <ha-list-nav
                            .ariaLabel=${this._i18n.localize(
                              "ui.panel.config.devices.automation.automations_heading"
                            )}
                          >
                            ${this._getRelated(
                              this._related,
                              this._states,
                              this._formatters.formatEntityName,
                              this._i18n.locale.language
                            ).automation.map((automation) =>
                              automation
                                ? html`<ha-list-item-button
                                    .headline=${this._formatters.formatEntityName(automation)}
                                    .href=${
                                      automation.attributes.id
                                        ? `/config/automation/edit/${encodeURIComponent(automation.attributes.id)}`
                                        : `/config/automation/show/${automation.entity_id}`
                                    }
                                  >
                                    <ha-icon-next slot="end"></ha-icon-next>
                                  </ha-list-item-button>`
                                : nothing
                            )}
                          </ha-list-nav>
                        `
                      : nothing
                  }
                  ${
                    isComponentLoaded(this._hassConfig.config, "script") &&
                    this._related.script?.length
                      ? html`
                          <h3 class="section-header">
                            ${this._i18n.localize(
                              "ui.panel.config.devices.script.scripts_heading"
                            )}
                          </h3>
                          <ha-list-nav
                            .ariaLabel=${this._i18n.localize(
                              "ui.panel.config.devices.script.scripts_heading"
                            )}
                          >
                            ${this._getRelated(
                              this._related,
                              this._states,
                              this._formatters.formatEntityName,
                              this._i18n.locale.language
                            ).script.map((script) => {
                              if (!script) {
                                return nothing;
                              }
                              const entry = this._entityReg.find(
                                (e) => e.entity_id === script.entity_id
                              );
                              const url = entry
                                ? `/config/script/edit/${entry.unique_id}`
                                : `/config/script/show/${script.entity_id}`;
                              return html`
                                <ha-list-item-button
                                  .headline=${this._formatters.formatEntityName(script)}
                                  .href=${url}
                                >
                                  <ha-icon-next slot="end"></ha-icon-next>
                                </ha-list-item-button>
                              `;
                            })}
                          </ha-list-nav>
                        `
                      : nothing
                  }
                  ${
                    hasSceneSupport && this._related.scene?.length
                      ? html`
                          <h3 class="section-header">
                            ${this._i18n.localize(
                              "ui.panel.config.devices.scene.scenes_heading"
                            )}
                          </h3>
                          <ha-list-nav
                            .ariaLabel=${this._i18n.localize(
                              "ui.panel.config.devices.scene.scenes_heading"
                            )}
                          >
                            ${this._getRelated(
                              this._related,
                              this._states,
                              this._formatters.formatEntityName,
                              this._i18n.locale.language
                            ).scene.map((scene) => {
                              if (!scene) {
                                return nothing;
                              }

                              const sceneId = `scene-${slugify(
                                scene.entity_id
                              )}`;

                              return scene.attributes.id
                                ? html`
                                    <ha-list-item-button
                                      .headline=${this._formatters.formatEntityName(scene)}
                                      .href=${`/config/scene/edit/${scene.attributes.id}`}
                                    >
                                      <ha-icon-next slot="end"></ha-icon-next>
                                    </ha-list-item-button>
                                  `
                                : html`
                                    <ha-list-item-base
                                      id=${sceneId}
                                      .headline=${this._formatters.formatEntityName(scene)}
                                    >
                                      <ha-icon-next slot="end"></ha-icon-next>
                                    </ha-list-item-base>
                                    <ha-tooltip
                                      .for=${sceneId}
                                      placement=${
                                        computeRTL(
                                          this._i18n.language,
                                          this._i18n.translationMetadata
                                            .translations
                                        )
                                          ? "left"
                                          : "right"
                                      }
                                    >
                                      ${this._i18n.localize(
                                        "ui.panel.config.devices.cant_edit"
                                      )}
                                    </ha-tooltip>
                                  `;
                            })}
                          </ha-list-nav>
                        `
                      : nothing
                  }
                `
              : html`
                  <div class="card-content">
                    ${this._i18n.localize(
                      "ui.panel.config.devices.add_prompt",
                      {
                        name: this._i18n.localize(
                          "ui.panel.config.devices.automation.automations_scripts_or_scenes"
                        ),
                        type: this._i18n.localize(
                          `ui.panel.config.devices.type.${
                            device.entry_type || "device"
                          }`
                        ),
                      }
                    )}
                    ${add_prompt}
                  </div>
                `
        }
      </ha-card>
    `;

    const infoColumn = html`
      ${
        this._deviceAlerts?.length
          ? html`
              <div>
                ${this._deviceAlerts.map(
                  (alert) => html`
                    <ha-alert .alertType=${alert.level}>
                      ${alert.text}
                    </ha-alert>
                  `
                )}
              </div>
            `
          : ""
      }
      <ha-device-info-card .device=${device}>
        ${deviceInfo}
        ${
          firstDeviceAction || actions.length
            ? html`
                <div class="card-actions" slot="actions">
                  <ha-button
                    href=${ifDefined(firstDeviceAction!.href)}
                    rel=${ifDefined(
                      firstDeviceAction!.target ? "noreferrer" : undefined
                    )}
                    appearance="plain"
                    target=${ifDefined(firstDeviceAction!.target)}
                    class=${ifDefined(firstDeviceAction!.classes)}
                    .variant=${
                      firstDeviceAction!.classes?.includes("warning")
                        ? "danger"
                        : "brand"
                    }
                    .action=${firstDeviceAction!.action}
                    @click=${this._deviceActionClicked}
                  >
                    ${firstDeviceAction!.label}
                    ${
                      firstDeviceAction!.icon
                        ? html`
                            <ha-svg-icon
                              class=${ifDefined(firstDeviceAction!.classes)}
                              .path=${firstDeviceAction!.icon}
                              slot="start"
                            ></ha-svg-icon>
                          `
                        : nothing
                    }
                    ${
                      firstDeviceAction!.trailingIcon
                        ? html`
                            <ha-svg-icon
                              .path=${firstDeviceAction!.trailingIcon}
                              slot="end"
                            ></ha-svg-icon>
                          `
                        : nothing
                    }
                  </ha-button>

                  ${
                    actions.length
                      ? html`
                          <ha-dropdown
                            @wa-select=${this._deviceActionSelected}
                            placement="bottom-end"
                          >
                            <ha-icon-button
                              slot="trigger"
                              .label=${this._i18n.localize("ui.common.menu")}
                              .path=${mdiDotsVertical}
                            ></ha-icon-button>
                            ${actions.map((deviceAction, idx) => {
                              const dropdownItem = html`<ha-dropdown-item
                                .value=${idx}
                                .data=${deviceAction}
                                .variant=${
                                  deviceAction.classes?.includes("warning")
                                    ? "danger"
                                    : "default"
                                }
                              >
                                ${
                                  deviceAction.icon
                                    ? html`
                                        <ha-svg-icon
                                          .path=${deviceAction.icon}
                                          slot="icon"
                                        ></ha-svg-icon>
                                      `
                                    : ""
                                }
                                ${deviceAction.label}
                                ${
                                  deviceAction.trailingIcon
                                    ? html`
                                        <ha-svg-icon
                                          slot="details"
                                          .path=${deviceAction.trailingIcon}
                                        ></ha-svg-icon>
                                      `
                                    : ""
                                }
                              </ha-dropdown-item>`;
                              return deviceAction.href
                                ? html`<a
                                    href=${deviceAction.href}
                                    target=${ifDefined(deviceAction.target)}
                                    rel=${ifDefined(
                                      deviceAction.target
                                        ? "noreferrer"
                                        : undefined
                                    )}
                                    >${dropdownItem}
                                  </a>`
                                : dropdownItem;
                            })}
                          </ha-dropdown>
                        `
                      : ""
                  }
                </div>
              `
            : ""
        }
      </ha-device-info-card>
      ${this._esphomeSetup?.renderReminder() ?? nothing}
      <ha-device-child-devices-card
        .deviceId=${this.deviceId}
      ></ha-device-child-devices-card>
      <ha-device-linked-devices-card
        .deviceId=${this.deviceId}
        .entries=${this.entries}
      ></ha-device-linked-devices-card>
    `;

    const entitiesColumn = html`
      ${DEVICE_ENTITY_CATEGORIES.map((category) =>
        // Make sure we render controls if no other cards will be rendered
        entitiesByCategory[category].length > 0 ||
        (entities.length === 0 && category === "control")
          ? html`
              <ha-device-entities-card
                .header=${this._i18n.localize(
                  `ui.panel.config.devices.entities.${category}`
                )}
                .deviceName=${deviceName}
                .entities=${entitiesByCategory[category]}
                .showHidden=${device.disabled_by !== null}
              >
              </ha-device-entities-card>
            `
          : ""
      )}
      <ha-device-via-devices-card
        .deviceId=${this.deviceId}
      ></ha-device-via-devices-card>
    `;

    const logbookColumn = isComponentLoaded(this._hassConfig.config, "logbook")
      ? html`
          <ha-card outlined>
            <div class="card-header">
              <span>${this._i18n.localize("panel.logbook")}</span>
              <a
                href="/logbook?${createSearchParam({
                  device_id: this.deviceId,
                  start_date: startOfYesterday().toISOString(),
                  back: "1",
                })}"
              >
                <ha-icon-button-next
                  .label=${this._i18n.localize(
                    "ui.dialogs.more_info_control.show_more"
                  )}
                ></ha-icon-button-next>
              </a>
            </div>
            <ha-logbook
              .time=${this._logbookTime}
              .entityIds=${this._entityIds(entities)}
              .deviceIds=${this._deviceIdInList(this.deviceId)}
              name-detail="entity"
              virtualize
              narrow
              no-icon
            ></ha-logbook>
          </ha-card>
        `
      : nothing;

    const columns =
      this._columnsController.value ?? (this.narrow ? 1 : MAX_COLUMNS);

    const columnContents =
      columns >= 3
        ? [[infoColumn, relatedCard], [entitiesColumn], [logbookColumn]]
        : columns === 2
          ? [[infoColumn, relatedCard, logbookColumn], [entitiesColumn]]
          : [[infoColumn, entitiesColumn, relatedCard, logbookColumn]];

    return html`<hass-subpage
      .narrow=${this.narrow}
      back-path="/config/devices/dashboard"
      .header=${deviceName}
    >
      <ha-tooltip for="edit-settings-button" slot="toolbar-icon">
        ${this._i18n.localize("ui.panel.config.devices.edit_settings")}
      </ha-tooltip>
      <ha-icon-button
        id="edit-settings-button"
        slot="toolbar-icon"
        .path=${mdiPencil}
        @click=${this._showSettings}
        hide-title
        .label=${this._i18n.localize("ui.panel.config.devices.edit_settings")}
      ></ha-icon-button>
      <ha-dropdown
        slot="toolbar-icon"
        @wa-select=${this._handleToolbarMenuAction}
      >
        <ha-icon-button
          slot="trigger"
          .label=${this._i18n.localize("ui.common.menu")}
          .path=${mdiDotsVertical}
        ></ha-icon-button>

        ${NAVIGATION_ACTIONS.filter(
          (action) => quickLinkCounts[action.countKey]
        ).map(
          (action) => html`
            <ha-dropdown-item value=${action.value}>
              <ha-svg-icon slot="icon" .path=${action.icon}></ha-svg-icon>
              ${this._i18n.localize(
                `ui.panel.config.devices.quick_links.${action.countKey}`,
                { count: quickLinkCounts[action.countKey] }
              )}
              <ha-icon-next slot="details"></ha-icon-next>
            </ha-dropdown-item>
          `
        )}
        ${
          NAVIGATION_ACTIONS.some((action) => quickLinkCounts[action.countKey])
            ? html`<wa-divider></wa-divider>`
            : nothing
        }

        <ha-dropdown-item value="reset_entity_ids">
          <ha-svg-icon slot="icon" .path=${mdiRestore}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.devices.restore_entity_ids")}
        </ha-dropdown-item>
      </ha-dropdown>

      <div class="container" ${this._columnsController.target()}>
        <div class="header fullwidth">
          ${
            area
              ? html`<div class="header-name">
                  <ha-button
                    href="/config/areas/area/${area.area_id}"
                    size="s"
                    appearance="plain"
                  >
                    ${
                      area.icon
                        ? html`<ha-icon
                            slot="start"
                            .icon=${area.icon}
                          ></ha-icon>`
                        : html`<ha-svg-icon
                            slot="start"
                            .path=${mdiTextureBox}
                          ></ha-svg-icon>`
                    }
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.area",
                      { area: area.name || "Unnamed Area" }
                    )}
                  </ha-button>
                </div>`
              : ""
          }
          <div class="header-right">
            ${
              battery &&
              (batteryDomain === "binary_sensor" ||
                !Number.isNaN(Number(battery.state)))
                ? html`
                    <button
                      class="battery"
                      aria-label=${`${this._formatters.formatEntityName(
                        battery
                      )} ${this._formatters.formatEntityState(battery)}`}
                      @click=${this._showBatteryMoreInfo}
                    >
                      ${
                        batteryDomain === "sensor"
                          ? this._formatters.formatEntityState(battery)
                          : nothing
                      }
                      <ha-battery-icon
                        .batteryStateObj=${battery}
                        .batteryChargingStateObj=${batteryChargingState}
                      ></ha-battery-icon>
                    </button>
                  `
                : ""
            }
            ${
              integrations.length
                ? html`
                    <img
                      alt=${domainToName(
                        this._i18n.localize,
                        integrations[0].domain
                      )}
                      src=${brandsUrl(
                        {
                          domain: integrations[0].domain,
                          type: "logo",
                          darkOptimized: this._ui?.themes?.darkMode,
                        },
                        this._connection.hassUrl()
                      )}
                      crossorigin="anonymous"
                      referrerpolicy="no-referrer"
                      @load=${this._onImageLoad}
                      @error=${this._onImageError}
                    />
                  `
                : ""
            }
          </div>
        </div>
        ${this._esphomeSetup?.renderBanner(deviceName) ?? nothing}
        ${columnContents.map(
          (contents) => html`<div class="column">${contents}</div>`
        )}
      </div>
    </hass-subpage>`;
  }

  private _fetchData() {
    if (this.deviceId && this.entries.length) {
      this._getDiagnosticButtons();
      this._getDeleteActions();
      clearTimeout(this._deviceAlertsActionsTimeout);
      this._getDeviceActions();
      this._getDeviceAlerts();
      this._updateESPHomeSetup();
    }
  }

  private async _updateESPHomeSetup() {
    const request = ++this._esphomeSetupRequest;
    const deviceId = this.deviceId;
    const device = this._devices?.[deviceId];
    if (
      !device ||
      !this._integrations(device, this.entries, this.manifests).some(
        (entry) => entry.domain === "esphome"
      )
    ) {
      this._esphomeSetup?.clear();
      return;
    }
    if (!this._esphomeSetup) {
      const esphomeSetup =
        await import("./device-detail/integration-elements/esphome/esphome-setup-controller");
      if (request !== this._esphomeSetupRequest || this.deviceId !== deviceId) {
        return;
      }
      // The wizard may list entities of child devices
      this._esphomeSetup ??= new esphomeSetup.ESPHomeSetupController(
        this,
        () => this._entityReg
      );
    }
    this._esphomeSetup.refresh(deviceId);
  }

  private async _getDiagnosticButtons(): Promise<void> {
    const deviceId = this.deviceId;
    if (!isComponentLoaded(this._hassConfig.config, "diagnostics")) {
      return;
    }

    const device = this._devices?.[this.deviceId];

    if (!device) {
      return;
    }

    let links = await Promise.all(
      this._integrations(device, this.entries, this.manifests).map(
        async (entry): Promise<boolean | { link: string; domain: string }> => {
          if (entry.state !== "loaded") {
            return false;
          }
          let info: DiagnosticInfo;
          try {
            info = await fetchDiagnosticHandler(this._api.callWS, entry.domain);
          } catch (err: unknown) {
            if (isWsErrorCode(err, "not_found")) {
              return false;
            }
            throw err;
          }

          if (!info.handlers.device && !info.handlers.config_entry) {
            return false;
          }
          return {
            link: info.handlers.device
              ? getDeviceDiagnosticsDownloadUrl(entry.entry_id, this.deviceId)
              : getConfigEntryDiagnosticsDownloadUrl(entry.entry_id),
            domain: entry.domain,
          };
        }
      )
    );

    links = links.filter(Boolean);

    if (this.deviceId !== deviceId) {
      // abort if the device has changed
      return;
    }
    if (links.length > 0) {
      this._diagnosticDownloadLinks = (
        links as { link: string; domain: string }[]
      ).map((link) => ({
        icon: mdiDownload,
        action: () => this._signUrl(link.link),
        label:
          links.length > 1
            ? this._i18n.localize(
                `ui.panel.config.devices.download_diagnostics_integration`,
                {
                  integration: domainToName(this._i18n.localize, link.domain),
                }
              )
            : this._i18n.localize(
                `ui.panel.config.devices.download_diagnostics`
              ),
      }));
    }
  }

  private _getDeleteActions() {
    const deviceId = this.deviceId;
    const device = this._devices?.[this.deviceId];

    if (!device) {
      return;
    }

    const buttons: DeviceAction[] = [];
    this._integrations(device, this.entries, this.manifests).forEach(
      (entry) => {
        if (entry.state !== "loaded" || !entry.supports_remove_device) {
          return;
        }
        buttons.push({
          action: async () => {
            const confirmed = await showConfirmationDialog(this, {
              title: this._i18n.localize(
                "ui.panel.config.devices.confirm_delete_title"
              ),
              text:
                this._integrations(device, this.entries, this.manifests)
                  .length > 1
                  ? this._i18n.localize(
                      `ui.panel.config.devices.confirm_delete_integration`,
                      {
                        integration: domainToName(
                          this._i18n.localize,
                          entry.domain
                        ),
                      }
                    )
                  : this._i18n.localize(
                      `ui.panel.config.devices.confirm_delete`
                    ),
              confirmText: this._i18n.localize("ui.common.remove"),
              dismissText: this._i18n.localize("ui.common.cancel"),
              destructive: true,
            });

            if (!confirmed) {
              return;
            }

            try {
              await removeDeviceFromRegistry(this._api.callWS, this.deviceId);
            } catch (err: unknown) {
              showAlertDialog(this, {
                title: this._i18n.localize(
                  "ui.panel.config.devices.error_delete"
                ),
                text:
                  getWsErrorMessage(err) ??
                  this._i18n.localize("ui.common.unknown_error"),
              });
              return;
            }
            goBack("/config/devices/dashboard");
          },
          classes: "warning",
          icon: mdiDelete,
          label:
            this._integrations(device, this.entries, this.manifests).length > 1
              ? this._i18n.localize(
                  `ui.panel.config.devices.delete_device_integration`,
                  {
                    integration: domainToName(
                      this._i18n.localize,
                      entry.domain
                    ),
                  }
                )
              : this._i18n.localize(`ui.panel.config.devices.delete_device`),
        });
      }
    );

    if (this.deviceId !== deviceId) {
      // abort if the device has changed
      return;
    }

    if (buttons.length > 0) {
      this._deleteButtons = buttons;
    }
  }

  private async _getDeviceActions() {
    const deviceId = this.deviceId;
    // The picked entity states follow a new device only once this update ran
    await this.updateComplete;
    if (this.deviceId !== deviceId) {
      return;
    }
    const device = this._devices?.[deviceId];

    if (!device) {
      return;
    }

    const deviceActions: DeviceAction[] = [];

    const configurationUrlIsHomeAssistant = isHomeAssistantUrl(
      device.configuration_url
    );

    const configurationUrl = sanitizeLinkUrl(device.configuration_url);

    if (configurationUrl) {
      deviceActions.push({
        href: configurationUrl,
        target: configurationUrlIsHomeAssistant ? undefined : "_blank",
        icon: mdiCog,
        label: this._i18n.localize(
          "ui.panel.config.devices.open_configuration_url"
        ),
        trailingIcon: mdiOpenInNew,
      });
    }

    const entities = this._entities(
      this.deviceId,
      this._entityReg,
      this._devices,
      this._i18n.localize,
      this._i18n.locale.language
    );

    const assistSatellite = entities.find(
      (ent) => computeDomain(ent.entity_id) === "assist_satellite"
    );

    const domains = this._integrations(
      device,
      this.entries,
      this.manifests
    ).map((int) => int.domain);

    if (
      !domains.includes("voip") &&
      assistSatellite &&
      assistSatelliteSupportsSetupFlow(this._states[assistSatellite.entity_id])
    ) {
      deviceActions.push({
        action: this._voiceAssistantSetup,
        label: this._i18n.localize(
          "ui.panel.config.devices.set_up_voice_assistant"
        ),
        icon: mdiMicrophone,
      });
    }

    if (domains.includes("mqtt")) {
      const mqtt =
        await import("./device-detail/integration-elements/mqtt/device-actions");
      const actions = mqtt.getMQTTDeviceActions(this, device);
      deviceActions.push(...actions);
    }
    if (domains.includes("zha")) {
      const zha =
        await import("./device-detail/integration-elements/zha/device-actions");
      const actions = await zha.getZHADeviceActions(
        this,
        this._api,
        this._i18n.localize,
        device
      );
      deviceActions.push(...actions);
    }
    if (domains.includes("zwave_js")) {
      const zwave =
        await import("./device-detail/integration-elements/zwave_js/device-actions");
      const actions = await zwave.getZwaveDeviceActions(
        this,
        this._api,
        this._connection.connection,
        this._i18n.localize,
        this._displayEntities,
        device
      );
      deviceActions.push(...actions);
    }
    if (domains.includes("esphome")) {
      const esphome =
        await import("./device-detail/integration-elements/esphome/device-actions");
      const actions = await esphome.getESPHomeDeviceActions(
        this,
        this._api,
        this._i18n.localize,
        device
      );
      deviceActions.push(...actions);
    }
    if (domains.includes("matter")) {
      const matter =
        await import("./device-detail/integration-elements/matter/device-actions");
      const defaultActions = matter.getMatterDeviceDefaultActions(
        this,
        this._i18n.localize,
        device
      );
      deviceActions.push(...defaultActions);

      // load matter device actions async to avoid an UI with 0 actions when the matter integration needs very long to get node diagnostics
      matter
        .getMatterDeviceActions(
          this,
          this._api.callWS,
          this._i18n.localize,
          this._hassConfig.config,
          this._displayEntities,
          this._hassConfig.user,
          device
        )
        .then((actions) => {
          if (this.deviceId !== deviceId) {
            // abort if the device has changed
            return;
          }
          this._deviceActions = [...actions, ...(this._deviceActions || [])];
        });
    }

    if (this.deviceId !== deviceId) {
      // abort if the device has changed
      return;
    }

    this._deviceActions = deviceActions;
  }

  private async _getDeviceAlerts() {
    const deviceId = this.deviceId;

    const device = this._devices?.[this.deviceId];

    if (!device) {
      return;
    }

    const deviceAlerts: DeviceAlert[] = [];

    const domains = this._integrations(
      device,
      this.entries,
      this.manifests
    ).map((int) => int.domain);

    if (domains.includes("zwave_js")) {
      const zwave =
        await import("./device-detail/integration-elements/zwave_js/device-alerts");

      const alerts = await zwave.getZwaveDeviceAlerts(
        this._api.callWS,
        this._i18n.localize,
        device
      );
      deviceAlerts.push(...alerts);
    }

    if (this.deviceId !== deviceId) {
      // abort if the device has changed
      return;
    }

    this._deviceAlerts = deviceAlerts;
    if (deviceAlerts.length) {
      this._deviceAlertsActionsTimeout = window.setTimeout(() => {
        this._getDeviceAlerts();
        this._getDeviceActions();
      }, DEVICE_ALERTS_INTERVAL);
    }
  }

  private _showBatteryMoreInfo() {
    const batteryEntity = this._batteryEntity(
      this._entities(
        this.deviceId,
        this._entityReg,
        this._devices,
        this._i18n.localize,
        this._i18n.locale.language
      ),
      this._states
    );
    if (batteryEntity) {
      showMoreInfoDialog(this, { entityId: batteryEntity.entity_id });
    }
  }

  private _computeEntityName(
    entity: EntityRegistryEntry,
    devices: HomeAssistant["devices"],
    localize: LocalizeFunc
  ) {
    const device = devices[this.deviceId];
    return (
      computeEntityEntryName(entity) ||
      computeDeviceNameDisplay(device, localize)
    );
  }

  private _onImageLoad(ev) {
    ev.target.style.display = "inline-block";
  }

  private _onImageError(ev) {
    ev.target.style.display = "none";
  }

  private async _findRelated() {
    this._related = await findRelated(this._api, "device", this.deviceId);
  }

  private _showAddToDialog() {
    const device = this._devices[this.deviceId];
    if (!device) return;
    const entityIds = this._entities(
      this.deviceId,
      this._entityReg,
      this._devices,
      this._i18n.localize,
      this._i18n.locale.language
    ).map((entity) => entity.entity_id);
    const sceneEntityIds = filterAddToSceneEntityIds(
      entityIds,
      this._entityReg,
      this._states
    );
    showDeviceAddToDialog(this, {
      device,
      entityIds: sceneEntityIds,
      canCreateScene:
        isComponentLoaded(this._hassConfig.config, "scene") &&
        sceneEntityIds.length > 0,
      addToDashboard: () => this._addToDashboard(),
    });
  }

  private _addToDashboard() {
    const deviceId = this.deviceId;
    addEntitiesToLovelaceView(
      this,
      this._api.callWS,
      this._connection.connection,
      this._i18n.localize,
      this._i18n.loadFragmentTranslation,
      this._ui.panels,
      {
        sectionStrategy: { type: "device", device_id: deviceId },
        showCardDialog: (params) =>
          showAddDeviceCardDialog(this, { ...params, deviceId }),
      }
    );
  }

  private _renderIntegrationInfo(
    device: DeviceRegistryEntry,
    integrations: ConfigEntry[],
    deviceInfo: TemplateResult[]
  ) {
    const domains = integrations.map((int) => int.domain);
    if (
      this._hassConfig.user?.is_admin &&
      this.manifests.some(
        (manifest) =>
          domains.includes(manifest.domain) &&
          manifest.dependencies?.includes("lorawan")
      )
    ) {
      import("./device-detail/integration-elements/lorawan/ha-device-info-lorawan");
      deviceInfo.push(
        html`<ha-device-info-lorawan
          .device=${device}
        ></ha-device-info-lorawan>`
      );
    }
    if (domains.includes("zha")) {
      import("./device-detail/integration-elements/zha/ha-device-info-zha");
      deviceInfo.push(html`
        <ha-device-info-zha .device=${device}></ha-device-info-zha>
      `);
    }
    if (domains.includes("zwave_js")) {
      import("./device-detail/integration-elements/zwave_js/ha-device-info-zwave_js");
      deviceInfo.push(html`
        <ha-device-info-zwave_js .device=${device}></ha-device-info-zwave_js>
      `);
    }
    if (domains.includes("matter")) {
      import("./device-detail/integration-elements/matter/ha-device-info-matter");
      deviceInfo.push(html`
        <ha-device-info-matter .device=${device}></ha-device-info-matter>
      `);
    }
  }

  private _handleToolbarMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;
    const navAction = NAVIGATION_ACTIONS.find((a) => a.value === action);
    if (navAction) {
      navigate(`${navAction.path}?historyBack=1&device=${this.deviceId}`);
      return;
    }
    if (action === "reset_entity_ids") {
      this._resetEntityIds();
    }
  }

  private _resetEntityIds = () => {
    const entities = this._entities(
      this.deviceId,
      this._entityReg,
      this._devices,
      this._i18n.localize,
      this._i18n.locale.language
    ).map((e) => e.entity_id);
    regenerateEntityIds(this, this._api.callWS, this._i18n.localize, entities);
  };

  private _showSettings = async () => {
    const device = this._devices[this.deviceId];
    showDeviceRegistryDetailDialog(this, {
      device,
      updateEntry: async (updates) => {
        const disabled =
          updates.disabled_by === "user" && device.disabled_by !== "user";

        if (disabled) {
          for (const cnfg_entry of device.config_entries) {
            if (
              !Object.values(this._devices).some(
                (dvc) =>
                  dvc.id !== device.id &&
                  dvc.config_entries.includes(cnfg_entry)
              )
            ) {
              const config_entry = this.entries.find(
                (entry) => entry.entry_id === cnfg_entry
              );
              if (
                config_entry &&
                !config_entry.disabled_by &&
                // eslint-disable-next-line no-await-in-loop
                (await showConfirmationDialog(this, {
                  title: this._i18n.localize(
                    "ui.panel.config.devices.confirm_disable_config_entry_title"
                  ),
                  text: this._i18n.localize(
                    "ui.panel.config.devices.confirm_disable_config_entry_message",
                    { name: config_entry.title }
                  ),
                  destructive: true,
                  confirmText: this._i18n.localize("ui.common.yes"),
                  dismissText: this._i18n.localize("ui.common.no"),
                }))
              ) {
                let result: DisableConfigEntryResult;
                try {
                  // eslint-disable-next-line no-await-in-loop
                  result = await disableConfigEntry(
                    this._api.callWS,
                    cnfg_entry
                  );
                } catch (err: unknown) {
                  showAlertDialog(this, {
                    title: this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.disable_error"
                    ),
                    text:
                      getWsErrorMessage(err) ??
                      this._i18n.localize("ui.common.unknown_error"),
                  });
                  return;
                }
                if (result.require_restart) {
                  showAlertDialog(this, {
                    text: this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.disable_restart_confirm"
                    ),
                  });
                }
                delete updates.disabled_by;
              }
            }
          }
        } else if (
          updates.disabled_by !== null &&
          updates.disabled_by !== "user"
        ) {
          delete updates.disabled_by;
        }
        try {
          await updateDeviceRegistryEntry(
            this._api.callWS,
            this.deviceId,
            updates
          );
        } catch (err: unknown) {
          showAlertDialog(this, {
            title: this._i18n.localize(
              "ui.panel.config.devices.update_device_error"
            ),
            text:
              getWsErrorMessage(err) ??
              this._i18n.localize("ui.common.unknown_error"),
          });
        }
      },
    });
  };

  private async _enableDevice(): Promise<void> {
    await updateDeviceRegistryEntry(this._api.callWS, this.deviceId, {
      disabled_by: null,
    });
  }

  private async _signUrl(link: string) {
    const signedUrl = await getSignedPath(this._api.callWS, link);
    fileDownload(signedUrl.path);
  }

  private _deviceActionSelected(
    ev: HaDropdownSelectEvent<DeviceAction> & {
      detail?: { item?: { data?: DeviceAction } };
    }
  ) {
    const deviceAction = ev.detail?.item?.data;
    if (deviceAction?.action) {
      deviceAction.action(ev);
    }
  }

  private _deviceActionClicked(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { action: (ev: Event) => void }>
  ) {
    if (!ev.currentTarget.action) {
      return;
    }

    ev.preventDefault();

    ev.currentTarget.action(ev);
  }

  private _voiceAssistantSetup = () => {
    showVoiceAssistantSetupDialog(this, {
      deviceId: this.deviceId,
    });
  };

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
          height: 100%;
        }
        .container {
          display: flex;
          flex-wrap: wrap;
          gap: var(--ha-space-4);
          margin: auto;
          max-width: var(--ha-content-width-wide);
          padding: var(--ha-space-2) var(--ha-content-gutter);
          margin-top: var(--ha-space-8);
          margin-bottom: var(--ha-space-8);
        }
        :host([narrow]) .container {
          margin-top: 0;
        }

        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: var(--ha-space-3);
        }

        .card-header ha-button {
          margin-right: calc(var(--ha-space-2) * -1);
          margin-inline-end: calc(var(--ha-space-2) * -1);
          margin-inline-start: initial;
          direction: var(--direction);
        }

        .section-header {
          font-size: var(--ha-font-size-s);
          font-weight: 500;
          color: var(--secondary-text-color);
          margin: 0;
          padding: var(--ha-space-2) var(--ha-space-4) 0;
        }

        .device-info {
          padding: var(--ha-space-4);
        }

        h1 {
          margin: 0;
          font-family: var(--ha-font-family-body);
          -webkit-font-smoothing: var(--ha-font-smoothing);
          -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
          font-size: var(--ha-font-size-2xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          opacity: var(--dark-primary-opacity);
        }

        .header {
          display: flex;
          justify-content: space-between;
        }

        .header-name {
          display: flex;
          align-items: center;
          direction: var(--direction);
        }

        .header-name ha-icon,
        .header-name ha-svg-icon {
          --mdc-icon-size: 18px;
        }

        .column,
        .fullwidth {
          box-sizing: border-box;
        }
        .column {
          flex: 1 1 0;
          min-width: 0;
        }
        .fullwidth {
          width: 100%;
          flex-grow: 1;
        }

        .header-right {
          align-self: center;
        }

        .header-right img {
          height: 30px;
        }

        .header-right {
          display: flex;
        }

        .header-right:first-child {
          width: 100%;
          justify-content: flex-end;
        }

        .header-right > *:not(:first-child) {
          margin-left: var(--ha-space-4);
          margin-inline-start: var(--ha-space-4);
          margin-inline-end: initial;
          direction: var(--direction);
        }

        .battery {
          align-self: center;
          align-items: center;
          display: flex;
          white-space: nowrap;
          background: none;
          border: none;
          padding: 0;
          margin: 0;
          font: inherit;
          color: inherit;
          cursor: pointer;
          border-radius: var(--ha-border-radius-sm);
        }

        .battery:focus-visible {
          outline: 2px solid var(--primary-color);
          outline-offset: 2px;
        }

        .column > *:not(:first-child) {
          margin-top: var(--ha-space-4);
        }

        a {
          text-decoration: none;
          color: var(--primary-color);
        }

        ha-card a {
          color: var(--primary-text-color);
        }

        ha-svg-icon[slot="trailingIcon"] {
          display: block;
          width: 18px;
          height: 18px;
          margin-inline-start: var(--ha-space-2);
          margin-inline-end: initial;
        }

        ha-svg-icon[slot="meta"] {
          width: 18px;
          height: 18px;
        }

        ha-list-item-base ha-icon-next,
        ha-list-item-button ha-icon-next {
          color: var(--secondary-text-color);
          --mdc-icon-size: 24px;
          display: block;
        }

        ha-card:has(ha-logbook) .card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: var(--ha-space-4) var(--ha-space-4) 0;
        }

        ha-card:has(ha-logbook) .card-header a {
          display: flex;
          align-items: center;
          color: var(--primary-text-color);
          margin-right: calc(var(--ha-space-2) * -1);
          margin-inline-end: calc(var(--ha-space-2) * -1);
          margin-inline-start: initial;
        }

        ha-card:has(ha-logbook) {
          padding-bottom: var(
            --ha-card-border-radius,
            var(--ha-border-radius-lg)
          );
        }

        ha-logbook {
          height: 400px;
        }
        :host([narrow]) ha-logbook {
          height: 235px;
        }

        .card-content {
          padding-top: var(--ha-space-2);
        }

        .card-content.loading {
          display: flex;
          justify-content: center;
        }

        .card-actions {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: var(--ha-space-1) var(--ha-space-4) var(--ha-space-1)
            var(--ha-space-1);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-device-page": HaConfigDevicePage;
  }
}
