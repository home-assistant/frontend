import type { ContextType } from "@lit/context";
import { mdiPlus } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import "../../../../components/chips/ha-assist-chip";
import "../../../../components/chips/ha-chip-set";
import "../../../../components/ha-alert";
import "../../../../components/ha-area-picker";
import "../../../../components/ha-dialog";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-domain-icon";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-picker";
import "../../../../components/ha-labels-picker";
import "../../../../components/ha-suggest-with-ai-button";
import type { SuggestWithAIGenerateTask } from "../../../../components/ha-suggest-with-ai-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-textarea";
import "../../../../components/input/ha-input";
import "../../category/ha-category-picker";
import { supportsMarkdownHelper } from "../../../../common/translations/markdown_support";
import type { GenDataTaskResult } from "../../../../data/ai_task";
import type { AutomationConfig } from "../../../../data/automation";
import {
  connectionContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { ScriptConfig } from "../../../../data/script";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import {
  type MetadataSuggestionResult,
  generateMetadataSuggestionTask,
  processMetadataSuggestion,
} from "../../common/suggest-metadata-ai";
import { buildEntityMetadataInspirations } from "../../common/suggest-metadata-inspirations";
import type {
  EntityRegistryUpdate,
  SaveDialogParams,
} from "./show-dialog-automation-save";

interface AutomationSaveState {
  name?: string;
  description?: string;
  icon?: string;
  entryUpdates: EntityRegistryUpdate;
}

@customElement("ha-dialog-automation-save")
class DialogAutomationSave extends DirtyStateProviderMixin<AutomationSaveState>()(
  DialogMixin<SaveDialogParams>(LitElement)
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state() private _error?: string;

  @state() private _visibleOptionals: string[] = [];

  @state() private _entryUpdates!: EntityRegistryUpdate;

  @state() private _newName?: string;

  private _newIcon?: string;

  private _newDescription?: string;

  public connectedCallback(): void {
    super.connectedCallback();
    const params = this.params;
    if (!params) {
      return;
    }
    this._newIcon = "icon" in params.config ? params.config.icon : undefined;
    this._newName =
      params.config.alias ||
      this._i18n.localize(
        `ui.panel.config.${params.domain}.editor.default_name`
      );
    this._newDescription = params.config.description || "";
    this._entryUpdates = params.entityRegistryUpdate || {
      area: params.entityRegistryEntry?.area_id || "",
      labels: params.entityRegistryEntry?.labels || [],
      category: params.entityRegistryEntry?.categories[params.domain] || "",
    };

    this._visibleOptionals = [
      this._newDescription ? "description" : "",
      this._newIcon ? "icon" : "",
      this._entryUpdates.category ? "category" : "",
      this._entryUpdates.labels.length > 0 ? "labels" : "",
      this._entryUpdates.area ? "area" : "",
    ].filter(Boolean);

    this._initDirtyTracking(
      { type: "deep" },
      {
        name: this._newName,
        description: this._newDescription,
        icon: this._newIcon,
        entryUpdates: this._entryUpdates,
      }
    );
  }

  public disconnectedCallback(): void {
    this.params?.onClose();
    super.disconnectedCallback();
  }

  protected _renderOptionalChip(id: string, label: string) {
    if (this._visibleOptionals.includes(id)) {
      return nothing;
    }

    return html`
      <ha-assist-chip id=${id} @click=${this._addOptional} label=${label}>
        <ha-svg-icon slot="icon" .path=${mdiPlus}></ha-svg-icon>
      </ha-assist-chip>
    `;
  }

  private get _isDiscardDialog(): boolean {
    return this.params?.onDiscard !== undefined;
  }

  protected _renderDiscard() {
    if (!this._isDiscardDialog) {
      return nothing;
    }
    return html`
      <ha-button
        slot="secondaryAction"
        appearance="plain"
        variant="danger"
        @click=${this._handleDiscard}
      >
        ${this._i18n.localize("ui.common.dont_save")}
      </ha-button>
    `;
  }

  protected _renderInputs() {
    if (!this.params || this.params.hideInputs) {
      return nothing;
    }

    return html`
      <ha-input
        autofocus
        .value=${this._newName}
        .placeholder=${this._i18n.localize(
          `ui.panel.config.${this.params.domain}.editor.default_name`
        )}
        .label=${this._i18n.localize("ui.panel.config.automation.editor.alias")}
        required
        type="text"
        @input=${this._valueChanged}
      ></ha-input>

      ${
        this.params.domain === "script" &&
        this._visibleOptionals.includes("icon")
          ? html`
              <ha-icon-picker
                .label=${this._i18n.localize(
                  "ui.panel.config.automation.editor.icon"
                )}
                .value=${this._newIcon}
                @value-changed=${this._iconChanged}
              >
                <ha-domain-icon slot="start" domain=${this.params.domain}>
                </ha-domain-icon>
              </ha-icon-picker>
            `
          : nothing
      }
      ${
        this._visibleOptionals.includes("description")
          ? html`<ha-textarea
              .label=${this._i18n.localize(
                "ui.panel.config.automation.editor.description.label"
              )}
              .placeholder=${this._i18n.localize(
                "ui.panel.config.automation.editor.description.placeholder"
              )}
              name="description"
              resize="auto"
              .value=${this._newDescription}
              .hint=${supportsMarkdownHelper(this._i18n.localize)}
              @input=${this._valueChanged}
            ></ha-textarea>`
          : nothing
      }
      ${
        this._visibleOptionals.includes("category")
          ? html` <ha-category-picker
              id="category"
              .scope=${this.params.domain}
              .label=${this._i18n.localize(
                "ui.components.category-picker.category"
              )}
              .value=${this._entryUpdates.category}
              @value-changed=${this._registryEntryChanged}
            ></ha-category-picker>`
          : nothing
      }
      ${
        this._visibleOptionals.includes("labels")
          ? html` <ha-labels-picker
              id="labels"
              .value=${this._entryUpdates.labels}
              @value-changed=${this._registryEntryChanged}
            ></ha-labels-picker>`
          : nothing
      }
      ${
        this._visibleOptionals.includes("area")
          ? html` <ha-area-picker
              id="area"
              .value=${this._entryUpdates.area}
              @value-changed=${this._registryEntryChanged}
            ></ha-area-picker>`
          : nothing
      }

      <ha-chip-set>
        ${this._renderOptionalChip(
          "description",
          this._i18n.localize(
            "ui.panel.config.automation.editor.dialog.add_description"
          )
        )}
        ${
          this.params.domain === "script"
            ? this._renderOptionalChip(
                "icon",
                this._i18n.localize(
                  "ui.panel.config.automation.editor.dialog.add_icon"
                )
              )
            : nothing
        }
        ${this._renderOptionalChip(
          "category",
          this._i18n.localize(
            "ui.panel.config.automation.editor.dialog.add_category"
          )
        )}
        ${this._renderOptionalChip(
          "labels",
          this._i18n.localize(
            "ui.panel.config.automation.editor.dialog.add_labels"
          )
        )}
        ${this._renderOptionalChip(
          "area",
          this._i18n.localize(
            "ui.panel.config.automation.editor.dialog.add_area"
          )
        )}
      </ha-chip-set>
    `;
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }

    const title = this._i18n.localize(
      this.params.config.alias
        ? "ui.panel.config.automation.editor.rename"
        : "ui.common.save"
    );

    return html`
      <ha-dialog
        open
        header-title=${this.params.title || title}
        .preventScrimClose=${this.isDirtyState}
      >
        ${
          this.params.hideInputs
            ? nothing
            : html`<ha-suggest-with-ai-button
                slot="headerActionItems"
                .generateTask=${this._generateTask}
                @suggestion=${this._handleSuggestion}
              ></ha-suggest-with-ai-button>`
        }
        ${
          this._error
            ? html`<ha-alert alert-type="error"
                >${this._i18n.localize(
                  "ui.panel.config.automation.editor.missing_name"
                )}</ha-alert
              >`
            : ""
        }
        ${
          this.params.description
            ? html`<p>${this.params.description}</p>`
            : nothing
        }
        ${this._renderInputs()}
        <ha-dialog-footer slot="footer">
          ${this._renderDiscard()}
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._save}
            .disabled=${
              !!this.params.config.alias &&
              !this._isDiscardDialog &&
              !this.isDirtyState
            }
          >
            ${this._i18n.localize(
              this.params.config.alias && !this._isDiscardDialog
                ? "ui.panel.config.automation.editor.rename"
                : "ui.common.save"
            )}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _addOptional(ev) {
    ev.stopPropagation();
    const option: string = ev.target.id;
    this._visibleOptionals = [...this._visibleOptionals, option];
  }

  private _trackDirtyState() {
    this._updateDirtyState({
      name: this._newName,
      description: this._newDescription,
      icon: this._newIcon,
      entryUpdates: this._entryUpdates,
    });
  }

  private _registryEntryChanged(ev) {
    ev.stopPropagation();
    const id: string = ev.target.id;
    const value = ev.detail.value;

    this._entryUpdates = { ...this._entryUpdates, [id]: value };
    this._trackDirtyState();
  }

  private _iconChanged(ev: CustomEvent) {
    ev.stopPropagation();
    this._newIcon = ev.detail.value || undefined;
    this._trackDirtyState();
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const target = ev.target as any;
    if (target.name === "description") {
      this._newDescription = target.value;
    } else {
      this._newName = target.value;
    }
    this._trackDirtyState();
  }

  private _handleDiscard() {
    this.params?.onDiscard?.();
    this.closeDialog();
  }

  private _generateTask = async (): Promise<SuggestWithAIGenerateTask> => {
    if (!this.params) {
      throw new Error("Dialog params not set");
    }
    return generateMetadataSuggestionTask<AutomationConfig | ScriptConfig>(
      this._connection.connection,
      this._i18n.language,
      this.params.domain,
      this.params.config,
      await buildEntityMetadataInspirations(
        this._connection.connection,
        this._states,
        this._formatters.formatEntityName,
        this.params.domain
      )
    );
  };

  private async _handleSuggestion(
    event: CustomEvent<GenDataTaskResult<MetadataSuggestionResult>>
  ) {
    if (!this.params) {
      throw new Error("Dialog params not set");
    }
    const result = event.detail;
    const processed = await processMetadataSuggestion(
      this._connection.connection,
      this.params.domain,
      result
    );

    if (processed.name) {
      this._newName = processed.name;
    }

    if (processed.description) {
      this._newDescription = processed.description;
      if (!this._visibleOptionals.includes("description")) {
        this._visibleOptionals = [...this._visibleOptionals, "description"];
      }
    }

    if (processed.category) {
      this._entryUpdates = {
        ...this._entryUpdates,
        category: processed.category,
      };
      if (!this._visibleOptionals.includes("category")) {
        this._visibleOptionals = [...this._visibleOptionals, "category"];
      }
    }

    if (processed.labels?.length) {
      this._entryUpdates = {
        ...this._entryUpdates,
        labels: processed.labels,
      };
      if (!this._visibleOptionals.includes("labels")) {
        this._visibleOptionals = [...this._visibleOptionals, "labels"];
      }
    }
    this._trackDirtyState();
  }

  private async _save(): Promise<void> {
    if (!this.params) {
      return;
    }

    if (!this._newName) {
      this._error = "Name is required";
      return;
    }

    if (this.params.domain === "script") {
      await this.params.updateConfig(
        {
          ...this.params.config,
          alias: this._newName,
          description: this._newDescription,
          icon: this._newIcon,
        },
        this._entryUpdates
      );
    } else {
      await this.params.updateConfig(
        {
          ...this.params.config,
          alias: this._newName,
          description: this._newDescription,
        },
        this._entryUpdates
      );
    }

    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: 0 var(--ha-space-6) var(--ha-space-6)
            var(--ha-space-6);
        }

        ha-textarea,
        ha-icon-picker,
        ha-category-picker,
        ha-labels-picker,
        ha-area-picker {
          display: block;
        }
        ha-icon-picker,
        ha-category-picker,
        ha-labels-picker,
        ha-area-picker,
        ha-chip-set:has(> ha-assist-chip) {
          margin-top: var(--ha-space-4);
        }
        ha-alert {
          display: block;
          margin-bottom: var(--ha-space-4);
        }

        ha-suggest-with-ai-button {
          margin: var(--ha-space-2) var(--ha-space-4);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-automation-save": DialogAutomationSave;
  }
}
