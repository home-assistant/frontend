import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import type { HASSDomCurrentTargetEvent } from "../../../../../common/dom/fire_event";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { stringCompare } from "../../../../../common/string/compare";
import { rejectedItems } from "../../../../../common/util/promise-all-settled-results";
import "../../../../../components/entity/state-badge";
import "../../../../../components/ha-area-picker";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/input/ha-input";
import type { HaInput } from "../../../../../components/input/ha-input";
import { updateDeviceRegistryEntry } from "../../../../../data/device/device_registry";
import type { EntityRegistryEntry } from "../../../../../data/entity/entity_registry";
import {
  fetchEntityRegistry,
  getAutomaticEntityIds,
  subscribeEntityRegistry,
  updateEntityRegistryEntry,
} from "../../../../../data/entity/entity_registry";
import type { ZHADevice } from "../../../../../data/zha";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import { SubscribeMixin } from "../../../../../mixins/subscribe-mixin";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistant, ValueChangedEvent } from "../../../../../types";
import { getWsErrorMessage } from "../../../../../util/ws-error";
import type { EntityRegistryStateEntry } from "../../../devices/ha-config-device-page";

@customElement("zha-device-card")
class ZHADeviceCard extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public device?: ZHADevice;

  @property({ attribute: false }) public isNewDevice = false;

  @property({ type: Boolean }) public narrow = false;

  @state() private _entities: EntityRegistryEntry[] = [];

  @state() private _name?: string;

  @state() private _area?: string | null;

  @state() private _saving = false;

  @state() private _entityIdsPending = false;

  private get _changes() {
    const device = this.device!;
    const changes = {
      ...(this._name !== undefined &&
        this._name !== (device.user_given_name || device.name) && {
          name_by_user: this._name || null,
        }),
      ...(this._area !== undefined &&
        this._area !== (device.area_id ?? null) && { area_id: this._area }),
    };
    return Object.keys(changes).length ? changes : undefined;
  }

  private _deviceEntities = memoizeOne(
    (
      deviceId: string,
      entities: EntityRegistryEntry[],
      states: HomeAssistant["states"],
      formatEntityName: HomeAssistant["formatEntityName"]
    ): EntityRegistryStateEntry[] =>
      entities
        .filter((entity) => entity.device_id === deviceId)
        .map((entity) => ({
          ...entity,
          stateName: states[entity.entity_id]
            ? formatEntityName(states[entity.entity_id], { type: "entity" })
            : entity.name,
        }))
        .sort((ent1, ent2) =>
          stringCompare(
            ent1.stateName || `zzz${ent1.entity_id}`,
            ent2.stateName || `zzz${ent2.entity_id}`,
            this.hass.locale.language
          )
        )
  );

  public hassSubscribe(): UnsubscribeFunc[] {
    return [
      subscribeEntityRegistry(this.hass.connection, (entities) => {
        this._entities = entities;
      }),
    ];
  }

  protected render() {
    if (!this.hass || !this.device) {
      return nothing;
    }
    const entities = this._deviceEntities(
      this.device.device_reg_id,
      this._entities,
      this.hass.states,
      this.hass.formatEntityName
    );

    return html`
      <ha-card>
        <div class="card-content">
          <div>
            <div class="model">${this.device.model}</div>
            <div class="manuf">
              ${this.hass.localize("ui.dialogs.zha_device_info.manuf", {
                manufacturer: this.device.manufacturer,
              })}
            </div>
          </div>

          <div class="device-entities">
            ${entities.map((entity) =>
              !entity.disabled_by
                ? html`
                    <state-badge
                      @click=${this._openMoreInfo}
                      .title=${entity.stateName!}
                      .stateObj=${this.hass!.states[entity.entity_id]}
                      slot="item-icon"
                    ></state-badge>
                  `
                : ""
            )}
          </div>
          <ha-input
            @input=${this._nameChanged}
            .disabled=${this._saving}
            .value=${this._name ?? (this.device.user_given_name || this.device.name)}
            .label=${this.hass.localize(
              "ui.dialogs.zha_device_info.zha_device_card.device_name_placeholder"
            )}
          ></ha-input>
          <ha-area-picker
            .device=${this.device.device_reg_id}
            .disabled=${this._saving}
            .value=${(this._area === undefined ? this.device.area_id : this._area) ?? undefined}
            @value-changed=${this._areaPicked}
          ></ha-area-picker>
        </div>
        <div class="card-actions">
          <ha-button
            .loading=${this._saving}
            .disabled=${this._saving || (!this._changes && !this._entityIdsPending)}
            @click=${this._save}
          >
            ${this.hass.localize("ui.common.save")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _nameChanged(ev: HASSDomCurrentTargetEvent<HaInput>) {
    this._name = ev.currentTarget.value;
  }

  private _areaPicked(ev: ValueChangedEvent<string | undefined>) {
    this._area = ev.detail.value ?? null;
  }

  private async _save() {
    if (!this.device || this._saving) {
      return;
    }
    const changes = this._changes;
    if (!changes && !this._entityIdsPending) {
      return;
    }
    const device = this.device;
    this._saving = true;
    let savingDevice = !!changes;
    try {
      if (changes) {
        const updated = await updateDeviceRegistryEntry(
          this.hass.callWS,
          device.device_reg_id,
          changes
        );
        device.user_given_name = updated.name_by_user;
        device.area_id = updated.area_id;
        this._name = undefined;
        this._area = undefined;
        if (!this.isNewDevice) {
          return;
        }
        this._entityIdsPending = true;
        savingDevice = false;
      }
      const entities = await fetchEntityRegistry(this.hass.connection);
      const entityIds = entities
        .filter((entity) => entity.device_id === device.device_reg_id)
        .map((entity) => entity.entity_id);
      if (entityIds.length) {
        const mapping = await getAutomaticEntityIds(
          this.hass.callWS,
          entityIds
        );
        const results = await Promise.allSettled(
          Object.entries(mapping).map(([oldId, newId]) =>
            newId && newId !== oldId
              ? updateEntityRegistryEntry(this.hass.callWS, oldId, {
                  new_entity_id: newId,
                })
              : undefined
          )
        );
        const [failure] = rejectedItems(results);
        if (failure) {
          throw failure.reason;
        }
      }
      this._entityIdsPending = false;
    } catch (err: unknown) {
      showAlertDialog(this, {
        text: this.hass.localize(
          savingDevice
            ? "ui.panel.config.integrations.config_flow.error_saving_device"
            : "ui.panel.config.integrations.config_flow.error_saving_entity",
          { error: getWsErrorMessage(err) ?? String(err) }
        ),
      });
    } finally {
      this._saving = false;
    }
  }

  private _openMoreInfo(ev: MouseEvent): void {
    fireEvent(this, "hass-more-info", {
      entityId: (ev.currentTarget as any).stateObj.entity_id,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .device-entities {
          display: flex;
          flex-wrap: wrap;
          padding: 4px;
          justify-content: left;
          min-height: 48px;
        }
        .device {
          width: 30%;
        }
        .device .name {
          font-weight: var(--ha-font-weight-bold);
        }
        .device .manuf {
          color: var(--secondary-text-color);
          margin-bottom: 20px;
          word-wrap: break-word;
        }
        .extra-info {
          margin-top: 8px;
          word-wrap: break-word;
        }
        state-badge {
          cursor: pointer;
        }

        ha-card {
          border: none;
        }
        ha-input {
          width: 100%;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-device-card": ZHADeviceCard;
  }
}
