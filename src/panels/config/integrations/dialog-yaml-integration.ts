import { mdiOpenInNew } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { configContext } from "../../../data/context";
import { documentationUrl } from "../../../util/documentation-url";
import type { YamlIntegrationDialogParams } from "./show-add-integration-dialog";
import "../../../components/ha-button";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-svg-icon";
import "../../../components/ha-dialog";

@customElement("dialog-yaml-integration")
export class DialogYamlIntegration extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state() private _params?: YamlIntegrationDialogParams;

  @state() private _open = false;

  public showDialog(params: YamlIntegrationDialogParams): void {
    this._params = params;
    this._open = true;
  }

  public closeDialog() {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }
    const manifest = this._params.manifest;
    const docLink = manifest.is_built_in
      ? documentationUrl(this._hassConfig, `/integrations/${manifest.domain}`)
      : manifest.documentation;
    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.integrations.config_flow.yaml_only_title"
        )}
        @closed=${this._dialogClosed}
      >
        <p>
          ${this._localize(
            "ui.panel.config.integrations.config_flow.yaml_only"
          )}
        </p>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          ${
            docLink
              ? html`<ha-button
                  slot="primaryAction"
                  appearance="plain"
                  href=${docLink}
                  target="_blank"
                  rel="noreferrer noopener"
                  @click=${this.closeDialog}
                  autofocus
                >
                  <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
                  ${this._localize(
                    "ui.panel.config.integrations.config_flow.open_documentation"
                  )}
                </ha-button>`
              : html`<ha-button
                  slot="primaryAction"
                  @click=${this.closeDialog}
                  autofocus
                >
                  ${this._localize("ui.common.ok")}
                </ha-button>`
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static styles = css`
    :host([inert]) {
      pointer-events: initial !important;
      cursor: initial !important;
    }
    a {
      text-decoration: none;
    }
    ha-dialog {
      /* Place above other dialogs */
      --dialog-z-index: 104;
      --ha-dialog-header-white-space: normal;
      --ha-dialog-header-title-height: auto;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-yaml-integration": DialogYamlIntegration;
  }
}
