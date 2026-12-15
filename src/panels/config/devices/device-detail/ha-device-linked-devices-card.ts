import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import { computeDeviceNameDisplay } from "../../../../common/entity/compute_device_name";
import { caseInsensitiveStringCompare } from "../../../../common/string/compare";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-next";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/list/ha-list-nav";
import type { ConfigEntry } from "../../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  devicesContext,
  internationalizationContext,
  uiContext,
} from "../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../data/device/device_registry";
import { fetchLinkedDevices } from "../../../../data/device/device_registry";
import { domainToName } from "../../../../data/integration";
import type { HomeAssistantConfig, HomeAssistantUI } from "../../../../types";
import { brandsUrl } from "../../../../util/brands-url";

@customElement("ha-device-linked-devices-card")
export class HaDeviceLinkedDevicesCard extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string>({
    transformer: ({ auth }) => auth.data.hassUrl,
  })
  private _hassUrl!: string;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public deviceId!: string;

  @property({ attribute: false }) public entries!: ConfigEntry[];

  @state() private _linkedDeviceIds: string[] = [];

  private _entryLookup = memoizeOne(
    (entries: ConfigEntry[]): Record<string, ConfigEntry> => {
      const lookup: Record<string, ConfigEntry> = {};
      for (const entry of entries) {
        lookup[entry.entry_id] = entry;
      }
      return lookup;
    }
  );

  private _linkedDevices = memoizeOne(
    (
      linkedDeviceIds: string[],
      devices: Record<string, DeviceRegistryEntry>
    ): DeviceRegistryEntry[] =>
      linkedDeviceIds
        .map((id) => devices[id])
        .filter((device): device is DeviceRegistryEntry => Boolean(device))
        .sort((d1, d2) =>
          caseInsensitiveStringCompare(
            computeDeviceNameDisplay(d1, this._i18n.localize),
            computeDeviceNameDisplay(d2, this._i18n.localize),
            this._i18n.locale.language
          )
        )
  );

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("deviceId")) {
      this._fetchLinkedDevices();
    }
  }

  protected render() {
    const linkedDevices = this._linkedDevices(
      this._linkedDeviceIds,
      this._devices
    );

    if (linkedDevices.length === 0) {
      return nothing;
    }

    const entryLookup = this._entryLookup(this.entries ?? []);

    return html`
      <ha-card>
        <h1 class="card-header">
          ${this._i18n.localize("ui.panel.config.devices.linked_devices.heading")}
        </h1>
        <div class="card-content">
          ${this._i18n.localize(
            "ui.panel.config.devices.linked_devices.description"
          )}
        </div>
        <ha-list-nav
          .ariaLabel=${this._i18n.localize(
            "ui.panel.config.devices.linked_devices.heading"
          )}
        >
          ${linkedDevices.map((linkedDevice) => {
            const domain = this._deviceDomain(linkedDevice, entryLookup);
            const integrationName = domain
              ? domainToName(this._i18n.localize, domain)
              : undefined;
            return html`
              <ha-list-item-button
                .href=${`/config/devices/device/${linkedDevice.id}`}
                .headline=${computeDeviceNameDisplay(linkedDevice, this._i18n.localize)}
                .supportingText=${integrationName}
              >
                ${
                  domain
                    ? html`<img
                        slot="start"
                        loading="lazy"
                        alt=""
                        src=${brandsUrl(
                          {
                            domain,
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
                <ha-icon-next slot="end"></ha-icon-next>
              </ha-list-item-button>
            `;
          })}
        </ha-list-nav>
      </ha-card>
    `;
  }

  private _deviceDomain(
    device: DeviceRegistryEntry,
    entryLookup: Record<string, ConfigEntry>
  ): string | undefined {
    const entryId =
      device.primary_config_entry ?? device.config_entries[0] ?? undefined;
    const entry = entryId ? entryLookup[entryId] : undefined;
    return entry?.domain;
  }

  private async _fetchLinkedDevices() {
    const deviceId = this.deviceId;
    if (!deviceId) {
      this._linkedDeviceIds = [];
      return;
    }
    let linkedDeviceIds: string[];
    try {
      linkedDeviceIds = await fetchLinkedDevices(this._api, deviceId);
    } catch (_err) {
      linkedDeviceIds = [];
    }
    if (this.deviceId !== deviceId) {
      // Device changed while fetching, ignore stale result.
      return;
    }
    this._linkedDeviceIds = linkedDeviceIds;
  }

  static styles = css`
    :host {
      display: block;
    }

    ha-card {
      overflow: hidden;
    }

    .card-content {
      color: var(--secondary-text-color);
      padding-bottom: var(--ha-space-2);
    }

    ha-list-item-button ha-icon-next {
      color: var(--secondary-text-color);
    }

    ha-list-item-button img {
      width: 24px;
      height: 24px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-linked-devices-card": HaDeviceLinkedDevicesCard;
  }
}
