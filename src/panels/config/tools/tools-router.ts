import { customElement, property } from "lit/decorators";
import { fetchLabFeatures } from "../../../data/labs";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import type { HomeAssistant } from "../../../types";

@customElement("tools-router")
class ToolsRouter extends HassRouterPage {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  protected routerOptions: RouterOptions = {
    // defaultPage: "info",
    beforeRender: (page) => {
      if (!page || page === "not_found") {
        // If we can, we are going to restore the last visited page.
        return this._currentPage ? this._currentPage : "yaml";
      }
      return undefined;
    },
    cacheAll: true,
    showLoading: true,
    routes: {
      event: {
        tag: "tools-event",
        load: () => import("./event/tools-event"),
      },
      service: "action",
      action: {
        tag: "tools-action",
        load: () => import("./action/tools-action"),
      },
      "action-history": {
        tag: "tools-action-history",
        load: () => import("./action_history/tools-action-history"),
      },
      state: {
        tag: "tools-state",
        load: () => this._loadStatesTool(),
      },
      template: {
        tag: "tools-template",
        load: () => import("./template/tools-template"),
      },
      "debug-console": {
        tag: "tools-debug-console",
        load: () => import("./debug_console/tools-debug-console"),
      },
      statistics: {
        tag: "tools-statistics",
        load: () => import("./statistics/tools-statistics"),
      },
      yaml: {
        tag: "tools-yaml-config",
        load: () => import("./yaml_configuration/tools-yaml-config"),
      },
      assist: {
        tag: "tools-assist",
        load: () => import("./assist/tools-assist"),
      },
      debug: {
        tag: "tools-debug",
        load: () => import("./debug/tools-debug"),
      },
    },
  };

  // The new States tool is a Labs preview feature, read once: turning it on or
  // off takes effect on the next reload
  private _newStatesTool?: boolean;

  private async _loadStatesTool() {
    this._newStatesTool ??= await fetchLabFeatures(this.hass).then(
      (features) =>
        features.some(
          (feature) =>
            feature.domain === "frontend" &&
            feature.preview_feature === "new_states_tool" &&
            feature.enabled
        ),
      () => false
    );

    return this._newStatesTool
      ? import("./state/tools-state")
      : import("./state/tools-state-legacy");
  }

  // The page is created once its load has finished, so the feature is known
  protected createElement(tag: string) {
    return super.createElement(
      tag === "tools-state" && !this._newStatesTool ? "tools-state-legacy" : tag
    );
  }

  protected createLoadingScreen() {
    const loadingScreen = super.createLoadingScreen();
    loadingScreen.noToolbar = true;
    return loadingScreen;
  }

  protected createErrorScreen(error: string) {
    const errorEl = super.createErrorScreen(error);
    errorEl.toolbar = false;
    return errorEl;
  }

  protected updatePageEl(el) {
    el.hass = this.hass;
    el.narrow = this.narrow;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-router": ToolsRouter;
  }
}
