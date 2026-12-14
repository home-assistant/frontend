import { mdiContentCopy } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { copyToClipboard } from "../../../common/util/copy-clipboard";
import { generateUuidV4 } from "../../../common/util/uuid";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-expansion-panel";
import "../../../components/ha-icon-button";
import "../../../components/ha-qr-code";
import "../../../components/input/ha-input";
import type { HaInput } from "../../../components/input/ha-input";
import { configContext } from "../../../data/context";
import type { Tag, UpdateTagParams } from "../../../data/tag";
import type { HassDialog } from "../../../dialogs/make-dialog-manager";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistantConfig } from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { showToast } from "../../../util/toast";
import type { TagDetailDialogParams } from "./show-dialog-tag-detail";

interface TagFormState {
  name: string;
  id: string | undefined;
  useCustomId: boolean;
}

@customElement("dialog-tag-detail")
class DialogTagDetail
  extends DirtyStateProviderMixin<TagFormState>()(LitElement)
  implements HassDialog<TagDetailDialogParams>
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @state() private _id?: string;

  @state() private _name!: string;

  @state() private _useCustomId = false;

  @state() private _error?: string;

  @state() private _params?: TagDetailDialogParams;

  @state() private _submitting = false;

  @state() private _open = false;

  @state() private _qrReady = false;

  public showDialog(params: TagDetailDialogParams): void {
    this._params = params;
    this._error = undefined;
    this._open = true;
    this._useCustomId = false;
    if (this._params.entry) {
      this._name = this._params.entry.name || "";
    } else {
      this._id = "";
      this._name = "";
    }
    this._initDirtyTracking({ type: "deep" }, this._currentState());

    // Defer QR until dialog has had a chance to apply styles
    requestAnimationFrame(() => {
      this._qrReady = true;
    });
  }

  private _currentState(): TagFormState {
    return {
      name: this._name,
      id: this._id,
      useCustomId: this._useCustomId,
    };
  }

  public closeDialog(): boolean {
    this._open = false;
    return true;
  }

  private _dialogClosed() {
    this._params = undefined;
    this._qrReady = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${
          this._params.entry
            ? this._localize("ui.panel.config.tag.detail.tag_details")
            : this._localize("ui.panel.config.tag.detail.new_tag")
        }
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <div>
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : ""
          }
          <div class="form">
            <ha-input
              autofocus
              .value=${this._name}
              .configValue=${"name"}
              @input=${this._valueChanged}
              .label=${this._localize("ui.panel.config.tag.detail.name")}
              .validationMessage=${this._localize(
                "ui.panel.config.tag.detail.required_error_msg"
              )}
              required
            ></ha-input>
            ${
              this._params.entry
                ? nothing
                : html`
                    <ha-expansion-panel
                      outlined
                      .header=${this._localize(
                        "ui.panel.config.tag.detail.use_custom_id"
                      )}
                      .expanded=${this._useCustomId}
                      @expanded-changed=${this._useCustomIdChanged}
                    >
                      <ha-input
                        .value=${this._id || ""}
                        .configValue=${"id"}
                        @input=${this._valueChanged}
                        .label=${this._localize(
                          "ui.panel.config.tag.detail.tag_id"
                        )}
                        .placeholder=${this._localize(
                          "ui.panel.config.tag.detail.tag_id_placeholder"
                        )}
                      ></ha-input>
                      <ha-alert alert-type="info">
                        ${this._localize(
                          "ui.panel.config.tag.detail.custom_id_warning"
                        )}
                      </ha-alert>
                    </ha-expansion-panel>
                  `
            }
          </div>
          ${
            this._params.entry
              ? html`
                  <div>
                    <p>
                      ${this._localize("ui.panel.config.tag.detail.usage", {
                        companion_link: html`<a
                          href="https://companion.home-assistant.io/"
                          target="_blank"
                          rel="noreferrer"
                          >${this._localize(
                            "ui.panel.config.tag.detail.companion_apps"
                          )}</a
                        >`,
                      })}
                    </p>
                  </div>
                  <div id="qr">
                    ${
                      this._qrReady
                        ? html`
                            <ha-qr-code
                              .data=${`${documentationUrlForVersion(this._haVersion ?? "", "/tag/")}${this._params!.entry!.id}`}
                              center-image="/static/icons/favicon-192x192.png"
                              error-correction-level="quartile"
                              scale="5"
                            >
                            </ha-qr-code>
                          `
                        : nothing
                    }
                  </div>
                  <div class="tag-id">
                    <span class="tag-id-label">
                      ${this._localize("ui.panel.config.tag.detail.tag_id")}:
                    </span>
                    <span class="tag-id-value">${this._params.entry.id}</span>
                    <ha-icon-button
                      .path=${mdiContentCopy}
                      .label=${this._localize("ui.common.copy")}
                      @click=${this._copyId}
                    ></ha-icon-button>
                  </div>
                `
              : ``
          }
        </div>
        <ha-dialog-footer slot="footer">
          ${
            this._params.entry
              ? html`
                  <ha-button
                    slot="secondaryAction"
                    variant="danger"
                    appearance="plain"
                    @click=${this._deleteEntry}
                    .disabled=${this._submitting}
                  >
                    ${this._localize("ui.panel.config.tag.detail.delete")}
                  </ha-button>
                `
              : nothing
          }
          <ha-button
            slot="primaryAction"
            @click=${this._updateEntry}
            .disabled=${
              this._submitting ||
              !this._name ||
              (!!this._params.entry && !this.isDirtyState)
            }
          >
            ${
              this._params.entry
                ? this._localize("ui.panel.config.tag.detail.update")
                : this._localize("ui.panel.config.tag.detail.create")
            }
          </ha-button>
          ${
            this._params.openWrite && !this._params.entry
              ? html`<ha-button
                  slot="primaryAction"
                  @click=${this._updateWriteEntry}
                  .disabled=${this._submitting || !this._name}
                >
                  ${this._localize(
                    "ui.panel.config.tag.detail.create_and_write"
                  )}
                </ha-button>`
              : ""
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _valueChanged(ev: InputEvent) {
    const target = ev.target as HaInput;
    const configValue = (target as any).configValue;

    this._error = undefined;
    this[`_${configValue}`] = target.value;
    this._updateDirtyState(this._currentState());
  }

  private _useCustomIdChanged(ev: CustomEvent) {
    this._useCustomId = ev.detail.expanded;
    if (this._useCustomId) {
      if (!this._id) {
        this._id = generateUuidV4();
      }
    } else {
      this._id = "";
    }
    this._updateDirtyState(this._currentState());
  }

  private async _copyId() {
    if (!this._params?.entry) {
      return;
    }
    await copyToClipboard(this._params.entry.id);
    showToast(this, {
      message: this._localize("ui.common.copied_clipboard"),
    });
  }

  private async _updateEntry() {
    this._submitting = true;
    let newValue: Tag | undefined;
    try {
      const values: UpdateTagParams = {
        name: this._name.trim(),
      };
      if (this._params!.entry) {
        newValue = await this._params!.updateEntry!(values);
      } else {
        newValue = await this._params!.createEntry(
          values,
          this._useCustomId ? this._id : ""
        );
      }
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      this._error = err ? err.message : "Unknown error";
    } finally {
      this._submitting = false;
    }
    return newValue;
  }

  private async _updateWriteEntry() {
    const openWrite = this._params?.openWrite;
    const tag = await this._updateEntry();
    if (!tag || !openWrite) {
      return;
    }
    openWrite(tag);
  }

  private async _deleteEntry() {
    this._submitting = true;
    try {
      if (await this._params!.removeEntry!()) {
        this._params = undefined;
      }
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        a {
          color: var(--primary-color);
        }
        #qr {
          text-align: center;
        }
        ha-input {
          --ha-input-padding-bottom: 0;
        }
        ha-input:not([required]) {
          margin-bottom: var(--ha-space-5);
        }
        ha-expansion-panel {
          display: block;
          margin-bottom: var(--ha-space-2);
        }
        ha-expansion-panel[expanded] {
          --expansion-panel-content-padding: var(--ha-space-3) var(--ha-space-2);
        }
        ha-alert {
          display: block;
          margin-top: var(--ha-space-2);
        }
        .tag-id {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: var(--ha-space-1);
          margin-top: var(--ha-space-3);
          color: var(--secondary-text-color);
        }
        .tag-id-value {
          font-family: var(--ha-font-family-code);
          color: var(--primary-text-color);
        }
        ::slotted(img) {
          height: 100%;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-tag-detail": DialogTagDetail;
  }
}
