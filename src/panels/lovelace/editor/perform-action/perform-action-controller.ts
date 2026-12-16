import { getStorage } from "../../../../common/decorators/storage";
import type { AutomationClipboard } from "../../../../data/automation";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import { closeDialog } from "../../../../dialogs/make-dialog-manager";
import { createAction } from "../../../config/automation/automation-element-config";
import {
  PASTE_VALUE,
  showAddAutomationElementDialog,
} from "../../../config/automation/show-add-automation-element-dialog";
import type { ActionRelatedContext } from "../../components/hui-action-editor";
import {
  getPastePerformAction,
  getPerformActionTarget,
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
 * Opens the dialogs that add and edit a dashboard action that performs a
 * service. Only one of them is open at a time, over the card editor.
 */
export class PerformActionController {
  constructor(
    private readonly _host: HTMLElement,
    private readonly _options: PerformActionControllerOptions
  ) {}

  /** Picks the service of the action, then edits it. */
  public add(config: PerformActionConfig) {
    const paste = getPastePerformAction(
      getStorage("sessionStorage").getValue<AutomationClipboard>(
        "automationClipboard"
      )
    );
    showAddAutomationElementDialog(this._host, {
      type: "action",
      servicesOnly: true,
      documentationPath: "/dashboards/actions/",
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

  public edit(config: CallServiceActionConfig) {
    showPerformActionDialog(this._host, {
      config,
      subtitle: this._options.label(),
      valueChanged: this._options.valueChanged,
    });
  }

  private async _picked(config: CallServiceActionConfig) {
    this._options.valueChanged(config);
    await closeDialog("add-automation-element-dialog");
    this.edit(config);
  }
}
