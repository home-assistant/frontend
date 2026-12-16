import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { dynamicElement } from "../../../common/dom/dynamic-element-directive";
import { statesContext } from "../../../data/context";
import type { GroupEntity } from "../../../data/group";
import { computeGroupDomain } from "../../../data/group";
import "../../../state-summary/state-card-content";
import { moreInfoControlStyle } from "../components/more-info-control-style";
import {
  domainMoreInfoType,
  importMoreInfoControl,
} from "../state_more_info_control";

@customElement("more-info-group")
class MoreInfoGroup extends LitElement {
  @property({ attribute: false }) public stateObj?: GroupEntity;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: MoreInfoGroup, states) {
      const picked: HassEntityStates = {};
      for (const entityId of this.stateObj?.attributes.entity_id ?? []) {
        const entityState = states?.[entityId];
        if (entityState) {
          picked[entityId] = entityState;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._memberStates, picked);
    },
    watch: ["stateObj"],
  })
  private _memberStates?: HassEntityStates;

  @state() private _groupDomainStateObj?: HassEntityState;

  @state() private _moreInfoType?: string;

  protected updated(changedProperties: PropertyValues) {
    if (
      !this.stateObj ||
      (!changedProperties.has("_memberStates") &&
        !changedProperties.has("stateObj"))
    ) {
      return;
    }

    const states = this.stateObj.attributes.entity_id
      .map((entity_id) => this._memberStates?.[entity_id])
      .filter((entityState): entityState is HassEntityState => !!entityState);

    if (!states.length) {
      this._groupDomainStateObj = undefined;
      this._moreInfoType = undefined;
      return;
    }

    const baseStateObj =
      states.find((s) => s.state === this.stateObj!.state) || states[0];

    const groupDomain = computeGroupDomain(this.stateObj);

    // Groups need to be filtered out or we'll show content of
    // first child above the children of the current group
    if (groupDomain && groupDomain !== "group") {
      this._groupDomainStateObj = {
        ...baseStateObj,
        entity_id: this.stateObj.entity_id,
        last_updated: this.stateObj.last_updated,
        last_changed: this.stateObj.last_changed,
        attributes: {
          ...baseStateObj.attributes,
          friendly_name: this.stateObj.attributes.friendly_name,
          entity_id: this.stateObj.attributes.entity_id,
        },
      };
      const type = domainMoreInfoType(groupDomain);
      importMoreInfoControl(type);
      this._moreInfoType = type === "hidden" ? undefined : `more-info-${type}`;
    } else {
      this._groupDomainStateObj = undefined;
      this._moreInfoType = undefined;
    }
  }

  protected render() {
    if (!this.stateObj) {
      return nothing;
    }
    return html`${
      this._moreInfoType
        ? dynamicElement(this._moreInfoType, {
            stateObj: this._groupDomainStateObj,
          })
        : ""
    }
    ${this.stateObj.attributes.entity_id.map((entity_id) => {
      const entityState = this._memberStates?.[entity_id];
      if (!entityState) {
        return "";
      }
      return html`
        <state-card-content .stateObj=${entityState}></state-card-content>
      `;
    })}`;
  }

  static get styles(): CSSResultGroup {
    return [
      moreInfoControlStyle,
      css`
        state-card-content {
          display: block;
          margin-top: var(--ha-space-2);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "more-info-group": MoreInfoGroup;
  }
}
