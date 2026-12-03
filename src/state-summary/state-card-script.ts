import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../common/decorators/consume";
import { consumeLocalize } from "../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../common/translations/localize";
import "../components/entity/state-info";
import "../components/ha-button";
import { apiContext, servicesContext } from "../data/context";
import { UNAVAILABLE } from "../data/entity/entity";
import type { ScriptEntity } from "../data/script";
import { canRun, hasScriptFields } from "../data/script";
import { showMoreInfoDialog } from "../dialogs/more-info/show-ha-more-info-dialog";
import { haStyle } from "../resources/styles";

@customElement("state-card-script")
class StateCardScript extends LitElement {
  @property({ attribute: false }) public stateObj!: HassEntityState;

  @property({ attribute: "in-dialog", type: Boolean }) public inDialog = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  protected render() {
    const stateObj = this.stateObj as ScriptEntity;
    return html`
      <div class="horizontal justified layout">
        <state-info
          .stateObj=${stateObj}
          .inDialog=${this.inDialog}
        ></state-info>
        ${
          stateObj.state === "on"
            ? html`<ha-button
                appearance="plain"
                size="s"
                @click=${this._cancelScript}
              >
                ${
                  stateObj.attributes.mode !== "single" &&
                  (stateObj.attributes.current || 0) > 0
                    ? this._localize("ui.card.script.cancel_multiple", {
                        number: stateObj.attributes.current,
                      })
                    : this._localize("ui.card.script.cancel")
                }
              </ha-button>`
            : ""
        }
        ${
          stateObj.state === "off" || stateObj.attributes.max
            ? html`<ha-button
                appearance="plain"
                size="s"
                @click=${this._runScript}
                .disabled=${stateObj.state === UNAVAILABLE || !canRun(stateObj)}
              >
                ${this._localize("ui.card.script.run")}
              </ha-button>`
            : ""
        }
      </div>
    `;
  }

  private _cancelScript(ev: Event) {
    ev.stopPropagation();
    this._callService("turn_off");
  }

  private _runScript(ev: Event) {
    ev.stopPropagation();

    if (hasScriptFields(this._services, this.stateObj.entity_id)) {
      showMoreInfoDialog(this, { entityId: this.stateObj.entity_id });
    } else {
      this._callService("turn_on");
    }
  }

  private _callService(service: string): void {
    this._api.callService("script", service, {
      entity_id: this.stateObj.entity_id,
    });
  }

  static get styles(): CSSResultGroup {
    return haStyle;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "state-card-script": StateCardScript;
  }
}
