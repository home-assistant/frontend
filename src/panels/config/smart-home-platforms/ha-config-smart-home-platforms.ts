import { customElement, property } from "lit/decorators";
import type { CloudStatus } from "../../../data/cloud";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import type { HomeAssistant } from "../../../types";

@customElement("ha-config-smart-home-platforms")
class HaConfigSmartHomePlatforms extends HassRouterPage {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  protected routerOptions: RouterOptions = {
    defaultPage: "overview",
    routes: {
      overview: {
        tag: "ha-config-smart-home-platforms-overview",
        load: () => import("./ha-config-smart-home-platforms-overview"),
        cache: true,
      },
      alexa: {
        tag: "ha-config-smart-home-platform-cloud",
        load: () => import("./ha-config-smart-home-platform-cloud"),
      },
      google: {
        tag: "ha-config-smart-home-platform-cloud",
        load: () => import("./ha-config-smart-home-platform-cloud"),
      },
    },
  };

  protected updatePageEl(pageEl) {
    pageEl.hass = this.hass;
    pageEl.narrow = this.narrow;
    pageEl.isWide = this.isWide;
    pageEl.route = this.routeTail;
    pageEl.cloudStatus = this.cloudStatus;
    pageEl.platform = this._currentPage;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-smart-home-platforms": HaConfigSmartHomePlatforms;
  }
}
