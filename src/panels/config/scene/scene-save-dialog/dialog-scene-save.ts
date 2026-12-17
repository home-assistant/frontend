import type { ContextType } from "@lit/context";
import { mdiPlus } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/chips/ha-assist-chip";
import "../../../../components/chips/ha-chip-set";
import "../../../../components/ha-alert";
import "../../../../components/ha-area-picker";
import "../../../../components/ha-domain-icon";

import "../../../../components/ha-button";
import "../../../../components/ha-dialog";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-icon-picker";
import "../../../../components/ha-labels-picker";
import "../../../../components/ha-suggest-with-ai-button";
import type { SuggestWithAIGenerateTask } from "../../../../components/ha-suggest-with-ai-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/input/ha-input";
import "../../category/ha-category-picker";

import type { GenDataTaskResult } from "../../../../data/ai_task";
import {
  connectionContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { SceneConfig } from "../../../../data/scene";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../../resources/styles";
import {
  type MetadataSuggestionInclude,
  type MetadataSuggestionResult,
  generateMetadataSuggestionTask,
  processMetadataSuggestion,
} from "../../common/suggest-metadata-ai";
import { buildEntityMetadataInspirations } from "../../common/suggest-metadata-inspirations";
import type {
  EntityRegistryUpdate,
  SceneSaveDialogParams,
} from "./show-dialog-scene-save";

const SUGGESTION_INCLUDE: MetadataSuggestionInclude = {
  name: true,
  categories: true,
  labels: true,
};

interface SceneSaveState {
  name?: string;
  icon?: string;
  entryUpdates: EntityRegistryUpdate;
}

@customElement("ha-dialog-scene-save")
class DialogSceneSave extends DirtyStateProviderMixin<SceneSaveState>()(
  LitElement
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

  @state() private _open = false;

  @state() private _error = false;

  @state() private _visibleOptionals: string[] = [];

  @state() private _entryUpdates!: EntityRegistryUpdate;

  @state() private _params!: SceneSaveDialogParams;

  @state() private _newName?: string;

  private _newIcon?: string;

  public showDialog(params: SceneSaveDialogParams): void {
    this._params = params;
    this._open = true;
    this._error = false;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (
      (changedProps.has("_open") || changedProps.has("_params")) &&
      this._open &&
      this._params
    ) {
      this._initFromParams(this._params);
    }
  }

  private _initFromParams(params: SceneSaveDialogParams) {
    this._newIcon = params.config.icon;
    this._newName =
      params.config.name ||
      this._i18n.localize(
        `ui.panel.config.${params.domain}.editor.default_name`
      );
    this._entryUpdates = params.entityRegistryUpdate || {
      area: params.entityRegistryEntry?.area_id || "",
      labels: params.entityRegistryEntry?.labels || [],
      category: params.entityRegistryEntry?.categories?.[params.domain] || "",
    };

    this._visibleOptionals = [
      this._entryUpdates.category ? "category" : "",
      this._entryUpdates.labels.length > 0 ? "labels" : "",
    ].filter(Boolean);

    this._initDirtyTracking(
      { type: "deep" },
      {
        name: this._newName,
        icon: this._newIcon,
        entryUpdates: this._entryUpdates,
      }
    );
  }

  public closeDialog() {
    this._open = false;
    this._error = false;
  }

  private _dialogClosed() {
    this._open = false;
    this._error = false;
    this._params.onClose?.();
    this._visibleOptionals = [];
    fireEvent(this, "dialog-closed", { dialog: this.localName });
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

  protected _renderInputs() {
    if (this._params.hideInputs) {
      return nothing;
    }

    return html`
      <ha-input
        dialogInitialFocus
        .value=${this._newName}
        .placeholder=${this._i18n.localize(
          `ui.panel.config.${this._params.domain}.editor.default_name`
        )}
        .label=${this._i18n.localize("ui.panel.config.scene.editor.name")}
        required
        @input=${this._valueChanged}
      ></ha-input>

      <ha-icon-picker
        .label=${this._i18n.localize("ui.panel.config.scene.editor.icon")}
        .value=${this._newIcon}
        @value-changed=${this._iconChanged}
      >
        <ha-domain-icon slot="start" domain=${this._params.domain}>
        </ha-domain-icon>
      </ha-icon-picker>

      <ha-area-picker
        id="area"
        .value=${this._entryUpdates.area}
        @value-changed=${this._registryEntryChanged}
      ></ha-area-picker>

      ${
        this._visibleOptionals.includes("category")
          ? html` <ha-category-picker
              id="category"
              .scope=${this._params.domain}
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

      <ha-chip-set>
        ${this._renderOptionalChip(
          "category",
          this._i18n.localize(
            "ui.panel.config.scene.editor.dialog.add_category"
          )
        )}
        ${this._renderOptionalChip(
          "labels",
          this._i18n.localize("ui.panel.config.scene.editor.dialog.add_labels")
        )}
      </ha-chip-set>
    `;
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const title = this._i18n.localize(
      this._params.config.id
        ? "ui.panel.config.scene.editor.rename"
        : "ui.common.save"
    );

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._params.title || title}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          this._params.hideInputs
            ? nothing
            : html` <ha-suggest-with-ai-button
                slot="headerActionItems"
                .generateTask=${this._generateTask}
                @suggestion=${this._handleSuggestion}
              ></ha-suggest-with-ai-button>`
        }
        ${
          this._error
            ? html`<ha-alert alert-type="error"
                >${this._i18n.localize(
                  "ui.panel.config.scene.editor.missing_name"
                )}</ha-alert
              >`
            : ""
        }
        ${
          this._params.description
            ? html`<p>${this._params.description}</p>`
            : nothing
        }
        ${this._renderInputs()}

        <ha-dialog-footer slot="footer">
          ${
            this._params.onDiscard
              ? html`
                  <ha-button
                    slot="secondaryAction"
                    variant="danger"
                    appearance="plain"
                    @click=${this._handleDiscard}
                  >
                    ${this._i18n.localize("ui.common.dont_save")}
                  </ha-button>
                `
              : nothing
          }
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
            .disabled=${!!this._params.config.id && !this.isDirtyState}
          >
            ${this._i18n.localize(
              this._params.config.id && !this._params.onDiscard
                ? "ui.panel.config.scene.editor.rename"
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
    this._newName = (ev.target as HTMLInputElement).value;
    if (this._error && this._newName.trim()) {
      this._error = false;
    }
    this._trackDirtyState();
  }

  private _handleDiscard() {
    this._params.onDiscard?.();
    this.closeDialog();
  }

  private _generateTask = async (): Promise<SuggestWithAIGenerateTask> =>
    generateMetadataSuggestionTask<SceneConfig>(
      this._connection.connection,
      this._i18n.language,
      "scene",
      this._params.config,
      await buildEntityMetadataInspirations(
        this._connection.connection,
        this._states,
        this._formatters.formatEntityName,
        "scene"
      ),
      SUGGESTION_INCLUDE
    );

  private async _handleSuggestion(
    event: CustomEvent<GenDataTaskResult<MetadataSuggestionResult>>
  ) {
    const result = event.detail;
    const processed = await processMetadataSuggestion(
      this._connection.connection,
      "scene",
      result,
      SUGGESTION_INCLUDE
    );

    if (processed.name) {
      this._newName = processed.name;
      if (this._error && this._newName.trim()) {
        this._error = false;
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
    if (!this._newName) {
      this._error = true;
      return;
    }

    await this._params.updateConfig(
      {
        ...this._params.config,
        name: this._newName,
        icon: this._newIcon,
      },
      this._entryUpdates
    );

    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-icon-picker,
        ha-category-picker,
        ha-labels-picker,
        ha-area-picker {
          display: block;
          margin-bottom: var(--ha-space-5);
        }
        ha-alert {
          display: block;
          margin-bottom: var(--ha-space-4);
        }

        ha-suggest-with-ai-button {
          margin: var(--ha-space-2) var(--ha-space-4);
        }
        ha-input {
          --ha-input-padding-bottom: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-scene-save": DialogSceneSave;
  }
}
