import type { ContextType } from "@lit/context";
import {
  mdiDotsVertical,
  mdiPlay,
  mdiPlaylistEdit,
  mdiSwapHorizontal,
} from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { listenMediaQuery } from "../../../../common/dom/media_query";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";
import { isTemplate } from "../../../../common/string/has-template";
import { ADAPTIVE_DIALOG_MEDIA_QUERY } from "../../../../components/ha-adaptive-dialog";
import "../../../../components/ha-alert";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-service-control";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import {
  internationalizationContext,
  manifestsContext,
  servicesContext,
} from "../../../../data/context";
import type { DomainManifestLookup } from "../../../../data/integration";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import { describeServiceAction } from "../../../../data/script_i18n";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { KeyboardShortcutMixin } from "../../../../mixins/keyboard-shortcut-mixin";
import type { ValueChangedEvent } from "../../../../types";
import { overflowStyles } from "../../../config/automation/styles";
import {
  getPerformActionService,
  isPerformActionConfig,
  performActionToServiceAction,
  serviceActionToPerformAction,
} from "./perform-action-config";
import type { PerformActionDialogParams } from "./show-dialog-perform-action";

/**
 * @element dialog-perform-action
 *
 * @summary
 * Edits a dashboard perform action. Changes apply right away.
 */
