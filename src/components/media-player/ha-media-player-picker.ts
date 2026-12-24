import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import type { ContextType } from "@lit/context";
import { mdiSpeaker } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../common/decorators/consume";
import { fireEvent, type HASSDomEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import {
  computeEntityPickerDisplay,
  computeEntitySearchLabels,
} from "../../common/entity/compute_entity_name_display";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import { supportsFeature } from "../../common/entity/supports-feature";
import {
  areasContext,
  configContext,
  devicesContext,
  entitiesContext,
  floorsContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import { UNAVAILABLE } from "../../data/entity/entity";
import {
  entityComboBoxKeys,
  type EntityComboBoxItem,
} from "../../data/entity/entity_picker";
import { domainToName } from "../../data/integration";
import {
  BROWSER_PLAYER,
  type NATIVE_PLAYER,
  type MediaPlayerEntity,
  MediaPlayerEntityFeature,
} from "../../data/media-player";
import "../entity/state-badge";
import "../ha-combo-box-item";
import "../ha-generic-picker";
import type { HaGenericPicker } from "../ha-generic-picker";
import type {
  PickerComboBoxItem,
  PickerComboBoxSearchFn,
} from "../ha-picker-combo-box";
import "../ha-svg-icon";

interface BrowserPlayerComboBoxItem extends EntityComboBoxItem {
  id: typeof BROWSER_PLAYER | typeof NATIVE_PLAYER;
  icon_path: string;
  stateObj?: never;
}

interface MediaPlayerComboBoxItem extends EntityComboBoxItem {
  icon_path?: never;
  stateObj: MediaPlayerEntity;
}

type PlayerComboBoxItem = BrowserPlayerComboBoxItem | MediaPlayerComboBoxItem;

@customElement("ha-media-player-picker")
export class HaMediaPlayerPicker extends LitElement {
  @property() public value?: string;

  @property({ attribute: false })
  public localPlayer: typeof BROWSER_PLAYER | typeof NATIVE_PLAYER =
    BROWSER_PLAYER;

  @property({ attribute: false }) public nativeAudioSessionId?: string;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @consume({ context: floorsContext, subscribe: true })
  private _floors!: ContextType<typeof floorsContext>;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @query("ha-generic-picker") private _picker?: HaGenericPicker;

  protected render() {
    return html`
      <ha-generic-picker
        .value=${this.value}
        .getItems=${this._getPlayerItems}
        .rowRenderer=${this._playerRowRenderer}
        .searchFn=${this._playerSearchFn}
        .searchKeys=${entityComboBoxKeys}
        .notFoundLabel=${this._notFoundPlayerLabel}
        .popoverPlacement=${"top-end"}
        .hideClearIcon=${true}
        @value-changed=${this._valueChanged}
      >
        <slot name="field" slot="field" @click=${this.open}></slot>
      </ha-generic-picker>
    `;
  }

  public open(ev?: Event): void {
    this._picker?.open(ev, { selectedValue: this.value });
  }

  private _getPlayerItems = (): PlayerComboBoxItem[] => {
    const thisDeviceLabel = this._i18n.localize(
      "ui.components.media-browser.this_device"
    );

    return [
      {
        id: this.localPlayer,
        primary: thisDeviceLabel,
        icon_path: mdiSpeaker,
        search_labels: {
          entityName: thisDeviceLabel,
          friendlyName: thisDeviceLabel,
          deviceName: null,
          areaName: null,
          domainName: null,
          entityId: this.localPlayer,
        },
      },
      ...getRemoteMediaPlayers(
        Object.values(this._states),
        this._entities,
        this.nativeAudioSessionId
      ).map<MediaPlayerComboBoxItem>((stateObj) => {
        const entityId = stateObj.entity_id;
        const domainName = domainToName(
          this._i18n.localize,
          computeDomain(entityId)
        );
        const { primary, secondary } = computeEntityPickerDisplay(
          {
            entities: this._entities,
            devices: this._devices,
            areas: this._areas,
            floors: this._floors,
            language: this._i18n.language,
            translationMetadata: this._i18n.translationMetadata,
          },
          stateObj
        );

        return {
          id: entityId,
          primary,
          secondary,
          disabled: stateObj.state === UNAVAILABLE,
          domain_name: domainName,
          sorting_label: [primary, secondary].filter(Boolean).join("_"),
          search_labels: {
            ...computeEntitySearchLabels(stateObj, {
              entities: this._entities,
              devices: this._devices,
              areas: this._areas,
              floors: this._floors,
            }),
            domainName: domainName || null,
            entityId,
          },
          stateObj,
        };
      }),
    ];
  };

  private _playerRowRenderer: RenderItemFunction<PickerComboBoxItem> = (
    item: PickerComboBoxItem,
    index: number
  ) => {
    const stateObj = this._isMediaPlayerItem(item) ? item.stateObj : undefined;

    return html`
      <div
        style=${styleMap({
          width: "100%",
          borderTop: index === 0 ? undefined : "1px solid var(--divider-color)",
        })}
      >
        <ha-combo-box-item .disabled=${!!item.disabled}>
          ${
            item.icon_path
              ? html`
                  <ha-svg-icon
                    slot="start"
                    style="margin: 0 4px"
                    .path=${item.icon_path}
                  ></ha-svg-icon>
                `
              : html`
                  <state-badge slot="start" .stateObj=${stateObj}></state-badge>
                `
          }
          <span slot="headline">${item.primary}</span>
          ${
            item.secondary
              ? html`<span slot="supporting-text">${item.secondary}</span>`
              : nothing
          }
          ${
            stateObj && this._hassConfig.userData?.showEntityIdPicker
              ? html`
                  <span slot="supporting-text" class="code">
                    ${stateObj.entity_id}
                  </span>
                `
              : nothing
          }
        </ha-combo-box-item>
      </div>
    `;
  };

  private _playerSearchFn: PickerComboBoxSearchFn<PickerComboBoxItem> = (
    search: string,
    filteredItems: PickerComboBoxItem[]
  ) => {
    const index = filteredItems.findIndex((item) => item.id === search);

    if (index === -1) {
      return filteredItems;
    }

    const [exactMatch] = filteredItems.splice(index, 1);
    filteredItems.unshift(exactMatch);
    return filteredItems;
  };

  private _isMediaPlayerItem(
    item: PickerComboBoxItem
  ): item is MediaPlayerComboBoxItem {
    return "stateObj" in item && item.stateObj !== undefined;
  }

  private _notFoundPlayerLabel = (search: string) =>
    this._i18n.localize("ui.components.entity.entity-picker.no_match", {
      term: html`<b>${search}</b>`,
    });

  private _valueChanged(ev: HASSDomEvent<{ value: string }>): void {
    ev.stopPropagation();
    if (!ev.detail.value) {
      return;
    }
    fireEvent(this, "value-changed", { value: ev.detail.value });
  }

  static styles = css`
    ha-generic-picker {
      --ha-generic-picker-width: min(360px, calc(100vw - 32px));
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-media-player-picker": HaMediaPlayerPicker;
  }
}

export const getRemoteMediaPlayers = (
  states: HassEntityState[],
  entities: ContextType<typeof entitiesContext>,
  nativeAudioSessionId?: string
): MediaPlayerEntity[] => {
  return states.filter(
    (entity): entity is MediaPlayerEntity =>
      computeStateDomain(entity) === "media_player" &&
      supportsFeature(entity, MediaPlayerEntityFeature.BROWSE_MEDIA) &&
      !entities[entity.entity_id]?.hidden &&
      !(
        nativeAudioSessionId &&
        entity.attributes.native_audio_state !== undefined &&
        entity.attributes.session_id === nativeAudioSessionId
      )
  );
};
