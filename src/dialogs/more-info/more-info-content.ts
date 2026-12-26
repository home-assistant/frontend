import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { dynamicElement } from "../../common/dom/dynamic-element-directive";
import {
  computeEntityNameParts,
  type EntityNameItem,
} from "../../common/entity/compute_entity_name_display";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import { getEntityContext } from "../../common/entity/context/get_entity_context";
import "../../components/ha-badge";
import { registriesContext, statesContext } from "../../data/context";
import type { ExtEntityRegistryEntry } from "../../data/entity/entity_registry";
import { computeGroupMemberIds } from "../../data/group";
import { supportsCoverPositionCardFeatureFromState } from "../../panels/lovelace/card-features/hui-cover-position-card-feature";
import { supportsLightBrightnessCardFeatureFromState } from "../../panels/lovelace/card-features/hui-light-brightness-card-feature";
import { supportsLightColorCardFeatureFromState } from "../../panels/lovelace/card-features/hui-light-color-card-feature";
import { supportsLightColorTempCardFeatureFromState } from "../../panels/lovelace/card-features/hui-light-color-temp-card-feature";
import type { LovelaceCardFeatureConfig } from "../../panels/lovelace/card-features/types";
import type { TileCardConfig } from "../../panels/lovelace/cards/types";
import { importMoreInfoControl } from "../../panels/lovelace/custom-card-helpers";
import "../../panels/lovelace/sections/hui-section";
import type { HuiSection } from "../../panels/lovelace/sections/hui-section";
import { LegacyHassStatesController } from "../../state/legacy-hass-states";
import type { HomeAssistant, HomeAssistantRegistries } from "../../types";
import { stateMoreInfoType } from "./state_more_info_control";

interface EntityInfo {
  entityId: string;
  entityName: string | undefined;
  areaId: string | undefined;
  deviceId: string | undefined;
}

type LightMainControl = HASSDomEvents["light-main-control-changed"]["control"];

@customElement("more-info-content")
export class MoreInfoContent extends LitElement {
  private _hass?: HomeAssistant;