@customElement("dialog-perform-action")
export class DialogPerformAction extends DialogMixin<PerformActionDialogParams>(
  KeyboardShortcutMixin(LitElement)
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  @state() private _config?: CallServiceActionConfig;

  @state() private _showPicker = false;

  @state() private _yamlMode = false;

  /** The YAML isn't applied, as it is invalid or not a perform action. */
  @state() private _yamlError?: "invalid" | "not_perform_action";

  @state() private _narrow = false;

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  private _unsubNarrow?: () => void;

  private _serviceAction = memoizeOne(performActionToServiceAction);

  public connectedCallback() {
    super.connectedCallback();
    this._unsubNarrow = listenMediaQuery(
      ADAPTIVE_DIALOG_MEDIA_QUERY,
      (matches) => {
        this._narrow = matches;
      }
    );
    if (!this.params) {
      return;
    }
    this._config = this.params.config;
    this._yamlMode = false;
    this._yamlError = undefined;
    this._showPicker = this._needsPicker(this._config);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubNarrow?.();
    this._unsubNarrow = undefined;
  }

  protected supportedShortcutsInInput(): SupportedShortcuts {
    return this.params && !this._yamlError
      ? { Y: () => this._toggleYamlMode() }
      : {};
  }

  private _needsPicker(config: CallServiceActionConfig): boolean {
    const service = getPerformActionService(config);
    return (
      !service ||
      isTemplate(service) ||
      !this._services?.[computeDomain(service)]?.[computeObjectId(service)]
    );
  }

  protected firstUpdated() {
    // Template descriptions are in the config fragment
    this._i18n.loadFragmentTranslation("config");
  }

  protected render() {
    if (!this.params || !this._config) {
      return nothing;
    }
    const { localize, locale } = this._i18n;
    const serviceAction = this._serviceAction(this._config);

    return html`
      <ha-adaptive-dialog
        open
        width="medium"
        .headerTitle=${describeServiceAction(
          serviceAction,
          localize,
          locale,
          this._services,
          this._manifests
        )}
        .headerSubtitle=${
          this.params.subtitle ||
          localize(
            "ui.panel.lovelace.editor.action-editor.actions.perform-action"
          )
        }
      >
        <ha-dropdown
          slot="headerActionItems"
          placement="bottom-end"
          @wa-select=${this._menuSelected}
        >
          <ha-icon-button
            slot="trigger"
            .label=${localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          <ha-dropdown-item
            value="run"
            .disabled=${!!this._yamlError || this._needsPicker(this._config)}
          >
            <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
            ${localize("ui.panel.lovelace.editor.action-editor.run_action")}
          </ha-dropdown-item>
          <ha-dropdown-item value="replace" .disabled=${!!this._yamlError}>
            <ha-svg-icon slot="icon" .path=${mdiSwapHorizontal}></ha-svg-icon>
            ${localize("ui.common.replace")}
          </ha-dropdown-item>
          <ha-dropdown-item value="toggle_yaml" .disabled=${!!this._yamlError}>
            <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
            <div class="overflow-label">
              ${localize(
                `ui.panel.lovelace.editor.action-editor.${this._yamlMode ? "edit_ui" : "edit_yaml"}`
              )}
              ${
                !this._narrow
                  ? html`<span class="shortcut">
                      <span>${renderCtrlOrCmd(localize)}</span>
                      <span>+</span>
                      <span>Shift</span>
                      <span>+</span>
                      <span>Y</span>
                    </span>`
                  : nothing
              }
            </div>
          </ha-dropdown-item>
        </ha-dropdown>
        ${
          this._yamlMode
            ? html`${
                  this._yamlError === "not_perform_action"
                    ? html`<ha-alert alert-type="error">
                        ${localize(
                          "ui.panel.lovelace.editor.action-editor.yaml_not_perform_action"
                        )}
                      </ha-alert>`
                    : nothing
                }
                <ha-yaml-editor
                  .defaultValue=${this._config}
                  require-mapping
                  .inDialog=${!this._narrow}
                  @value-changed=${this._yamlChanged}
                ></ha-yaml-editor>`
            : html`<ha-service-control
                narrow
                .value=${serviceAction}
                .hidePicker=${!this._showPicker}
                @value-changed=${this._serviceChanged}
              ></ha-service-control>`
        }
      </ha-adaptive-dialog>
    `;
  }

  private _setConfig(config: CallServiceActionConfig) {
    this._config = config;
    this.params!.valueChanged(config);
  }

  private _serviceChanged(ev: ValueChangedEvent<ServiceAction>) {
    ev.stopPropagation();
    this._setConfig(
      serviceActionToPerformAction(ev.detail.value, this._config)
    );
  }

  private _yamlChanged(ev: CustomEvent<{ value: unknown; isValid: boolean }>) {
    ev.stopPropagation();
    const { value, isValid } = ev.detail;
    if (!isValid) {
      this._yamlError = "invalid";
      return;
    }
    if (!isPerformActionConfig(value)) {
      this._yamlError = "not_perform_action";
      return;
    }
    this._yamlError = undefined;
    this._setConfig(
      serviceActionToPerformAction(performActionToServiceAction(value), value)
    );
  }

  private async _menuSelected(
    ev: HaDropdownSelectEvent<"run" | "replace" | "toggle_yaml">
  ) {
    if (ev.detail.item.value === "run") {
      this.params!.run(this._config!);
      return;
    }
    if (ev.detail.item.value === "toggle_yaml") {
      this._toggleYamlMode();
      return;
    }
    const { replace } = this.params!;
    const config = this._config!;
    await this.closeDialog();
    replace(config);
  }

  private async _toggleYamlMode() {
    if (this._yamlMode) {
      if (this._yamlError) {
        return;
      }
      // Leave full screen while the editor can still tell the dialog
      this._yamlEditor?.disableCodeEditorFullscreen();
      this._showPicker ||= this._needsPicker(this._config!);
      this._yamlMode = false;
      return;
    }
    this._yamlMode = true;
    await this.updateComplete;
    this._yamlEditor?.focus();
  }

  static styles = [
    overflowStyles,
    css`
      ha-adaptive-dialog {
        --dialog-content-padding: 0;
        --ha-dialog-min-height: min(620px, 80vh);
      }
      ha-service-control {
        display: block;
        padding-bottom: var(--ha-space-4);
      }
      ha-yaml-editor {
        display: block;
        padding: 0 var(--ha-space-4) var(--ha-space-4);
      }
      ha-alert {
        display: block;
        margin: 0 var(--ha-space-4) var(--ha-space-4);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-perform-action": DialogPerformAction;
  }
}
