import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import type {
  HomeKitCatalog,
  HomeKitEntityInfo,
  HomeKitOverview,
} from "../../../../data/homekit";
import { getConfigEntries } from "../../../../data/config_entries";
import { emptyHomeKitRules, subscribeHomeKit } from "../../../../data/homekit";
import type { RouterOptions } from "../../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../../layouts/hass-router-page";
import { SubscribeMixin } from "../../../../mixins/subscribe-mixin";
import type { HomeAssistant } from "../../../../types";

/**
 * Routes of the Apple Home page. Holds the live overview, and what is shared
 * and how many entities each type has, and passes them down.
 *
 * - ``: overview
 * - `bridge/<entry_id>`: one bridge
 * - `accessory/<entry_id>`: one accessory
 * - `share/<types|where|exceptions|show-as>?bridge=<entry_id>`: what to share
 * - `entity/<entity_id>`: the HomeKit options of an entity
 * - `network/<entry_id>`: port and addresses of a bridge or accessory
 */
@customElement("ha-config-apple-home")
class HaConfigAppleHome extends SubscribeMixin(HassRouterPage) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  @state() private _overview?: HomeKitOverview;

  @state() private _entities?: Record<string, HomeKitEntityInfo>;

  @state() private _catalog?: HomeKitCatalog;

  // The API only exists once the first bridge loaded the integration
  @state() private _homekitLoaded?: true;

  // Entries that are all disabled, so setting up again would abort
  @state() private _notLoaded = false;

  protected hassSubscribeRequiredHostProps = ["_homekitLoaded"];

  protected routerOptions: RouterOptions = {
    defaultPage: "overview",
    routes: {
      overview: {
        tag: "ha-apple-home-overview",
        load: () => import("./ha-apple-home-overview"),
        cache: true,
      },
      bridge: {
        tag: "ha-apple-home-bridge",
        load: () => import("./ha-apple-home-bridge"),
      },
      accessory: {
        tag: "ha-apple-home-accessory",
        load: () => import("./ha-apple-home-accessory"),
      },
      share: {
        tag: "ha-apple-home-share",
        load: () => import("./ha-apple-home-share"),
      },
      entity: {
        tag: "ha-apple-home-entity-options",
        load: () => import("./ha-apple-home-entity-options"),
      },
      network: {
        tag: "ha-apple-home-network",
        load: () => import("./ha-apple-home-network"),
      },
    },
  };

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!changedProps.has("hass") || this._homekitLoaded) {
      return;
    }
    if (isComponentLoaded(this.hass.config, "homekit")) {
      this._homekitLoaded = true;
    } else if (!this._overview) {
      this._checkEntries();
      this._overview = {
        enabled: false,
        management: "auto",
        rules: emptyHomeKitRules(),
        bridges: [],
        accessories: [],
        suggestions: [],
        waiting: [],
      };
    }
  }

  private async _checkEntries() {
    const entries = await getConfigEntries(this.hass, { domain: "homekit" });
    this._notLoaded = entries.some((entry) => entry.source !== "ignore");
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    // Labels of the options in the entity option selectors
    this.hass.loadBackendTranslation("selector", "homekit");
  }

  public hassSubscribe(): UnsubscribeFunc[] {
    return [
      subscribeHomeKit(this.hass.connection, (data) => {
        this._overview = data.overview;
        this._entities = data.entities;
        this._catalog = data.catalog;
      }),
    ];
  }

  protected updatePageEl(pageEl) {
    pageEl.hass = this.hass;
    pageEl.narrow = this.narrow;
    pageEl.overview = this._overview;
    pageEl.notLoaded = this._notLoaded && !this._homekitLoaded;
    pageEl.entities = this._entities;
    pageEl.catalog = this._catalog;
    pageEl.itemId = decodeURIComponent(this.routeTail.path.substring(1));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-apple-home": HaConfigAppleHome;
  }
}