  // Only custom_ui_more_info elements and the members section take hass
  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (hass && this._section) {
      this._section.hass = hass;
    }
    if (this._customMoreInfoType) {
      this.requestUpdate();
    }
  }

  @property({ attribute: false }) public stateObj?: HassEntityState;

  @property({ attribute: false }) public entry?: ExtEntityRegistryEntry | null;

  @property({ attribute: false }) public editMode?: boolean;

  @property({ attribute: false }) public data?: Record<string, any>;

  // Mirrors the mode selected in the light control so group members
  // show the matching slider.
  @state() private _lightMainControl: LightMainControl = "brightness";

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries?: HomeAssistantRegistries;

  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntityStates;

  @query("hui-section") private _section?: HuiSection;

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: () => this.requestUpdate(),
  });

  private get _customMoreInfoType(): string | undefined {
    return this.stateObj?.attributes?.custom_ui_more_info;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    this._legacyHassStates.setActive(Boolean(this._customMoreInfoType));
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this.addEventListener("light-main-control-changed", (ev) => {
      this._lightMainControl = ev.detail.control;
    });
  }

  protected render() {
    let moreInfoType: string | undefined;

    if (!this.stateObj || !this._registries) return nothing;
    const customMoreInfoType = this._customMoreInfoType;
    if (customMoreInfoType) {
      moreInfoType = customMoreInfoType;
    } else {
      const type = stateMoreInfoType(this.stateObj);
      importMoreInfoControl(type);
      moreInfoType = type === "hidden" ? undefined : `more-info-${type}`;
    }

    if (!moreInfoType) return nothing;

    const memberIds = this._getEntityMemberIds(
      this.stateObj,
      this.entry,
      this._registries.entities
    );

    return html`
      ${dynamicElement(moreInfoType, {
        ...(customMoreInfoType && this._hass
          ? { hass: this._legacyHassStates.apply(this._hass) }
          : {}),
        stateObj: this.stateObj,
        entry: this.entry,
        editMode: this.editMode,
        data: this.data,
      })}
      ${
        memberIds?.length && this._hass
          ? html`
              <hui-section
                .hass=${this._hass}
                .config=${this._entitiesSectionConfig(
                  memberIds,
                  this._lightMainControl,
                  this._registries
                )}
              >
              </hui-section>
            `
          : nothing
      }
    `;
  }

  private _getEntityMemberIds = memoizeOne(
    (
      stateObj: HassEntityState,
      entry: ExtEntityRegistryEntry | null | undefined,
      entities: HomeAssistantRegistries["entities"]
    ): string[] | undefined => {
      if (computeStateDomain(stateObj) === "group") {
        // Don't show entity members for legacy groups as they already show
        // the members in their more info dialog.
        return undefined;
      }

      // Entities without a unique ID have no registry entry
      const sourceIds =
        entry?.capabilities?.source_entities ??
        stateObj.attributes.source_entities;
      const memberIds =
        computeGroupMemberIds(stateObj, entry) ??
        (Array.isArray(sourceIds) ? sourceIds : undefined);

      return memberIds?.filter((entityId) => !entities[entityId]?.hidden);
    }
  );

  private _entitiesSectionConfig = memoizeOne(
    (
      entityIds: string[],
      lightMainControl: LightMainControl,
      registries: HomeAssistantRegistries
    ) => {
      const states = this._states ?? {};

      // Get entity names and areas for all visible entities
      const entityInfos = entityIds
        .map<EntityInfo | null>((entityId) => {
          const entry = registries.entities[entityId];
          if (entry?.hidden) {
            return null;
          }
          const stateObj = states[entityId];
          if (!stateObj) {
            return null;
          }
          const entityName = computeEntityNameParts(
            stateObj,
            registries
          ).entity;
          const { area, device } = getEntityContext(
            stateObj,
            registries.entities,
            registries.devices,
            registries.areas,
            registries.floors
          );
          const areaId = area?.area_id;
          const deviceId = device?.id;
          return { entityId, entityName, areaId, deviceId };
        })
        .filter(Boolean) as EntityInfo[];

      // Check if all entities have the same entity name
      const entityNames = new Set(entityInfos.map((info) => info.entityName));
      const allSameEntityName = entityNames.size === 1;

      // Check if all entities have the same area
      const areaIds = new Set(entityInfos.map((info) => info.areaId));
      const allSameArea = areaIds.size === 1;

      // Check if all entities belong to the same device
      const deviceIds = new Set(entityInfos.map((info) => info.deviceId));
      const allSameDevice = deviceIds.size === 1;

      // Build name and state content config based on conditions. The device name
      // is redundant when every member belongs to the same device, so omit it
      // (and fall back to the entity name so the tile still has a label).
      const name: EntityNameItem[] = [];

      if (!allSameDevice) {
        name.push({ type: "device" });
      }

      if (!allSameEntityName || allSameDevice) {
        name.push({ type: "entity" });
      }

      const stateContent = ["state"];
      if (!allSameArea) {
        stateContent.push("area_name");
      }

      const cards = entityInfos.map(({ entityId }) => {
        const features: LovelaceCardFeatureConfig[] = [];
        const stateObj = states[entityId];
        if (supportsCoverPositionCardFeatureFromState(stateObj)) {
          features.push({
            type: "cover-position",
          });
        } else if (
          lightMainControl === "color" &&
          supportsLightColorCardFeatureFromState(stateObj)
        ) {
          features.push({
            type: "light-color",
          });
        } else if (
          lightMainControl === "color_temp" &&
          supportsLightColorTempCardFeatureFromState(stateObj)
        ) {
          features.push({
            type: "light-color-temp",
          });
        } else if (supportsLightBrightnessCardFeatureFromState(stateObj)) {
          features.push({
            type: "light-brightness",
          });
        }

        return {
          type: "tile",
          entity: entityId,
          name,
          state_content: stateContent,
          features_position: "inline",
          features,
          grid_options: { columns: 12 },
        } as TileCardConfig;
      });

      return {
        type: "grid",
        cards,
      };
    }
  );

  static styles = css`
    hui-section {
      width: 100%;
      display: block;
      margin-top: var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "more-info-content": MoreInfoContent;
  }
}
