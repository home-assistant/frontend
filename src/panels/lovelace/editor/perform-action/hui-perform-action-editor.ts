import type { ContextType } from "@lit/context";
import {
  mdiContentCopy,
  mdiDelete,
  mdiDotsVertical,
  mdiPlay,
  mdiPlus,
  mdiSwapHorizontal,
} from "@mdi/js";
import deepClone from "deep-clone-simple";
import { dump } from "js-yaml";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import "@home-assistant/components/card";
import "@home-assistant/webawesome/dist/components/divider/divider";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import { fireEvent } from "../../../../common/dom/fire_event";
import { preventDefaultStopPropagation } from "../../../../common/dom/prevent_default_stop_propagation";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/automation/ha-automation-row";
import type { HaAutomationRow } from "../../../../components/automation/ha-automation-row";
import "../../../../components/ha-button";
import type { HaButton } from "../../../../components/ha-button";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-service-icon";
import "../../../../components/ha-svg-icon";
import type { AutomationClipboard } from "../../../../data/automation";
import {
  apiContext,
  areasContext,
  devicesContext,
  entitiesContext,
  internationalizationContext,
  manifestsContext,
  servicesContext,
  statesContext,
} from "../../../../data/context";
import type { DomainManifestLookup } from "../../../../data/integration";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import { describeServiceAction } from "../../../../data/script_i18n";
import type { TargetSelector } from "../../../../data/selector";
import {
  closeDialog,
  FOCUS_TARGET,
} from "../../../../dialogs/make-dialog-manager";
import { showToast } from "../../../../util/toast";
import {
  createAction,
  getActionPickerKey,
} from "../../../config/automation/automation-element-config";
import {
  PASTE_VALUE,
  showAddAutomationElementDialog,
} from "../../../config/automation/show-add-automation-element-dialog";
import "../../../config/automation/target/ha-automation-row-targets";
import type { ActionRelatedContext } from "../../components/hui-action-editor";
import {
  getPastePerformAction,
  getPerformActionService,
  getPerformActionTarget,
  getServiceActionTarget,
  performActionToServiceAction,
  removePerformAction,
  replacePerformAction,
  serviceActionToPerformAction,
  type PerformActionConfig,
} from "./perform-action-config";
import { showPerformActionDialog } from "./show-dialog-perform-action";

/**
 * @element hui-perform-action-editor
 *
 * @summary
 * A row that opens the edit dialog, with a menu to run, replace, copy and
 * delete the action, or an add button while no service is picked.
 *
 * @fires value-changed - When the action changes. `detail.value` is the new `PerformActionConfig`.
 */
@customElement("hui-perform-action-editor")
export class HuiPerformActionEditor extends LitElement {
  @property({ attribute: false }) public config!: PerformActionConfig;

  /** Entity or area of the card, the start target when adding. */
  @property({ attribute: false }) public context?: ActionRelatedContext;

  @property({ attribute: false }) public label?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  // Only read on Replace, so they don't rerender the row
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @storage({ key: "automationClipboard", storage: "sessionStorage" })
  private _clipboard?: AutomationClipboard;

  @query("ha-automation-row") private _row?: HaAutomationRow;

  @query("ha-button") private _addButton?: HaButton;

  // After adding, the dialogs return the focus here, as the add button is gone
  public [FOCUS_TARGET] = true;

  private _focusAfterDelete = false;

  private _serviceAction = memoizeOne(performActionToServiceAction);

  private _target = memoizeOne(getServiceActionTarget);

  private _targetSelector = memoizeOne(
    (targetSpec?: TargetSelector["target"]): TargetSelector | undefined =>
      targetSpec ? { target: targetSpec } : undefined
  );

  public focus() {
    (this._row ?? this._addButton)?.focus();
  }

  protected firstUpdated() {
    this._i18n.loadBackendTranslation("services");
    // The target chips use the automation editor's strings
    this._i18n.loadFragmentTranslation("config");
  }

  protected async updated(changedProps: PropertyValues<this>) {
    if (changedProps.has("config") && this._focusAfterDelete) {
      this._focusAfterDelete = false;
      // The add button was just created and can't take focus before it renders
      await this._addButton?.updateComplete;
      this.focus();
    }
  }

