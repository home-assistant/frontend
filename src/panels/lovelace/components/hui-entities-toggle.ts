import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { DOMAINS_TOGGLE } from "../../../common/const";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityStates,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-switch";
import type { HaSwitch } from "../../../components/ha-switch";
import { apiContext } from "../../../data/context";
import { forwardHaptic } from "../../../data/haptics";
import { turnOnOffEntities } from "../common/entity/turn-on-off-entities";

@customElement("hui-entities-toggle")
class HuiEntitiesToggle extends LitElement {
  @property({ type: Array }) public entities?: string[];

  @state() _toggleEntities?: string[];

  @state()
  @consumeEntityStates({ entityIdPath: ["_toggleEntities"] })
  private _stateObjs?: Record<string, HassEntityState> | null;

  @state()
  @consumeLocalize()
  private _localize?: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api?: ContextType<typeof apiContext>;

  public willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);
    if (changedProperties.has("entities")) {
      this._toggleEntities = this.entities!.filter((entityId) =>
        DOMAINS_TOGGLE.has(entityId.split(".", 1)[0])
      );
    }
  }

  protected render() {
    const stateObjs = Object.values(this._stateObjs ?? {});
    if (!stateObjs.length || !this._localize) {
      return nothing;
    }

    return html`
      <ha-switch
        .accessibleLabel=${this._localize(
          "ui.panel.lovelace.card.entities.toggle"
        )}
        .checked=${stateObjs.some((stateObj) => stateObj.state === "on")}
        @change=${this._callService}
      ></ha-switch>
    `;
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
    }
    ha-switch {
      --ha-switch-width: 38px;
      --ha-switch-size: 20px;
      --ha-switch-thumb-size: 14px;
    }
  `;

  private _callService(ev: MouseEvent): void {
    if (!this._api) {
      return;
    }
    forwardHaptic(this, "light");
    const turnOn = (ev.target as HaSwitch).checked;
    turnOnOffEntities(
      this._api.callService,
      Object.values(this._stateObjs ?? {}),
      turnOn
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-entities-toggle": HuiEntitiesToggle;
  }
}
