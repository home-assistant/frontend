import type { HassEntities, HassServices } from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import type { ReactiveControllerHost } from "lit";
import {
  consumeContext,
  ContextController,
} from "../../../../common/decorators/consume";
import { getStorage } from "../../../../common/decorators/storage";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import type { AutomationClipboard } from "../../../../data/automation";
import { portAction } from "../../../../data/automation_replace";
import {
  apiContext,
  internationalizationContext,
  registriesContext,
  servicesContext,
  statesContext,
} from "../../../../data/context";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import { closeDialog } from "../../../../dialogs/make-dialog-manager";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import { showToast } from "../../../../util/toast";
import {
  createAction,
  getActionPickerKey,
} from "../../../config/automation/automation-element-config";
import {
  PASTE_VALUE,
  showAddAutomationElementDialog,
} from "../../../config/automation/show-add-automation-element-dialog";
import type { ActionRelatedContext } from "../../components/hui-action-editor";
import {
  getPastePerformAction,
  getPerformActionService,
  getPerformActionTarget,
  performActionToServiceAction,
  serviceActionToPerformAction,
  type PerformActionConfig,
} from "./perform-action-config";
import { showPerformActionDialog } from "./show-dialog-perform-action";

export interface PerformActionControllerOptions {
  /** The entity or area of the card, the target to start with when adding. */
  context: () => ActionRelatedContext | undefined;
  /** Name of the interaction, like the tap behavior. */
  label: () => string | undefined;
  /** Gets every change to the action. */
  valueChanged: (config: CallServiceActionConfig) => void;
}

/**
 * Opens the dialogs that add, edit and replace a dashboard action that
 * performs a service, and runs it. Only one of them is open at a time, over
 * the card editor.
 */
export class PerformActionController extends ContextController {
  @consumeContext({ context: statesContext, subscribe: true })
  private _states?: HassEntities;

  @consumeContext({ context: registriesContext, subscribe: true })
  private _registries?: HomeAssistantRegistries;

  @consumeContext({ context: servicesContext, subscribe: true })
  private _services?: HassServices;

  @consumeContext({ context: apiContext, subscribe: true })
  private _api?: HomeAssistantApi;

  @consumeContext({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization;

  private readonly _options: PerformActionControllerOptions;

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    options: PerformActionControllerOptions
  ) {
    super(host);
    this._options = options;
  }

  /** Picks the service of the action, then edits it. */
  public add(config: PerformActionConfig) {
    const paste = getPastePerformAction(
      getStorage("sessionStorage").getValue<AutomationClipboard>(
        "automationClipboard"
      )
    );
    showAddAutomationElementDialog(this.host, {
      type: "action",
      servicesOnly: true,
      target: getPerformActionTarget(this._options.context()),
      clipboardItem: paste ? "service" : undefined,
      add: (key, target) => {
        const action =
          key === PASTE_VALUE && paste ? paste : createAction(key, target);
        this._picked(
          serviceActionToPerformAction(action as ServiceAction, config)
        );
      },
    });
  }

  /** Picks another service, keeping the target and the data it can take. */
  public replace(config: CallServiceActionConfig) {
    const current = performActionToServiceAction(config);
    const key = getActionPickerKey(current);
    showAddAutomationElementDialog(this.host, {
      type: "action",
      servicesOnly: true,
      clipboardItem: undefined,
      replacingItemKey: key,
      add: (value, target) => {
        if (value === key && !target) {
          this._picked(config);
          return;
        }
        const action = portAction(
          current,
          createAction(value, target),
          this._states!,
          this._registries!.entities,
          this._registries!.devices,
          this._registries!.areas,
          this._services!
        );
        this._picked(
          serviceActionToPerformAction(action as ServiceAction, config)
        );
      },
    });
  }

  public edit(config: CallServiceActionConfig) {
    showPerformActionDialog(this.host, {
      config,
      subtitle: this._options.label(),
      valueChanged: this._options.valueChanged,
      replace: (current) => this.replace(current),
      run: (current) => this.run(current),
    });
  }

  /** Copies the action, so it can be pasted in automations and dashboards. */
  public copy(config: CallServiceActionConfig) {
    const action = performActionToServiceAction(config);
    const storage = getStorage("sessionStorage");
    storage.setValue<AutomationClipboard>("automationClipboard", {
      ...storage.getValue<AutomationClipboard>("automationClipboard"),
      action,
    });
    copyToClipboard(dump(action));
    showToast(this.host, {
      message: this._i18n!.localize(
        "ui.panel.lovelace.editor.action-editor.copied_to_clipboard"
      ),
    });
  }

  public async run(config: CallServiceActionConfig) {
    const service = getPerformActionService(config);
    if (!service || !this._api) {
      return;
    }
    const { data, target } = performActionToServiceAction(config);
    try {
      await this._api.callService(
        computeDomain(service),
        computeObjectId(service),
        data,
        target
      );
    } catch (_err) {
      // callService already shows the error
      return;
    }
    showToast(this.host, {
      message: this._i18n!.localize(
        "ui.panel.lovelace.editor.action-editor.run_action_success"
      ),
    });
  }

  private async _picked(config: CallServiceActionConfig) {
    this._options.valueChanged(config);
    await closeDialog("add-automation-element-dialog");
    this.edit(config);
  }
}
