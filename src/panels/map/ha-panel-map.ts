import { mdiPencil } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import {
  consumeLocalize,
  consumeStates,
} from "../../common/decorators/consume-context-entry";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import { getEntityLocation } from "../../common/entity/get_entity_location";
import { navigate } from "../../common/navigate";
import { deepEqual } from "../../common/util/deep-equal";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-icon-button";
import "../../components/ha-top-app-bar-fixed";
import "../../components/map/ha-map";
import { configContext } from "../../data/context";
import { haStyle } from "../../resources/styles";

@customElement("ha-panel-map")
class HaPanelMap extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  // Entities that can have a location, and the zones people are placed in
  @state()
  @consumeStates({
    filter: (_entityId, stateObj) =>
      typeof stateObj.attributes.latitude === "number" ||
      computeStateDomain(stateObj) === "person",
  })
  private _states: HassEntityStates = {};

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ user }) => Boolean(user?.is_admin),
  })
  private _isAdmin = false;

  private _entities: string[] = [];

  protected render() {
    return html`
      <ha-top-app-bar-fixed .narrow=${this.narrow}>
        <div slot="title">${this._localize("panel.map")}</div>
        ${
          !__DEMO__ && this._isAdmin
            ? html`<ha-icon-button
                slot="actionItems"
                .label=${this._localize("ui.panel.map.edit_zones")}
                .path=${mdiPencil}
                @click=${this._openZonesEditor}
              ></ha-icon-button>`
            : ""
        }
        <ha-map .entities=${this._entities} auto-fit interactive-zones></ha-map>
      </ha-top-app-bar-fixed>
    `;
  }

  private _openZonesEditor() {
    navigate("/config/zone?historyBack=1");
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!changedProps.has("_states")) {
      return;
    }
    const states = this._states;
    const personSources = new Set<string>();
    const locationEntities: string[] = [];
    Object.values(states).forEach((entity) => {
      if (entity.state === "home" || !getEntityLocation(entity, states)) {
        return;
      }
      locationEntities.push(entity.entity_id);
      if (computeStateDomain(entity) === "person" && entity.attributes.source) {
        personSources.add(entity.attributes.source);
      }
    });
    const entities = locationEntities.filter(
      (entity) => !personSources.has(entity)
    );
    // ha-map follows the states of its entities itself
    if (!deepEqual(entities, this._entities)) {
      this._entities = entities;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-map {
          height: calc(100vh - var(--header-height));
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-map": HaPanelMap;
  }
}
