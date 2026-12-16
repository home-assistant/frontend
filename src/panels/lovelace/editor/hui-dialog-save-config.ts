import { mdiHelpCircleOutline } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-icon-button";
import "../../../components/ha-switch";
import "../../../components/ha-yaml-editor";
import { configContext } from "../../../data/context";
import type { LovelaceConfig } from "../../../data/lovelace/config/types";
import type { HassDialog } from "../../../dialogs/make-dialog-manager";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistant, HomeAssistantConfig } from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { expandLovelaceConfigStrategies } from "../strategies/get-strategy";
import type { SaveDialogParams } from "./show-save-config-dialog";

const EMPTY_CONFIG: LovelaceConfig = { views: [{ title: "Home" }] };

interface SaveConfigDirtyState {
  emptyConfig: boolean;
}

@customElement("hui-dialog-save-config")
export class HuiSaveConfig
  extends DirtyStateProviderMixin<SaveConfigDirtyState>()(LitElement)
  implements HassDialog
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @state() private _params?: SaveDialogParams;

  @state() private _emptyConfig = false;

  @state() private _saving: boolean;

  @state() private _open = false;

  public constructor() {
    super();
    this._saving = false;
  }

  public showDialog(params: SaveDialogParams): void {
    this._params = params;
    this._emptyConfig = false;
    this._open = true;
    this._initDirtyTracking(
      { type: "deep" },
      { emptyConfig: this._emptyConfig }
    );
  }

  public closeDialog(): boolean {
    this._open = false;
    return true;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const heading = this._localize(
      "ui.panel.lovelace.editor.save_config.header"
    );
    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${heading}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
          <ha-icon-button
            .path=${mdiHelpCircleOutline}
            .label=${this._localize("ui.common.help")}
            .href=${
              this._haVersion
                ? documentationUrlForVersion(this._haVersion, "/lovelace/")
                : undefined
            }
            title=${this._localize("ui.panel.lovelace.menu.help")}
            target="_blank"
            rel="noreferrer"
            slot="headerActionItems"
          ></ha-icon-button>
        </a>
        <div>
          <p>
            ${this._localize("ui.panel.lovelace.editor.save_config.para")}
          </p>

          ${
            this._params.mode === "storage"
              ? html`
                  <p>
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.para_sure"
                    )}
                  </p>
                  <ha-switch
                    .checked=${this._emptyConfig}
                    @change=${this._emptyConfigChanged}
                    autofocus
                  >
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.empty_config"
                    )}
                  </ha-switch>
                `
              : html`
                  <p>
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.yaml_mode"
                    )}
                  </p>
                  <p>
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.yaml_control"
                    )}
                  </p>
                  <p>
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.yaml_config"
                    )}
                  </p>
                  <ha-yaml-editor
                    .defaultValue=${this._params!.lovelace.config}
                    autofocus
                  ></ha-yaml-editor>
                `
          }
        </div>

        ${
          this._params.mode === "storage"
            ? html`
                <ha-dialog-footer slot="footer">
                  <ha-button
                    slot="secondaryAction"
                    appearance="plain"
                    @click=${this.closeDialog}
                  >
                    ${this._localize("ui.common.cancel")}
                  </ha-button>
                  <ha-button
                    slot="primaryAction"
                    @click=${this._saveConfig}
                    .loading=${this._saving}
                  >
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.save"
                    )}
                  </ha-button>
                </ha-dialog-footer>
              `
            : html`
                <ha-dialog-footer slot="footer">
                  <ha-button slot="primaryAction" @click=${this.closeDialog}>
                    ${this._localize(
                      "ui.panel.lovelace.editor.save_config.close"
                    )}
                  </ha-button>
                </ha-dialog-footer>
              `
        }
      </ha-dialog>
    `;
  }

  private _emptyConfigChanged(ev) {
    this._emptyConfig = ev.target.checked;
    this._updateDirtyState({ emptyConfig: this._emptyConfig });
  }

  private async _saveConfig(): Promise<void> {
    if (!this.hass || !this._params) {
      return;
    }
    this._saving = true;
    try {
      const lovelace = this._params!.lovelace;
      await lovelace.saveConfig(
        this._emptyConfig
          ? EMPTY_CONFIG
          : await expandLovelaceConfigStrategies(lovelace.config, this.hass)
      );
      lovelace.setEditMode(true);
      this._saving = false;
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      alert(`Saving failed: ${err.message}`);
      this._saving = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: 0 24px 24px 24px;
        }

        ha-dialog ha-icon-button[slot="headerActionItems"] {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-dialog-save-config": HuiSaveConfig;
  }
}
