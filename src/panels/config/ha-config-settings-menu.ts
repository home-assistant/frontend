import type { ContextType } from "@lit/context";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { canShowPage } from "../../common/config/can_show_page";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import type { LocalizeKeys } from "../../common/translations/localize";
import "../../components/ha-card";
import "../../components/ha-icon-next";
import "../../components/ha-svg-icon";
import "../../components/item/ha-list-item-button";
import "../../components/list/ha-list-nav";
import {
  configContext,
  connectionContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import { subscribeRepairsIssueRegistry } from "../../data/repairs";
import type { UpdateEntity } from "../../data/update";
import { updateCanInstall } from "../../data/update";
import type { HomeAssistant } from "../../types";
import type { SettingsMenuItem } from "./settings-menu";
import {
  EXTERNAL_APP_SETTINGS_PATH,
  findSettingsMenuItem,
  SETTINGS_MENU,
} from "./settings-menu";

/**
 * The Settings menu, grouped in cards. Beside the Settings pages on wide
 * screens, and as the Settings overview list on narrow screens.
 */
@customElement("ha-config-settings-menu")
export class HaConfigSettingsMenu extends LitElement {
  /** The current path, to mark the item of the page that is open. */
  @property() public path = "";

  /** Show as a list to drill into, without a title or a selected item. */
  @property({ type: Boolean, reflect: true }) public list = false;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: ContextType<typeof configContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HomeAssistant["states"], number>({
    transformer: function (this: HaConfigSettingsMenu, states) {
      if (!states) {
        return 0;
      }
      let count = 0;
      for (const entityId of Object.keys(states)) {
        if (
          entityId.startsWith("update.") &&
          !this._entities?.[entityId]?.hidden &&
          updateCanInstall(states[entityId] as UpdateEntity)
        ) {
          count++;
        }
      }
      return count;
    },
  })
  private _updatesCount = 0;

  @state() private _repairsCount = 0;

  private _unsubRepairs?: Promise<UnsubscribeFunc> | UnsubscribeFunc;

  private _subscribedConnection?: ContextType<
    typeof connectionContext
  >["connection"];

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribeRepairs();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeRepairs();
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (
      changedProps.has("_connection") &&
      this._connection?.connection !== this._subscribedConnection
    ) {
      this._subscribeRepairs();
    }
  }

  private _subscribeRepairs() {
    this._unsubscribeRepairs();
    const connection = this._connection?.connection;
    if (!connection) {
      return;
    }
    this._subscribedConnection = connection;
    this._unsubRepairs = subscribeRepairsIssueRegistry(
      connection,
      (repairs) => {
        this._repairsCount = repairs.issues.filter(
          (issue) => !issue.ignored
        ).length;
      }
    );
  }

  private _unsubscribeRepairs() {
    const unsub = this._unsubRepairs;
    this._unsubRepairs = undefined;
    this._subscribedConnection = undefined;
    if (unsub instanceof Promise) {
      unsub.then((unsubFunc) => unsubFunc());
    } else {
      unsub?.();
    }
  }

  private _groups = memoizeOne(
    (
      hassConfig: ContextType<typeof configContext>,
      entities: ContextType<typeof entitiesContext> | undefined
    ): SettingsMenuItem[][] => {
      const hassio = isComponentLoaded(hassConfig.config, "hassio");
      const appSettings = hassConfig.auth.external?.config.hasSettingsScreen;
      return SETTINGS_MENU.map((group) =>
        group.filter((item) => {
          if (item.path === EXTERNAL_APP_SETTINGS_PATH) {
            return Boolean(appSettings);
          }
          // Without apps, the Apps page only explains them until dismissed.
          if (item.path === "/config/apps") {
            return hassio || !hassConfig.userData?.apps_info_dismissed;
          }
          return canShowPage({ ...hassConfig, entities: entities ?? {} }, item);
        })
      ).filter((group) => group.length);
    }
  );

  protected render() {
    if (!this._hassConfig || !this._i18n) {
      return nothing;
    }
    const localize = this._i18n.localize;
    const selected = this.list ? undefined : findSettingsMenuItem(this.path);

    return html`
      ${
        this.list
          ? nothing
          : html`<h2 class="title">${localize("panel.config")}</h2>`
      }
      <div class="groups">
        ${this._groups(this._hassConfig, this._entities).map(
          (group) => html`
            <ha-card outlined>
              <ha-list-nav .ariaLabel=${localize("panel.config")}>
                ${group.map((item) =>
                  this._renderItem(item, item === selected)
                )}
              </ha-list-nav>
            </ha-card>
          `
        )}
      </div>
    `;
  }

  private _renderItem(item: SettingsMenuItem, selected: boolean) {
    const localize = this._i18n!.localize;
    const label =
      (item.translationKey && localize(item.translationKey as LocalizeKeys)) ||
      item.name;
    const external = item.path === EXTERNAL_APP_SETTINGS_PATH;
    const badge =
      item.path === "/config/updates"
        ? this._updatesCount
        : item.path === "/config/repairs"
          ? this._repairsCount
          : 0;

    return html`
      <ha-list-item-button
        class=${classMap({ selected })}
        .href=${external ? undefined : item.path}
        .headline=${label}
        @click=${external ? this._showAppSettings : undefined}
      >
        <ha-svg-icon
          slot="start"
          style=${styleMap({ backgroundColor: item.iconColor })}
          .path=${item.iconPath}
        ></ha-svg-icon>
        ${badge ? html`<span class="badge" slot="end">${badge}</span>` : nothing}
        ${this.list ? html`<ha-icon-next slot="end"></ha-icon-next>` : nothing}
      </ha-list-item-button>
    `;
  }

  private _showAppSettings() {
    this._hassConfig!.auth.external!.fireMessage({
      type: "config_screen/show",
    });
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
    }
    .title {
      flex-shrink: 0;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      height: calc(var(--header-height) + var(--safe-area-inset-top, 0px));
      margin: 0;
      padding: var(--safe-area-inset-top, 0px) var(--ha-space-6) 0;
      font-size: var(--ha-font-size-xl);
      font-weight: var(--ha-font-weight-normal);
      color: var(--sidebar-text-color);
      background-color: var(--sidebar-background-color);
      border-bottom: 1px solid var(--divider-color);
    }
    .groups {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-4);
    }
    :host(:not([list])) .groups {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: var(--ha-space-4) var(--ha-space-4) var(--ha-space-6);
    }
    :host([list]) .groups {
      padding-top: var(--ha-space-4);
    }
    ha-card {
      flex-shrink: 0;
      overflow: hidden;
    }
    /* On phones the cards of the overview list span the whole width */
    @media all and (max-width: 600px) {
      :host([list]) ha-card {
        border-width: 1px 0;
        border-radius: var(--ha-border-radius-square);
      }
    }
    ha-list-item-button {
      position: relative;
    }
    ha-list-item-button.selected::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      background-color: var(--primary-color);
      opacity: var(--dark-divider-opacity, 0.12);
    }
    ha-svg-icon[slot="start"] {
      box-sizing: content-box;
      padding: var(--ha-space-2);
      border-radius: var(--ha-border-radius-circle);
      color: #fff;
    }
    ha-icon-next {
      color: var(--secondary-text-color);
    }
    .badge {
      min-width: var(--ha-space-5);
      box-sizing: border-box;
      padding: 0 var(--ha-space-2);
      border-radius: var(--ha-border-radius-pill);
      background-color: var(--accent-color);
      color: var(--text-accent-color, var(--text-primary-color));
      font-size: var(--ha-font-size-s);
      line-height: var(--ha-space-5);
      text-align: center;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-settings-menu": HaConfigSettingsMenu;
  }
}
