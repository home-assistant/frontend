import type { ContextType } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";

import {
  mdiCog,
  mdiContentDuplicate,
  mdiContentSave,
  mdiDelete,
  mdiDotsVertical,
  mdiEye,
  mdiInformationOutline,
  mdiMotionPlayOutline,
  mdiPencil,
  mdiPlay,
  mdiPlaylistEdit,
  mdiTag,
} from "@mdi/js";
import type { HassEntityState, HassEvent } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../../common/entity/compute_device_name";
import { computeDomain } from "../../../common/entity/compute_domain";
import { computeEntityPickerDisplay } from "../../../common/entity/compute_entity_name_display";
import { goBack, navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { computeRTL } from "../../../common/util/compute_rtl";
import { promiseTimeout } from "../../../common/util/promise-timeout";
import { afterNextRender } from "../../../common/util/render-status";
import "../../../components/device/ha-device-picker";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-list-item-base";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import type { HaYamlEditor } from "../../../components/ha-yaml-editor";
import {
  apiContext,
  connectionContext,
  fireRelatedContext,
  fullEntitiesContext,
  internationalizationContext,
  registriesContext,
  statesContext,
  type RelatedContextItem,
} from "../../../data/context";
import type { DeviceRegistryEntry } from "../../../data/device/device_registry";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import {
  entityRegistryByEntityId,
  updateEntityRegistryEntry,
} from "../../../data/entity/entity_registry";
import { domainToName } from "../../../data/integration";
import type {
  SceneConfig,
  SceneEntities,
  SceneEntity,
  SceneMetaData,
} from "../../../data/scene";
import {
  activateScene,
  applyScene,
  deleteScene,
  getSceneConfig,
  getSceneEditorInitData,
  saveScene,
  SCENE_IGNORED_DOMAINS,
  sceneEntityStateObj,
  showSceneEditor,
} from "../../../data/scene";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import "../../../layouts/hass-subpage";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { KeyboardShortcutMixin } from "../../../mixins/keyboard-shortcut-mixin";
import { PreventUnsavedMixin } from "../../../mixins/prevent-unsaved-mixin";
import { haStyle } from "../../../resources/styles";
import type { Route } from "../../../types";
import { showToast } from "../../../util/toast";
import { showAutomationSaveTimeoutDialog } from "../automation/automation-save-timeout-dialog/show-dialog-automation-save-timeout";
import { showAssignCategoryDialog } from "../category/show-dialog-assign-category";
import "../ha-config-section";
import {
  showSceneSaveDialog,
  type EntityRegistryUpdate,
} from "./scene-save-dialog/show-dialog-scene-save";

interface DeviceEntities {
  id: string;
  name: string;
  entities: string[];
}

type DeviceEntitiesLookup = Record<string, string[]>;

@customElement("ha-scene-editor")
export class HaSceneEditor extends DirtyStateProviderMixin<number>()(
  PreventUnsavedMixin(KeyboardShortcutMixin(LitElement))
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public sceneId: string | null = null;

  @property({ attribute: false }) public scenes!: SceneEntity[];

  @state() private _errors?: string;

  private _sceneRevision = 0;

  @state() private _yamlErrors?: string;

  @state() private _config?: SceneConfig;

  @state() private _entities: string[] = [];

  private _single_entities: string[] = [];

  @state() private _devices: string[] = [];

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  private _entityRegistryEntries: EntityRegistryEntry[] = [];

  private get _registryEntry(): EntityRegistryEntry | undefined {
    const entityId = this._scene?.entity_id;
    return entityId
      ? this._entityRegistryEntries.find(
          ({ entity_id }) => entity_id === entityId
        )
      : undefined;
  }

  @state() private _scene?: SceneEntity;

  @state() private _mode: "review" | "live" | "yaml" = "review";

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  private _storedStates: SceneEntities = {};

  private _unsubscribeEvents?: () => void;

  private _deviceEntityLookup: DeviceEntitiesLookup = {};

  private _activateContextId?: string;

  @state() private _saving = false;

  private _entityRegistryUpdate?: EntityRegistryUpdate;

  private _relatedContext?: RelatedContextItem;

  private _newSceneId?: string;

  private _entityRegCreated?: (
    value: PromiseLike<EntityRegistryEntry> | EntityRegistryEntry
  ) => void;

  private _getEntitiesDevices = memoizeOne(
    (
      entities: string[],
      devices: string[],
      deviceEntityLookup: DeviceEntitiesLookup,
      deviceRegs: DeviceRegistryEntry[],
      localize: LocalizeFunc
    ) => {
      const outputDevices: DeviceEntities[] = [];

      if (devices.length) {
        const deviceLookup: Record<string, DeviceRegistryEntry> = {};
        for (const device of deviceRegs) {
          deviceLookup[device.id] = device;
        }

        devices.forEach((deviceId) => {
          const device = deviceLookup[deviceId];
          const deviceEntities: string[] = deviceEntityLookup[deviceId] || [];
          outputDevices.push({
            name: computeDeviceNameDisplay(device, localize),
            id: device.id,
            entities: deviceEntities,
          });
        });
      }

      const outputEntities: string[] = [];

      entities.forEach((entity) => {
        if (!outputDevices.find((device) => device.entities.includes(entity))) {
          outputEntities.push(entity);
        }
      });

      return { devices: outputDevices, entities: outputEntities };
    }
  );

  public connectedCallback() {
    super.connectedCallback();
    if (!this.sceneId) {
      this._mode = "live";
      this._subscribeEvents();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    // Hidden-tab panel suspend detaches an ancestor and later reattaches
    // this same instance. Direct removal (route change) has no parentNode,
    // so we still tear down even if the tab is hidden — e.g. saving a new
    // scene remounts the itemId editor.
    // Leave the live subscription in place on suspend so the websocket
    // library can restore it after reconnect; a fresh subscribe here races
    // the closed socket.
    if (document.hidden && this.parentNode) {
      return;
    }
    if (this._mode === "live") {
      this._exitLiveMode();
    } else if (this._unsubscribeEvents) {
      this._unsubscribeEvents();
      this._unsubscribeEvents = undefined;
    }
  }

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .route=${this.route}
        .backCallback=${this._backTapped}
        .header=${
          this._config?.name ||
          this._i18n.localize("ui.panel.config.scene.editor.default_name")
        }
      >
        <ha-dropdown
          slot="toolbar-icon"
          @wa-select=${this._handleMenuAction}
          activatable
        >
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>

          <ha-dropdown-item
            value="apply"
            .disabled=${!this.sceneId || this._mode === "live"}
          >
            ${this._i18n.localize("ui.panel.config.scene.picker.apply")}
            <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="show-info" .disabled=${!this.sceneId}>
            ${this._i18n.localize("ui.panel.config.scene.picker.show_info")}
            <ha-svg-icon
              slot="icon"
              .path=${mdiInformationOutline}
            ></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="show-settings" .disabled=${!this.sceneId}>
            ${this._i18n.localize(
              "ui.panel.config.automation.picker.show_settings"
            )}
            <ha-svg-icon slot="icon" .path=${mdiCog}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="edit-category" .disabled=${!this.sceneId}>
            ${this._i18n.localize(
              `ui.panel.config.scene.picker.${this._registryEntry?.categories?.scene ? "edit_category" : "assign_category"}`
            )}
            <ha-svg-icon slot="icon" .path=${mdiTag}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="rename" .disabled=${!this.sceneId}>
            ${this._i18n.localize("ui.panel.config.scene.editor.rename")}
            <ha-svg-icon slot="icon" .path=${mdiPencil}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="toggle-yaml">
            ${this._i18n.localize(
              `ui.panel.config.automation.editor.edit_${this._mode !== "yaml" ? "yaml" : "ui"}`
            )}
            <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
          </ha-dropdown-item>

          <wa-divider></wa-divider>

          <ha-dropdown-item value="duplicate" .disabled=${!this.sceneId}>
            ${this._i18n.localize(
              "ui.panel.config.scene.picker.duplicate_scene"
            )}
            <ha-svg-icon slot="icon" .path=${mdiContentDuplicate}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item
            value="delete"
            .disabled=${!this.sceneId}
            class=${classMap({ warning: Boolean(this.sceneId) })}
          >
            ${this._i18n.localize("ui.panel.config.scene.picker.delete_scene")}
            <ha-svg-icon
              class=${classMap({ warning: Boolean(this.sceneId) })}
              slot="icon"
              .path=${mdiDelete}
            >
            </ha-svg-icon>
          </ha-dropdown-item>
        </ha-dropdown>
        ${this._errors ? html` <div class="errors">${this._errors}</div> ` : ""}
        ${this._mode === "yaml" ? this._renderYamlMode() : this._renderUiMode()}
        <ha-button
          slot="fab"
          size="l"
          .disabled=${this._saving}
          @click=${this._saveScene}
          class=${classMap({
            dirty: this.isDirtyState || !this.sceneId,
            saving: this._saving,
          })}
        >
          <ha-svg-icon slot="start" .path=${mdiContentSave}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.scene.editor.save")}
        </ha-button>
      </hass-subpage>
    `;
  }

  private _renderYamlMode() {
    return html` <ha-yaml-editor
      .defaultValue=${this._config}
      @value-changed=${this._yamlChanged}
      @editor-save=${this._saveScene}
      disable-fullscreen
    ></ha-yaml-editor>`;
  }

  private _renderUiMode() {
    const { devices, entities } = this._getEntitiesDevices(
      this._entities,
      this._devices,
      this._deviceEntityLookup,
      Object.values(this._registries.devices ?? {}),
      this._i18n.localize
    );
    const entityRegistryLookup = entityRegistryByEntityId(
      this._entityRegistryEntries
    );
    return html` <div
      id="root"
      class=${classMap({
        rtl: computeRTL(
          this._i18n.language,
          this._i18n.translationMetadata.translations
        ),
      })}
    >
      ${
        this._config
          ? html`
              <div
                class=${classMap({
                  container: true,
                  narrow: !this.isWide,
                })}
              >
                <ha-alert
                  alert-type="info"
                  .narrow=${this.narrow}
                  .title=${this._i18n.localize(
                    `ui.panel.config.scene.editor.${this._mode === "live" ? "live_edit" : "review_mode"}`
                  )}
                >
                  ${this._i18n.localize(
                    `ui.panel.config.scene.editor.${this._mode === "live" ? "live_edit_detail" : "review_mode_detail"}`
                  )}
                  <span slot="icon">
                    <ha-svg-icon
                      .path=${
                        this._mode === "live" ? mdiMotionPlayOutline : mdiEye
                      }
                    ></ha-svg-icon>
                  </span>
                  <ha-button
                    size="s"
                    slot="action"
                    @click=${this._toggleLiveMode}
                  >
                    ${this._i18n.localize(
                      `ui.panel.config.scene.editor.${this._mode === "live" ? "switch_to_review_mode" : "live_edit"}`
                    )}
                  </ha-button>
                </ha-alert>
              </div>

              <ha-config-section vertical .isWide=${this.isWide}>
                <div slot="header">
                  ${this._i18n.localize(
                    "ui.panel.config.scene.editor.devices.header"
                  )}
                </div>
                ${
                  this._mode === "live" || devices.length === 0
                    ? html`<div slot="introduction">
                        ${this._i18n.localize(
                          `ui.panel.config.scene.editor.devices.introduction${this._mode === "review" ? "_review" : ""}`
                        )}
                      </div>`
                    : nothing
                }
                ${devices.map(
                  (device) => html`
                    <ha-card outlined>
                      <div class="card-header">
                        <h1>${device.name}</h1>
                        <ha-icon-button
                          .path=${mdiDelete}
                          .label=${this._i18n.localize(
                            "ui.panel.config.scene.editor.devices.delete"
                          )}
                          .device=${device.id}
                          @click=${this._deleteDevice}
                        ></ha-icon-button>
                      </div>
                      <ha-list-base>
                        ${device.entities.map((entityId) => {
                          const entityStateObj = this._states?.[entityId];
                          if (!entityStateObj) {
                            return nothing;
                          }
                          const { primary, secondary } =
                            computeEntityPickerDisplay(
                              {
                                entities: this._registries.entities,
                                devices: this._registries.devices,
                                areas: this._registries.areas,
                                floors: this._registries.floors,
                                language: this._i18n.language,
                                translationMetadata:
                                  this._i18n.translationMetadata,
                              },
                              entityStateObj
                            );
                          const platform =
                            entityRegistryLookup[entityId]?.platform;
                          const integrationName = platform
                            ? domainToName(this._i18n.localize, platform)
                            : undefined;
                          const badgeStateObj = this._badgeStateObj(
                            entityId,
                            entityStateObj
                          );
                          const rowContent = html`
                            ${
                              badgeStateObj
                                ? html`
                                    <state-badge
                                      .stateObj=${badgeStateObj}
                                      slot="start"
                                    ></state-badge>
                                  `
                                : nothing
                            }
                            <span slot="headline">${primary}</span>
                            ${
                              secondary
                                ? html`<span slot="supporting-text"
                                    >${secondary}</span
                                  >`
                                : nothing
                            }
                            ${
                              integrationName
                                ? html`<span slot="end" class="domain"
                                    >${integrationName}</span
                                  >`
                                : nothing
                            }
                          `;
                          return this._mode === "live"
                            ? html`<ha-list-item-button
                                class="entity"
                                .entityId=${entityId}
                                @click=${this._showMoreInfo}
                              >
                                ${rowContent}
                              </ha-list-item-button>`
                            : html`<ha-list-item-base class="entity">
                                ${rowContent}
                              </ha-list-item-base>`;
                        })}
                      </ha-list-base>
                    </ha-card>
                  `
                )}
                ${
                  this._mode === "live"
                    ? html`
                        <ha-card
                          outlined
                          .header=${this._i18n.localize(
                            "ui.panel.config.scene.editor.devices.add"
                          )}
                        >
                          <div class="card-content">
                            <ha-device-picker
                              @value-changed=${this._devicePicked}
                              .label=${this._i18n.localize(
                                "ui.panel.config.scene.editor.devices.add"
                              )}
                            ></ha-device-picker>
                          </div>
                        </ha-card>
                      `
                    : nothing
                }
              </ha-config-section>

              <ha-config-section vertical .isWide=${this.isWide}>
                <div slot="header">
                  ${this._i18n.localize(
                    "ui.panel.config.scene.editor.entities.header"
                  )}
                </div>
                ${
                  this._mode === "live" || entities.length === 0
                    ? html`<div slot="introduction">
                        ${this._i18n.localize(
                          `ui.panel.config.scene.editor.entities.introduction${this._mode === "review" ? "_review" : ""}`
                        )}
                      </div>`
                    : nothing
                }
                ${
                  entities.length
                    ? html`
                        <ha-card outlined class="entities">
                          <ha-list-base>
                            ${entities.map((entityId) => {
                              const entityStateObj = this._states?.[entityId];
                              if (!entityStateObj) {
                                return nothing;
                              }
                              const { primary, secondary } =
                                computeEntityPickerDisplay(
                                  {
                                    entities: this._registries.entities,
                                    devices: this._registries.devices,
                                    areas: this._registries.areas,
                                    floors: this._registries.floors,
                                    language: this._i18n.language,
                                    translationMetadata:
                                      this._i18n.translationMetadata,
                                  },
                                  entityStateObj
                                );
                              const domainName = domainToName(
                                this._i18n.localize,
                                computeDomain(entityId)
                              );
                              const badgeStateObj = this._badgeStateObj(
                                entityId,
                                entityStateObj
                              );
                              const rowContent = html`
                                ${
                                  badgeStateObj
                                    ? html`
                                        <state-badge
                                          .stateObj=${badgeStateObj}
                                          slot="start"
                                        ></state-badge>
                                      `
                                    : nothing
                                }
                                <span slot="headline">${primary}</span>
                                ${
                                  secondary
                                    ? html`<span slot="supporting-text"
                                        >${secondary}</span
                                      >`
                                    : nothing
                                }
                                <div slot="end">
                                  <span class="domain">${domainName}</span>
                                  <ha-icon-button
                                    .path=${mdiDelete}
                                    .entityId=${entityId}
                                    .label=${this._i18n.localize(
                                      "ui.panel.config.scene.editor.entities.delete"
                                    )}
                                    @click=${this._deleteEntity}
                                  ></ha-icon-button>
                                </div>
                              `;
                              return this._mode === "live"
                                ? html`<ha-list-item-button
                                    class="entity"
                                    .entityId=${entityId}
                                    @click=${this._showMoreInfo}
                                  >
                                    ${rowContent}
                                  </ha-list-item-button>`
                                : html`<ha-list-item-base class="entity">
                                    ${rowContent}
                                  </ha-list-item-base>`;
                            })}
                          </ha-list-base>
                        </ha-card>
                      `
                    : ""
                }
                ${
                  this._mode === "live"
                    ? html` <ha-card
                        outlined
                        header=${this._i18n.localize(
                          "ui.panel.config.scene.editor.entities.add"
                        )}
                      >
                        <div class="card-content">
                          <ha-entity-picker
                            @value-changed=${this._entityPicked}
                            .excludeDomains=${SCENE_IGNORED_DOMAINS}
                            label=${this._i18n.localize(
                              "ui.panel.config.scene.editor.entities.add"
                            )}
                          ></ha-entity-picker>
                        </div>
                      </ha-card>`
                    : nothing
                }
              </ha-config-section>
            `
          : nothing
      }
    </div>`;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    if (
      this._entityRegCreated &&
      this._newSceneId &&
      (changedProps.has("scenes") || changedProps.has("_entityRegistryEntries"))
    ) {
      const scene = this.scenes.find(
        (entity: SceneEntity) => entity.attributes.id === this._newSceneId
      );
      if (scene) {
        // Scene appeared in state machine, now look for registry entry
        const registryEntry = this._entityRegistryEntries.find(
          (reg) => reg.entity_id === scene.entity_id
        );
        if (registryEntry) {
          // We have both the scene and its registry entry, resolve
          this._entityRegCreated(registryEntry);
          this._entityRegCreated = undefined;
        }
      }
    }
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);

    const oldscene = changedProps.get("sceneId");

    if (
      changedProps.has("sceneId") &&
      this.sceneId &&
      // Only refresh config if we picked a new scene. If same ID, don't fetch it.
      (!oldscene || oldscene !== this.sceneId)
    ) {
      this._loadConfig();
    }

    if (changedProps.has("sceneId") && !this.sceneId) {
      this._sceneRevision = 0;
      const initData = getSceneEditorInitData();
      this._config = {
        name: this._i18n.localize("ui.panel.config.scene.editor.default_name"),
        entities: {},
        ...initData?.config,
      };
      this._initEntities(this._config);
      if (initData?.areaId !== undefined) {
        this._entityRegistryUpdate = {
          area: initData.areaId || "",
          labels: [],
          category: "",
        };
      }
      this._initDirtyTracking({ type: "shallow" }, 0);
      if (
        initData !== undefined &&
        (initData.areaId !== undefined || initData.config !== undefined)
      ) {
        this._updateDirtyState(++this._sceneRevision);
      }
    }

    if (changedProps.has("_entityRegistryEntries")) {
      this._deviceEntityLookup = {};
      for (const entity of this._entityRegistryEntries) {
        if (
          !entity.device_id ||
          entity.entity_category ||
          entity.hidden_by ||
          SCENE_IGNORED_DOMAINS.includes(computeDomain(entity.entity_id))
        ) {
          continue;
        }
        if (!(entity.device_id in this._deviceEntityLookup)) {
          this._deviceEntityLookup[entity.device_id] = [];
        }
        this._deviceEntityLookup[entity.device_id].push(entity.entity_id);
        if (
          this._entities.includes(entity.entity_id) &&
          !this._single_entities.includes(entity.entity_id) &&
          !this._devices.includes(entity.device_id)
        ) {
          this._devices = [...this._devices, entity.device_id];
        }
      }
    }

    if (changedProps.has("_states") && this._states) {
      if (this._scene) {
        if (this._states[this._scene.entity_id] !== this._scene) {
          this._scene = this._states[this._scene.entity_id] as SceneEntity;
        }
      } else if (this.sceneId) {
        this._scene = Object.values(this._states).find(
          (stateObj) =>
            stateObj.entity_id.startsWith("scene") &&
            stateObj.attributes?.id === this.sceneId
        );
      }
    }

    if (
      changedProps.has("sceneId") ||
      changedProps.has("_scene") ||
      changedProps.has("_entityRegistryEntries")
    ) {
      this._setRelatedContext();
    }
  }

  private _setRelatedContext(): void {
    const context: RelatedContextItem | undefined = this.sceneId
      ? this._registryEntry?.area_id
        ? {
            itemType: "area",
            itemId: this._registryEntry.area_id,
          }
        : this._scene
          ? {
              itemType: "scene",
              itemId: this._scene.entity_id,
            }
          : undefined
      : undefined;

    if (
      context?.itemType === this._relatedContext?.itemType &&
      context?.itemId === this._relatedContext?.itemId
    ) {
      return;
    }

    this._relatedContext = context;
    fireRelatedContext(this, context);
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;
    if (!action) {
      return;
    }

    switch (action) {
      case "apply":
        activateScene(this._api.callService, this._scene!.entity_id);
        break;
      case "show-info":
        fireEvent(this, "hass-more-info", { entityId: this._scene!.entity_id });
        break;
      case "show-settings":
        showMoreInfoDialog(this, {
          entityId: this._scene!.entity_id,
          view: "settings",
        });
        break;
      case "edit-category":
        this._editCategory();
        break;
      case "rename":
        this._promptSceneRename();
        break;
      case "toggle-yaml":
        this._toggleYamlMode();
        break;
      case "duplicate":
        this._duplicate();
        break;
      case "delete":
        this._deleteTapped();
        break;
    }
  }

  private async _toggleYamlMode() {
    if (this._mode === "yaml") {
      this._initEntities(this._config!);
      this._exitYamlMode();
    } else {
      this._enterYamlMode();
      await this.updateComplete;
      this._yamlEditor?.focus();
    }
  }

  private async _exitYamlMode() {
    if (this._yamlErrors) {
      const result = await showConfirmationDialog(this, {
        text: html`${this._i18n.localize(
            "ui.panel.config.automation.editor.switch_ui_yaml_error"
          )}<br /><br />${this._yamlErrors}`,
        confirmText: this._i18n.localize("ui.common.continue"),
        destructive: true,
        dismissText: this._i18n.localize("ui.common.cancel"),
      });
      if (!result) {
        return;
      }
    }
    this._yamlErrors = undefined;
    this._mode = "review";
  }

  private _enterYamlMode() {
    if (this._mode === "live") {
      this._generateConfigFromLive();
      if (this._unsubscribeEvents) {
        this._unsubscribeEvents();
        this._unsubscribeEvents = undefined;
      }
      applyScene(this._api.callService, this._storedStates);
    }
    this._mode = "yaml";
  }

  private async _toggleLiveMode() {
    if (this._mode === "live") {
      this._exitLiveMode();
    } else {
      await this._enterLiveMode();
    }
  }

  private async _enterLiveMode() {
    if (this.isDirtyState) {
      const result = await showConfirmationDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.scene.editor.enter_live_mode_unsaved"
        ),
        confirmText: this._i18n.localize(
          "ui.panel.config.scene.editor.save_before_live"
        ),
        dismissText: this._i18n.localize("ui.common.cancel"),
      });
      if (!result) {
        return;
      }
      await this._saveScene();
    }

    this._entities.forEach((entity) => this._storeState(entity));
    this._mode = "live";
    await this._setScene();
    this._subscribeEvents();
  }

  private _exitLiveMode() {
    this._generateConfigFromLive();
    if (this._unsubscribeEvents) {
      this._unsubscribeEvents();
      this._unsubscribeEvents = undefined;
    }
    applyScene(this._api.callService, this._storedStates);
    this._mode = "review";
  }

  private _yamlChanged(ev: CustomEvent) {
    ev.stopPropagation();
    if (!ev.detail.isValid) {
      this._yamlErrors = ev.detail.errorMsg;
      this._updateDirtyState(++this._sceneRevision);
      return;
    }
    this._yamlErrors = undefined;
    this._config = ev.detail.value;
    this._updateDirtyState(++this._sceneRevision);
    this._errors = undefined;
  }

  private async _setScene() {
    if (!this._scene) {
      return;
    }
    const { context } = await activateScene(
      this._api.callService,
      this._scene.entity_id
    );
    this._activateContextId = context.id;
  }

  private async _subscribeEvents() {
    if (this._unsubscribeEvents || !this._connection) {
      return;
    }
    const unsubscribe =
      await this._connection.connection.subscribeEvents<HassEvent>(
        (event) => this._stateChanged(event),
        "state_changed"
      );
    if (!this.isConnected || this._mode !== "live" || this._unsubscribeEvents) {
      unsubscribe();
      return;
    }
    this._unsubscribeEvents = unsubscribe;
  }

  private _showMoreInfo(ev: Event) {
    const entityId = (ev.currentTarget as any).entityId;
    fireEvent(this, "hass-more-info", { entityId });
  }

  private async _loadConfig() {
    let config: SceneConfig;
    try {
      config = await getSceneConfig(this._api.callApi, this.sceneId!);
    } catch (err: any) {
      if (!this.isConnected) {
        return;
      }
      await showAlertDialog(this, {
        text:
          err.status_code === 404
            ? this._i18n.localize(
                "ui.panel.config.scene.editor.load_error_not_editable"
              )
            : this._i18n.localize(
                "ui.panel.config.scene.editor.load_error_unknown",
                { err_no: err.status_code }
              ),
      });
      goBack("/config/scene/dashboard");
      return;
    }

    if (!this.isConnected) {
      return;
    }

    if (!config.entities) {
      config.entities = {};
    }

    this._initEntities(config);

    this._scene = this.scenes.find(
      (entity: SceneEntity) => entity.attributes.id === this.sceneId
    );

    this._sceneRevision = 0;
    this._initDirtyTracking({ type: "shallow" }, 0);
    this._config = config;
  }

  private _initEntities(config: SceneConfig) {
    this._entities = Object.keys(config.entities);
    this._single_entities = [];

    const filteredEntityReg = this._entityRegistryEntries.filter((entityReg) =>
      this._entities.includes(entityReg.entity_id)
    );
    const newDevices: string[] = [];

    if (config.metadata) {
      Object.keys(config.entities).forEach((entity) => {
        if (
          !this._single_entities.includes(entity) &&
          config.metadata![entity]?.entity_only
        ) {
          this._single_entities.push(entity);
        }
      });
    }

    for (const entityReg of filteredEntityReg) {
      if (!entityReg.device_id) {
        continue;
      }
      const entityMetaData = config.metadata?.[entityReg.entity_id];
      if (
        !newDevices.includes(entityReg.device_id) &&
        !entityMetaData?.entity_only
      ) {
        newDevices.push(entityReg.device_id);
      }
    }

    this._devices = newDevices;
  }

  private _entityPicked(ev: CustomEvent) {
    const entityId = ev.detail.value;
    (ev.target as any).value = "";
    if (this._entities.includes(entityId)) {
      return;
    }
    this._entities = [...this._entities, entityId];
    this._single_entities.push(entityId);
    this._storeState(entityId);
    this._updateDirtyState(++this._sceneRevision);
  }

  private _deleteEntity(ev: Event) {
    ev.stopPropagation();
    const deleteEntityId = (ev.target as any).entityId;
    this._entities = this._entities.filter(
      (entityId) => entityId !== deleteEntityId
    );
    this._single_entities = this._single_entities.filter(
      (entityId) => entityId !== deleteEntityId
    );
    if (this._config!.entities) {
      delete this._config!.entities[deleteEntityId];
    }
    if (this._config!.metadata) {
      delete this._config!.metadata[deleteEntityId];
    }
    this._updateDirtyState(++this._sceneRevision);
  }

  private _pickDevice(device_id: string) {
    if (this._devices.includes(device_id)) {
      return;
    }
    this._devices = [...this._devices, device_id];
    const deviceEntities = this._deviceEntityLookup[device_id];
    if (!deviceEntities) {
      return;
    }
    this._entities = [...this._entities, ...deviceEntities];
    deviceEntities.forEach((entityId) => {
      this._storeState(entityId);
    });
    this._updateDirtyState(++this._sceneRevision);
  }

  private _devicePicked(ev: CustomEvent) {
    const device = ev.detail.value;
    (ev.target as any).value = "";
    this._pickDevice(device);
  }

  private _deleteDevice(ev: Event) {
    const deviceId = (ev.target as any).device;
    this._devices = this._devices.filter((device) => device !== deviceId);
    const deviceEntities = this._deviceEntityLookup[deviceId];
    if (!deviceEntities) {
      return;
    }
    this._entities = this._entities.filter(
      (entityId) => !deviceEntities.includes(entityId)
    );
    if (this._config!.entities) {
      deviceEntities.forEach((entityId) => {
        delete this._config!.entities[entityId];
      });
    }
    this._updateDirtyState(++this._sceneRevision);
  }

  private _stateChanged(event: HassEvent) {
    if (
      event.context.id !== this._activateContextId &&
      this._entities.includes(event.data.entity_id)
    ) {
      this._updateDirtyState(++this._sceneRevision);
    }
  }

  private _backTapped = async (): Promise<void> => {
    const result = await this._confirmUnsavedChanged();
    if (result) {
      this._goBack();
    }
  };

  private _goBack(): void {
    afterNextRender(() => goBack("/config/scene/dashboard"));
  }

  private _deleteTapped(): void {
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.scene.picker.delete_confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.scene.picker.delete_confirm_text",
        { name: this._config?.name }
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      confirm: () => this._delete(),
      destructive: true,
    });
  }

  private async _delete(): Promise<void> {
    if (!this.sceneId) {
      return;
    }
    await deleteScene(this._api.callApi, this.sceneId);
    goBack("/config/scene/dashboard");
  }

  private async _confirmUnsavedChanged(addHistory = true): Promise<boolean> {
    if (!this.isDirtyState) {
      return true;
    }
    const confirmed = await showConfirmationDialog(this, {
      addHistory,
      title: this._i18n.localize(
        "ui.panel.config.scene.editor.unsaved_confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.scene.editor.unsaved_confirm_text"
      ),
      confirmText: this._i18n.localize("ui.common.leave"),
      dismissText: this._i18n.localize("ui.common.stay"),
      destructive: true,
    });
    if (confirmed) {
      this._markDirtyStateClean();
    }
    return confirmed;
  }

  private async _duplicate() {
    const result = await this._confirmUnsavedChanged();
    if (result) {
      showSceneEditor(
        {
          ...this._config,
          id: undefined,
          name: `${this._config?.name} (${this._i18n.localize(
            "ui.panel.config.scene.picker.duplicate"
          )})`,
        },
        this._sceneAreaIdCurrent || undefined
      );
    }
  }

  private _calculateMetaData(): SceneMetaData {
    const output: SceneMetaData = {};

    for (const entityId of this._single_entities) {
      const entityState = this._getCurrentState(entityId);

      if (!entityState) {
        continue;
      }

      output[entityId] = {
        entity_only: true,
      };
    }

    return output;
  }

  private _calculateStates(): SceneEntities {
    const output: SceneEntities = {};
    this._entities.forEach((entityId) => {
      const entityState = this._getCurrentState(entityId);
      const sceneState =
        entityState?.state === UNAVAILABLE
          ? this._config!.entities[entityId]
          : entityState;
      if (sceneState != null && sceneState !== "") {
        output[entityId] = sceneState;
      }
    });
    return output;
  }

  private _storeState(entityId: string): void {
    if (entityId in this._storedStates) {
      return;
    }
    const entityState = this._getCurrentState(entityId);
    if (!entityState) {
      return;
    }
    this._storedStates[entityId] = entityState;
  }

  private _getCurrentState(entityId: string) {
    const stateObj = this._states?.[entityId];
    if (!stateObj) {
      return undefined;
    }
    return { ...stateObj.attributes, state: stateObj.state };
  }

  // Memoized per config so re-renders reuse the same object references and
  // the state badges skip work when nothing changed.
  private _sceneStateObjs = memoizeOne((config?: SceneConfig) => {
    const objs: Record<string, HassEntityState | undefined> = {};
    for (const entityId of Object.keys(config?.entities ?? {})) {
      objs[entityId] = sceneEntityStateObj(
        entityId,
        config!.entities[entityId]
      );
    }
    return objs;
  });

  // Picks the state the row's icon should reflect: the live state in live
  // mode, the scene's stored target in review mode. Undefined in review mode
  // when the scene holds no usable target for the entity - the row then
  // renders no badge rather than a live state that could be mistaken for a
  // target.
  private _badgeStateObj(
    entityId: string,
    entityStateObj: HassEntityState
  ): HassEntityState | undefined {
    return this._mode === "live"
      ? entityStateObj
      : this._sceneStateObjs(this._config)[entityId];
  }

  private _generateConfigFromLive() {
    this._config = {
      ...this._config!,
      entities: this._calculateStates(),
      metadata: this._calculateMetaData(),
    };
  }

  private async _saveScene(): Promise<void> {
    if (this._yamlErrors) {
      showToast(this, {
        message: this._yamlErrors,
      });
      return;
    }

    if (this._mode === "live") {
      this._generateConfigFromLive();
    }

    const isNewScene = !this.sceneId;
    if (isNewScene) {
      const saved = await this._promptSceneSave();
      if (!saved) {
        return;
      }
    }

    const id = this.sceneId || String(Date.now());

    this._saving = true;

    let entityRegPromise: Promise<EntityRegistryEntry> | undefined;
    if (this._entityRegistryUpdate !== undefined && !this.sceneId) {
      this._newSceneId = id;
      entityRegPromise = new Promise<EntityRegistryEntry>((resolve) => {
        this._entityRegCreated = resolve;
      });
    }

    try {
      await saveScene(this._api.callApi, id, this._config!);
      this._errors = undefined;

      if (this._entityRegistryUpdate !== undefined) {
        let entityId = this._scene?.entity_id;

        // wait for scene to appear in entity registry when creating a new scene
        if (entityRegPromise) {
          try {
            const scene = await promiseTimeout(5000, entityRegPromise);
            entityId = scene.entity_id;
          } catch (e) {
            if (e instanceof Error && e.name === "TimeoutError") {
              // Show the dialog and give user a chance to wait for the registry
              // to respond.
              await showAutomationSaveTimeoutDialog(this, {
                savedPromise: entityRegPromise,
                type: "scene",
              });
              try {
                // We already gave the user a chance to wait once, so if they skipped
                // the dialog and it's still not there just immediately timeout.
                const scene = await promiseTimeout(0, entityRegPromise);
                entityId = scene.entity_id;
              } catch (e2) {
                if (!(e2 instanceof Error && e2.name === "TimeoutError")) {
                  throw e2;
                }
              }
            } else {
              throw e;
            }
          }
        }

        if (entityId) {
          await updateEntityRegistryEntry(this._api.callWS, entityId, {
            area_id: this._entityRegistryUpdate.area || null,
            labels: this._entityRegistryUpdate.labels || [],
            categories: {
              scene: this._entityRegistryUpdate.category || null,
            },
          });
        }
      }

      this._markDirtyStateClean();
      if (isNewScene) {
        navigate(`/config/scene/edit/${id}`, { replace: true });
      }
    } catch (err: any) {
      this._errors = err.body?.message || err.message || err.body;
      showToast(this, {
        message: err.body?.message || err.message || err.body,
      });
      throw err;
    } finally {
      this._saving = false;
      this._entityRegCreated = undefined;
      this._newSceneId = undefined;
    }
  }

  protected supportedShortcuts(): SupportedShortcuts {
    return {
      s: () => this._saveScene(),
    };
  }

  protected supportedShortcutsInInput(): SupportedShortcuts {
    return {
      Y: () => this._toggleYamlMode(),
    };
  }

  private get _sceneAreaIdCurrent(): string | undefined | null {
    return this._registryEntry?.area_id || undefined;
  }

  private _editCategory() {
    if (!this._registryEntry) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.scene.picker.no_category_support"
        ),
        text: this._i18n.localize(
          "ui.panel.config.scene.picker.no_category_entity_reg"
        ),
      });
      return;
    }
    showAssignCategoryDialog(this, {
      scope: "scene",
      entityReg: this._registryEntry,
    });
  }

  private async _promptSceneSave(): Promise<boolean> {
    return new Promise((resolve) => {
      showSceneSaveDialog(this, {
        config: this._config!,
        domain: "scene",
        entityRegistryEntry: this._registryEntry,
        entityRegistryUpdate: this._entityRegistryUpdate,
        updateConfig: async (newConfig, entityRegistryUpdate) => {
          this._config = newConfig;
          this._entityRegistryUpdate = entityRegistryUpdate;
          this._updateDirtyState(++this._sceneRevision);
          this.requestUpdate();
          resolve(true);
        },
        onClose: () => resolve(false),
      });
    });
  }

  private async _promptSceneRename(): Promise<boolean> {
    return new Promise((resolve) => {
      showSceneSaveDialog(this, {
        config: this._config!,
        domain: "scene",
        entityRegistryEntry: this._registryEntry,
        entityRegistryUpdate: this._entityRegistryUpdate,
        updateConfig: async (newConfig, entityRegistryUpdate) => {
          this._config = newConfig;
          this._entityRegistryUpdate = entityRegistryUpdate;
          this._updateDirtyState(++this._sceneRevision);
          this.requestUpdate();
          resolve(true);
        },
        onClose: () => resolve(false),
      });
    });
  }

  protected async promptDiscardChanges() {
    return this._confirmUnsavedChanged(false);
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-card {
          overflow: hidden;
          margin-top: 8px;
        }
        .container {
          padding: 28px var(--ha-content-gutter) 0;
          max-width: var(--ha-content-width-wide);
          margin: 0 auto;
        }
        .narrow.container {
          max-width: var(--ha-content-width-narrow);
        }
        .errors {
          padding: 20px;
          font-weight: var(--ha-font-weight-bold);
          color: var(--error-color);
        }
        ha-config-section {
          --config-section-content-together-margin-top: 8px;
        }
        ha-config-section:last-child {
          padding-bottom: 20px;
        }
        ha-card ha-icon-button {
          color: var(--secondary-text-color);
        }
        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: var(--ha-space-3);
          padding-bottom: var(--ha-space-3);
        }
        .card-header h1 {
          margin: 0;
          min-width: 0;
          font: inherit;
          overflow-wrap: anywhere;
        }
        .card-header ha-icon-button {
          flex: none;
        }
        span[slot="introduction"] a {
          color: var(--primary-color);
        }
        ha-button[slot="fab"] {
          position: relative;
          bottom: calc(-80px - var(--safe-area-inset-bottom));
          transition: bottom 0.3s;
          --ha-button-box-shadow: var(--ha-box-shadow-l);
        }
        ha-alert {
          display: block;
          margin-bottom: 24px;
        }
        ha-alert ha-button[slot="action"] {
          width: max-content;
          white-space: nowrap;
        }
        ha-button[slot="fab"].dirty {
          bottom: 0;
        }
        ha-button[slot="fab"].saving {
          opacity: var(--light-disabled-opacity);
        }
        ha-entity-picker {
          display: block;
          margin-top: 8px;
        }
        div[slot="end"] {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 8px;
        }
        ha-list-item-button,
        ha-list-item-base {
          /* let the trailing label size to its content instead of the default
             fixed meta width, which would clip it */
          --ha-row-item-gap: var(--ha-space-2);
        }
        .domain {
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
          white-space: nowrap;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-scene-editor": HaSceneEditor;
  }
}
