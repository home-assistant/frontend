import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { computeDeviceNameDisplay } from "../../../../common/entity/compute_device_name";
import { getDeviceArea } from "../../../../common/entity/context/get_device_context";
import { caseInsensitiveStringCompare } from "../../../../common/string/compare";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-next";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/list/ha-list-nav";
import {
  areasContext,
  devicesContext,
  fullEntitiesContext,
  internationalizationContext,
} from "../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../data/device/device_registry";
import type { EntityRegistryEntry } from "../../../../data/entity/entity_registry";

const MAX_VISIBLE_CHILD_DEVICES = 10;

@customElement("ha-device-child-devices-card")
export class HaDeviceChildDevicesCard extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @property({ attribute: false }) public deviceId!: string;

  @state() public _showAll = false;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  private _entityCounts = memoizeOne(
    (entities: EntityRegistryEntry[]): Record<string, number> => {
      const counts: Record<string, number> = {};
      for (const entity of entities) {
        if (entity.device_id) {
          counts[entity.device_id] = (counts[entity.device_id] ?? 0) + 1;
        }
      }
      return counts;
    }
  );

  private _childDevices = memoizeOne(
    (
      deviceId: string,
      devices: Record<string, DeviceRegistryEntry>
    ): DeviceRegistryEntry[] =>
      Object.values(devices)
        .filter((device) => device.parent_device_id === deviceId)
        .sort((d1, d2) =>
          caseInsensitiveStringCompare(
            computeDeviceNameDisplay(d1, this._i18n.localize),
            computeDeviceNameDisplay(d2, this._i18n.localize),
            this._i18n.locale.language
          )
        )
  );

  protected render() {
    const childDevices = this._childDevices(this.deviceId, this._devices);

    if (childDevices.length === 0) {
      return nothing;
    }

    const entityCounts = this._entityCounts(this._entityReg);

    return html`
      <ha-card>
        <h1 class="card-header">
          ${this._i18n.localize("ui.panel.config.devices.child_devices.heading")}
        </h1>
        <ha-list-nav
          .ariaLabel=${this._i18n.localize(
            "ui.panel.config.devices.child_devices.heading"
          )}
        >
          ${(this._showAll
            ? childDevices
            : childDevices.slice(0, MAX_VISIBLE_CHILD_DEVICES)
          ).map((childDevice) => {
            const area = getDeviceArea(childDevice, this._areas, this._devices);
            const entityCount = entityCounts[childDevice.id] ?? 0;
            const secondary = [
              area?.name,
              entityCount
                ? this._i18n.localize(
                    "ui.panel.config.common.quick_links.entities",
                    { count: entityCount }
                  )
                : undefined,
            ]
              .filter(Boolean)
              .join(" • ");
            return html`
              <ha-list-item-button
                .href=${`/config/devices/device/${childDevice.id}`}
                .headline=${computeDeviceNameDisplay(childDevice, this._i18n.localize)}
                .supportingText=${secondary || undefined}
              >
                <ha-icon-next slot="end"></ha-icon-next>
              </ha-list-item-button>
            `;
          })}
        </ha-list-nav>
        ${
          !this._showAll && childDevices.length > MAX_VISIBLE_CHILD_DEVICES
            ? html`
                <button class="show-more" @click=${this._toggleShowAll}>
                  ${this._i18n.localize(
                    "ui.panel.config.devices.child_devices.show_more",
                    { count: childDevices.length - MAX_VISIBLE_CHILD_DEVICES }
                  )}
                </button>
              `
            : ""
        }
      </ha-card>
    `;
  }

  private _toggleShowAll() {
    this._showAll = !this._showAll;
  }

  static styles = css`
    :host {
      display: block;
    }

    .card-header {
      padding-bottom: 0;
    }

    ha-list-item-button ha-icon-next {
      color: var(--secondary-text-color);
    }

    button.show-more {
      color: var(--primary-color);
      text-align: left;
      cursor: pointer;
      background: none;
      border-width: initial;
      border-style: none;
      border-color: initial;
      border-image: initial;
      padding: 16px;
      font: inherit;
    }
    button.show-more:focus {
      outline: none;
      text-decoration: underline;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-child-devices-card": HaDeviceChildDevicesCard;
  }
}
