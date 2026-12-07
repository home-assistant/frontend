import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import { internationalizationContext } from "../../../../../data/context";
import type { HomeKitUnmatched } from "../../../../../data/homekit";
import { DialogMixin } from "../../../../../dialogs/dialog-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import type { AppleHomeAffectedDialogParams } from "./show-dialog-apple-home-affected";

/** Home Assistant never decides: keep paired entities shared, or remove them. */
@customElement("dialog-apple-home-affected")
class DialogAppleHomeAffected extends DialogMixin<AppleHomeAffectedDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  private _choice: HomeKitUnmatched | null = null;

  public connectedCallback() {
    super.connectedCallback();
    this.addEventListener(
      "dialog-closed",
      () => this.params?.resolve?.(this._choice),
      { once: true }
    );
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }
    const localize = this._i18n.localize;
    return html`
      <ha-dialog
        open
        .headerTitle=${localize("ui.panel.config.apple_home.affected.title", {
          count: this.params.entities.length,
        })}
      >
        <p>${localize("ui.panel.config.apple_home.affected.description")}</p>
        <ul>
          ${this.params.entities.map((name) => html`<li>${name}</li>`)}
        </ul>
        <p class="secondary">
          ${localize("ui.panel.config.apple_home.affected.no_move")}
        </p>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._remove}
            variant="danger"
          >
            ${localize("ui.panel.config.apple_home.affected.remove")}
          </ha-button>
          <ha-button slot="primaryAction" @click=${this._keep}>
            ${localize("ui.panel.config.apple_home.affected.keep")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _keep() {
    this._choice = "keep";
    this.closeDialog();
  }

  private _remove() {
    this._choice = "remove";
    this.closeDialog();
  }

  static styles = [
    haStyleDialog,
    css`
      .secondary {
        color: var(--secondary-text-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-apple-home-affected": DialogAppleHomeAffected;
  }
}
