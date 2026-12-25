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
import {
  apiContext,
  configContext,
  servicesContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { ScriptEntity } from "../../../data/script";
import { canRun, hasScriptFields } from "../../../data/script";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import { confirmAction } from "../common/confirm-action";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { ActionRowConfig, LovelaceRow } from "./types";

@customElement("hui-script-entity-row")
class HuiScriptEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: ActionRowConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: ScriptEntity | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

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
        ${
          stateObj.state === "on"
            ? html`<ha-button
                appearance="plain"
                size="s"
                variant="danger"
                @click=${this._cancelScript}
              >
                ${
                  stateObj.attributes.mode !== "single" &&
                  stateObj.attributes.current &&
                  stateObj.attributes.current > 0
                    ? this._localize("ui.card.script.cancel_multiple", {
                        number: stateObj.attributes.current,
                      })
                    : this._localize("ui.card.script.cancel")
                }
              </ha-button>`
            : nothing
        }
        ${
          stateObj.state === "off" || stateObj.attributes.max
            ? html`<ha-button
                appearance="plain"
                size="s"
                @click=${this._runScript}
                .disabled=${stateObj.state === UNAVAILABLE || !canRun(stateObj)}
              >
                ${this._config.action_name || this._localize("ui.card.script.run")}
              </ha-button>`
            : nothing
        }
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

  private _cancelScript(ev): void {
    ev.stopPropagation();
    this._callService("turn_off");
  }

  private async _runScript(ev): Promise<void> {
    ev.stopPropagation();

    if (
      this._services &&
      hasScriptFields(this._services, this._config!.entity)
    ) {
      showMoreInfoDialog(this, { entityId: this._config!.entity });
    } else if (
      !this._config?.confirmation ||
      (await confirmAction(
        this,
        this._hassConfig.user?.id,
        this._localize,
        this._config.confirmation,
        this._config.action_name || this._localize("ui.card.script.run")
      ))
    ) {
      this._callService("turn_on");
    }
  }

  private _callService(service: string): void {
    this._api.callService("script", service, {
      entity_id: this._config!.entity,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-script-entity-row": HuiScriptEntityRow;
  }
}