  protected render() {
    const { localize, locale } = this._i18n;
    const service = getPerformActionService(this.config);

    if (!service) {
      return html`
        <ha-button appearance="filled" size="s" @click=${this._add}>
          <ha-svg-icon .path=${mdiPlus} slot="start"></ha-svg-icon>
          ${localize("ui.panel.lovelace.editor.action-editor.add_action")}
        </ha-button>
      `;
    }

    const serviceAction = this._serviceAction(this.config);
    const target = this._target(serviceAction);
    const serviceInfo =
      this._services[computeDomain(service)]?.[computeObjectId(service)];
    const targetSpec = serviceInfo?.target;

    return html`
      <hac-card>
        <ha-automation-row @click=${this._edit}>
          <ha-service-icon
            slot="leading-icon"
            .service=${service}
          ></ha-service-icon>
          <h3 slot="header">
            ${describeServiceAction(
              serviceAction,
              localize,
              locale,
              this._services,
              this._manifests
            )}
            ${
              targetSpec || Object.keys(target).length
                ? html`<ha-automation-row-targets
                    .target=${target}
                    .targetRequired=${!!targetSpec}
                    .selector=${this._targetSelector(targetSpec)}
                    interactive
                  ></ha-automation-row-targets>`
                : nothing
            }
          </h3>
          <ha-dropdown
            slot="icons"
            placement="bottom-end"
            @click=${preventDefaultStopPropagation}
            @keydown=${stopPropagation}
            @wa-select=${this._menuSelected}
          >
            <ha-icon-button
              slot="trigger"
              .label=${localize("ui.common.menu")}
              .path=${mdiDotsVertical}
            ></ha-icon-button>
            <ha-dropdown-item value="run" .disabled=${!serviceInfo}>
              <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
              ${localize("ui.panel.lovelace.editor.action-editor.run_action")}
            </ha-dropdown-item>
            <ha-dropdown-item value="replace">
              <ha-svg-icon slot="icon" .path=${mdiSwapHorizontal}></ha-svg-icon>
              ${localize("ui.common.replace")}
            </ha-dropdown-item>
            <wa-divider></wa-divider>
            <ha-dropdown-item value="copy">
              <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon>
              ${localize("ui.common.copy")}
            </ha-dropdown-item>
            <wa-divider></wa-divider>
            <ha-dropdown-item value="delete" variant="danger">
              <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
              ${localize("ui.common.delete")}
            </ha-dropdown-item>
          </ha-dropdown>
        </ha-automation-row>
      </hac-card>
    `;
  }

  private async _add() {
    const paste = getPastePerformAction(this._clipboard);
    await this._i18n.loadFragmentTranslation("config");
    showAddAutomationElementDialog(this, {
      type: "action",
      servicesOnly: true,
      documentationPath: "/dashboards/actions/",
      target: getPerformActionTarget(this.context),
      clipboardItem: paste ? "service" : undefined,
      add: (key, target) => {
        const action =
          key === PASTE_VALUE && paste ? paste : createAction(key, target);
        this._picked(
          serviceActionToPerformAction(action as ServiceAction, this.config)
        );
      },
    });
  }

  // Only one dialog at a time over the card editor
  private async _picked(config: CallServiceActionConfig) {
    this._valueChanged(config);
    await closeDialog("add-automation-element-dialog");
    this._showEditDialog(config);
  }

  private _replace = async (config: CallServiceActionConfig) => {
    await this._i18n.loadFragmentTranslation("config");
    const replacingItemKey = getActionPickerKey(
      performActionToServiceAction(config)
    );
    showAddAutomationElementDialog(this, {
      type: "action",
      servicesOnly: true,
      documentationPath: "/dashboards/actions/",
      clipboardItem: undefined,
      replacingItemKey,
      add: (key, target) => {
        // The picker disables the current action, but the automation rows guard it too
        if (key === replacingItemKey && !target) {
          return;
        }
        this._picked(
          replacePerformAction(
            config,
            createAction(key, target) as ServiceAction,
            this._states,
            this._entities,
            this._devices,
            this._areas,
            this._services
          )
        );
      },
    });
  };

  private _edit() {
    this._showEditDialog(this.config as CallServiceActionConfig);
  }

  private _menuSelected(
    ev: HaDropdownSelectEvent<"run" | "replace" | "copy" | "delete">
  ) {
    switch (ev.detail.item.value) {
      case "run":
        this._run(this.config);
        break;
      case "replace":
        this._replace(this.config as CallServiceActionConfig);
        break;
      case "copy":
        this._copy();
        break;
      case "delete":
        this._focusAfterDelete = true;
        this._valueChanged(removePerformAction(this.config));
        break;
    }
  }

  private _run = async (config: PerformActionConfig) => {
    const { action, data, target } = performActionToServiceAction(config);
    if (!action) {
      return;
    }
    try {
      await this._api.callService(
        computeDomain(action),
        computeObjectId(action),
        data,
        target
      );
    } catch (_err) {
      // callService already shows the error
      return;
    }
    showToast(this, {
      message: this._i18n.localize(
        "ui.panel.lovelace.editor.action-editor.run_action_success"
      ),
    });
  };

  private _copy() {
    const action = deepClone(performActionToServiceAction(this.config));
    this._clipboard = { ...this._clipboard, action };
    copyToClipboard(dump(action));
    showToast(this, {
      message: this._i18n.localize(
        "ui.panel.lovelace.editor.action-editor.copied_to_clipboard"
      ),
    });
  }

  private _showEditDialog(config: CallServiceActionConfig) {
    showPerformActionDialog(this, {
      config,
      subtitle: this.label,
      valueChanged: this._valueChanged,
      replace: this._replace,
      run: this._run,
    });
  }

  private _valueChanged = (config: PerformActionConfig) => {
    fireEvent(this, "value-changed", { value: config });
  };

  static styles = css`
    hac-card {
      margin-top: var(--ha-space-2);
      --hac-card-content-padding: 0;
    }
    ha-button {
      margin-top: var(--ha-space-2);
    }
    h3 {
      font-size: inherit;
      font-weight: inherit;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--ha-space-2);
      padding: var(--ha-space-2) 0;
      min-height: 32px;
      max-width: 100%;
    }
    ha-service-icon {
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-perform-action-editor": HuiPerformActionEditor;
  }
}
