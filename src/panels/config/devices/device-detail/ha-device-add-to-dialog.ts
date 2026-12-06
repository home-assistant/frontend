import { css, html, LitElement, nothing } from "lit";
import type { CSSResultGroup, PropertyValues } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, state } from "lit/decorators";
import {
  mdiPalette,
  mdiPlayCircleOutline,
  mdiPlaylistCheck,
  mdiRobotOutline,
  mdiScriptTextOutline,
  mdiViewDashboardOutline,
} from "@mdi/js";
import { consume } from "../../../../common/decorators/consume";
import { computeDeviceNameDisplay } from "../../../../common/entity/compute_device_name";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-adaptive-dialog";
import { TRIGGER_ICONS } from "../../../../components/ha-trigger-icon";
import { showAutomationEditor } from "../../../../data/automation";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
} from "../../../../data/context";
import type { DeviceTrigger } from "../../../../data/device/device_automation";
import { showSceneEditor } from "../../../../data/scene";
import "../../../../dialogs/add-to/ha-add-to-action-list";
import type {
  AddToActionListActionSelectedEvent,
  AddToActionListItem,
  AddToActionListSection,
} from "../../../../dialogs/add-to/ha-add-to-action-list";
import {
  addToActionHandler,
  createAddToSceneEntities,
  type AddToAutomationScriptActionKey,
} from "../../../../dialogs/add-to/add-to";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import {
  deviceTriggerConfig,
  fetchDeviceLevelTriggers,
  labelDeviceTriggers,
} from "./device-triggers";
import type { DeviceAddToDialogParams } from "./show-dialog-device-add-to";

type DeviceAddToAction =
  | (AddToActionListItem & {
      kind: "add-to";
      key: AddToAutomationScriptActionKey;
    })
  | (AddToActionListItem & { kind: "scene" })
  | (AddToActionListItem & { kind: "dashboard" })
  | (AddToActionListItem & { kind: "device-triggers" })
  | (AddToActionListItem & { kind: "device-trigger"; trigger: DeviceTrigger });

