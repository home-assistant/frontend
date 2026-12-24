import type { ContextType } from "@lit/context";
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
import type { LockEntity } from "../../../data/lock";
import { callProtectedLockService } from "../../../data/lock";
import { confirmAction } from "../common/confirm-action";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { ConfirmableRowConfig, LovelaceRow } from "./types";

@customElement("hui-lock-entity-row")
class HuiLockEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: ConfirmableRowConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: LockEntity | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  public setConfig(config: ConfirmableRowConfig): void {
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
          @click=${this._callService}
          .disabled=${stateObj.state === UNAVAILABLE}
          class="text-content"
        >
          ${
            stateObj.state === "locked"
              ? this._localize("ui.card.lock.unlock")
              : this._localize("ui.card.lock.lock")
          }
        </ha-button>
      </hui-generic-entity-row>
    `;
  }

  static styles = css`
    ha-button {
      margin-right: -0.57em;
      margin-inline-end: -0.57em;
      margin-inline-start: initial;
    }
  `;

  private async _callService(ev): Promise<void> {
    ev.stopPropagation();
    const stateObj = this._stateObj!;
    const action = stateObj.state === "locked" ? "unlock" : "lock";
    if (
      !this._config?.confirmation ||
      (await confirmAction(
        this,
        this._hassConfig.user?.id,
        this._localize,
        this._config.confirmation,
        this._localize(`ui.card.lock.${action}`)
      ))
    ) {
      callProtectedLockService(
        this,
        this._api.callService,
        this._api.callWS,
        this._localize,
        stateObj,
        action
      );
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-lock-entity-row": HuiLockEntityRow;
  }
}
