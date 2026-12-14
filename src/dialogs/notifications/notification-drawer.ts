import type { ContextType } from "@lit/context";
import type {
  Connection,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, html, css, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { estimateDirection } from "../../common/util/estimate-direction";
import { KeyboardShortcutMixin } from "../../mixins/keyboard-shortcut-mixin";
import { fireEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import "../../components/ha-icon-button-prev";
import type { PersistentNotification } from "../../data/persistent_notification";
import { subscribeNotifications } from "../../data/persistent_notification";
import {
  apiContext,
  connectionContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { HomeAssistantConnection } from "../../types";
import "./notification-item";
import "../../components/ha-header-bar";
import "../../components/ha-button";
import "../../components/ha-drawer";
import { loadVirtualizer } from "../../resources/virtualizer";
import type { HaDrawer } from "../../components/ha-drawer";
import { computeRTL, emitRTLDirection } from "../../common/util/compute_rtl";

@customElement("notification-drawer")
export class HuiNotificationDrawer extends KeyboardShortcutMixin(LitElement) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HuiNotificationDrawer, states) {
      if (!this._open) {
        return this._configurators ?? {};
      }
      const configurators: HassEntityStates = {};
      for (const entityId of Object.keys(states ?? {})) {
        if (computeDomain(entityId) === "configurator") {
          configurators[entityId] = states[entityId];
        }
      }
      return preserveUnchangedEntityStatesRecord(
        this._configurators,
        configurators
      );
    },
    watch: ["_open"],
  })
  private _configurators: HassEntityStates = {};

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  // Reflected so the styles can apply the right safe-area inset whenever the
  // drawer spans the full viewport width, not only below a fixed breakpoint.
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state() private _notifications: PersistentNotification[] = [];

  @state() public _open = false;

  @state() private _drawerOpen = false;

  @query("ha-drawer") private _drawer?: HaDrawer;

  private _unsubNotifications?: UnsubscribeFunc;

  private _subscribedConnection?: Connection;

  private _openAnimationFrame?: number;

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("location-changed", this.closeDialog);
    this._subscribeNotifications();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("location-changed", this.closeDialog);
    this._unsubscribeNotifications();
    if (this._openAnimationFrame !== undefined) {
      cancelAnimationFrame(this._openAnimationFrame);
      this._openAnimationFrame = undefined;
    }
  }

  showDialog({ narrow }) {
    this.narrow = narrow;
    this.style.setProperty(
      "--ha-sidebar-width",
      `min(100vw, calc(${narrow ? window.innerWidth + "px" : "500px"} + var(--safe-area-inset-left, 0px)))`
    );
    this._open = true;
  }

  closeDialog = () => {
    if (this._drawerOpen && this._drawer) {
      this._drawer.open = false;
      this._drawerOpen = false;
      return;
    }
    this._drawerOpen = false;
    this._open = false;
    this._finalizeClose();
  };

  private _subscribeNotifications() {
    if (
      !this._open ||
      !this._connection ||
      this._subscribedConnection === this._connection
    ) {
      return;
    }
    this._unsubscribeNotifications();
    this._subscribedConnection = this._connection;
    this._unsubNotifications = subscribeNotifications(
      this._connection,
      (notifications) => {
        if (this._notifications.length && !notifications.length) {
          this.closeDialog();
          return;
        }
        this._notifications = notifications;
      }
    );
  }

  private _unsubscribeNotifications() {
    this._unsubNotifications?.();
    this._unsubNotifications = undefined;
    this._subscribedConnection = undefined;
  }

  public willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (!this.hasUpdated) {
      loadVirtualizer();
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    if (changedProps.has("_open") || changedProps.has("_connection")) {
      this._subscribeNotifications();
    }

    if (changedProps.has("_open") && this._open && !this._drawerOpen) {
      this._openAnimationFrame = requestAnimationFrame(() => {
        this._openAnimationFrame = undefined;
        this._drawerOpen = true;
      });
    }
  }

  protected render() {
    if (!this._open) {
      return nothing;
    }
    const configuratorEntities = Object.values(this._configurators);

    // @ts-ignore
    const notifications = this._notifications.concat(configuratorEntities);

    notifications.sort((n1, n2) => {
      const d1 = new Date(n1.created_at);
      const d2 = new Date(n2.created_at);

      if (d1 < d2) {
        return 1;
      }
      if (d1 > d2) {
        return -1;
      }
      return 0;
    });

    return html`
      <ha-drawer
        type="modal"
        .open=${this._drawerOpen}
        @hass-drawer-closed=${this._dialogClosed}
        .direction=${emitRTLDirection(
          computeRTL(
            this._i18n.language,
            this._i18n.translationMetadata.translations
          )
        )}
        .accessibleLabel=${this._i18n.localize("ui.notification_drawer.title")}
      >
        <ha-header-bar>
          <div slot="title">
            ${this._i18n.localize("ui.notification_drawer.title")}
          </div>
          <ha-icon-button-prev
            slot="actionItems"
            @click=${this.closeDialog}
            .label=${this._i18n.localize("ui.notification_drawer.close")}
          >
          </ha-icon-button-prev>
        </ha-header-bar>
        <div class="notifications">
          ${
            notifications.length
              ? html`<div class="list-container">
                    <lit-virtualizer
                      .items=${notifications}
                      .renderItem=${this._renderItem}
                    ></lit-virtualizer>
                  </div>
                  ${
                    this._notifications.length > 1
                      ? html`<div class="notification-actions">
                          <ha-button
                            appearance="filled"
                            @click=${this._dismissAll}
                          >
                            ${this._i18n.localize(
                              "ui.notification_drawer.dismiss_all"
                            )}
                          </ha-button>
                        </div>`
                      : ""
                  }`
              : html` <div class="empty">
                  ${this._i18n.localize("ui.notification_drawer.empty")}
                  <div></div>
                </div>`
          }
        </div>
      </ha-drawer>
    `;
  }

  private _renderItem = (notification: PersistentNotification) => html`
    <div class="notification">
      <notification-item
        .notification=${notification}
        class=${classMap({
          ltr:
            !("entity_id" in notification) &&
            estimateDirection(notification.title ?? "") !== "rtl",
        })}
      ></notification-item>
    </div>
  `;

  private _dialogClosed(ev: Event) {
    ev.stopPropagation();
    this._drawerOpen = false;
    this._open = false;
    this._finalizeClose();
  }

  private _dismissAll() {
    this._api.callService("persistent_notification", "dismiss_all");
    this.closeDialog();
  }

  private _finalizeClose() {
    if (this._openAnimationFrame !== undefined) {
      cancelAnimationFrame(this._openAnimationFrame);
      this._openAnimationFrame = undefined;
    }
    this._unsubscribeNotifications();
    this._notifications = [];
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected supportedSingleKeyShortcuts(): SupportedShortcuts {
    return {
      Escape: () => this.closeDialog(),
    };
  }

  static styles = css`
    ha-header-bar {
      --header-bar-padding: var(--safe-area-inset-top, 0px) 0 0
        var(--safe-area-inset-left, 0px);
      border-bottom: 1px solid var(--divider-color);
      display: block;
    }

    :host([narrow]) ha-header-bar {
      --header-bar-padding: var(--safe-area-inset-top, 0px)
        var(--safe-area-inset-right, 0px) 0 var(--safe-area-inset-left, 0px);
    }

    .list-container {
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      padding-top: var(--ha-space-4);
    }

    .notifications {
      display: flex;
      flex-direction: column;
      padding-left: var(--safe-area-inset-left, 0px);
      padding-inline-start: var(--safe-area-inset-left, 0px);
      padding-bottom: var(--safe-area-inset-bottom, 0px);
      height: calc(
        100% - 1px - var(--header-height) - var(--safe-area-inset-top, 0px)
      );
      box-sizing: border-box;
      background-color: var(--primary-background-color);
      color: var(--primary-text-color);
    }

    :host([narrow]) .notifications {
      padding-right: var(--safe-area-inset-right, 0px);
      padding-inline-end: var(--safe-area-inset-right, 0px);
    }

    .notification {
      padding: 0 var(--ha-space-4) var(--ha-space-4);
      width: 100%;
    }

    .notification-actions {
      border-top: 1px solid var(--divider-color);
      padding: var(--ha-space-4);
      text-align: center;
      flex: 0 0 auto;
    }

    .empty {
      padding: var(--ha-space-4);
      text-align: center;
    }

    .ltr {
      direction: ltr;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "notification-drawer": HuiNotificationDrawer;
  }
}
