import type { ContextType } from "@lit/context";
import {
  mdiDotsVertical,
  mdiPlay,
  mdiPlaylistEdit,
  mdiSwapHorizontal,
} from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import { isTemplate } from "../../../../common/string/has-template";
import "../../../../components/ha-adaptive-dialog";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-service-control";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-yaml-editor";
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
import type { ValueChangedEvent } from "../../../../types";
import {
  getPerformActionService,
  isPerformActionConfig,
  performActionToServiceAction,
  serviceActionToPerformAction,
} from "./perform-action-config";
import type { PerformActionDialogParams } from "./show-dialog-perform-action";

type MenuAction = "run" | "replace" | "toggle_yaml";

/**
 * @element dialog-perform-action
 *
 * @summary
 * Edits a dashboard action that performs a service. Every change is passed on
 * right away, there is nothing to save.
 */
@customElement("dialog-perform-action")
export class DialogPerformAction extends DialogMixin<PerformActionDialogParams>(
  LitElement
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

  private _serviceAction = memoizeOne(performActionToServiceAction);

  public connectedCallback() {
    super.connectedCallback();
    if (!this.params) {
      return;
    }
    this._config = this.params.config;
    this._yamlMode = false;
    this._showPicker = this._needsPicker(this._config);
  }

  // A broken action shows the picker, so another service can be picked
  private _needsPicker(config: CallServiceActionConfig): boolean {
    const service = getPerformActionService(config);
    return (
      !service ||
      isTemplate(service) ||
      !this._services?.[computeDomain(service)]?.[computeObjectId(service)]
    );
  }

  protected firstUpdated() {
    // The descriptions of templates are in the config fragment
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
          <ha-dropdown-item value="run">
            <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
            ${localize("ui.panel.lovelace.editor.action-editor.run_action")}
          </ha-dropdown-item>
          <ha-dropdown-item value="replace">
            <ha-svg-icon slot="icon" .path=${mdiSwapHorizontal}></ha-svg-icon>
            ${localize("ui.common.replace")}
          </ha-dropdown-item>
          <ha-dropdown-item value="toggle_yaml">
            <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
            ${localize(
              `ui.panel.lovelace.editor.action-editor.${this._yamlMode ? "edit_ui" : "edit_yaml"}`
            )}
          </ha-dropdown-item>
        </ha-dropdown>
        ${
          this._yamlMode
            ? html`<ha-yaml-editor
                .defaultValue=${this._config}
                require-mapping
                autofocus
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
    if (!isValid || !isPerformActionConfig(value)) {
      return;
    }
    this._setConfig(
      serviceActionToPerformAction(performActionToServiceAction(value), value)
    );
  }

  private async _menuSelected(ev: HaDropdownSelectEvent<MenuAction>) {
    const config = this._config!;
    switch (ev.detail.item.value) {
      case "run":
        this.params!.run(config);
        break;
      case "replace": {
        const { replace } = this.params!;
        await this.closeDialog();
        replace(config);
        break;
      }
      case "toggle_yaml":
        if (this._yamlMode) {
          this._showPicker ||= this._needsPicker(config);
        }
        this._yamlMode = !this._yamlMode;
        break;
    }
  }

  static styles = css`
    ha-adaptive-dialog {
      --dialog-content-padding: 0;
    }
    ha-service-control {
      display: block;
      padding-bottom: var(--ha-space-4);
    }
    ha-yaml-editor {
      display: block;
      padding: 0 var(--ha-space-4) var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-perform-action": DialogPerformAction;
  }
}
