import { mdiClose, mdiPencil, mdiPlus } from "@mdi/js";
import type { TemplateResult } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-icon-button";
import type { LovelaceConfig } from "../../../../data/lovelace/config/types";
import type { LovelaceHeaderFooterConfig } from "../../header-footer/types";
import { showCreateHeaderFooterDialog } from "./show-create-headerfooter-dialog";

@customElement("hui-header-footer-editor")
export class HuiHeaderFooterEditor extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public lovelaceConfig!: LovelaceConfig;

  @property({ attribute: false }) public config?: LovelaceHeaderFooterConfig;

  @property({ attribute: false }) public configValue!: "header" | "footer";

  protected render(): TemplateResult {
    return html`
      <div>
        <span>
          ${this._localize(
            `ui.panel.lovelace.editor.header-footer.${this.configValue}`
          )}:
          ${
            !this.config?.type
              ? this._localize("ui.panel.lovelace.editor.common.none")
              : this._localize(
                  `ui.panel.lovelace.editor.header-footer.types.${this.config?.type}.name`
                )
          }
        </span>
      </div>
      <div>
        ${
          !this.config?.type
            ? html`
                <ha-icon-button
                  .label=${this._localize(
                    "ui.panel.lovelace.editor.common.add"
                  )}
                  .path=${mdiPlus}
                  class="add-icon"
                  @click=${this._add}
                ></ha-icon-button>
              `
            : html`
                <ha-icon-button
                  .label=${this._localize(
                    "ui.panel.lovelace.editor.common.clear"
                  )}
                  .path=${mdiClose}
                  class="remove-icon"
                  @click=${this._delete}
                ></ha-icon-button>
                <ha-icon-button
                  .label=${this._localize(
                    "ui.panel.lovelace.editor.common.edit"
                  )}
                  .path=${mdiPencil}
                  class="edit-icon"
                  @click=${this._edit}
                ></ha-icon-button>
              `
        }
      </div>
    `;
  }

  private _edit(): void {
    fireEvent(this, "edit-detail-element", {
      subElementConfig: {
        elementConfig: this.config,
        type: this.configValue,
      },
    });
  }

  private _add(): void {
    showCreateHeaderFooterDialog(this, {
      pickHeaderFooter: (config) => this._elementPicked(config),
      type: this.configValue,
    });
  }

  private _elementPicked(config: LovelaceHeaderFooterConfig): void {
    fireEvent(this, "value-changed", { value: config });
    fireEvent(this, "edit-detail-element", {
      subElementConfig: {
        elementConfig: config,
        type: this.configValue,
      },
    });
  }

  private _delete(): void {
    fireEvent(this, "value-changed", { value: "" });
  }

  static styles = css`
    :host {
      font-size: var(--ha-font-size-l);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 12px;
    }

    :host > div {
      display: flex;
      align-items: center;
    }

    ha-icon-button,
    .header-footer-icon {
      --ha-icon-button-size: 36px;
      color: var(--secondary-text-color);
    }

    .header-footer-icon {
      padding-right: 8px;
      padding-inline-end: 8px;
      padding-inline-start: initial;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-header-footer-editor": HuiHeaderFooterEditor;
  }
}
