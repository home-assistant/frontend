import type { Auth, Connection } from "home-assistant-js-websocket";
import { LitElement } from "lit";
import { property } from "lit/decorators";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
} from "../types";

export class HassBaseEl extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  protected _pendingHass: Partial<HomeAssistant> = {};

  // eslint-disable-next-line: variable-name
  private __provideHass: HTMLElement[] = [];

  public provideHass(el) {
    this.__provideHass.push(el);
    el.hass = this.hass;
  }

  protected initializeHass(_auth: Auth, _conn: Connection) {
    // implemented in connection-mixin
  }

  // Exists so all methods can safely call super method
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected hassConnected() {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected hassReconnected() {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected hassDisconnected() {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected panelUrlChanged(_newPanelUrl) {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected checkDataBaseMigration() {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected checkHttpPendingConfig() {}

  // Overridden by contextMixin to publish i18n contexts before `hass` exists.
  protected _provideLiteInternationalization(
    _value: HomeAssistantInternationalization
  ): void {
    // no-op by default
  }

  // Overridden by contextMixin to let its lazy providers subscribe. Mock hosts
  // without a full `hassConnected()` call this themselves.
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  protected _connectContextProviders(_connection: Connection) {}

  protected hassChanged(hass, _oldHass) {
    this.__provideHass.forEach((el) => {
      (el as any).hass = hass;
    });
  }

  protected _updateHass(obj: Partial<HomeAssistant>) {
    if (!this.hass) {
      this._pendingHass = { ...this._pendingHass, ...obj };
      return;
    }
    // Copies descriptors, so the lazy `states` getter is kept without being read.
    this.hass = Object.defineProperties(
      {},
      {
        ...Object.getOwnPropertyDescriptors(this.hass),
        ...Object.getOwnPropertyDescriptors(obj),
      }
    ) as HomeAssistant;
  }
}
