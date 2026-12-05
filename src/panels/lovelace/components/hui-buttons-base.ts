import type {
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/entity/state-badge";
import { formattersContext, statesContext } from "../../../data/context";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type { HomeAssistantFormatters } from "../../../types";
import type { EntitiesCardEntityConfig } from "../cards/types";
import { computeTooltip } from "../common/compute-tooltip";
import { actionHandler } from "../common/directives/action-handler-directive";
import { hasAction } from "../common/has-action";
import "../../../components/chips/ha-assist-chip";
import "../../../components/chips/ha-chip-set";
import { haStyleScrollbar } from "../../../resources/styles";

@customElement("hui-buttons-base")
export class HuiButtonsBase extends LitElement {
  @property({ attribute: false })
  public configEntities?: EntitiesCardEntityConfig[];

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, Record<string, HassEntityState | undefined>>({
    transformer: function (this: HuiButtonsBase, states) {
      const next: Record<string, HassEntityState | undefined> = {};
      if (states) {
        for (const entityConf of this.configEntities || []) {
          next[entityConf.entity] = states[entityConf.entity];
        }
      }
      return preserveUnchangedEntityStatesRecord(this._entityStates, next);
    },
    watch: ["configEntities"],
  })
  private _entityStates: Record<string, HassEntityState | undefined> = {};

  @state()
  @consumeLocalize()
  private _localize?: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName?: HomeAssistantFormatters["formatEntityName"];

  protected render() {
    if (!this._localize || !this._formatEntityName) {
      return nothing;
    }
    const localize = this._localize;
    const formatEntityName = this._formatEntityName;

    return html`
      <ha-chip-set class="ha-scrollbar">
        ${(this.configEntities || []).map((entityConf) => {
          const stateObj = this._entityStates[entityConf.entity];

          const name =
            (entityConf.show_name && stateObj) ||
            (entityConf.name && entityConf.show_name !== false)
              ? stateObj
                ? formatEntityName(stateObj, entityConf.name)
                : typeof entityConf.name === "string"
                  ? entityConf.name
                  : ""
              : "";

          return html`
            <ha-assist-chip
              filled
              @action=${this._handleAction}
              .actionHandler=${actionHandler({
                hasHold: hasAction(entityConf.hold_action),
                hasDoubleClick: hasAction(entityConf.double_tap_action),
              })}
              .config=${entityConf}
              tabindex="0"
              .label=${name}
            >
              ${
                entityConf.show_icon !== false
                  ? html`
                      <state-badge
                        title=${computeTooltip(
                          localize,
                          formatEntityName,
                          entityConf,
                          stateObj
                        )}
                        .stateObj=${stateObj}
                        .overrideIcon=${entityConf.icon}
                        .overrideImage=${entityConf.image}
                        .stateColor=${true}
                        slot="icon"
                      ></state-badge>
                    `
                  : ""
              }
            </ha-assist-chip>
          `;
        })}
      </ha-chip-set>
    `;
  }

  private _handleAction(
    ev: HASSDomCurrentTargetEvent<
      HTMLElement & { config: EntitiesCardEntityConfig }
    > &
      ActionHandlerEvent
  ) {
    fireEvent(this, "hass-action", {
      config: ev.currentTarget.config,
      action: ev.detail.action,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        .ha-scrollbar {
          padding: 12px;
          padding-top: var(--padding-top, 8px);
          padding-bottom: var(--padding-bottom, 8px);
          width: 100%;
          overflow-x: auto;
          overflow-y: hidden;
          white-space: nowrap;
          box-sizing: border-box;
          display: flex;
          flex-wrap: wrap;
        }
        state-badge {
          display: inline-flex;
          line-height: inherit;
          color: var(--secondary-text-color);
          align-items: center;
          justify-content: center;
        }
        @media all and (max-width: 450px), all and (max-height: 500px) {
          .ha-scrollbar {
            flex-wrap: nowrap;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-buttons-base": HuiButtonsBase;
  }
}
