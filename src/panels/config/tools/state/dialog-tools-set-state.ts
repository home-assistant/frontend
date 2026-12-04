import { mdiClose, mdiRefresh } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { formatDateTimeWithSeconds } from "../../../../common/datetime/format_date_time";
import { consume } from "../../../../common/decorators/consume";
import type { HASSDomTargetEvent } from "../../../../common/dom/fire_event";
import "../../../../components/entity/ha-entity-picker";
import type { HaEntityPicker } from "../../../../components/entity/ha-entity-picker";
import "../../../../components/ha-adaptive-popover";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import {
  apiContext,
  configContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import { entityHistoryUrl } from "../../../../data/entity/entity_details";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { PreventUnsavedMixin } from "../../../../mixins/prevent-unsaved-mixin";
import type { ToolsSetStateDialogParams } from "./show-dialog-tools-set-state";

type StateAttributes = HassEntityState["attributes"];

interface SetStateForm {
  entityId: string;
  state: string;
  attributes: StateAttributes;
}

/**
 * Sets the state Home Assistant holds for an entity, without telling the
 * device. Opened from the States tool, anchored to the button that opened it.
 */
@customElement("dialog-tools-set-state")
export class DialogToolsSetState extends PreventUnsavedMixin(
  DirtyStateProviderMixin<SetStateForm>()(
    DialogMixin<ToolsSetStateDialogParams>(LitElement)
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

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entityId = "";

  @state() private _state = "";

  @state() private _attributes: StateAttributes = {};

  @state() private _validYaml = true;

  @state() private _error?: string;

  @state() private _saving = false;

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  public connectedCallback() {
    super.connectedCallback();
    this._loadEntity(this.params?.entityId ?? "");
  }

  protected firstUpdated(): void {
    // The editor only exists once rendered, after the form was loaded
    this._yamlEditor?.setValue(this._attributes);
  }

  public async closeDialog() {
    if (this.isDirtyState && !(await this._confirmDiscard())) {
      return false;
    }

    return super.closeDialog();
  }

  // Replaces the dialog's own close button, which closes without asking
  private _closeClicked() {
    this.closeDialog();
  }

  protected async promptDiscardChanges(): Promise<boolean> {
    return this._confirmDiscard();
  }

  protected render() {
    const stateObj: HassEntityState | undefined = this._entityId
      ? this._states[this._entityId]
      : undefined;

    return html`<ha-adaptive-popover
      .dialogAnchor=${this.dialogAnchor}
      open
      width="medium"
      .headerTitle=${this._i18n.localize(
        "ui.panel.config.tools.tabs.states.set_state"
      )}
      .preventScrimClose=${this.isDirtyState}
    >
      <ha-icon-button
        slot="headerNavigationIcon"
        .label=${this._i18n.localize("ui.common.close")}
        .path=${mdiClose}
        @click=${this._closeClicked}
      ></ha-icon-button>
      <div class="content">
        <ha-alert alert-type="info">
          ${this._i18n.localize(
            "ui.panel.config.tools.tabs.states.description1"
          )}
          ${this._i18n.localize(
            "ui.panel.config.tools.tabs.states.description2"
          )}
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
                  ${this._i18n.localize(
                    "ui.panel.config.tools.tabs.states.current_state"
                  )}
                </dt>
                <dd><code>${stateObj.state}</code></dd>
                <dt>
                  ${this._i18n.localize(
                    "ui.panel.config.tools.tabs.states.last_changed"
                  )}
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
                  ${this._i18n.localize(
                    "ui.panel.config.tools.tabs.states.last_updated"
                  )}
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
          .label=${this._i18n.localize(
            "ui.panel.config.tools.tabs.states.state"
          )}
          required
          autocapitalize="none"
          autocomplete="off"
          .autocorrect=${false}
          .spellcheck=${false}
          .value=${this._state}
          @input=${this._stateChanged}
        ></ha-input>
        <p class="label">
          ${this._i18n.localize(
            "ui.panel.config.tools.tabs.states.state_attributes"
          )}
        </p>
        <ha-yaml-editor
          .value=${this._attributes}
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
          ${this._i18n.localize("ui.common.refresh")}
        </ha-button>
        <ha-button
          slot="primaryAction"
          .disabled=${!this._entityId || !this._validYaml}
          .loading=${this._saving}
          @click=${this._setState}
        >
          ${this._i18n.localize("ui.panel.config.tools.tabs.states.set_state")}
        </ha-button>
      </ha-dialog-footer>
    </ha-adaptive-popover>`;
  }

  private _form(): SetStateForm {
    return {
      entityId: this._entityId,
      state: this._state,
      attributes: this._attributes,
    };
  }

  /** Load an entity's current state into the form, as the new baseline. */
  private _loadEntity(entityId: string) {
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

    this._loadEntity(entityId);
  }

  private _refresh() {
    this._loadEntity(this._entityId);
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
    "dialog-tools-set-state": DialogToolsSetState;
  }
}
