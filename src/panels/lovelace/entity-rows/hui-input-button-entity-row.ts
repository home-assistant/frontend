import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import { apiContext, configContext } from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import { confirmAction } from "../common/confirm-action";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { ActionRowConfig, LovelaceRow } from "./types";

@customElement("hui-input-button-entity-row")
class HuiInputButtonEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: ActionRowConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  public setConfig(config: ActionRowConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  protected render() {
    if (!this._config || !this._localize || !this._hassConfig) {
      return nothing;
    }

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._localize, this._hassConfig.config)}
        </hui-warning>
      `;
    }

    return html`
      <hui-generic-entity-row .stateObj=${stateObj} .config=${this._config}>
        <ha-button
          appearance="plain"
          size="s"
          @click=${this._pressButton}
          .disabled=${stateObj.state === UNAVAILABLE}
        >
          ${this._localize("ui.card.button.press")}
        </ha-button>
      </hui-generic-entity-row>
    `;
  }

  static styles = css`
    ha-button:last-child {
      margin-right: -0.57em;
      margin-inline-end: -0.57em;
      margin-inline-start: initial;
    }
  `;

  private async _pressButton(ev): Promise<void> {
    ev.stopPropagation();
    if (
      !this._config?.confirmation ||
      (await confirmAction(
        this,
        this._hassConfig.user?.id,
        this._localize,
        this._config.confirmation,
        this._localize("ui.card.button.press")
      ))
    ) {
      this._api.callService("input_button", "press", {
        entity_id: this._config!.entity,
      });
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-input-button-entity-row": HuiInputButtonEntityRow;
  }
}
