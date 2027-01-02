import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/input/ha-input";
import "../../../../../components/ha-select-box";
import {
  apiContext,
  internationalizationContext,
} from "../../../../../data/context";
import { createHomeKitBridge } from "../../../../../data/homekit";
import { DialogMixin } from "../../../../../dialogs/dialog-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import type { AppleHomeAddBridgeDialogParams } from "./show-dialog-apple-home-onboarding";
import { appleHomeErrorMessage } from "../apple-home-helpers";

/** Add a bridge, which means the user manages the bridges from now on. */
@customElement("dialog-apple-home-add-bridge")
class DialogAppleHomeAddBridge extends DialogMixin<AppleHomeAddBridgeDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _name = "";

  @state() private _empty = true;

  @state() private _busy = false;

  @state() private _error?: string;

  protected render() {
    if (!this.params) {
      return nothing;
    }
    const localize = this._i18n.localize;
    return html`
      <ha-dialog
        open
        .headerTitle=${localize("ui.panel.config.apple_home.bridges.add_title")}
        .preventScrimClose=${this._busy}
      >
        <p>${localize("ui.panel.config.apple_home.bridges.add_text")}</p>
        ${this._error ? html`<ha-alert alert-type="error">${this._error}</ha-alert>` : nothing}
        <ha-input
          autofocus
          .label=${localize("ui.panel.config.apple_home.bridges.name")}
          .value=${this._name}
          @input=${this._nameChanged}
        ></ha-input>
        <ha-select-box
          max_columns="1"
          .options=${[
            {
              value: "empty",
              label: localize("ui.panel.config.apple_home.bridges.add_empty"),
              description: localize(
                "ui.panel.config.apple_home.bridges.add_empty_text"
              ),
            },
            {
              value: "default",
              label: localize("ui.panel.config.apple_home.bridges.add_default"),
              description: localize(
                "ui.panel.config.apple_home.bridges.add_default_text"
              ),
            },
          ]}
          .value=${this._empty ? "empty" : "default"}
          @value-changed=${this._pick}
        ></ha-select-box>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            .disabled=${this._busy}
            @click=${this.closeDialog}
          >
            ${localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            .loading=${this._busy}
            @click=${this._add}
          >
            ${localize("ui.panel.config.apple_home.bridges.add")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _nameChanged(ev) {
    this._name = ev.target.value;
  }

  private _pick(ev: CustomEvent<{ value: string }>) {
    this._empty = ev.detail.value === "empty";
  }

  private async _add() {
    this._busy = true;
    this._error = undefined;
    try {
      const result = await createHomeKitBridge(
        this._api,
        this._empty,
        this._name.trim() || undefined
      );
      if (result.entry_id) {
        this.params?.created?.(result.entry_id);
      }
      this.closeDialog();
    } catch (err: any) {
      this._error = appleHomeErrorMessage(this._i18n.localize, err);
    } finally {
      this._busy = false;
    }
  }

  static styles = [
    haStyleDialog,
    css`
      ha-input {
        display: block;
        margin-bottom: var(--ha-space-4);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-apple-home-add-bridge": DialogAppleHomeAddBridge;
  }
}
