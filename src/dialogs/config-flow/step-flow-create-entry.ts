import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import {
  computeDeviceName,
  computeDeviceNameDisplay,
} from "../../common/entity/compute_device_name";
import { computeDomain } from "../../common/entity/compute_domain";
import { navigate } from "../../common/navigate";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-area-picker";
import "../../components/input/ha-input";
import type { HaInput } from "../../components/input/ha-input";
import { assistSatelliteSupportsSetupFlow } from "../../data/assist_satellite";
import { getConfigEntries } from "../../data/config_entries";
import type { DataEntryFlowStepCreateEntry } from "../../data/data_entry_flow";
import type { ConfigEntry } from "../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  entitiesContext,
  statesContext,
  uiContext,
} from "../../data/context";
import type { DeviceRegistryEntry } from "../../data/device/device_registry";
import { updateDeviceRegistryEntry } from "../../data/device/device_registry";
import {
  getAutomaticEntityIds,
  getExtendedEntityRegistryEntries,
  updateEntitiesArea,
  updateEntityRegistryEntry,
  type EntityRegistryDisplayEntry,
  type ExtEntityRegistryEntry,
} from "../../data/entity/entity_registry";
import { domainToName, type IntegrationManifest } from "../../data/integration";
import { findRelated } from "../../data/search";
import type {
  HomeAssistantConfig,
  HomeAssistantUI,
  ValueChangedEvent,
} from "../../types";
import { brandsUrl } from "../../util/brands-url";
import { showAlertDialog } from "../generic/show-dialog-box";
import { showMoreInfoDialog } from "../more-info/show-ha-more-info-dialog";
import { showVoiceAssistantSetupDialog } from "../voice-assistant-setup/show-voice-assistant-setup-dialog";
import type { FlowConfig } from "./show-dialog-data-entry-flow";
import { configFlowContentStyles } from "./styles";

interface DeviceTarget {
  device: string;
}

interface HelperResult {
  deviceId?: string;
  entityId?: string;
}

const computeHelperResult = (
  entities: ExtEntityRegistryEntry[]
): HelperResult | undefined => {
  const deviceIds = [
    ...new Set(
      entities.flatMap((entity) => (entity.device_id ? [entity.device_id] : []))
    ),
  ];
  if (deviceIds.length === 1) {
    return { deviceId: deviceIds[0] };
  }
  if (!deviceIds.length && entities.length === 1) {
    return { entityId: entities[0].entity_id };
  }
  return undefined;
};

@customElement("step-flow-create-entry")
class StepFlowCreateEntry extends LitElement {
  @property({ attribute: false }) public flowConfig!: FlowConfig;

  @property({ attribute: false })
  public step!: DataEntryFlowStepCreateEntry<ConfigEntry>;

  @property({ attribute: false }) public devices!: DeviceRegistryEntry[];

