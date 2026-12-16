import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import type { CloudStatus } from "../../../data/cloud";
import {
  internationalizationContext,
  statesContext,
} from "../../../data/context";
import type { ScriptEntity } from "../../../data/script";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import "./ha-script-editor";
import "./ha-script-picker";

const equal = (a: ScriptEntity[], b: ScriptEntity[]): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((entityA, index) => entityA === b[index]);
};

const getScripts = (states: HassEntityStates): ScriptEntity[] =>
  Object.values(states).filter(
    (entity) =>
      computeStateDomain(entity) === "script" && !entity.attributes.restored
  ) as ScriptEntity[];

@customElement("ha-config-script")
class HaConfigScript extends HassRouterPage {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: false }) public scripts: ScriptEntity[] = [];

  protected routerOptions: RouterOptions = {
    defaultPage: "dashboard",
    routes: {
      dashboard: {
        tag: "ha-script-picker",
        cache: true,
      },
      edit: {
        tag: "ha-script-editor",
        itemId: true,
      },
      show: {
        tag: "ha-script-editor",
        itemId: true,
      },
      trace: {
        tag: "ha-script-trace",
        load: () => import("./ha-script-trace"),
      },
    },
  };

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, ScriptEntity[] | undefined>({
    transformer: function (this: HaConfigScript, states) {
      if (!states) {
        return this._scripts;
      }
      const scripts = getScripts(states);
      return this._scripts && equal(scripts, this._scripts)
        ? this._scripts
        : scripts;
    },
  })
  private _scripts?: ScriptEntity[];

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

    if (this._scripts && (!changedProps || changedProps.has("_scripts"))) {
      pageEl.scripts = this._scripts;
    }

    if (
      (!changedProps || changedProps.has("route")) &&
      this._currentPage === "show"
    ) {
      pageEl.creatingNew = undefined;
      const scriptId = this.routeTail.path.slice(1);
      pageEl.entityId = scriptId === "new" ? null : scriptId;
      return;
    }

    if (
      (!changedProps || changedProps.has("route")) &&
      this._currentPage !== "dashboard"
    ) {
      pageEl.creatingNew = undefined;
      const scriptId = this.routeTail.path.slice(1);
      pageEl.scriptId = scriptId === "new" ? null : scriptId;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-script": HaConfigScript;
  }
}
