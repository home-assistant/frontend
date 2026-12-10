import type { ContextType } from "@lit/context";
import { startOfYesterday } from "date-fns";
import type {
  Connection,
  HassServiceTarget,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { ensureArray } from "../../../common/array/ensure-array";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { getEntityEntryContext } from "../../../common/entity/context/get_entity_context";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { createSearchParam } from "../../../common/url/search-params";
import "../../../components/ha-alert";
import "../../../components/ha-card";
import "../../../components/ha-icon-next";
import "../../../components/ha-tooltip";
import {
  apiContext,
  configContext,
  connectionContext,
  registriesContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import {
  fetchDeviceCompositeSplits,
  type DeviceCompositeSplits,
} from "../../../data/device/device_registry";
import { resolveEntityIDs } from "../../../data/selector";
import type { Themes } from "../../../data/ws-themes";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantRegistries,
  HomeAssistantUI,
} from "../../../types";
import "../../logbook/ha-logbook";
import type { HaLogbook } from "../../logbook/ha-logbook";
import type { LogbookNameDetail } from "../../logbook/logbook-entry-model";
import { findEntities } from "../common/find-entities";
import { processConfigEntities } from "../common/process-config-entities";
import "../components/hui-warning";
import type { EntityConfig } from "../entity-rows/types";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
} from "../types";
import type { LogbookCardConfig } from "./types";

export const DEFAULT_HOURS_TO_SHOW = 24;

