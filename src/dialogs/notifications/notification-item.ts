import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import type { PersistentNotification } from "../../data/persistent_notification";
import "./configurator-notification-item";
import "./persistent-notification-item";

@customElement("notification-item")
export class HuiNotificationItem extends LitElement {
  @property({ attribute: false })
  public notification?: HassEntityState | PersistentNotification;

  protected render() {
    if (!this.notification) {
      return nothing;
    }

    return "entity_id" in this.notification
      ? html`
          <configurator-notification-item
            .notification=${this.notification}
          ></configurator-notification-item>
        `
      : html`
          <persistent-notification-item
            .notification=${this.notification}
          ></persistent-notification-item>
        `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "notification-item": HuiNotificationItem;
  }
}
