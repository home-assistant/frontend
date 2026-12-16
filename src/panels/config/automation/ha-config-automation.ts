import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import type { AutomationEntity } from "../../../data/automation";
import type { CloudStatus } from "../../../data/cloud";
import {
  internationalizationContext,
  statesContext,
} from "../../../data/context";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import "./ha-automation-editor";
import "./ha-automation-picker";

const equal = (a: AutomationEntity[], b: AutomationEntity[]): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((automation, index) => automation === b[index]);
};

const getAutomations = (states: HassEntityStates): AutomationEntity[] =>
  Object.values(states).filter(
    (entity) =>
      computeStateDomain(entity) === "automation" && !entity.attributes.restored
  ) as AutomationEntity[];

@customElement("ha-config-automation")
class HaConfigAutomation extends HassRouterPage {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: false }) public automations: AutomationEntity[] = [];

  protected routerOptions: RouterOptions = {
    defaultPage: "dashboard",
    routes: {
      dashboard: {
        tag: "ha-automation-picker",
        cache: true,
      },
      edit: {
        tag: "ha-automation-editor",
        itemId: true,
      },
      show: {
        tag: "ha-automation-editor",
        itemId: true,
      },
      trace: {
        tag: "ha-automation-trace",
        load: () => import("./ha-automation-trace"),
      },
    },
  };

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, AutomationEntity[] | undefined>({
    transformer: function (this: HaConfigAutomation, states) {
      if (!states) {
        return this._automations;
      }
      const automations = getAutomations(states);
      return this._automations && equal(automations, this._automations)
        ? this._automations
        : automations;
    },
  })
  private _automations?: AutomationEntity[];

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._i18n.loadBackendTranslation("device_automation");
  }

  protected updatePageEl(pageEl, changedProps: PropertyValues) {
    pageEl.narrow = this.narrow;
    pageEl.isWide = this.isWide;
    pageEl.route = this.routeTail;
    pageEl.cloudStatus = this.cloudStatus;

    if (
      this._automations &&
      (!changedProps || changedProps.has("_automations"))
    ) {
      pageEl.automations = this._automations;
    }
    if (
      (!changedProps || changedProps.has("route")) &&
      this._currentPage === "show"
    ) {
      const automationId = decodeURIComponent(this.routeTail.path.substr(1));
      pageEl.automationId = null;
      pageEl.entityId = automationId === "new" ? null : automationId;
      return;
    }
    if (
      (!changedProps || changedProps.has("route")) &&
      this._currentPage !== "dashboard"
    ) {
      const automationId = decodeURIComponent(this.routeTail.path.substr(1));
      pageEl.automationId = automationId === "new" ? null : automationId;
      pageEl.entityId = null;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-automation": HaConfigAutomation;
  }
}
