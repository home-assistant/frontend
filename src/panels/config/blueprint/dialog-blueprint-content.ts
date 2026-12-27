import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-code-editor";
import "../../../components/ha-dialog";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import type { BlueprintContentDialogParams } from "./show-dialog-blueprint-content";

@customElement("dialog-blueprint-content")
class DialogBlueprintContent extends DialogMixin<BlueprintContentDialogParams>(
  LitElement
) {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  protected render() {
    if (!this.params) {
      return nothing;
    }

    return html`
      <ha-dialog
        open
        width="full"
        flexcontent
        header-title=${this._localize(
          "ui.panel.config.blueprint.add.raw_blueprint"
        )}
        header-subtitle=${this.params.name}
      >
        <ha-code-editor
          mode="yaml"
          .value=${this.params.content}
          read-only
          in-dialog
          dir="ltr"
        ></ha-code-editor>
      </ha-dialog>
    `;
  }

  static styles = css`
    ha-dialog {
      --dialog-content-padding: 0;
    }
    /* A grid, so that the editor fills the height and scrolls inside */
    ha-code-editor {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-rows: minmax(0, 1fr);
      grid-template-columns: minmax(0, 1fr);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-blueprint-content": DialogBlueprintContent;
  }
}
