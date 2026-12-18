import type { Schema } from "js-yaml";
import { dump, load, YAML11_SCHEMA } from "js-yaml";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import type { ContextType } from "@lit/context";
import { consume } from "../common/decorators/consume";
import { fireEvent } from "../common/dom/fire_event";
import { localizeYamlErrorReason } from "../common/translations/localize-yaml-error";
import { copyToClipboard } from "../common/util/copy-clipboard";
import { haStyle } from "../resources/styles";
import type { YamlFieldSchemaMap } from "../resources/yaml_field_schema";
import { showToast } from "../util/toast";
import "./ha-button";
import "./ha-code-editor";
import type { HaCodeEditor } from "./ha-code-editor";
import { internationalizationContext } from "../data/context";

const isEmpty = (obj: Record<string, unknown>): boolean => {
  if (typeof obj !== "object" || obj === null) {
    return false;
  }
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      return false;
    }
  }
  return true;
};

const isMapping = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  Object.getPrototypeOf(value) === Object.prototype;

@customElement("ha-yaml-editor")
export class HaYamlEditor extends LitElement {
  @property() public value?: any;

  @property({ attribute: false }) public yamlSchema: Schema = YAML11_SCHEMA;

  /**
   * Optional field schema for YAML mode. When provided, the code editor will
   * offer field-aware key/value completions, hover tooltips, and linting.
   * This is forwarded directly to ha-code-editor.
   */
  @property({ attribute: false })
  public yamlFieldSchema?: YamlFieldSchemaMap;

  @property({ attribute: false }) public defaultValue?: any;

  @property({ attribute: "is-valid", type: Boolean }) public isValid = true;

  @property() public label?: string;

  @property({ attribute: "auto-update", type: Boolean }) public autoUpdate =
    false;

  @property({ attribute: "read-only", type: Boolean }) public readOnly = false;

  @property({ type: Boolean, attribute: "disable-fullscreen" })
  public disableFullscreen = false;

  @property({ type: Boolean, attribute: "in-dialog" })
  public inDialog = false;

  @property({ type: Boolean }) public required = false;

  /**
   * Report YAML which is not a mapping, like a string or a list, as invalid.
   * Empty YAML is still valid.
   */
  @property({ attribute: "require-mapping", type: Boolean })
  public requireMapping = false;

  @property({ attribute: "copy-clipboard", type: Boolean })
  public copyClipboard = false;

  @property({ attribute: "has-extra-actions", type: Boolean })
  public hasExtraActions = false;

  @state() private _yaml = "";

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @query("ha-code-editor") _codeEditor?: HaCodeEditor;

  private _focusPending = false;

  public setValue(value): void {
    try {
      this._yaml = !isEmpty(value)
        ? dump(value, {
            schema: this.yamlSchema,
            noRefs: true,
          })
        : "";
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error(err, value);
      alert(`There was an error converting to YAML: ${err}`);
    }
  }

  protected firstUpdated(): void {
    if (this.defaultValue !== undefined) {
      this.setValue(this.defaultValue);
    }
  }

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);
    if (this.autoUpdate && changedProperties.has("value")) {
      this.setValue(this.value);
    }
  }

  /**
   * Focuses the editor. If it is still being created, it is focused once it
   * has been rendered.
   */
  public focus(): void {
    if (!this.isConnected) {
      return;
    }
    if (this._codeEditor) {
      this._codeEditor.focus();
      return;
    }
    this._focusPending = true;
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);
    if (this._focusPending && this._codeEditor) {
      this._focusPending = false;
      this._codeEditor.focus();
    }
  }

  public disableCodeEditorFullscreen(): void {
    this.disableFullscreen = true;
    if (this._codeEditor) {
      this._codeEditor.disableFullscreen = true;
    }
  }

  protected render() {
    if (this._yaml === undefined) {
      return nothing;
    }
    return html`
      ${
        this.label
          ? html`<p>${this.label}${this.required ? " *" : ""}</p>`
          : nothing
      }
      <ha-code-editor
        .value=${this._yaml}
        .readOnly=${this.readOnly}
        .disableFullscreen=${this.disableFullscreen}
        .inDialog=${this.inDialog}
        mode="yaml"
        lint
        .autocompleteEntities=${!this.yamlFieldSchema}
        autocomplete-icons
        .yamlFieldSchema=${this.yamlFieldSchema}
        .error=${this.isValid === false}
        @value-changed=${this._onChange}
        @editor-save=${this._onEditorSave}
        dir="ltr"
      ></ha-code-editor>
      ${
        this.copyClipboard || this.hasExtraActions
          ? html`
              <div class="card-actions">
                ${
                  this.copyClipboard
                    ? html`
                        <ha-button appearance="plain" @click=${this._copyYaml}>
                          ${this._i18n!.localize(
                            "ui.components.yaml-editor.copy_to_clipboard"
                          )}
                        </ha-button>
                      `
                    : nothing
                }
                <slot name="extra-actions"></slot>
              </div>
            `
          : nothing
      }
    `;
  }

  private _onChange(ev: CustomEvent): void {
    ev.stopPropagation();
    this._yaml = ev.detail.value;
    let parsed: unknown;
    let isValid = true;
    let errorMsg: string | undefined;
    let yamlError: {
      mark?: { position: number; line: number; column: number };
      reason?: string;
    } | null = null;

    if (this._yaml) {
      try {
        parsed = load(this._yaml, { schema: this.yamlSchema });
      } catch (err: any) {
        // Invalid YAML
        isValid = false;
        const reason = localizeYamlErrorReason(
          this._i18n!.localize,
          err.reason
        );
        yamlError = { mark: err.mark, reason };
        errorMsg = `${this._i18n!.localize("ui.components.yaml-editor.error", { reason })}${err.mark ? ` (${this._i18n!.localize("ui.components.yaml-editor.error_location", { line: err.mark.line + 1, column: err.mark.column + 1 })})` : ""}`;
      }
    } else {
      parsed = {};
    }
    if (
      isValid &&
      this.requireMapping &&
      parsed !== null &&
      parsed !== undefined &&
      !isMapping(parsed)
    ) {
      isValid = false;
      errorMsg = this._i18n!.localize(
        "ui.components.yaml-editor.error_not_mapping"
      );
      yamlError = { reason: errorMsg };
    }
    this._codeEditor?.setYamlError(yamlError);

    this.value = parsed;
    this.isValid = isValid;

    fireEvent(this, "value-changed", {
      value: parsed,
      isValid,
      errorMsg,
    } as any);
  }

  get yaml() {
    return this._yaml;
  }

  get codemirror() {
    return this._codeEditor?.codemirror;
  }

  get hasComments(): boolean {
    return this._codeEditor?.hasComments ?? false;
  }

  private _onEditorSave(ev: CustomEvent): void {
    fireEvent(this, "editor-save");
    ev.stopPropagation();
  }

  private async _copyYaml(): Promise<void> {
    if (this.yaml) {
      await copyToClipboard(this.yaml);
      showToast(this, {
        message: this._i18n!.localize("ui.common.copied_clipboard"),
      });
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .card-actions {
          border-radius: var(
            --actions-border-radius,
            var(--ha-border-radius-square) var(--ha-border-radius-square)
              var(--ha-card-border-radius, var(--ha-border-radius-lg))
              var(--ha-card-border-radius, var(--ha-border-radius-lg))
          );
          border: 1px solid var(--divider-color);
          padding: 5px 16px;
        }
        ha-code-editor {
          flex-grow: 1;
          min-height: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-yaml-editor": HaYamlEditor;
  }
}
