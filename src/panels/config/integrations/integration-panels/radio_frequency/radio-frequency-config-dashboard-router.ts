import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import {
  apiContext,
  internationalizationContext,
} from "../../../../../data/context";
import type { RadioFrequencyDevice } from "../../../../../data/radio_frequency";
import { fetchRadioFrequencyDevices } from "../../../../../data/radio_frequency";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import type { RouterOptions } from "../../../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../../../layouts/hass-router-page";

@customElement("radio-frequency-config-dashboard-router")
class RadioFrequencyConfigDashboardRouter extends HassRouterPage {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @state() private _devices: RadioFrequencyDevice[] = [];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  protected routerOptions: RouterOptions = {
    defaultPage: "dashboard",
    showLoading: true,
    routes: {
      dashboard: {
        tag: "radio-frequency-config-dashboard",
        load: () => import("./radio-frequency-config-dashboard"),
      },
      devices: {
        tag: "radio-frequency-devices-page",
        load: () => import("./radio-frequency-devices-page"),
      },
    },
  };

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      this._fetchDevices();
    }
  }

  private async _fetchDevices(): Promise<void> {
    try {
      this._devices = await fetchRadioFrequencyDevices(this._api.callWS);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.radio_frequency.loading_error"
        ),
        text: err.message,
      });
    }
  }

  protected updatePageEl(el): void {
    el.route = this.routeTail;
    el.isWide = this.isWide;
    el.narrow = this.narrow;
    el.devices = this._devices;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "radio-frequency-config-dashboard-router": RadioFrequencyConfigDashboardRouter;
  }
}
