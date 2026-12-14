import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { formatDateTime } from "../../common/datetime/format_date_time";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import "../../components/ha-markdown";
import "../../components/ha-relative-time";
import "../../components/ha-tooltip";
import "../../components/ha-button";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../data/context";
import type { PersistentNotification } from "../../data/persistent_notification";
import type { HomeAssistantConfig } from "../../types";
import "./notification-item-template";

@customElement("persistent-notification-item")
export class HuiPersistentNotificationItem extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HomeAssistantConfig["config"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public notification?: PersistentNotification;

  protected render() {
    if (!this.notification) {
      return nothing;
    }

    return html`
      <notification-item-template>
        <span slot="header"> ${this.notification.title} </span>

        <ha-markdown breaks content=${this.notification.message}></ha-markdown>

        <div class="time">
          <span>
            <ha-relative-time
              id="relative-time"
              .datetime=${this.notification.created_at}
              capitalize
            ></ha-relative-time>
            <ha-tooltip
              trigger="hover focus click"
              for="relative-time"
              placement="bottom"
            >
              ${this._computeTooltip(this.notification)}
            </ha-tooltip>
          </span>
        </div>

        <ha-button
          appearance="plain"
          slot="actions"
          @click=${this._handleDismiss}
          >${this._i18n.localize(
            "ui.card.persistent_notification.dismiss"
          )}</ha-button
        >
      </notification-item-template>
    `;
  }

  static styles = css`
    .time {
      position: relative;
      display: flex;
      justify-content: flex-end;
      margin-top: 6px;
    }
    ha-relative-time {
      color: var(--secondary-text-color);
    }
    a {
      color: var(--primary-color);
    }
    ha-markdown {
      overflow-wrap: break-word;
    }
  `;

  private _handleDismiss(): void {
    this._api.callService("persistent_notification", "dismiss", {
      notification_id: this.notification!.notification_id,
    });
  }

  private _computeTooltip(
    notification: PersistentNotification
  ): string | undefined {
    const d = new Date(notification.created_at!);
    return formatDateTime(d, this._i18n.locale, this._hassConfig);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "persistent-notification-item": HuiPersistentNotificationItem;
  }
}