@customElement("hui-logbook-card")
export class HuiLogbookCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-logbook-card-editor");
    return document.createElement("hui-logbook-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFill: string[]
  ) {
    const includeDomains = ["light", "switch"];
    const maxEntities = 3;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFill,
      includeDomains
    );

    return {
      target: {
        entity_id: foundEntities,
      },
    };
  }

  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public layout?: string;

  @state() private _config?: LogbookCardConfig;

  @state() private _time?: HaLogbook["time"];

  @state() private _targetPickerValue: HassServiceTarget = {};

  @state() private _stateFilter?: string[];

  @state() private _compositeSplits?: DeviceCompositeSplits;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: ({ config }) => isComponentLoaded(config, "logbook"),
  })
  private _logbookLoaded!: boolean;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  private _themes!: Themes;

  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _loadingCompositeSplits = false;

  private _showMoreLinkId = `logbook-${Math.random().toString(36).substring(2, 9)}`;

  public getCardSize(): number {
    return 9 + (this._config?.title ? 1 : 0);
  }

  public getGridOptions(): LovelaceGridOptions {
    return {
      rows: 6,
      columns: 12,
      min_columns: 6,
      min_rows: this._config?.title ? 4 : 3,
    };
  }

  public validateTarget(
    config: LogbookCardConfig
  ): HassServiceTarget | undefined {
    if (
      (config.entities && !config.entities.length) ||
      (config.target &&
        !config.target.area_id?.length &&
        !config.target.device_id?.length &&
        !config.target.entity_id?.length &&
        !config.target.floor_id?.length &&
        !config.target.label_id?.length)
    ) {
      return undefined;
    }

    if (config.entities) {
      return {
        entity_id: processConfigEntities<EntityConfig>(config.entities).map(
          (entity) => entity.entity
        ),
      };
    }

    if (config.target?.entity_id) {
      return {
        ...config.target,
        entity_id: processConfigEntities<EntityConfig>(
          ensureArray(config.target!.entity_id)
        ).map((entity) => entity.entity),
      };
    }

    return config.target;
  }

  public setConfig(config: LogbookCardConfig): void {
    const target = this.validateTarget(config);
    if (!target) {
      throw new Error(
        "The provided target in the logbook card has no entities. Targets can include entities, devices, labels, or areas, with devices, areas, and labels resolving to entities."
      );
    }

    this._config = {
      hours_to_show: DEFAULT_HOURS_TO_SHOW,
      ...config,
    };
    this._time = {
      recent: this._config!.hours_to_show! * 60 * 60,
    };

    this._targetPickerValue = target;

    this._stateFilter = ensureArray(config.state_filter);
  }

  private _showMoreUrl(): string {
    const target = this._getTarget();
    const params: Record<string, string> = {
      start_date: startOfYesterday().toISOString(),
      back: "1",
    };
    if (target.entity_id) {
      params.entity_id = ensureArray(target.entity_id).join(",");
    }
    if (target.device_id) {
      params.device_id = ensureArray(target.device_id).join(",");
    }
    if (target.area_id) {
      params.area_id = ensureArray(target.area_id).join(",");
    }
    if (target.floor_id) {
      params.floor_id = ensureArray(target.floor_id).join(",");
    }
    if (target.label_id) {
      params.label_id = ensureArray(target.label_id).join(",");
    }
    return `/logbook?${createSearchParam(params)}`;
  }

  // An empty list must stay empty: ha-logbook treats undefined as "no
  // filter" and would show all activity when the targets resolve to nothing.
  private _getEntityIds(): string[] {
    return this._getMemoizedEntityIds(
      this._getTarget(),
      this._registries.entities,
      this._registries.devices,
      this._registries.areas
    );
  }

  private _getMissingDeviceIds = memoizeOne(
    (
      targetPickerValue: HassServiceTarget,
      devices: HomeAssistant["devices"]
    ): string[] =>
      devices && targetPickerValue.device_id
        ? ensureArray(targetPickerValue.device_id).filter(
            (deviceId) => !devices[deviceId]
          )
        : []
  );

  private _getTarget(): HassServiceTarget {
    return this._getMemoizedTarget(
      this._targetPickerValue,
      this._registries.devices,
      this._compositeSplits
    );
  }

  // Swap legacy composite devices for the devices they were split into.
  private _getMemoizedTarget = memoizeOne(
    (
      targetPickerValue: HassServiceTarget,
      devices: HomeAssistant["devices"],
      compositeSplits: DeviceCompositeSplits | undefined
    ): HassServiceTarget => {
      if (!devices || !compositeSplits || !targetPickerValue.device_id) {
        return targetPickerValue;
      }
      const deviceIds = new Set<string>();
      for (const deviceId of ensureArray(targetPickerValue.device_id)) {
        const splitIds = devices[deviceId]
          ? undefined
          : compositeSplits[deviceId]?.split_ids.filter((id) => devices[id]);
        if (splitIds?.length) {
          splitIds.forEach((id) => deviceIds.add(id));
        } else {
          deviceIds.add(deviceId);
        }
      }
      return { ...targetPickerValue, device_id: [...deviceIds] };
    }
  );

  private async _loadCompositeSplits() {
    this._loadingCompositeSplits = true;
    try {
      this._compositeSplits = await fetchDeviceCompositeSplits(
        this._connection!,
        this._api.callWS
      );
    } catch (_err) {
      this._compositeSplits = {};
    } finally {
      this._loadingCompositeSplits = false;
    }
  }

  private _getMemoizedEntityIds = memoizeOne(
    (
      targetPickerValue: HassServiceTarget,
      entities: HomeAssistant["entities"],
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"]
    ): string[] =>
      resolveEntityIDs(
        this._states,
        targetPickerValue,
        entities,
        devices,
        areas
      )
  );

  private _getNameDetail(): LogbookNameDetail | undefined {
    const nameDetail = this._config?.name_detail ?? "auto";
    if (nameDetail !== "auto") {
      return nameDetail;
    }
    return this._getAutoNameDetail(
      this._getEntityIds(),
      this._registries.entities,
      this._registries.devices,
      this._registries.areas,
      this._registries.floors
    );
  }

  // Pick the least detail the targeted entities need to stay unambiguous: a
  // single entity needs no name, a shared device needs only the entity name, a
  // shared area needs the device, otherwise show the full context.
  private _getAutoNameDetail = memoizeOne(
    (
      entityIds: string[],
      entities: HomeAssistant["entities"],
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"],
      floors: HomeAssistant["floors"]
    ): LogbookNameDetail => {
      if (entityIds.length <= 1) {
        return "none";
      }
      const deviceIds = new Set<string | undefined>();
      const areaIds = new Set<string | undefined>();
      for (const entityId of entityIds) {
        const entry = entities[entityId];
        const { device, area } = entry
          ? getEntityEntryContext(entry, entities, devices, areas, floors)
          : { device: null, area: null };
        deviceIds.add(device?.id);
        areaIds.add(area?.area_id);
      }
      // An entity without a device or area counts as its own group: it does not
      // share the context, so it must not collapse the level.
      if (deviceIds.size === 1 && !deviceIds.has(undefined)) {
        return "entity";
      }
      if (areaIds.size === 1 && !areaIds.has(undefined)) {
        return "device";
      }
      return "area";
    }
  );

  protected update(changedProperties: PropertyValues<this>) {
    super.update(changedProperties);
    if (changedProperties.has("layout")) {
      this.toggleAttribute("ispanel", this.layout === "panel");
    }
  }

  protected willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    if (
      this._connection &&
      this._compositeSplits === undefined &&
      !this._loadingCompositeSplits &&
      this._getMissingDeviceIds(
        this._targetPickerValue,
        this._registries.devices
      ).length
    ) {
      // A targeted device is missing from the registry; it might be a legacy
      // composite device that was split.
      this._loadCompositeSplits();
    }
  }

  private _renderMissingDevicesWarning() {
    if (this._compositeSplits === undefined) {
      return nothing;
    }
    const missing = this._getMissingDeviceIds(
      this._getTarget(),
      this._registries.devices
    );
    if (!missing.length) {
      return nothing;
    }
    return html`
      <ha-alert alert-type="warning">
        ${this._localize("ui.card.logbook.device_not_found", {
          count: missing.length,
        })}
      </ha-alert>
    `;
  }

  protected updated(changedProperties: PropertyValues) {
    super.updated(changedProperties);
    if (!this._config || !this._themes) {
      return;
    }

    const oldConfig = changedProperties.get("_config") as LogbookCardConfig;

    if (
      changedProperties.has("_themes") ||
      (changedProperties.has("_config") &&
        oldConfig?.theme !== this._config.theme)
    ) {
      applyThemesOnElement(this, this._themes, this._config.theme);
    }
  }

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    if (!this._logbookLoaded) {
      return html`
        <hui-warning>
          ${this._localize("ui.components.logbook.not_loaded", {
            platform: "logbook",
          })}</hui-warning
        >
      `;
    }

    return html`
      <ha-card class=${classMap({ "no-header": !this._config!.title })}>
        ${
          this._config!.title
            ? html`<h1 class="card-header">
                ${this._config!.title}
                <a
                  id=${this._showMoreLinkId}
                  href=${this._showMoreUrl()}
                  aria-label=${this._localize(
                    "ui.dialogs.more_info_control.show_more"
                  )}
                >
                  <ha-icon-next></ha-icon-next>
                </a>
                <ha-tooltip for=${this._showMoreLinkId} placement="left">
                  ${this._localize("ui.dialogs.more_info_control.show_more")}
                </ha-tooltip>
              </h1>`
            : nothing
        }
        ${this._renderMissingDevicesWarning()}
        <div class="content">
          ${
            // Wait for the split map so a replaced device doesn't flash as
            // having no activity.
            this._compositeSplits === undefined &&
            this._getMissingDeviceIds(
              this._targetPickerValue,
              this._registries.devices
            ).length
              ? nothing
              : html`<ha-logbook
                  class=${classMap({
                    "is-grid": this.layout === "grid",
                    "is-panel": this.layout === "panel",
                  })}
                  .hass=${this.hass}
                  .time=${this._time}
                  .entityIds=${this._getEntityIds()}
                  .stateFilter=${this._stateFilter}
                  .nameDetail=${this._getNameDetail()}
                  narrow
                  no-icon
                  virtualize
                ></ha-logbook>`
          }
        </div>
      </ha-card>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        ha-card {
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }

        .card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding-bottom: 0;
        }

        .card-header ha-icon-next {
          --ha-icon-button-size: 24px;
          line-height: 24px;
          color: var(--primary-text-color);
        }

        .content {
          height: 100%;
          min-height: 0;
          padding: 0 0 16px;
        }

        ha-alert {
          display: block;
          margin: var(--ha-space-2) var(--ha-space-4) 0;
        }

        .no-header .content {
          padding-top: 16px;
        }

        ha-logbook {
          height: 385px;
          display: block;
        }

        ha-logbook.is-grid,
        ha-logbook.is-panel {
          height: 100%;
        }

        :host([ispanel]) .content,
        :host([ispanel]) ha-logbook {
          height: 100%;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-logbook-card": HuiLogbookCard;
  }
}
