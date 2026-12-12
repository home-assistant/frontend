import type { ContextType } from "@lit/context";
import {
  mdiClose,
  mdiCodeBraces,
  mdiContentCopy,
  mdiFormatListBulleted,
  mdiHelpCircleOutline,
  mdiHistory,
  mdiInformationOutline,
  mdiPencil,
  mdiRefresh,
} from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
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
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-button-toggle-group";
import "../../../../components/ha-dialog-header";
import "../../../../components/ha-empty-state";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-icon-button-prev";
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
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { PreventUnsavedMixin } from "../../../../mixins/prevent-unsaved-mixin";
import { haStyleScrollbar } from "../../../../resources/styles";
import { showToast } from "../../../../util/toast";

type StateAttributes = HassEntityState["attributes"];

export type ToolsStateSidebarView = "details" | "set-state";

export interface SetStateForm {
  entityId: string;
  state: string;
  attributes: StateAttributes;
  // An invalid edit leaves the attributes as they were, so it counts here
  validYaml: boolean;
  // The attributes as typed while they don't parse, only carried over
  yaml?: string;
}

/**
 * One entity from the States tool, beside the table: its details, and Set
 * state as a second view. Set state only changes what Home Assistant has
 * recorded; the device isn't told.
 *
 * @fires tools-state-sidebar-close - The close button was pressed.
 * @fires tools-state-sidebar-view-changed - Details or Set state was picked.
 * @fires tools-state-sidebar-dirty-changed - Set state has unsaved changes, or no longer does.
 */