@customElement("dialog-device-add-to")
export class DialogDeviceAddTo extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state() private _params?: DeviceAddToDialogParams;

  @state() private _triggers: DeviceTrigger[] = [];

  @state() private _open = false;

  public showDialog(params: DeviceAddToDialogParams): void {
    this._params = params;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    // Fetch here rather than in showDialog: the dialog is only connected, and
    // its contexts provided, once it updates.
    if (changedProps.has("_params")) {
      this._triggers = [];
      if (this._params) {
        this._fetchTriggers(this._params);
      }
    }
  }

  protected firstUpdated() {
    this._i18n.loadBackendTranslation("device_automation");
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const deviceName = computeDeviceNameDisplay(
      this._params.device,
      this._i18n.localize
    );

    return html`
      <ha-adaptive-dialog
        .open=${this._open}
        header-title=${this._i18n.localize(
          "ui.dialogs.more_info_control.add_to.title",
          { target: deviceName }
        )}
        @closed=${this._dialogClosed}
      >
        ${this._renderOptions()}
      </ha-adaptive-dialog>
    `;
  }

  private _renderOptions() {
    if (!this._params) {
      return nothing;
    }

    const sections: AddToActionListSection<DeviceAddToAction>[] = [
      {
        title: this._i18n.localize(
          "ui.dialogs.more_info_control.add_to.dashboards_heading"
        ),
        actions: [
          {
            kind: "dashboard",
            iconPath: mdiViewDashboardOutline,
            name: this._i18n.localize(
              "ui.dialogs.more_info_control.add_to.action_options.dashboard"
            ),
          },
        ],
      },
      {
        title: this._i18n.localize(
          "ui.panel.config.devices.automation.automations_heading"
        ),
        actions: [
          {
            kind: "add-to",
            key: "automation_trigger",
            iconPath: mdiRobotOutline,
            name: this._i18n.localize(
              "ui.dialogs.more_info_control.add_to.action_options.automation_trigger"
            ),
          },
          {
            kind: "add-to",
            key: "automation_condition",
            iconPath: mdiPlaylistCheck,
            name: this._i18n.localize(
              "ui.dialogs.more_info_control.add_to.action_options.automation_condition"
            ),
          },
          {
            kind: "add-to",
            key: "automation_action",
            iconPath: mdiPlayCircleOutline,
            name: this._i18n.localize(
              "ui.dialogs.more_info_control.add_to.action_options.automation_action"
            ),
          },
          ...this._deviceTriggersActions(),
        ],
      },
      {
        title: this._i18n.localize(
          "ui.panel.config.devices.script.scripts_heading"
        ),
        actions: [
          {
            kind: "add-to",
            key: "script_action",
            iconPath: mdiScriptTextOutline,
            name: this._i18n.localize(
              "ui.dialogs.more_info_control.add_to.action_options.script_action"
            ),
          },
        ],
      },
    ];
    this._addSceneSection(sections);

    return html`
      <ha-add-to-action-list
        .sections=${sections}
        @add-to-list-action-selected=${this._handleActionSelected}
      ></ha-add-to-action-list>
    `;
  }

  // One expandable item that lists the device's own triggers, each of which
  // starts a new automation with that trigger.
  private _deviceTriggersActions(): DeviceAddToAction[] {
    if (!this._triggers.length) {
      return [];
    }
    return [
      {
        kind: "device-triggers",
        // The same icon the automation editor shows for a device trigger
        iconPath: TRIGGER_ICONS.device,
        name: this._i18n.localize(
          "ui.panel.config.devices.device_triggers.create_from"
        ),
        subActions: labelDeviceTriggers(
          this._triggers,
          this._i18n.localize,
          this._formatters.formatEntityName,
          this._i18n.locale.language
        ).map(({ trigger, label }): DeviceAddToAction => ({
          kind: "device-trigger",
          trigger,
          name: label,
        })),
      },
    ];
  }

  private async _fetchTriggers(params: DeviceAddToDialogParams) {
    const triggers = await fetchDeviceLevelTriggers(
      this._api.callWS,
      params.device.id
    );
    // Each opening has its own params, so a response for an earlier opening,
    // also of the same device, or for a closing dialog is dropped
    if (this._params !== params || !this._open) {
      return;
    }
    this._triggers = triggers;
  }

  private _createAutomationFromTrigger(trigger: DeviceTrigger) {
    this.closeDialog();
    showAutomationEditor({ triggers: [deviceTriggerConfig(trigger)] });
  }

  private _addSceneSection(
    sections: AddToActionListSection<DeviceAddToAction>[]
  ): void {
    if (!this._params?.canCreateScene || !this._params.entityIds.length) {
      return;
    }

    sections.push({
      title: this._i18n.localize(
        "ui.panel.config.devices.scene.scenes_heading"
      ),
      actions: [
        {
          kind: "scene",
          iconPath: mdiPalette,
          name: this._i18n.localize(
            "ui.dialogs.more_info_control.add_to.action_options.scene"
          ),
        },
      ],
    });
  }

  private _handleActionSelected(
    ev: AddToActionListActionSelectedEvent<DeviceAddToAction>
  ) {
    if (!this._params) {
      return;
    }

    const { action } = ev.detail;
    if (action.kind === "scene") {
      this._handleCreateScene();
      return;
    }
    if (action.kind === "dashboard") {
      this.closeDialog();
      this._params.addToDashboard();
      return;
    }
    if (action.kind === "device-trigger") {
      this._createAutomationFromTrigger(action.trigger);
      return;
    }
    if (action.kind === "device-triggers") {
      // Expands its triggers in the list and is never selected itself.
      return;
    }

    this._handleAddToAction(action.key);
  }

  private _handleAddToAction(key: AddToAutomationScriptActionKey) {
    if (!this._params) {
      return;
    }

    this.closeDialog();
    addToActionHandler(key, { device_id: this._params.device.id });
  }

  private _handleCreateScene() {
    if (!this._params) {
      return;
    }
    this.closeDialog();
    showSceneEditor({
      entities: createAddToSceneEntities(this._params.entityIds),
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-adaptive-dialog {
          --dialog-content-padding: 0 0 var(--ha-space-6);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-device-add-to": DialogDeviceAddTo;
  }
}
