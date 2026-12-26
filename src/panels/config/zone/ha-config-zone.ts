import type { ContextType } from "@lit/context";
import { mdiPencil, mdiPencilOff, mdiPlus } from "@mdi/js";
import type {
  Connection,
  HassEntityState,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../common/decorators/consume-context-entry";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import { navigate } from "../../../common/navigate";
import { stringCompare } from "../../../common/string/compare";
import { slugify } from "../../../common/string/slugify";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/ha-tooltip";
import "../../../components/map/ha-locations-editor";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import type {
  HaLocationsEditor,
  MarkerLocation,
} from "../../../components/map/ha-locations-editor";
import {
  apiContext,
  configContext,
  connectionContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import { saveCoreConfig } from "../../../data/core";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import { subscribeEntityRegistry } from "../../../data/entity/entity_registry";
import {
  HOME_ZONE_ENTITY_ID,
  zoneColor,
} from "../../../common/map/entity-map-colors";
import {
  contrastingZoneContent,
  zoneInitials,
} from "../../../common/map/zone-marker";
import type {
  HomeZoneMutableParams,
  Zone,
  ZoneMutableParams,
} from "../../../data/zone";
import {
  createZone,
  deleteZone,
  fetchZones,
  updateZone,
} from "../../../data/zone";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage";
import type { Themes } from "../../../data/ws-themes";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  Route,
} from "../../../types";
import "../ha-config-section";
import { configSections } from "../config-sections";
import { showHomeZoneDetailDialog } from "./show-dialog-home-zone-detail";
import { showZoneDetailDialog } from "./show-dialog-zone-detail";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";
import type { LocalizeFunc } from "../../../common/translations/localize";

interface PendingEdit {
  latitude?: number;
  longitude?: number;
  radius?: number;
}

// How close the saved value must come to a pending one to count as saved
const PENDING_TOLERANCE: Record<keyof PendingEdit, number> = {
  latitude: 1e-7,
  longitude: 1e-7,
  radius: 0.5,
};

@customElement("ha-config-zone")
export class HaConfigZone extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _storageItems?: Zone[];

  @state() private _stateItems?: HassEntityState[];

  // Values dragged on the map, shown until the saved data reflects them, so
  // a re-render while the save is in flight does not move the marker back.
  // A failed save drops them and the marker returns to the saved values.
  @state() private _pendingEdits: Record<string, PendingEdit> = {};

  @state() private _canEditCore = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HaConfigZone, states) {
      const zones: HassEntityStates = {};
      for (const stateObj of Object.values(states ?? {})) {
        if (computeStateDomain(stateObj) === "zone") {
          zones[stateObj.entity_id] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._zoneStates, zones);
    },
  })
  private _zoneStates?: HassEntityStates;

  // Zone colors come from theme variables
  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes,
  })
  private _themes!: Themes;
  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;
  @query("ha-locations-editor") private _map?: HaLocationsEditor;

  private _regEntities: string[] = [];

  // Registry creation order decides the zone colors
  @state() private _entityReg: EntityRegistryEntry[] = [];

  // Storage zone id (its unique id) to entity id
  @state() private _zoneEntityIds: Record<string, string> = {};

  private _unsubEntityRegistry?: UnsubscribeFunc;

  // Home first, then alphabetical, for UI and YAML zones alike
  private _sortedItems = memoizeOne(
    (
      storageItems: Zone[],
      stateItems: HassEntityState[],
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      language: string
    ): ({ entry: Zone } | { stateObject: HassEntityState })[] => {
      const items = [
        ...storageItems.map((entry) => ({
          entry,
          name: entry.name,
          home: false,
        })),
        ...stateItems.map((stateObject) => ({
          stateObject,
          name: formatEntityName(stateObject) || stateObject.entity_id,
          home: stateObject.entity_id === HOME_ZONE_ENTITY_ID,
        })),
      ];
      return items.sort((a, b) =>
        a.home !== b.home
          ? a.home
            ? -1
            : 1
          : stringCompare(a.name, b.name, language)
      );
    }
  );

  private _renderStorageItem(entry: Zone) {
    return html`
      <ha-list-item-button
        .entry=${entry}
        .id=${this.narrow ? entry.id : ""}
        .headline=${entry.name}
        data-value=${entry.id}
        @click=${this._itemClicked}
      >
        ${this._renderZoneGraphic(
          this._zoneEntityIds[entry.id] ?? `zone.${entry.id}`,
          !!entry.passive,
          entry.icon,
          entry.name
        )}
        ${
          !this.narrow
            ? html`
                <ha-icon-button
                  slot="end"
                  .id=${entry.id}
                  .entry=${entry}
                  @click=${this._openEditEntry}
                  .path=${mdiPencil}
                  .label=${this._i18n.localize("ui.common.edit_item", {
                    name: entry.name,
                  })}
                ></ha-icon-button>
              `
            : ""
        }
      </ha-list-item-button>
    `;
  }

  private _renderStateItem(stateObject: HassEntityState) {
    const name = this._formatEntityName(stateObject) || stateObject.entity_id;
    return html`
      <ha-list-item-button
        .id=${this.narrow ? stateObject.entity_id : ""}
        .headline=${name}
        data-value=${stateObject.entity_id}
        .noEdit=${stateObject.entity_id !== "zone.home" || !this._canEditCore}
        @click=${this._stateItemClicked}
      >
        ${this._renderZoneGraphic(
          stateObject.entity_id,
          !!stateObject.attributes.passive,
          stateObject.attributes.icon,
          name
        )}
        ${
          this.narrow && stateObject.entity_id === "zone.home"
            ? nothing
            : html`<ha-icon-button
                  .id="zone-${slugify(stateObject.entity_id)}"
                  .noEdit=${
                    stateObject.entity_id !== "zone.home" || !this._canEditCore
                  }
                  .path=${
                    stateObject.entity_id === "zone.home" && this._canEditCore
                      ? mdiPencil
                      : mdiPencilOff
                  }
                  .label=${this._i18n.localize("ui.common.edit_item", {
                    name: this._hassConfig.config.location_name,
                  })}
                  @click=${this._editHomeZone}
                  slot="end"
                ></ha-icon-button>
                <ha-tooltip
                  slot="end"
                  .for="zone-${slugify(stateObject.entity_id)}"
                  placement="left"
                  .disabled=${stateObject.entity_id === "zone.home"}
                  hoist
                >
                  ${this._i18n.localize(
                    "ui.panel.config.zone.configured_in_yaml"
                  )}
                </ha-tooltip>`
        }
      </ha-list-item-button>
    `;
  }

  // The zone as it looks on the map: its color, with its icon or initials
  private _renderZoneGraphic(
    entityId: string,
    passive: boolean,
    icon: string | undefined,
    name: string
  ) {
    const color = zoneColor(
      entityId,
      passive,
      this._entityReg,
      getComputedStyle(this)
    );
    return html`
      <div
        slot="start"
        class="zone-avatar"
        style=${styleMap({
          background: color,
          color: contrastingZoneContent(color),
        })}
      >
        ${icon ? html`<ha-icon .icon=${icon}></ha-icon>` : zoneInitials(name)}
      </div>
    `;
  }

  private _getZones = memoizeOne(
    (
      storageItems: Zone[],
      stateItems: HassEntityState[],
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      zoneEntityIds: Record<string, string>,
      pendingEdits: Record<string, PendingEdit>,
      entityReg: EntityRegistryEntry[],
      canEditCore: boolean,
      _themes: Themes
    ): MarkerLocation[] => {
      const computedStyles = getComputedStyle(this);

      const stateLocations: MarkerLocation[] = stateItems.map(
        (entityState) => ({
          id: entityState.entity_id,
          icon: entityState.attributes.icon,
          name: formatEntityName(entityState) || entityState.entity_id,
          latitude: entityState.attributes.latitude,
          longitude: entityState.attributes.longitude,
          radius: entityState.attributes.radius,
          ...pendingEdits[entityState.entity_id],
          radius_color: zoneColor(
            entityState.entity_id,
            !!entityState.attributes.passive,
            entityReg,
            computedStyles
          ),
          location_editable:
            entityState.entity_id === HOME_ZONE_ENTITY_ID && canEditCore,
          radius_editable:
            entityState.entity_id === HOME_ZONE_ENTITY_ID && canEditCore,
          fit: !entityState.attributes.passive,
        })
      );
      const storageLocations: MarkerLocation[] = storageItems.map((zone) => ({
        ...zone,
        ...pendingEdits[zone.id],
        radius_color: zoneColor(
          zoneEntityIds[zone.id] ?? `zone.${zone.id}`,
          !!zone.passive,
          entityReg,
          computedStyles
        ),
        location_editable: true,
        radius_editable: true,
        fit: !zone.passive,
      }));
      return storageLocations.concat(stateLocations);
    }
  );

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated && !this._unsubEntityRegistry) {
      this._subscribe();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  private _subscribe(): void {
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._unsubEntityRegistry = subscribeEntityRegistry(
      this._connection,
      (entities) => {
        this._entityReg = entities;
        this._regEntities = entities.map(
          (registryEntry) => registryEntry.entity_id
        );
        this._zoneEntityIds = Object.fromEntries(
          entities
            .filter((registryEntry) => registryEntry.platform === "zone")
            .map((registryEntry) => [
              registryEntry.unique_id,
              registryEntry.entity_id,
            ])
        );
        this._filterStates();
      }
    );
  }

  private _unsubscribe(): void {
    this._unsubEntityRegistry?.();
    this._unsubEntityRegistry = undefined;
  }

  protected render(): TemplateResult {
    if (this._storageItems === undefined || this._stateItems === undefined) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }
    const localize = this._i18n.localize;
    const listBox =
      this._storageItems.length === 0 && this._stateItems.length === 0
        ? html`
            <div class="empty">
              ${localize("ui.panel.config.zone.no_zones_created_yet")}
              <br />
              <ha-button size="s" @click=${this._createZone}>
                ${localize("ui.panel.config.zone.create_zone")}</ha-button
              >
            </div>
          `
        : html`
            <ha-list-base
              aria-label=${localize("ui.panel.config.zone.caption")}
            >
              ${this._sortedItems(
                this._storageItems,
                this._stateItems,
                this._formatEntityName,
                this._i18n.locale.language
              ).map((item) =>
                "entry" in item
                  ? this._renderStorageItem(item.entry)
                  : this._renderStateItem(item.stateObject)
              )}
            </ha-list-base>
          `;

    return html`
      <hass-tabs-subpage
        .route=${this.route}
        back-path="/config"
        .tabs=${configSections.areas}
        has-fab
      >
        ${
          this.narrow
            ? html`
                <ha-config-section .isWide=${this.isWide}>
                  <span slot="introduction">
                    ${localize("ui.panel.config.zone.introduction")}
                  </span>
                  <ha-card outlined>${listBox}</ha-card>
                </ha-config-section>
              `
            : ""
        }
        ${
          !this.narrow
            ? html`
                <div class="flex">
                  <ha-locations-editor
                    .locations=${this._getZones(
                      this._storageItems,
                      this._stateItems,
                      this._formatEntityName,
                      this._zoneEntityIds,
                      this._pendingEdits,
                      this._entityReg,
                      this._canEditCore,
                      this._themes
                    )}
                    @location-updated=${this._locationUpdated}
                    @radius-updated=${this._radiusUpdated}
                  ></ha-locations-editor>
                  <div class="overflow">${listBox}</div>
                </div>
              `
            : ""
        }
        <ha-button slot="fab" id="fab" size="l" @click=${this._createZone}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${localize("ui.panel.config.zone.create_zone")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchData();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._unsubscribe();
    }
    if (!this._unsubEntityRegistry) {
      this._subscribe();
    }
    // The page is kept between visits, so routes are handled on every change
    if (changedProps.has("route") && this.route.path === "/new") {
      this._openNewZone();
      return;
    }
    if (
      !this.route.path.startsWith("/edit/") ||
      !this._stateItems ||
      !this._storageItems
    ) {
      return;
    }
    const id = this.route.path.slice(6);
    this._editZone(id);
    navigate("/config/zone", { replace: true });
    if (this.narrow) {
      return;
    }
    this._zoomZone(id);
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_hassConfig")) {
      this._canEditCore =
        Boolean(this._hassConfig?.user?.is_admin) &&
        ["storage", "default"].includes(
          this._hassConfig?.config?.config_source
        );
    }
    if (changedProps.has("_zoneStates") && this._stateItems) {
      this._getStates();
    }
    this._settlePendingEdits();
  }

  // A pending edit is done once the saved data carries its values
  private _settlePendingEdits() {
    for (const [id, pending] of Object.entries(this._pendingEdits)) {
      const saved =
        this._storageItems?.find((zone) => zone.id === id) ??
        this._zoneStates?.[id]?.attributes;
      if (
        saved &&
        (Object.keys(pending) as (keyof PendingEdit)[]).every(
          (key) =>
            Math.abs((saved[key] as number) - pending[key]!) <
            PENDING_TOLERANCE[key]
        )
      ) {
        this._dropPendingEdit(id);
      }
    }
  }

  private _dropPendingEdit(id: string) {
    const { [id]: _done, ...rest } = this._pendingEdits;
    this._pendingEdits = rest;
  }

  // Saves for one zone run in order, so each sees the entry the previous one
  // produced and a failure only drops the values its own request carried
  private _saveQueue: Record<string, Promise<void>> = {};

  private _saveEdit(id: string, pending: PendingEdit): Promise<void> {
    this._pendingEdits = {
      ...this._pendingEdits,
      [id]: { ...this._pendingEdits[id], ...pending },
    };
    const save = (this._saveQueue[id] ?? Promise.resolve())
      .then(() => this._performSave(id, pending))
      .finally(() => {
        // Only the last save in the chain removes the queue entry
        if (this._saveQueue[id] === save) {
          delete this._saveQueue[id];
        }
      });
    this._saveQueue[id] = save;
    return save;
  }

  private async _performSave(id: string, pending: PendingEdit) {
    try {
      if (id === HOME_ZONE_ENTITY_ID) {
        await saveCoreConfig(this._api.callWS, pending);
        return;
      }
      const entry = this._storageItems!.find((item) => item.id === id);
      if (entry) {
        await this._updateEntry(entry, pending);
      }
    } catch (err: any) {
      // The saved values are the truth again for what this request changed;
      // a later edit of other values stays pending for its own save
      this._dropPendingValues(id, pending);
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.config.zone.can_not_edit"),
        text: err.message,
      });
    }
  }

  private _dropPendingValues(id: string, failed: PendingEdit) {
    const current = this._pendingEdits[id];
    if (!current) {
      return;
    }
    const rest = Object.fromEntries(
      Object.entries(current).filter(
        ([key, value]) => failed[key as keyof PendingEdit] !== value
      )
    ) as PendingEdit;
    if (Object.keys(rest).length) {
      this._pendingEdits = { ...this._pendingEdits, [id]: rest };
    } else {
      this._dropPendingEdit(id);
    }
  }

  private async _fetchData() {
    this._storageItems = (await fetchZones(this._api.callWS)).sort(
      (ent1, ent2) =>
        stringCompare(ent1.name, ent2.name, this._i18n.locale.language)
    );
    this._getStates();
  }

  private _getStates() {
    this._stateItems = Object.values(this._zoneStates ?? {}).filter(
      (entity) => !this._regEntities.includes(entity.entity_id)
    );
  }

  private _filterStates() {
    if (!this._stateItems) {
      return;
    }
    const tempStates = this._stateItems.filter(
      (entity) => !this._regEntities.includes(entity.entity_id)
    );
    if (tempStates.length !== this._stateItems.length) {
      this._stateItems = tempStates;
    }
  }

  private _locationUpdated(ev: CustomEvent) {
    this._saveEdit(ev.detail.id, {
      latitude: ev.detail.location[0],
      longitude: ev.detail.location[1],
    });
  }

  private _radiusUpdated(ev: CustomEvent) {
    this._saveEdit(ev.detail.id, {
      radius:
        ev.detail.id === HOME_ZONE_ENTITY_ID
          ? Math.round(ev.detail.radius)
          : ev.detail.radius,
    });
  }

  private _createZone() {
    this._openDialog();
  }

  private async _openNewZone() {
    if (await navigate("/config/zone", { replace: true })) {
      this._createZone();
    }
  }

  private _itemClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    if (this.narrow) {
      this._openEditEntry(ev);
      return;
    }
    this._zoomZone(ev.currentTarget.dataset.value!);
  }

  private _stateItemClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    const entryId = ev.currentTarget.dataset.value!;

    if (this.narrow && entryId === HOME_ZONE_ENTITY_ID) {
      this._editHomeZone(ev);
      return;
    }

    this._zoomZone(entryId);
  }

  private async _zoomZone(id: string) {
    this._map?.fitMarker(id);
  }

  private async _editZone(id: string) {
    await this.updateComplete;
    // eslint-disable-next-line lit/prefer-query-decorators
    (this.shadowRoot?.querySelector(`[id="${id}"]`) as HTMLElement)?.click();
  }

  private _openEditEntry(ev: Event) {
    const entry: Zone = (ev.currentTarget! as any).entry;
    this._openDialog(entry);
    ev.stopPropagation();
  }

  private async _editHomeZone(ev) {
    // Keep the click from selecting the list item, which zooms the map
    ev.stopPropagation();
    if (ev.currentTarget.noEdit) {
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.config.zone.can_not_edit"),
        text: this._i18n.localize("ui.panel.config.zone.configured_in_yaml"),
      });
      return;
    }
    showHomeZoneDetailDialog(this, {
      updateEntry: (values) => this._updateHomeZoneEntry(values),
    });
  }

  private async _createEntry(values: ZoneMutableParams) {
    const created = await createZone(this._api.callWS, values);
    this._storageItems = this._storageItems!.concat(created).sort(
      (ent1, ent2) =>
        stringCompare(ent1.name, ent2.name, this._i18n.locale.language)
    );
    if (this.narrow) {
      return;
    }
    await this.updateComplete;
    await this._map?.updateComplete;
    this._map?.fitMarker(created.id);
  }

  private async _updateHomeZoneEntry(values: HomeZoneMutableParams) {
    await saveCoreConfig(this._api.callWS, {
      latitude: values.latitude,
      longitude: values.longitude,
      radius: values.radius,
    });
    this._zoomZone(HOME_ZONE_ENTITY_ID);
  }

  private async _updateEntry(
    entry: Zone,
    values: Partial<ZoneMutableParams>,
    fitMap = false
  ) {
    const updated = await updateZone(this._api.callWS, entry!.id, values);
    this._storageItems = this._storageItems!.map((ent) =>
      ent === entry ? updated : ent
    );
    if (this.narrow || !fitMap) {
      return;
    }
    await this.updateComplete;
    await this._map?.updateComplete;
    this._map?.fitMarker(entry.id);
  }

  private async _removeEntry(entry: Zone) {
    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize("ui.panel.config.zone.confirm_delete"),
        dismissText: this._i18n.localize("ui.common.cancel"),
        confirmText: this._i18n.localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return false;
    }

    try {
      await deleteZone(this._api.callWS, entry!.id);
      this._storageItems = this._storageItems!.filter((ent) => ent !== entry);
      if (!this.narrow) {
        this._map?.fitMap();
      }
      return true;
    } catch (_err: any) {
      return false;
    }
  }

  private async _openDialog(entry?: Zone) {
    showZoneDetailDialog(this, {
      entry,
      location: entry ? undefined : this._map?.getView()?.center,
      createEntry: (values) => this._createEntry(values),
      updateEntry: entry
        ? (values) => this._updateEntry(entry, values, true)
        : undefined,
      removeEntry: entry ? () => this._removeEntry(entry) : undefined,
    });
  }

  static styles = css`
    hass-loading-screen {
      --app-header-background-color: var(--sidebar-background-color);
      --app-header-text-color: var(--sidebar-text-color);
    }
    ha-list-base {
      --ha-list-padding: var(--ha-space-2) 0;
    }
    ha-list-item-button {
      --ha-row-item-padding-block: 0;
    }
    a {
      color: var(--primary-color);
    }
    ha-card {
      margin: 16px auto;
      overflow: hidden;
    }
    ha-icon,
    ha-icon-button:not([disabled]) {
      color: var(--secondary-text-color);
    }
    .zone-avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: var(--ha-font-weight-medium);
    }
    .zone-avatar ha-icon {
      color: inherit;
    }
    ha-icon-button {
      --mdc-theme-text-disabled-on-light: var(--disabled-text-color);
    }
    .empty {
      text-align: center;
      padding: 8px;
    }
    .flex {
      display: flex;
      height: 100%;
    }
    .overflow {
      height: 100%;
      overflow: auto;
    }
    ha-locations-editor {
      flex-grow: 1;
      height: 100%;
    }
    .flex ha-list-base {
      padding-bottom: 64px;
    }
    .flex ha-list-base,
    .flex .empty {
      border-left: 1px solid var(--divider-color);
      width: 250px;
      min-height: 100%;
      box-sizing: border-box;
    }
    ha-tooltip {
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-zone": HaConfigZone;
  }
}
