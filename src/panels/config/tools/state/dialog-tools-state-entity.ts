import type { ContextType } from "@lit/context";
import {
  mdiClose,
  mdiCodeBraces,
  mdiContentCopy,
  mdiFormatListBulleted,
  mdiHistory,
  mdiInformationOutline,
  mdiPencil,
  mdiRefresh,
} from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { formatDateTimeWithSeconds } from "../../../../common/datetime/format_date_time";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import {
  fireEvent,
  type HASSDomTargetEvent,
} from "../../../../common/dom/fire_event";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import { withViewTransition } from "../../../../common/util/view-transition";
import "../../../../components/entity/ha-entity-details";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/entity/ha-entity-picker";
import type { HaEntityPicker } from "../../../../components/entity/ha-entity-picker";
import "../../../../components/ha-adaptive-dialog";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-button-toggle-group";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-icon-button-arrow-prev";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import {
  apiContext,
  configContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import { entityHistoryUrl } from "../../../../data/entity/entity_details";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { PreventUnsavedMixin } from "../../../../mixins/prevent-unsaved-mixin";
import { showToast } from "../../../../util/toast";
import type {
  ToolsStateEntityDialogParams,
  ToolsStateEntityView,
} from "./show-dialog-tools-state-entity";

type StateAttributes = HassEntityState["attributes"];

interface SetStateForm {
  entityId: string;
  state: string;
  attributes: StateAttributes;
}

/**
 * One entity from the States tool, in an adaptive dialog: its details, and
 * Set state as a subview. Set state only changes what Home Assistant has
 * recorded; the device isn't told.
 */
@customElement("dialog-tools-state-entity")
export class DialogToolsStateEntity extends PreventUnsavedMixin(
  DirtyStateProviderMixin<SetStateForm>()(
    DialogMixin<ToolsStateEntityDialogParams>(LitElement)
  )
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  // Shared with the page's View menu, so the details read the same way
  @storage({ key: "devToolsStatesDisplay", state: true, subscribe: false })
  private _display: EntityDetailsDisplay = "both";

  @storage({ key: "devToolsStatesYaml", state: true, subscribe: false })
  private _yamlMode = false;

  @state() private _view: ToolsStateEntityView = "details";

  @state() private _entityId = "";

  @state() private _state = "";

  @state() private _attributes: StateAttributes = {};

  @state() private _validYaml = true;

  @state() private _error?: string;

  @state() private _saving = false;

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  public connectedCallback() {
    super.connectedCallback();
    this._entityId = this.params?.entityId ?? "";
    this._view = this._entityId
      ? (this.params?.view ?? "details")
      : "set-state";
    this._loadForm(this._entityId);
  }

  public async closeDialog() {
    if (this.isDirtyState && !(await this._confirmDiscard())) {
      return false;
    }

    return super.closeDialog();
  }

  protected async promptDiscardChanges(): Promise<boolean> {
    return this._confirmDiscard();
  }

  protected render() {
    const stateObj: HassEntityState | undefined = this._entityId
      ? this._states[this._entityId]
      : undefined;

    const setState = this._view === "set-state";

    const localize = this._i18n.localize;

    return html`<ha-adaptive-dialog
      open
      width="large"
      .headerTitle=${
        setState
          ? localize("ui.panel.config.tools.tabs.states.set_state")
          : stateObj
            ? this._formatters.formatEntityName(stateObj)
            : this._entityId
      }
      .headerSubtitle=${setState ? undefined : this._entityId}
      .preventScrimClose=${this.isDirtyState}
    >
      ${
        setState && stateObj
          ? html`<ha-icon-button-arrow-prev
              slot="headerNavigationIcon"
              @click=${this._backClicked}
            ></ha-icon-button-arrow-prev>`
          : html`<ha-icon-button
              slot="headerNavigationIcon"
              .label=${localize("ui.common.close")}
              .path=${mdiClose}
              @click=${this._closeClicked}
            ></ha-icon-button>`
      }
      ${
        setState
          ? this._renderSetState(stateObj)
          : this._renderDetails(stateObj)
      }
    </ha-adaptive-dialog>`;
  }

  private _renderDetails(stateObj: HassEntityState | undefined) {
    const localize = this._i18n.localize;

    if (!stateObj) {
      return html`<ha-alert alert-type="warning">
        ${localize("ui.panel.config.tools.tabs.states.no_matches")}
      </ha-alert>`;
    }

    return html`
      <ha-icon-button
        slot="headerActionItems"
        .label=${localize("ui.panel.config.tools.tabs.states.set_state")}
        .path=${mdiPencil}
        @click=${this._showSetState}
      ></ha-icon-button>
      <ha-icon-button
        slot="headerActionItems"
        .label=${localize("ui.panel.config.tools.tabs.states.history")}
        .path=${mdiHistory}
        .href=${entityHistoryUrl(stateObj.entity_id, stateObj.last_changed)}
      ></ha-icon-button>
      <ha-icon-button
        slot="headerActionItems"
        .label=${localize("ui.panel.config.tools.tabs.states.more_info")}
        .path=${mdiInformationOutline}
        @click=${this._moreInfoClicked}
      ></ha-icon-button>
      <div class="content">
        <div class="bar">
          <ha-button-toggle-group
            size="s"
            show-labels
            no-wrap
            .buttons=${[
              {
                label: localize("ui.panel.config.tools.tabs.states.visual"),
                iconPath: mdiFormatListBulleted,
                value: "visual",
              },
              {
                label: localize("ui.panel.config.tools.tabs.states.yaml"),
                iconPath: mdiCodeBraces,
                value: "yaml",
              },
            ]}
            .active=${this._yamlMode ? "yaml" : "visual"}
            @value-changed=${this._yamlModeChanged}
          ></ha-button-toggle-group>
          <span class="spacer"></span>
          ${
            this._yamlMode
              ? html`<ha-button
                  appearance="plain"
                  size="s"
                  @click=${this._copyYamlClicked}
                >
                  <ha-svg-icon
                    slot="start"
                    .path=${mdiContentCopy}
                  ></ha-svg-icon>
                  ${localize("ui.panel.config.tools.tabs.states.copy_yaml")}
                </ha-button>`
              : nothing
          }
        </div>
        <ha-entity-details
          .entityId=${stateObj.entity_id}
          .yamlMode=${this._yamlMode}
          .display=${this._display}
          copy-values
          show-registry
          show-links
          in-dialog
          layout="split"
        ></ha-entity-details>
      </div>
    `;
  }

  private _renderSetState(stateObj: HassEntityState | undefined) {
    const localize = this._i18n.localize;

    return html`
      <div class="content">
        <ha-alert alert-type="info">
          ${localize("ui.panel.config.tools.tabs.states.description1")}
          ${localize("ui.panel.config.tools.tabs.states.description2")}
        </ha-alert>
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        <ha-entity-picker
          .value=${this._entityId}
          @value-changed=${this._entityPicked}
          show-entity-id
        ></ha-entity-picker>
        ${
          stateObj
            ? html`<dl class="current">
                <dt>
                  ${localize("ui.panel.config.tools.tabs.states.current_state")}
                </dt>
                <dd><code>${stateObj.state}</code></dd>
                <dt>
                  ${localize("ui.panel.config.tools.tabs.states.last_changed")}
                </dt>
                <dd>
                  <a
                    href=${entityHistoryUrl(
                      stateObj.entity_id,
                      stateObj.last_changed
                    )}
                    >${this._formatTimestamp(stateObj.last_changed)}</a
                  >
                </dd>
                <dt>
                  ${localize("ui.panel.config.tools.tabs.states.last_updated")}
                </dt>
                <dd>
                  <a
                    href=${entityHistoryUrl(
                      stateObj.entity_id,
                      stateObj.last_updated
                    )}
                    >${this._formatTimestamp(stateObj.last_updated)}</a
                  >
                </dd>
              </dl>`
            : nothing
        }
        <ha-input
          .label=${localize("ui.panel.config.tools.tabs.states.state")}
          required
          autocapitalize="none"
          autocomplete="off"
          .autocorrect=${false}
          .spellcheck=${false}
          .value=${this._state}
          @input=${this._stateChanged}
        ></ha-input>
        <p class="label">
          ${localize("ui.panel.config.tools.tabs.states.state_attributes")}
        </p>
        <ha-yaml-editor
          .defaultValue=${this._attributes}
          @value-changed=${this._yamlChanged}
          dir="ltr"
        ></ha-yaml-editor>
      </div>
      <ha-dialog-footer slot="footer">
        <ha-button
          appearance="plain"
          slot="secondaryAction"
          .disabled=${!stateObj}
          @click=${this._refresh}
        >
          <ha-svg-icon slot="start" .path=${mdiRefresh}></ha-svg-icon>
          ${localize("ui.common.refresh")}
        </ha-button>
        <ha-button
          slot="primaryAction"
          .disabled=${!this._entityId || !this._validYaml}
          .loading=${this._saving}
          @click=${this._setState}
        >
          ${localize("ui.panel.config.tools.tabs.states.set_state")}
        </ha-button>
      </ha-dialog-footer>
    `;
  }

  // Details view

  // The YAML editor is created with the view and starts from `defaultValue`
  private _showSetState() {
    this._loadForm(this._entityId);
    this._setView("set-state");
  }

  private _moreInfoClicked() {
    fireEvent(this, "hass-more-info", { entityId: this._entityId });
  }

  // Crossfades between Visual and YAML, as between the views
  private _yamlModeChanged(ev: CustomEvent<{ value?: string }>) {
    const yamlMode = ev.detail.value === "yaml";

    if (yamlMode === this._yamlMode) {
      return;
    }

    withViewTransition(() => {
      this._yamlMode = yamlMode;
    });
  }

  private async _copyYamlClicked() {
    const stateObj = this._states[this._entityId];

    if (!stateObj) {
      return;
    }

    await copyToClipboard(
      dump({
        entity_id: stateObj.entity_id,
        state: stateObj.state,
        last_changed: stateObj.last_changed,
        last_updated: stateObj.last_updated,
        attributes: stateObj.attributes,
      })
    );

    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  // Set state view

  private async _backClicked() {
    if (this.isDirtyState && !(await this._confirmDiscard())) {
      return;
    }

    this._loadForm(this._entityId);
    this._setView("details");
  }

  // Crossfades between the views, as More info does
  private _setView(view: ToolsStateEntityView) {
    withViewTransition(() => {
      this._view = view;
    });
  }

  // Replaces the dialog's own close button, which closes without asking
  private _closeClicked() {
    this.closeDialog();
  }

  private _form(): SetStateForm {
    return {
      entityId: this._entityId,
      state: this._state,
      attributes: this._attributes,
    };
  }

  /** Load an entity's current state into the form, as the new baseline. */
  private _loadForm(entityId: string) {
    const stateObj = entityId ? this._states?.[entityId] : undefined;

    this._entityId = entityId;
    this._state = stateObj?.state ?? "";
    this._attributes = { ...stateObj?.attributes };
    this._validYaml = true;
    this._error = undefined;
    this._yamlEditor?.setValue(this._attributes);
    this._initDirtyTracking({ type: "deep" }, this._form());
  }

  private _formatTimestamp(value: string) {
    return formatDateTimeWithSeconds(
      new Date(value),
      this._i18n.locale,
      this._config.config
    );
  }

  private async _entityPicked(ev: HASSDomTargetEvent<HaEntityPicker>) {
    const picker = ev.target;

    const entityId = picker.value ?? "";

    if (entityId === this._entityId) {
      return;
    }

    if (this.isDirtyState && !(await this._confirmDiscard())) {
      // Put the picker back on the entity being edited
      picker.value = this._entityId;

      return;
    }

    this._loadForm(entityId);
  }

  private _refresh() {
    this._loadForm(this._entityId);
  }

  private _stateChanged(ev: HASSDomTargetEvent<HaInput>) {
    this._state = ev.target.value ?? "";
    this._updateDirtyState(this._form());
  }

  private _yamlChanged(
    ev: CustomEvent<{ value: StateAttributes; isValid: boolean }>
  ) {
    this._validYaml = ev.detail.isValid;

    if (ev.detail.isValid) {
      this._attributes = ev.detail.value ?? {};
      this._updateDirtyState(this._form());
    }
  }

  private async _setState() {
    this._error = undefined;
    this._saving = true;

    try {
      await this._api.callApi("POST", `states/${this._entityId}`, {
        state: this._state,
        attributes: this._attributes,
      });
      // The form stays open so a state can be set again, as the panel did
      this._markDirtyStateClean();
    } catch (err: any) {
      this._error =
        err?.body?.message ||
        this._i18n.localize("ui.panel.config.tools.tabs.states.set_failed");
    } finally {
      this._saving = false;
    }
  }

  private _confirmDiscard(): Promise<boolean> {
    return showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.tools.tabs.states.discard_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.tools.tabs.states.discard_text"
      ),
      confirmText: this._i18n.localize("ui.common.leave"),
      dismissText: this._i18n.localize("ui.common.stay"),
      destructive: true,
    });
  }

  static styles = css`
    .content {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-3);
    }

    .bar {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
    }

    .spacer {
      flex: 1;
    }

    .current {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: var(--ha-space-1) var(--ha-space-3);
      margin: 0;
      padding: var(--ha-space-2) var(--ha-space-3);
      border-radius: var(--ha-border-radius-md);
      background-color: var(--ha-color-fill-neutral-quiet-resting);
      font-size: var(--ha-font-size-s);
    }

    .current dt {
      color: var(--secondary-text-color);
    }

    .current dd {
      margin: 0;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    code {
      font-family: var(--ha-font-family-code);
    }

    a {
      color: var(--primary-color);
      text-decoration: none;
    }

    .label {
      margin: 0;
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-tools-state-entity": DialogToolsStateEntity;
  }
}