@customElement("tools-state-sidebar")
export class ToolsStateSidebar extends PreventUnsavedMixin(
  DirtyStateProviderMixin<SetStateForm>()(LitElement)
) {
  @property({ attribute: "entity-id" }) public entityId = "";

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

  /** The page keeps it, so it's remembered and can come from a link. */
  @property() public view: ToolsStateSidebarView = "details";

  @storage({ key: "devToolsStatesYaml", state: true, subscribe: false })
  private _yamlMode = false;

  @state() private _state = "";

  @state() private _attributes: StateAttributes = {};

  @state() private _validYaml = true;

  @state() private _error?: string;

  @state() private _saving = false;

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  /**
   * Unsaved Set state changes to carry over from another sidebar, so they
   * survive the page changing layout. Only read when this sidebar is created.
   */
  @property({ attribute: false }) public restore?: SetStateForm;

  private _reportedDirty = false;

  private _restoreYaml?: string;

  // Counts form loads, so a save that ends after one leaves the new form alone
  private _formLoads = 0;

  /** The unsaved Set state changes, if there are any. */
  public unsavedForm(): SetStateForm | undefined {
    if (!this.isDirtyState) {
      return undefined;
    }

    return {
      ...this._form(),
      yaml: this._validYaml ? undefined : this._yamlEditor?.yaml,
    };
  }

  /** Resolves false when the user keeps unsaved Set state changes. */
  public async confirmLeave(): Promise<boolean> {
    if (!this.isDirtyState) {
      return true;
    }

    if (!(await this._confirmDiscard())) {
      return false;
    }

    this._discardDirtyStateChanges();

    return true;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);

    if (changedProps.has("entityId")) {
      const restore = this.hasUpdated ? undefined : this.restore;

      this._loadForm(this.entityId);

      if (restore?.entityId === this.entityId) {
        this._state = restore.state;
        this._attributes = restore.attributes;
        this._validYaml = restore.validYaml;
        this._restoreYaml = restore.yaml;
        this._updateDirtyState(this._form());
      }
    } else if (
      changedProps.has("view") &&
      changedProps.get("view") !== undefined &&
      this.view === "set-state"
    ) {
      // A link can open Set state for the entity already shown, which may
      // have changed since it was opened
      this._loadForm(this.entityId);
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);

    if (this._restoreYaml !== undefined && this._yamlEditor) {
      this._restoreYamlText(this._yamlEditor, this._restoreYaml);
      this._restoreYaml = undefined;
    }

    if (this.isDirtyState !== this._reportedDirty) {
      this._reportedDirty = this.isDirtyState;
      fireEvent(this, "tools-state-sidebar-dirty-changed", {
        dirty: this._reportedDirty,
      });
    }
  }

  protected async promptDiscardChanges(): Promise<boolean> {
    const discard = await this._confirmDiscard(false);

    // The page stays cached after leaving, so the form goes back to the entity
    // as it is. Being clean also keeps the navigation from asking again
    if (discard) {
      this._loadForm(this.entityId);
    }

    return discard;
  }

  protected render() {
    const localize = this._i18n.localize;
    const stateObj: HassEntityState | undefined = this._states[this.entityId];
    const setState = this.view === "set-state";

    return html`
      <ha-dialog-header>
        ${
          setState
            ? html`<ha-icon-button-prev
                slot="navigationIcon"
                @click=${this._showDetails}
              ></ha-icon-button-prev>`
            : html`<ha-icon-button
                slot="navigationIcon"
                .label=${localize("ui.common.close")}
                .path=${mdiClose}
                @click=${this._close}
              ></ha-icon-button>`
        }
        <span slot="title">
          ${
            setState
              ? localize("ui.panel.config.tools.tabs.states.set_state")
              : stateObj
                ? this._formatters.formatEntityName(stateObj)
                : this.entityId
          }
        </span>
        ${
          setState || stateObj
            ? html`<span slot="subtitle">${this.entityId}</span>`
            : nothing
        }
        ${stateObj ? this._renderActions(stateObj, setState) : nothing}
      </ha-dialog-header>
      <div class="content ha-scrollbar">
        ${
          !stateObj
            ? html`<ha-empty-state
                .icon=${mdiHelpCircleOutline}
                .heading=${localize(
                  "ui.dialogs.more_info_control.unavailable.not_found_title"
                )}
                .description=${localize(
                  "ui.dialogs.more_info_control.unavailable.not_found"
                )}
              ></ha-empty-state>`
            : setState
              ? this._renderSetState(stateObj)
              : this._renderDetails(stateObj)
        }
      </div>
      ${setState && stateObj ? this._renderFooter() : nothing}
    `;
  }

  private _renderActions(stateObj: HassEntityState, setState: boolean) {
    const localize = this._i18n.localize;

    return html`
      ${
        setState
          ? nothing
          : html`<ha-icon-button
              slot="actionItems"
              .label=${localize("ui.panel.config.tools.tabs.states.set_state")}
              .path=${mdiPencil}
              @click=${this._showSetState}
            ></ha-icon-button>`
      }
      <ha-icon-button
        slot="actionItems"
        .label=${localize("ui.panel.config.tools.tabs.states.copy_entity_id")}
        .path=${mdiContentCopy}
        @click=${this._copyEntityId}
      ></ha-icon-button>
      <ha-icon-button
        slot="actionItems"
        .label=${localize("ui.panel.config.tools.tabs.states.history")}
        .path=${mdiHistory}
        .href=${entityHistoryUrl(stateObj.entity_id, stateObj.last_changed)}
      ></ha-icon-button>
      <ha-icon-button
        slot="actionItems"
        .label=${localize("ui.panel.config.tools.tabs.states.more_info")}
        .path=${mdiInformationOutline}
        @click=${this._moreInfo}
      ></ha-icon-button>
    `;
  }

  private _renderDetails(stateObj: HassEntityState) {
    const localize = this._i18n.localize;

    return html`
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
      </div>
      <ha-entity-details
        .entityId=${stateObj.entity_id}
        .yamlMode=${this._yamlMode}
        display="both"
        copy-values
        show-registry
        show-links
      ></ha-entity-details>
    `;
  }

  private _renderSetState(stateObj: HassEntityState) {
    const localize = this._i18n.localize;

    return html`
      <ha-alert alert-type="info">
        ${localize("ui.panel.config.tools.tabs.states.description1")}
        ${localize("ui.panel.config.tools.tabs.states.description2")}
      </ha-alert>
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
      <dl class="current">
        <dt>${localize("ui.panel.config.tools.tabs.states.current_state")}</dt>
        <dd><code>${stateObj.state}</code></dd>
        <dt>${localize("ui.panel.config.tools.tabs.states.last_changed")}</dt>
        <dd>
          <a
            href=${ifDefined(
              entityHistoryUrl(stateObj.entity_id, stateObj.last_changed)
            )}
            >${this._formatTimestamp(stateObj.last_changed)}</a
          >
        </dd>
        <dt>${localize("ui.panel.config.tools.tabs.states.last_updated")}</dt>
        <dd>
          <a
            href=${ifDefined(
              entityHistoryUrl(stateObj.entity_id, stateObj.last_updated)
            )}
            >${this._formatTimestamp(stateObj.last_updated)}</a
          >
        </dd>
      </dl>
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
    `;
  }

  private _renderFooter() {
    const localize = this._i18n.localize;

    return html`<div class="footer">
      <ha-button appearance="plain" @click=${this._refresh}>
        <ha-svg-icon slot="start" .path=${mdiRefresh}></ha-svg-icon>
        ${localize("ui.common.refresh")}
      </ha-button>
      <ha-button
        .disabled=${!this._validYaml}
        .loading=${this._saving}
        @click=${this._setState}
      >
        ${localize("ui.panel.config.tools.tabs.states.set_state")}
      </ha-button>
    </div>`;
  }

  private async _close() {
    if (await this.confirmLeave()) {
      fireEvent(this, "tools-state-sidebar-close");
    }
  }

  // The YAML editor is created with the view and starts from `defaultValue`
  private _showSetState() {
    this._loadForm(this.entityId);
    this._setView("set-state");
  }

  private async _showDetails() {
    if (!(await this.confirmLeave())) {
      return;
    }

    this._loadForm(this.entityId);
    this._setView("details");
  }

  private _setView(view: ToolsStateSidebarView) {
    withViewTransition(() => {
      fireEvent(this, "tools-state-sidebar-view-changed", { view });
    });
  }

  private async _copyEntityId() {
    await copyToClipboard(this.entityId);
    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _moreInfo() {
    fireEvent(this, "hass-more-info", { entityId: this.entityId });
  }

  private _yamlModeChanged(ev: CustomEvent<{ value?: string }>) {
    const yamlMode = ev.detail.value === "yaml";

    if (yamlMode === this._yamlMode) {
      return;
    }

    withViewTransition(() => {
      this._yamlMode = yamlMode;
    });
  }

  private _form(): SetStateForm {
    return {
      entityId: this.entityId,
      state: this._state,
      attributes: this._attributes,
      validYaml: this._validYaml,
    };
  }

  // Also the baseline the dirty check compares against
  private _loadForm(entityId: string) {
    const stateObj = entityId ? this._states?.[entityId] : undefined;

    this._formLoads += 1;
    this._state = stateObj?.state ?? "";
    this._attributes = { ...stateObj?.attributes };
    this._validYaml = true;
    this._error = undefined;
    this._restoreYaml = undefined;
    this._yamlEditor?.setValue(this._attributes);
    this._initDirtyTracking({ type: "deep" }, this._form());
  }

  // The new editor fills itself from `defaultValue` first, which this replaces
  private async _restoreYamlText(editor: HaYamlEditor, yaml: string) {
    await editor.updateComplete;
    editor.yaml = yaml;
    editor.isValid = false;
  }

  private async _refresh() {
    if (await this.confirmLeave()) {
      this._loadForm(this.entityId);
    }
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
    }

    this._updateDirtyState(this._form());
  }

  private async _setState() {
    this._error = undefined;
    this._saving = true;

    const submitted = this._form();
    const formLoads = this._formLoads;

    try {
      await this._api.callApi("POST", `states/${submitted.entityId}`, {
        state: submitted.state,
        attributes: submitted.attributes,
      });
      // The form was loaded again meanwhile, maybe for another entity
      if (formLoads !== this._formLoads) {
        return;
      }
      // The form stays open so a state can be set again. What was sent is the
      // new baseline, so edits made meanwhile stay dirty.
      this._initDirtyTracking({ type: "deep" }, submitted);
      this._updateDirtyState(this._form());
    } catch (err: any) {
      if (formLoads !== this._formLoads) {
        return;
      }
      this._error =
        err?.body?.message ||
        this._i18n.localize("ui.panel.config.tools.tabs.states.set_failed");
    } finally {
      this._saving = false;
    }
  }

  private _formatTimestamp(value: string) {
    return formatDateTimeWithSeconds(
      new Date(value),
      this._i18n.locale,
      this._config.config
    );
  }

  private _confirmDiscard(addHistory = true): Promise<boolean> {
    return showConfirmationDialog(this, {
      addHistory,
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

  static styles = [
    haStyleScrollbar,
    css`
      :host {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        background-color: var(--card-background-color);
      }

      ha-dialog-header {
        flex: none;
        border-bottom: 1px solid var(--divider-color);
      }

      .content {
        display: flex;
        flex-direction: column;
        gap: var(--ha-space-3);
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: var(--ha-space-4);
      }

      .bar {
        display: flex;
        justify-content: flex-end;
      }

      .footer {
        display: flex;
        justify-content: flex-end;
        gap: var(--ha-space-2);
        flex: none;
        padding: var(--ha-space-3) var(--ha-space-4);
        border-top: 1px solid var(--divider-color);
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
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-sidebar": ToolsStateSidebar;
  }

  interface HASSDomEvents {
    "tools-state-sidebar-close": undefined;
    "tools-state-sidebar-view-changed": { view: ToolsStateSidebarView };
    "tools-state-sidebar-dirty-changed": { dirty: boolean };
  }
}
