import "@home-assistant/components/card";
import type { ContextType } from "@lit/context";
import { mdiClose, mdiCodeBraces, mdiOpenInNew } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-dialog-header";
import "../../../components/ha-markdown";
import "../../../components/ha-spinner";
import "../../../components/input/ha-input";
import type { HaInput } from "../../../components/input/ha-input";
import type { BlueprintImportResult } from "../../../data/blueprint";
import { importBlueprint, saveBlueprint } from "../../../data/blueprint";
import { apiContext, configContext } from "../../../data/context";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistantConfig } from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { showBlueprintContentDialog } from "./show-dialog-blueprint-content";

interface BlueprintImportState {
  value: string;
  hasResult: boolean;
}

@customElement("ha-dialog-import-blueprint")
class DialogImportBlueprint extends DirtyStateProviderMixin<BlueprintImportState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _params?;

  @state() private _open = false;

  @state() private _importing = false;

  @state() private _saving = false;

  @state() private _error?: string;

  @state() private _result?: BlueprintImportResult;

  @state() private _url?: string;

  @state() private _sourceUrlWarning = false;

  @query("#input") private _input?: HaInput;

  public showDialog(params): void {
    this._params = params;
    this._error = undefined;
    this._url = this._params.url;
    this._sourceUrlWarning = !this._isTrustedBlueprintUrl(this._url);
    this._open = true;
    this._initDirtyTracking(
      { type: "shallow" },
      { value: this._url ?? "", hasResult: false }
    );
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._error = undefined;
    this._result = undefined;
    this._params = undefined;
    this._url = undefined;
    this._sourceUrlWarning = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }
    const heading = this._localize("ui.panel.config.blueprint.add.header");
    return html`
      <ha-dialog
        .open=${this._open}
        .accessibleLabel=${heading}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <ha-dialog-header slot="header">
          <ha-icon-button
            slot="navigationIcon"
            @click=${this.closeDialog}
            .label=${this._localize("ui.common.close")}
            .path=${mdiClose}
          ></ha-icon-button>
          <span slot="title">${heading}</span>
        </ha-dialog-header>
        <div>
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : this._sourceUrlWarning
                ? html`
                    <ha-alert
                      alert-type="warning"
                      .title=${this._localize(
                        "ui.panel.config.blueprint.add.source_warning_title"
                      )}
                    >
                      ${this._localize(
                        "ui.panel.config.blueprint.add.source_warning_description"
                      )}
                    </ha-alert>
                  `
                : nothing
          }
          ${
            this._result
              ? html`${this._localize(
                    "ui.panel.config.blueprint.add.import_header",
                    {
                      name: html`<b
                        >${this._result.blueprint.metadata.name}</b
                      >`,
                      domain: this._result.blueprint.metadata.domain,
                    }
                  )}
                  <br />
                  <ha-markdown
                    breaks
                    .content=${this._result.blueprint.metadata.description}
                  ></ha-markdown>
                  ${
                    this._result.validation_errors
                      ? html`
                          <p class="error">
                            ${this._localize(
                              "ui.panel.config.blueprint.add.unsupported_blueprint"
                            )}
                          </p>
                          <ul class="error">
                            ${this._result.validation_errors.map(
                              (error) => html`<li>${error}</li>`
                            )}
                          </ul>
                        `
                      : html`
                          <ha-input
                            id="input"
                            .value=${this._result.suggested_filename || ""}
                            .label=${this._localize(
                              "ui.panel.config.blueprint.add.file_name"
                            )}
                            @input=${this._inputChanged}
                            autofocus
                          ></ha-input>
                        `
                  }
                  <hac-card class="content-card">
                    <div class="content-row">
                      <div class="content-text">
                        <span>
                          ${this._localize(
                            "ui.panel.config.blueprint.add.raw_blueprint"
                          )}
                        </span>
                        <span class="content-description">
                          ${this._localize(
                            "ui.panel.config.blueprint.add.raw_blueprint_description"
                          )}
                        </span>
                      </div>
                      <ha-button
                        appearance="filled"
                        .accessibleLabel=${this._localize(
                          "ui.panel.config.blueprint.add.view_raw_blueprint_label"
                        )}
                        @click=${this._showContent}
                      >
                        <ha-svg-icon
                          slot="start"
                          .path=${mdiCodeBraces}
                        ></ha-svg-icon>
                        ${this._localize(
                          "ui.panel.config.blueprint.add.view_raw_blueprint"
                        )}
                      </ha-button>
                    </div>
                  </hac-card>
                  ${
                    this._result?.exists
                      ? html`
                          <ha-alert
                            alert-type="warning"
                            .title=${this._localize(
                              "ui.panel.config.blueprint.add.override_title"
                            )}
                          >
                            ${this._localize(
                              "ui.panel.config.blueprint.add.override_description"
                            )}
                          </ha-alert>
                        `
                      : nothing
                  } `
              : html`
                  <p>
                    ${this._localize(
                      "ui.panel.config.blueprint.add.import_introduction"
                    )}
                  </p>
                  <ha-button
                    size="s"
                    appearance="plain"
                    href=${documentationUrlForVersion(
                      this._haVersion ?? "",
                      "/get-blueprints"
                    )}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    ${this._localize(
                      "ui.panel.config.blueprint.add.community_forums"
                    )}
                    <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
                  </ha-button>
                  <ha-input
                    id="input"
                    .label=${this._localize(
                      "ui.panel.config.blueprint.add.url"
                    )}
                    .value=${this._url || ""}
                    @input=${this._inputChanged}
                    autofocus
                  ></ha-input>
                `
          }
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button
            appearance="plain"
            slot="secondaryAction"
            @click=${this.closeDialog}
            .disabled=${this._saving}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          ${
            !this._result
              ? html`
                  <ha-button
                    slot="primaryAction"
                    @click=${this._import}
                    .disabled=${this._importing}
                    .loading=${this._importing}
                    .accessibleLabel=${this._localize(
                      `ui.panel.config.blueprint.add.${this._importing ? "importing" : "import_btn"}`
                    )}
                  >
                    ${this._localize(
                      "ui.panel.config.blueprint.add.import_btn"
                    )}
                  </ha-button>
                `
              : html`
                  <ha-button
                    slot="primaryAction"
                    @click=${this._save}
                    .disabled=${this._saving || !!this._result.validation_errors}
                    .loading=${this._saving}
                    .accessibleLabel=${this._localize(
                      `ui.panel.config.blueprint.add.${this._saving ? "saving" : this._result.exists ? "save_btn_override" : "save_btn"}`
                    )}
                  >
                    ${
                      this._result.exists
                        ? this._localize(
                            "ui.panel.config.blueprint.add.save_btn_override"
                          )
                        : this._localize(
                            "ui.panel.config.blueprint.add.save_btn"
                          )
                    }
                  </ha-button>
                `
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _showContent() {
    showBlueprintContentDialog(this, {
      name: this._result!.blueprint.metadata.name,
      content: this._result!.raw_data,
    });
  }

  private _inputChanged(ev: HASSDomTargetEvent<HaInput>) {
    this._updateDirtyState({
      value: (ev.target as HaInput).value ?? "",
      hasResult: !!this._result,
    });
  }

  private async _import() {
    this._url = undefined;
    this._importing = true;
    this._error = undefined;
    try {
      const url = this._input?.value;
      if (!url) {
        this._error = this._localize(
          "ui.panel.config.blueprint.add.error_no_url"
        );
        return;
      }
      this._sourceUrlWarning = !this._isTrustedBlueprintUrl(url);
      this._result = await importBlueprint(this._api.callWS, url);
      this._sourceUrlWarning =
        this._sourceUrlWarning ||
        !this._isTrustedBlueprintUrl(
          this._result.blueprint.metadata.source_url
        );
      this._updateDirtyState({
        value: this._result.suggested_filename || "",
        hasResult: true,
      });
    } catch (err: any) {
      this._error = err.message;
    } finally {
      this._importing = false;
    }
  }

  private _isTrustedBlueprintUrl(url?: string): boolean {
    if (!url) {
      return true;
    }

    let hostname: string;
    try {
      hostname = new URL(url).hostname.toLowerCase();
    } catch {
      return false;
    }

    return (
      hostname === "github.com" ||
      hostname.endsWith(".github.com") ||
      hostname.endsWith(".githubusercontent.com") ||
      hostname === "home-assistant.io" ||
      hostname.endsWith(".home-assistant.io")
    );
  }

  private async _save() {
    this._saving = true;
    try {
      const filename = this._input?.value;
      if (!filename) {
        return;
      }
      await saveBlueprint(
        this._api.callWS,
        this._result!.blueprint.metadata.domain,
        filename,
        this._result!.raw_data,
        this._result!.blueprint.metadata.source_url,
        this._result!.exists
      );
      this._params.importedCallback();
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      this._error = err.message;
    } finally {
      this._saving = false;
    }
  }

  static styles = [
    haStyleDialog,
    css`
      p {
        margin-top: 0;
        margin-bottom: var(--ha-space-2);
      }
      ha-input {
        margin-top: var(--ha-space-6);
      }
      ha-alert {
        display: block;
        margin-bottom: var(--ha-space-2);
      }
      a {
        text-decoration: none;
      }
      a ha-svg-icon {
        --mdc-icon-size: 16px;
      }
      .content-card {
        margin: var(--ha-space-6) 0 var(--ha-space-2);
      }
      .content-row {
        display: flex;
        align-items: center;
        gap: var(--ha-space-4);
      }
      .content-text {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
      }
      .content-description {
        font-size: var(--ha-font-size-s);
        color: var(--secondary-text-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-import-blueprint": DialogImportBlueprint;
  }
}
