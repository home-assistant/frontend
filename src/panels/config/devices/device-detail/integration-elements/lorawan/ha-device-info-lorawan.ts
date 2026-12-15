import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-expansion-panel";
import { connectionContext } from "../../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import type { LoRaWANDevice } from "../../../../../../data/lorawan";
import { subscribeLoRaWANDevices } from "../../../../../../data/lorawan";
import type { HomeAssistantConnection } from "../../../../../../types";
import "../../../../integrations/integration-panels/lorawan/lorawan-device-details";

@customElement("ha-device-info-lorawan")
export class HaDeviceInfoLoRaWAN extends LitElement {
  @property({ attribute: false }) public device!: DeviceRegistryEntry;

  @state() private _device?: LoRaWANDevice;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection | undefined>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  private _devices: LoRaWANDevice[] = [];

  private _unsub?: Promise<UnsubscribeFunc>;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribe();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  protected willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("device")) {
      this._device = this._devices.find(
        (device) => device.device_id === this.device.id
      );
    }
  }

  protected updated(changedProperties: PropertyValues) {
    super.updated(changedProperties);
    if (changedProperties.has("_connection")) {
      this._unsubscribe();
    }
    this._subscribe();
  }

  private _subscribe() {
    if (this._unsub || !this._connection || !this.device || !this.isConnected) {
      return;
    }
    this._unsub = subscribeLoRaWANDevices(this._connection, ({ devices }) => {
      this._devices = devices;
      this._device = devices.find(
        (device) => device.device_id === this.device.id
      );
    });
  }

  private _unsubscribe() {
    this._unsub?.then((unsub) => unsub());
    this._unsub = undefined;
  }

  protected render() {
    return this._device
      ? html`<ha-expansion-panel
          .header=${this._localize("ui.panel.config.lorawan.device_info")}
          ><lorawan-device-details
            .device=${this._device}
          ></lorawan-device-details
        ></ha-expansion-panel>`
      : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-info-lorawan": HaDeviceInfoLoRaWAN;
  }
}