  @property({ attribute: false }) public manifest?: IntegrationManifest | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, boolean>({
    transformer: function (this: StepFlowCreateEntry, states) {
      return this._supportsSatelliteSetup(states);
    },
    watch: ["devices", "_entities"],
  })
  private _satelliteSetup?: boolean;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: (ui) => ui?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (config) => config?.auth?.data.hassUrl,
  })
  private _hassUrl?: string;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state() private _domains: Record<string, string> = {};

  public navigateToResult = false;

  private _helperEntitiesLookup?: Promise<ExtEntityRegistryEntry[]>;

  @state() private _helperEntities?: ExtEntityRegistryEntry[];

  @state() private _helperArea?: string;

  @state() private _deviceUpdate: Record<
    string,
    { name?: string; area?: string }
  > = {};

  @state() private _loading = false;

  private _deviceEntities = memoizeOne(
    (
      deviceId: string,
      entities: EntityRegistryDisplayEntry[],
      domain?: string
    ): EntityRegistryDisplayEntry[] =>
      entities.filter(
        (entity) =>
          entity.device_id === deviceId &&
          (!domain || computeDomain(entity.entity_id) === domain)
      )
  );

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._loadDomains();
    if (
      this.flowConfig.flowType === "config_flow" &&
      this.step.result &&
      this.manifest?.integration_type === "helper"
    ) {
      this._helperEntitiesLookup = this._findHelperEntities(
        this.step.result.entry_id
      );
      this._helperEntitiesLookup.then((entities) => {
        this._helperEntities = entities;
      });
    }
  }

  private _supportsSatelliteSetup(states: HassEntityStates | null): boolean {
    if (
      !states ||
      !this._entities ||
      this.devices?.length !== 1 ||
      this.devices[0].primary_config_entry !== this.step?.result?.entry_id ||
      this.step.result?.domain === "voip"
    ) {
      return false;
    }
    return this._deviceEntities(
      this.devices[0].id,
      Object.values(this._entities),
      "assist_satellite"
    ).some((satellite) =>
      assistSatelliteSupportsSetupFlow(states[satellite.entity_id])
    );
  }

  protected render(): TemplateResult {
    const localize = this._localize;
    const domains = this.step.result
      ? {
          ...this._domains,
          [this.step.result.entry_id]: this.step.result.domain,
        }
      : this._domains;
    return html`
      <div class="content">
        ${this.flowConfig.renderCreateEntryDescription(localize, this.step)}
        ${
          this.step.result?.state === "not_loaded"
            ? html`<span class="error"
                >${localize(
                  "ui.panel.config.integrations.config_flow.not_loaded"
                )}</span
              >`
            : nothing
        }
        ${
          this.devices.length === 0 &&
          ["options_flow", "repair_flow"].includes(this.flowConfig.flowType)
            ? nothing
            : this.devices.length === 0
              ? html`<p>
                    ${localize(
                      "ui.panel.config.integrations.config_flow.created_config",
                      { name: html`<b>${this.step.title}</b>` }
                    )}
                  </p>
                  ${
                    this._entitiesWithoutDevice(this._helperEntities).length
                      ? html`<ha-area-picker
                          .value=${this._helperArea}
                          .disabled=${this._loading}
                          .helper=${localize(
                            "ui.panel.config.integrations.config_flow.helper_area"
                          )}
                          @value-changed=${this._helperAreaPicked}
                        ></ha-area-picker>`
                      : nothing
                  }`
              : html`
                  <div class="devices">
                    ${this.devices.map(
                      (device) => html`
                        <div class="device">
                          <div class="device-info">
                            ${
                              device.primary_config_entry &&
                              domains[device.primary_config_entry]
                                ? html`<img
                                    slot="graphic"
                                    alt=${domainToName(
                                      localize,
                                      domains[device.primary_config_entry]
                                    )}
                                    src=${brandsUrl(
                                      {
                                        domain:
                                          domains[device.primary_config_entry],
                                        type: "icon",
                                        darkOptimized: this._darkMode,
                                      },
                                      this._hassUrl
                                    )}
                                    crossorigin="anonymous"
                                    referrerpolicy="no-referrer"
                                  />`
                                : nothing
                            }
                            <div class="device-info-details">
                              <span
                                >${device.model || device.manufacturer}</span
                              >
                              ${
                                device.model
                                  ? html`<span class="secondary">
                                      ${device.manufacturer}
                                    </span>`
                                  : nothing
                              }
                            </div>
                          </div>
                          <ha-input
                            .label=${localize(
                              "ui.panel.config.integrations.config_flow.device_name"
                            )}
                            .placeholder=${computeDeviceNameDisplay(device, localize)}
                            .value=${
                              this._deviceUpdate[device.id]?.name ??
                              computeDeviceName(device)
                            }
                            @change=${this._deviceNameChanged}
                            .device=${device.id}
                          ></ha-input>
                          <ha-area-picker
                            .device=${device.id}
                            .value=${
                              this._deviceUpdate[device.id]?.area ??
                              device.area_id ??
                              undefined
                            }
                            @value-changed=${this._areaPicked}
                          ></ha-area-picker>
                        </div>
                      `
                    )}
                  </div>
                `
        }
      </div>
    `;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_satelliteSetup") && this._satelliteSetup) {
      this.navigateToResult = false;
      this._flowDone();
      showVoiceAssistantSetupDialog(this, {
        deviceId: this.devices[0].id,
      });
    }
    if (changedProps.has("_deviceUpdate") || changedProps.has("_helperArea")) {
      fireEvent(this, "flow-step-footer-state-changed", {
        hasPendingUpdates:
          Object.keys(this._deviceUpdate).length > 0 ||
          this._helperArea !== undefined,
      });
    }
    if (changedProps.has("_loading")) {
      fireEvent(this, "flow-step-footer-state-changed", {
        loading: this._loading,
      });
    }
  }

  private _entitiesWithoutDevice = memoizeOne(
    (entities?: ExtEntityRegistryEntry[]): ExtEntityRegistryEntry[] =>
      (entities ?? []).filter((entity) => !entity.device_id)
  );

  private async _loadDomains() {
    const entries = await getConfigEntries(this._api);
    this._domains = Object.fromEntries(
      entries.map((entry) => [entry.entry_id, entry.domain])
    );
  }

  private async _flowDone(): Promise<void> {
    if (Object.keys(this._deviceUpdate).length) {
      const deviceUpdates = Object.entries(this._deviceUpdate).map(
        ([deviceId, update]) =>
          updateDeviceRegistryEntry(this._api.callWS, deviceId, {
            name_by_user: update.name,
            area_id: update.area,
          }).catch((err: unknown) => {
            const message =
              err instanceof Error ? err.message : "Unknown error";
            showAlertDialog(this, {
              text: this._localize(
                "ui.panel.config.integrations.config_flow.error_saving_device",
                { error: message }
              ),
            });
          })
      );
      await Promise.allSettled(deviceUpdates);

      // Entity IDs include the device's name and, depending on the user's
      // entity ID format, its area, so regenerate them for every device
      // whose name or area was edited.
      const entityUpdates: Promise<unknown>[] = [];
      const entityIds: string[] = [];
      Object.keys(this._deviceUpdate).forEach((deviceId) => {
        const entities = this._deviceEntities(
          deviceId,
          Object.values(this._entities ?? {})
        );
        entityIds.push(...entities.map((entity) => entity.entity_id));
      });

      const entityIdsMapping = await getAutomaticEntityIds(
        this._api.callWS,
        entityIds
      );

      Object.entries(entityIdsMapping).forEach(([oldEntityId, newEntityId]) => {
        if (newEntityId) {
          entityUpdates.push(
            updateEntityRegistryEntry(this._api.callWS, oldEntityId, {
              new_entity_id: newEntityId,
            }).catch((err) =>
              showAlertDialog(this, {
                text: this._localize(
                  "ui.panel.config.integrations.config_flow.error_saving_entity",
                  { error: err.message }
                ),
              })
            )
          );
        }
      });
      await Promise.allSettled(entityUpdates);
    }

    // Helpers link their entities to an existing device instead of creating one
    let helperEntities =
      this._helperEntitiesLookup && !this.devices.length
        ? await this._helperEntitiesLookup
        : [];
    if (this._helperArea) {
      helperEntities = await this._saveHelperArea(
        helperEntities,
        this._helperArea
      );
    }

    const entry = this.navigateToResult ? this.step.result : undefined;
    const helperResult = entry
      ? computeHelperResult(helperEntities)
      : undefined;

    // The dialog was closed while waiting
    if (!this.isConnected) {
      return;
    }
    fireEvent(this, "flow-update", { step: undefined });
    if (!entry) {
      return;
    }
    const deviceId =
      this.devices.length === 1 ? this.devices[0].id : helperResult?.deviceId;
    if (deviceId) {
      navigate(`/config/devices/device/${deviceId}`);
    } else if (helperResult?.entityId) {
      showMoreInfoDialog(this, { entityId: helperResult.entityId });
    } else {
      navigate(
        `/config/integrations/integration/${entry.domain}#config_entry=${entry.entry_id}`
      );
    }
  }

  private async _findHelperEntities(
    entryId: string
  ): Promise<ExtEntityRegistryEntry[]> {
    try {
      const { entity: entityIds = [] } = await findRelated(
        this._api,
        "config_entry",
        entryId
      );
      if (!entityIds.length) {
        return [];
      }
      return Object.values(
        await getExtendedEntityRegistryEntries(this._api.callWS, entityIds)
      ).filter(
        (entity): entity is ExtEntityRegistryEntry =>
          entity?.config_entry_id === entryId
      );
    } catch (_err) {
      return [];
    }
  }

  private async _saveHelperArea(
    entities: ExtEntityRegistryEntry[],
    areaId: string
  ): Promise<ExtEntityRegistryEntry[]> {
    try {
      const newEntityIds = await updateEntitiesArea(
        this._api.callWS,
        this._entitiesWithoutDevice(entities).map((entity) => entity.entity_id),
        areaId
      );
      return entities.map((entity) =>
        entity.entity_id in newEntityIds
          ? { ...entity, entity_id: newEntityIds[entity.entity_id] }
          : entity
      );
    } catch (err: unknown) {
      showAlertDialog(this, {
        text: this._localize(
          "ui.panel.config.integrations.config_flow.error_saving_entity",
          { error: (err as { message?: string })?.message ?? "Unknown error" }
        ),
      });
      return entities;
    }
  }

  private _helperAreaPicked(ev: ValueChangedEvent<string | undefined>): void {
    this._helperArea = ev.detail.value || undefined;
  }

  public async finish(): Promise<void> {
    if (this._loading) {
      return;
    }
    // Stay loading until the dialog closes, so a second click cannot save
    // the updates again
    this._loading = true;
    try {
      await this._flowDone();
    } catch (err) {
      this._loading = false;
      throw err;
    }
  }

  private async _areaPicked(ev: ValueChangedEvent<string>) {
    const picker = ev.currentTarget as DeviceTarget | null;
    if (!picker) {
      return;
    }
    const device = picker.device;
    const area = ev.detail.value;

    if (!(device in this._deviceUpdate)) {
      this._deviceUpdate[device] = {};
    }
    this._deviceUpdate[device].area = area;
    this.requestUpdate("_deviceUpdate");
  }

  private _deviceNameChanged(ev: InputEvent): void {
    const picker = ev.currentTarget as (HaInput & DeviceTarget) | null;
    if (!picker) {
      return;
    }
    const device = picker.device;
    const name = picker.value;

    if (!(device in this._deviceUpdate)) {
      this._deviceUpdate[device] = {};
    }
    this._deviceUpdate[device].name = name;
    this.requestUpdate("_deviceUpdate");
  }

  static get styles(): CSSResultGroup {
    return [
      configFlowContentStyles,
      css`
        .devices {
          display: flex;
          gap: var(--ha-space-2);
          flex-direction: column;
        }
        .device {
          border: 1px solid var(--divider-color);
          padding: 6px;
          border-radius: var(--ha-border-radius-sm);
          display: inline-block;
        }
        .device-info {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
        }
        .device-info img {
          width: 40px;
          height: 40px;
        }
        .device-info-details {
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .secondary {
          color: var(--secondary-text-color);
        }
        ha-area-picker {
          display: block;
        }
        ha-input {
          margin: var(--ha-space-2) 0;
        }
        .error {
          color: var(--error-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "step-flow-create-entry": StepFlowCreateEntry;
  }
}
