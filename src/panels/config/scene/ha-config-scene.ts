import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import type { CloudStatus } from "../../../data/cloud";
import { statesContext } from "../../../data/context";
import type { SceneEntity } from "../../../data/scene";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import "./ha-scene-dashboard";
import "./ha-scene-editor";

const equal = (a: SceneEntity[], b: SceneEntity[]): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((scene, index) => scene === b[index]);
};

const getScenes = (states: HassEntityStates): SceneEntity[] =>
  Object.values(states).filter(
    (entity) => computeStateDomain(entity) === "scene"
  ) as SceneEntity[];

@customElement("ha-config-scene")
class HaConfigScene extends HassRouterPage {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: false }) public scenes: SceneEntity[] = [];

  protected routerOptions: RouterOptions = {
    defaultPage: "dashboard",
    routes: {
      dashboard: {
        tag: "ha-scene-dashboard",
        cache: true,
      },
      edit: {
        tag: "ha-scene-editor",
        itemId: true,
      },
    },
  };

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, SceneEntity[] | undefined>({
    transformer: function (this: HaConfigScene, states) {
      if (!states) {
        return this._scenes;
      }
      const scenes = getScenes(states);
      return this._scenes && equal(scenes, this._scenes)
        ? this._scenes
        : scenes;
    },
  })
  private _scenes?: SceneEntity[];

  protected updatePageEl(pageEl, changedProps: PropertyValues) {
    pageEl.narrow = this.narrow;
    pageEl.isWide = this.isWide;
    pageEl.route = this.routeTail;
    pageEl.cloudStatus = this.cloudStatus;

    if (this._scenes && (!changedProps || changedProps.has("_scenes"))) {
      pageEl.scenes = this._scenes;
    }

    if (
      (!changedProps || changedProps.has("route")) &&
      this._currentPage === "edit"
    ) {
      pageEl.creatingNew = undefined;
      const sceneId = this.routeTail.path.slice(1);
      pageEl.sceneId = sceneId === "new" ? null : sceneId;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-scene": HaConfigScene;
  }
}
