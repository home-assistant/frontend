import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import {
  devicesContext,
  entitiesContext,
  statesContext,
} from "../../../../../data/context";
import type { InfraredDevice } from "../../../../../data/infrared";
import { computeInfraredDevices } from "../../../../../data/infrared";
import type { RouterOptions } from "../../../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../../../layouts/hass-router-page";
import type { HomeAssistant } from "../../../../../types";

@customElement("infrared-config-dashboard-router")
class InfraredConfigDashboardRouter extends HassRouterPage {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  protected routerOptions: RouterOptions = {
    defaultPage: "dashboard",
    showLoading: true,
    routes: {
      dashboard: {
        tag: "infrared-config-dashboard",
        load: () => import("./infrared-config-dashboard"),
      },
      devices: {
        tag: "infrared-devices-page",
        load: () => import("./infrared-devices-page"),
      },
    },
  };

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states?: HomeAssistant["states"];

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _registryDevices?: HomeAssistant["devices"];

  private _devices = memoizeOne(
    (
      entities?: HomeAssistant["entities"],
      states?: HomeAssistant["states"],
      devices?: HomeAssistant["devices"]
    ): InfraredDevice[] =>
      entities && states && devices
        ? computeInfraredDevices(entities, states, devices)
        : []
  );

  protected updatePageEl(el): void {
    el.route = this.routeTail;
    el.isWide = this.isWide;
    el.narrow = this.narrow;
    el.devices = this._devices(
      this._entities,
      this._states,
      this._registryDevices
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "infrared-config-dashboard-router": InfraredConfigDashboardRouter;
  }
}
